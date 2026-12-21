variable "project_name" {
  description = "Project prefix for AWS resource naming"
  type        = string
  default     = "cloudops-portal"
}

variable "environment" {
  description = "Environment name (dev, staging, prod)"
  type        = string
  default     = "prod"
}

variable "aws_region" {
  description = "AWS Region"
  type        = string
  default     = "eu-north-1"
}

variable "vpc_cidr" {
  description = "VPC CIDR block"
  type        = string
  default     = "10.30.0.0/16"
}

variable "availability_zones" {
  description = "Availability zones for public & private subnets"
  type        = list(string)
  default     = ["eu-north-1a", "eu-north-1b"]
}

variable "admin_ssh_cidr" {
  description = "Strict admin IP CIDR allowed for SSH (never 0.0.0.0/0)"
  type        = string
  default     = "203.0.113.10/32"
}

variable "allowed_web_cidrs" {
  description = "CIDR blocks allowed to reach HTTP/HTTPS (lock to your IP until TLS domain is configured)"
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "instance_type" {
  description = "EC2 instance type for CloudOps Portal host"
  type        = string
  default     = "t3.medium"
}

variable "key_name" {
  description = "Optional EC2 SSH key pair name (leave null to use SSM Session Manager only)"
  type        = string
  default     = null
}

variable "repo_url" {
  description = "Git repository URL cloned by EC2 user_data on first boot"
  type        = string
  default     = "https://github.com/Chrisztopher-dot/cloudops-portal.git"
}

variable "github_repo" {
  description = "GitHub repository (owner/name) trusted for keyless OIDC deploys"
  type        = string
  default     = "Chrisztopher-dot/cloudops-portal"
}

variable "monthly_budget_usd" {
  description = "Monthly AWS Budgets cost threshold in USD"
  type        = number
  default     = 50
}

variable "alert_email" {
  description = "Email address for AWS Budgets cost alerts"
  type        = string
  default     = "sre@cloudops.example.com"
}
