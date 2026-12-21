# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `main` (latest) | Yes |

## Security Architecture Highlights

CloudOps Portal is designed with defense-in-depth across application, container, and AWS infrastructure layers:

- **Production Auth Gate**: When `ENVIRONMENT=production`, all `/api/*` endpoints (except `/api/health` and `/api/auth/login`) require a valid JWT bearer token and demo role-switching (`/api/auth/demo-switch`) is disabled (`403 Forbidden`).
- **Role-Based Access Control (RBAC)**: Strict separation between `admin`, `sre`, and `viewer` permissions.
- **Keyless CI/CD Deployment**: GitHub Actions assumes an AWS IAM Role via short-lived OIDC tokens and deploys through AWS Systems Manager (SSM) — no static AWS access keys in GitHub Secrets.
- **Automated DevSecOps Scanning**: Every commit is scanned with **Ruff**, **Checkov** (Terraform IaC policy checks), and **Trivy** (filesystem & Docker image CVE scanning).
- **Network Hardening**: Nginx enforces `HSTS`, `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and rate limiting; PostgreSQL and Redis are isolated on internal Docker networks.

## Reporting a Vulnerability

If you discover a security vulnerability, please **do not** open a public GitHub issue. Instead, report it privately via **GitHub Security Advisories** (`Security → Advisories → Report a vulnerability`) with:

1. A clear description of the issue and affected component.
2. Steps to reproduce or a minimal proof of concept.
3. Suggested remediation, if known.

We aim to acknowledge reports within **48 hours** and provide a fix or mitigation plan promptly.
