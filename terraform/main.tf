module "vpc" {
  source             = "./modules/vpc"
  project_name       = var.project_name
  environment        = var.environment
  vpc_cidr           = var.vpc_cidr
  availability_zones = var.availability_zones
}

module "security" {
  source            = "./modules/security"
  project_name      = var.project_name
  environment       = var.environment
  vpc_id            = module.vpc.vpc_id
  vpc_cidr          = var.vpc_cidr
  admin_ssh_cidr    = var.admin_ssh_cidr
  allowed_web_cidrs = var.allowed_web_cidrs
}

module "iam" {
  source       = "./modules/iam"
  project_name = var.project_name
  environment  = var.environment
}

module "compute" {
  source               = "./modules/compute"
  project_name         = var.project_name
  environment          = var.environment
  instance_type        = var.instance_type
  subnet_id            = module.vpc.public_subnet_ids[0]
  security_group_id    = module.security.edge_security_group_id
  iam_instance_profile = module.iam.instance_profile_name
  key_name             = var.key_name
  repo_url             = var.repo_url
}

module "monitoring" {
  source             = "./modules/monitoring"
  project_name       = var.project_name
  environment        = var.environment
  instance_id        = module.compute.instance_id
  monthly_budget_usd = var.monthly_budget_usd
  alert_email        = var.alert_email
}

module "github_oidc" {
  source           = "./modules/github_oidc"
  project_name     = var.project_name
  environment      = var.environment
  aws_region       = var.aws_region
  github_repo      = var.github_repo
  ec2_instance_arn = module.compute.instance_arn
}
