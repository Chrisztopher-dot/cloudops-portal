resource "aws_security_group" "edge" {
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
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${var.project_name}-${var.environment}-internal-sg"
  }
}
