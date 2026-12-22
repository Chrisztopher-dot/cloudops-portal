resource "aws_security_group" "edge" {
  #checkov:skip=CKV_AWS_260:Port 80 open strictly for Let's Encrypt ACME HTTP-01 challenge and redirect to HTTPS; CIDR configurable via allowed_web_cidrs
  #checkov:skip=CKV_AWS_382:Outbound internet access required for GHCR image pulls, OS security patches, and AWS SSM endpoints
  #checkov:skip=CKV2_AWS_5:Attached to EC2 control-plane instance via module.compute (vpc_security_group_ids) across module boundary
  name        = "${var.project_name}-${var.environment}-edge-sg"
  description = "Strict ingress for CloudOps Portal reverse proxy"
  vpc_id      = var.vpc_id

  ingress {
    description = "HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = var.allowed_web_cidrs
  }

  ingress {
    description = "HTTP (ACME challenge & HTTPS redirect)"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = var.allowed_web_cidrs
  }

  ingress {
    description = "Restricted SSH administration (strict CIDR only)"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.admin_ssh_cidr]
  }

  egress {
    description = "Allow outbound traffic"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${var.project_name}-${var.environment}-edge-sg"
  }
}

resource "aws_security_group" "internal" {
  #checkov:skip=CKV_AWS_382:VPC egress allows AWS API and patch traffic via VPC routing; restrict with NAT/VPC endpoints in multi-tier prod
  #checkov:skip=CKV2_AWS_5:Reserved VPC-internal security group for optional multi-tier RDS/Redis/VPC endpoint attachments
  name        = "${var.project_name}-${var.environment}-internal-sg"
  description = "Internal VPC-only communication for DB/Redis/Metrics"
  vpc_id      = var.vpc_id

  ingress {
    description = "VPC internal traffic"
    from_port   = 0
    to_port     = 65535
    protocol    = "tcp"
    cidr_blocks = [var.vpc_cidr]
  }

  egress {
    description = "Allow outbound internal and VPC-routed traffic"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${var.project_name}-${var.environment}-internal-sg"
  }
}
