# ADR-001: Keyless GitHub Actions Deployment via AWS OIDC & SSM

- **Status**: Accepted
- **Date**: 2026-12-21
- **Deciders**: Platform Engineering

## Context
Automated deployments from GitHub Actions to AWS EC2 traditionally rely on long-lived IAM User access keys (`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`) or static SSH private keys stored in GitHub Secrets, combined with opening TCP port 22 on the target EC2 Security Group. Both patterns expand the blast radius if a credential leaks and require manual key rotation.

## Decision
We adopted **keyless deployment** using:
1. **GitHub Actions OIDC (`aws_iam_openid_connect_provider`)** federated with a least-privilege IAM Role (`cloudops-portal-prod-github-deploy`) restricted via `token.actions.githubusercontent.com:sub` to our repository (`repo:<owner>/<repo>:*`) and `aud = sts.amazonaws.com`.
2. **AWS Systems Manager (`ssm:SendCommand` / `AWS-RunShellScript`)** to trigger remote `git pull` + `docker compose pull && up -d` on the target EC2 instance by Instance ID — requiring **zero inbound SSH ports** from GitHub runners.
3. **EC2 IAM Instance Profile** with `AmazonSSMManagedInstanceCore` and read-only EC2/CloudWatch/Cost Explorer permissions.

## Consequences
- **Positive**: Zero static AWS credentials in GitHub Secrets; short-lived STS tokens automatically expire; deployments work even if the EC2 public IP changes; full audit trail in AWS CloudTrail and SSM Command History.
- **Trade-off**: Requires `amazon-ssm-agent` to be active and outbound HTTPS (`443`) to AWS SSM endpoints (handled automatically in `terraform/modules/compute/user_data.sh.tpl`).
