output "vpc_id" {
  description = "Created VPC ID"
  value       = module.vpc.vpc_id
}

output "public_subnet_ids" {
  description = "Public subnet IDs"
  value       = module.vpc.public_subnet_ids
}

output "private_subnet_ids" {
  description = "Private subnet IDs"
  value       = module.vpc.private_subnet_ids
}

output "ec2_instance_id" {
  description = "CloudOps Portal EC2 Instance ID"
  value       = module.compute.instance_id
}

output "ec2_public_ip" {
  description = "Public IPv4 of CloudOps Portal EC2 host"
  value       = module.compute.public_ip
}

output "portal_url" {
  description = "HTTP URL to access CloudOps Portal"
  value       = "http://${module.compute.public_ip}"
}

output "github_deploy_role_arn" {
  description = "Keyless IAM Role ARN for GitHub Actions OIDC -> AWS SSM deploy"
  value       = module.github_oidc.deploy_role_arn
}
