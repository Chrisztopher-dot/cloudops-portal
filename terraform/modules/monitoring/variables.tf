variable "project_name" {
  type = string
}

variable "environment" {
  type = string
}

variable "instance_id" {
  type = string
}

variable "monthly_budget_usd" {
  type    = number
  default = 50
}

variable "alert_email" {
  type    = string
  default = "sre@cloudops.example.com"
}
