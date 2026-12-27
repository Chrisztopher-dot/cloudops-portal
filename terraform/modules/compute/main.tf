data "aws_ami" "al2023" {
  most_recent = true
  owners      = ["amazon"]

  filter {
    name   = "name"
    values = ["al2023-ami-*-x86_64"]
  }
}

resource "aws_instance" "cloudops" {
  #checkov:skip=CKV_AWS_88:Single-host control plane uses a static Elastic IP with strict SG, IMDSv2, and SSM instead of an ALB + NAT Gateway
  #checkov:skip=CKV_AWS_126:Detailed 1-minute monitoring omitted for Free-Tier t3.micro cost control; standard CloudWatch metrics remain active
  ami                         = data.aws_ami.al2023.id
  instance_type               = var.instance_type
  subnet_id                   = var.subnet_id
  vpc_security_group_ids      = [var.security_group_id]
  iam_instance_profile        = var.iam_instance_profile
  key_name                    = var.key_name
  associate_public_ip_address = true
  ebs_optimized               = true

  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }

  root_block_device {
    volume_type           = "gp3"
    volume_size           = 30
    encrypted             = true
    delete_on_termination = true
  }

  user_data = templatefile("${path.module}/user_data.sh.tpl", {
    repo_url    = var.repo_url
    environment = var.environment
  })

  lifecycle {
    ignore_changes = [ami]
  }

  tags = {
    Name = "${var.project_name}-${var.environment}-host"
    Role = "control-plane"
  }
}

resource "aws_eip" "cloudops" {
  instance = aws_instance.cloudops.id
  domain   = "vpc"

  tags = {
    Name = "${var.project_name}-${var.environment}-eip"
  }
}
