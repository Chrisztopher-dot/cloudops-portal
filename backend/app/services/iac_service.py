import io
import re
import zipfile

from app.schemas import IaCBlueprintRequest, IaCBlueprintResponse

INSTANCE_MONTHLY_USD = {
    "t3.micro": 8.5,
    "t3.small": 17.0,
    "t3.medium": 34.0,
    "t3.large": 68.0,
    "m6i.large": 76.0,
    "c6i.xlarge": 135.0,
}


def _slug(name: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9-]", "-", name.lower()).strip("-")
    return cleaned or "cloudops-workload"


def generate_terraform_blueprint(req: IaCBlueprintRequest) -> IaCBlueprintResponse:
    project = _slug(req.project_name)
    env_lower = req.environment.lower()
    az_count = 2 if req.vpc_layout == "Multi-AZ" else 1
    az_list = [f'"{req.aws_region}a"', f'"{req.aws_region}b"'][:az_count]

    base_cost = INSTANCE_MONTHLY_USD.get(req.instance_type, 45.0) * az_count
    if req.vpc_layout == "Multi-AZ":
        base_cost += 32.0  # NAT Gateway + HA overhead
    if req.enable_waf:
        base_cost += 12.0
    if req.backup_policy != "None":
        base_cost += 8.0

    backup_schedule_map = {
        "Hourly": "cron(0 * ? * * *)",
        "Daily": "cron(0 2 ? * * *)",
        "Weekly": "cron(0 3 ? * SUN *)",
        "None": "",
    }

    backup_block = ""
    if req.backup_policy != "None":
        backup_block = f'''
# Automated AWS Backup Plan ({req.backup_policy}, {req.backup_retention_days}d retention)
resource "aws_backup_vault" "main" {{
  name        = "${{var.project_name}}-${{var.environment}}-vault"
  kms_key_arn = {"aws_kms_key.ebs[0].arn" if req.enable_kms_encryption else "null"}
}}

resource "aws_backup_plan" "main" {{
  name = "${{var.project_name}}-${{var.environment}}-backup-plan"

  rule {{
    rule_name         = "{req.backup_policy.lower()}-ebs-snapshot"
    target_vault_name = aws_backup_vault.main.name
    schedule          = "{backup_schedule_map[req.backup_policy]}"

    lifecycle {{
      delete_after = var.backup_retention_days
    }}
  }}
}}
'''

    kms_block = ""
    if req.enable_kms_encryption:
        kms_block = '''
resource "aws_kms_key" "ebs" {
  count                   = var.enable_kms_encryption ? 1 : 0
  description             = "CMK for ${var.project_name}-${var.environment} EBS & Backup encryption"
  deletion_window_in_days = 14
  enable_key_rotation     = true
}
'''

    flow_logs_block = ""
    if req.enable_flow_logs:
        flow_logs_block = '''
resource "aws_cloudwatch_log_group" "vpc_flow_logs" {
  name              = "/aws/vpc/${var.project_name}-${var.environment}/flow-logs"
  retention_in_days = 30
}

resource "aws_flow_log" "vpc" {
  log_destination      = aws_cloudwatch_log_group.vpc_flow_logs.arn
  log_destination_type = "cloud-watch-logs"
  traffic_type         = "ALL"
  vpc_id               = aws_vpc.main.id
  iam_role_arn         = aws_iam_role.flow_logs.arn
}
'''

    main_tf = f'''terraform {{
  required_version = ">= 1.6.0"
  required_providers {{
    aws = {{
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }}
  }}
}}

provider "aws" {{
  region = var.aws_region
  default_tags {{
    tags = {{
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "Terraform-CloudOps-Portal"
      Backup      = "{req.backup_policy.lower()}-{req.backup_retention_days}d"
    }}
  }}
}}

data "aws_ami" "amazon_linux_2023" {{
  most_recent = true
  owners      = ["amazon"]
  filter {{
    name   = "name"
    values = ["al2023-ami-*-x86_64"]
  }}
}}

# VPC & Networking ({req.vpc_layout})
resource "aws_vpc" "main" {{
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags = {{
    Name = "${{var.project_name}}-${{var.environment}}-vpc"
  }}
}}

resource "aws_internet_gateway" "igw" {{
  vpc_id = aws_vpc.main.id
  tags = {{
    Name = "${{var.project_name}}-${{var.environment}}-igw"
  }}
}}

resource "aws_subnet" "public" {{
  count                   = length(var.availability_zones)
  vpc_id                  = aws_vpc.main.id
  cidr_block              = cidrsubnet(var.vpc_cidr, 8, count.index + 1)
  availability_zone       = var.availability_zones[count.index]
  map_public_ip_on_launch = true
  tags = {{
    Name = "${{var.project_name}}-${{var.environment}}-public-${{count.index + 1}}"
    Tier = "public"
  }}
}}

resource "aws_subnet" "private" {{
  count             = length(var.availability_zones)
  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 8, count.index + 11)
  availability_zone = var.availability_zones[count.index]
  tags = {{
    Name = "${{var.project_name}}-${{var.environment}}-private-${{count.index + 1}}"
    Tier = "private"
  }}
}}

resource "aws_route_table" "public" {{
  vpc_id = aws_vpc.main.id
  route {{
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.igw.id
  }}
}}

resource "aws_route_table_association" "public" {{
  count          = length(aws_subnet.public)
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}}
{kms_block}
# Compute Instances ({az_count}x {req.instance_type})
resource "aws_instance" "app" {{
  count                  = length(var.availability_zones)
  ami                    = data.aws_ami.amazon_linux_2023.id
  instance_type          = var.instance_type
  subnet_id              = aws_subnet.public[count.index].id
  vpc_security_group_ids = [aws_security_group.app_edge.id]
  iam_instance_profile   = aws_iam_instance_profile.ec2_profile.name

  metadata_options {{
    http_endpoint = "enabled"
    http_tokens   = "{"required" if req.enable_imdsv2 else "optional"}"
  }}

  root_block_device {{
    volume_type = "gp3"
    volume_size = 30
    encrypted   = {str(req.enable_kms_encryption).lower()}
    kms_key_id  = {"aws_kms_key.ebs[0].arn" if req.enable_kms_encryption else "null"}
  }}

  tags = {{
    Name = "${{var.project_name}}-${{var.environment}}-node-${{count.index + 1}}"
  }}
}}
{backup_block}{flow_logs_block}'''

    http_rule = (
        ""
        if req.enable_https_only
        else '''
  ingress {
    description = "HTTP (redirect to HTTPS)"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
'''
    )

    waf_block = ""
    if req.enable_waf:
        waf_block = '''
resource "aws_wafv2_web_acl" "edge" {
  name        = "${var.project_name}-${var.environment}-waf"
  scope       = "REGIONAL"
  description = "Managed OWASP Top 10 protection"

  default_action {
    allow {}
  }

  rule {
    name     = "AWSManagedRulesCommonRuleSet"
    priority = 1
    override_action {
      none {}
    }
    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesCommonRuleSet"
        vendor_name = "AWS"
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "${var.project_name}-waf-common"
      sampled_requests_enabled   = true
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "${var.project_name}-waf"
    sampled_requests_enabled   = true
  }
}
'''

    flow_role_block = ""
    if req.enable_flow_logs:
        flow_role_block = '''
resource "aws_iam_role" "flow_logs" {
  name = "${var.project_name}-${var.environment}-vpc-flow-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "vpc-flow-logs.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}
'''

    security_tf = f'''# Strict Ingress Security Group (Least Privilege)
resource "aws_security_group" "app_edge" {{
  name        = "${{var.project_name}}-${{var.environment}}-edge-sg"
  description = "Controlled ingress for CloudOps workload"
  vpc_id      = aws_vpc.main.id

  ingress {{
    description = "HTTPS TLS 1.3 ingress"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }}
{http_rule}
  ingress {{
    description = "Restricted SSH administration (never 0.0.0.0/0)"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.strict_ssh_cidr]
  }}

  egress {{
    description = "Outbound HTTPS & updates"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }}
}}

# Least-Privilege IAM Role for EC2 Observability & SSM
resource "aws_iam_role" "ec2_role" {{
  name = "${{var.project_name}}-${{var.environment}}-ec2-role"
  assume_role_policy = jsonencode({{
    Version = "2012-10-17"
    Statement = [{{
      Effect    = "Allow"
      Principal = {{ Service = "ec2.amazonaws.com" }}
      Action    = "sts:AssumeRole"
    }}]
  }})
}}

resource "aws_iam_role_policy" "ec2_readonly_observability" {{
  name = "ec2-cloudwatch-readonly"
  role = aws_iam_role.ec2_role.id
  policy = jsonencode({{
    Version = "2012-10-17"
    Statement = [{{
      Effect = "Allow"
      Action = [
        "ec2:DescribeInstances",
        "ec2:DescribeSecurityGroups",
        "ec2:DescribeVolumes",
        "cloudwatch:DescribeAlarms",
        "cloudwatch:GetMetricStatistics"
      ]
      Resource = "*"
    }}]
  }})
}}

resource "aws_iam_instance_profile" "ec2_profile" {{
  name = "${{var.project_name}}-${{var.environment}}-profile"
  role = aws_iam_role.ec2_role.name
}}
{flow_role_block}{waf_block}'''

    variables_tf = f'''variable "project_name" {{
  description = "Workload identifier"
  type        = string
  default     = "{project}"
}}

variable "environment" {{
  description = "Deployment environment (Dev, Staging, Prod)"
  type        = string
  default     = "{env_lower}"
}}

variable "aws_region" {{
  description = "Target AWS Region"
  type        = string
  default     = "{req.aws_region}"
}}

variable "vpc_cidr" {{
  description = "Primary VPC CIDR block"
  type        = string
  default     = "{req.vpc_cidr}"
}}

variable "availability_zones" {{
  description = "Availability Zones ({req.vpc_layout})"
  type        = list(string)
  default     = [{", ".join(az_list)}]
}}

variable "instance_type" {{
  description = "EC2 instance class"
  type        = string
  default     = "{req.instance_type}"
}}

variable "strict_ssh_cidr" {{
  description = "Admin IP CIDR permitted for SSH access"
  type        = string
  default     = "{req.strict_ssh_cidr}"
}}

variable "enable_kms_encryption" {{
  description = "Encrypt EBS volumes and backups with customer-managed KMS key"
  type        = bool
  default     = {str(req.enable_kms_encryption).lower()}
}}

variable "backup_retention_days" {{
  description = "Snapshot retention in days"
  type        = number
  default     = {req.backup_retention_days}
}}
'''

    highlights = [
        f"VPC layout: {req.vpc_layout} ({az_count} AZ{'s' if az_count != 1 else ''} in {req.aws_region})",
        f"SSH restricted to {req.strict_ssh_cidr} (zero 0.0.0.0/0 exposure)",
        "IMDSv2 enforced" if req.enable_imdsv2 else "IMDSv1/v2 allowed (hardening recommended)",
        "KMS-encrypted GP3 EBS volumes" if req.enable_kms_encryption else "KMS encryption disabled",
        f"Backup policy: {req.backup_policy} ({req.backup_retention_days}-day retention)"
        if req.backup_policy != "None"
        else "No automated backup policy selected",
    ]
    if req.enable_waf:
        highlights.append("AWS WAFv2 with OWASP CommonRuleSet enabled")
    if req.enable_flow_logs:
        highlights.append("VPC Flow Logs to CloudWatch enabled")

    return IaCBlueprintResponse(
        files={
            "main.tf": main_tf.strip() + "\n",
            "security.tf": security_tf.strip() + "\n",
            "variables.tf": variables_tf.strip() + "\n",
        },
        estimated_monthly_usd=round(base_cost, 2),
        security_highlights=highlights,
        architecture_summary=(
            f"{req.environment} environment in {req.aws_region} with {az_count}x {req.instance_type} "
            f"({req.vpc_layout}), least-privilege IAM, and modular network hardening."
        ),
    )


def build_terraform_zip(req: IaCBlueprintRequest) -> bytes:
    blueprint = generate_terraform_blueprint(req)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for filename, content in blueprint.files.items():
            zf.writestr(filename, content)
        zf.writestr(
            "README.md",
            f"# {req.project_name} ({req.environment})\n\n"
            f"Genererad av CloudOps Portal Self-Service IaC Blueprint Generator.\n\n"
            f"## Snabbstart\n```bash\nterraform init\nterraform plan\nterraform apply\n```\n",
        )
    return buf.getvalue()
