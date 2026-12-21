variable "project_name" {
  type = string
}

variable "environment" {
  type = string
}

variable "vpc_id" {
  type = string
}

variable "vpc_cidr" {
  type = string
}

variable "admin_ssh_cidr" {
  type = string
}

variable "allowed_web_cidrs" {
  type    = list(string)
  default = ["0.0.0.0/0"]
}
