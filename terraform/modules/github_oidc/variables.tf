variable "project_name" {
  type = string
}

variable "environment" {
  type = string
}

variable "aws_region" {
  type = string
}

variable "github_repo" {
  description = "GitHub repository in owner/repo format allowed to assume deploy role"
  type        = string
}

variable "ec2_instance_arn" {
  description = "Target EC2 instance ARN permitted for SSM RunShellScript"
  type        = string
}
