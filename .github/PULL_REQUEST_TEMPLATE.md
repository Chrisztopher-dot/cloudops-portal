## Summary
<!-- Briefly describe what this pull request changes and why. -->

## Type of Change
- [ ] Feature / Enhancement
- [ ] Bug Fix
- [ ] Security / Hardening
- [ ] Infrastructure / IaC (Terraform, Helm, Docker, CI/CD)
- [ ] Documentation / ADR

## Verification Checklist
- [ ] Backend linting & tests pass (`cd backend && ruff check app tests && pytest -v`)
- [ ] Frontend unit tests & build pass (`cd frontend && npm test && npm run build`)
- [ ] Terraform formatted & validated if IaC changed (`terraform fmt -check -recursive && terraform validate`)
- [ ] Helm chart validated if Kubernetes templates changed (`helm lint helm/cloudops-portal --strict`)
- [ ] Zero secrets, personal IPs, `.env`, `.tfvars`, or `.tfstate` files included
