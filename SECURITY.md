# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `main` (latest) | Yes |

## Security Architecture Highlights

CloudOps Portal is designed with defense-in-depth across application, container, and AWS infrastructure layers:

- **Production Auth Gate**: When `ENVIRONMENT=production`, all `/api/*` endpoints (except `/api/health` and `/api/auth/login`) require a valid JWT bearer token, OpenAPI/Swagger routes (`/docs`, `/redoc`, `/openapi.json`) are disabled, and demo role-switching (`/api/auth/demo-switch`) is disabled (`403 Forbidden`).
- **Fail-Fast Secret Validation**: Production startup refuses to boot if `JWT_SECRET` (< 32 chars or dev/placeholder), `ADMIN_PASSWORD` (default/`cloudops` or < 12 chars), or wildcard `CORS_ORIGINS=*` are detected. `docker-compose.prod.yml` also uses fail-closed `${VAR:?...}` substitution so placeholder secrets can never silently run.
- **No Default Demo Credentials in Production**: `seed.py` skips seeding the `sre` and `viewer` demo accounts when `ENVIRONMENT=production`, password hashing uses **PBKDF2-SHA256 with 600,000 iterations** (with legacy 120k hash verification compatibility), and JWT verification strictly pins `alg=HS256` and `typ=JWT`.
- **SSRF Protection & URL Masking on Alert Webhooks**: Outbound webhook dispatch requires `https://`, disables redirects, and blocks loopback, RFC1918 private networks, and cloud metadata (`169.254.169.254`) endpoints; API responses mask webhook secrets (`...****`).
- **Role-Based Access Control (RBAC)**: Strict separation between `admin`, `sre`, and `viewer` permissions across observability, security remediation, webhooks, incidents, and post-mortems (`admin`-only deletes); inactive accounts are blocked on both login and protected routes.
- **Keyless CI/CD Deployment**: GitHub Actions assumes an AWS IAM Role via short-lived OIDC tokens and deploys through AWS Systems Manager (SSM) — no static AWS access keys in GitHub Secrets.
- **Automated DevSecOps Scanning**: Every commit is scanned with **Ruff**, strict blocking **Checkov** (`soft_fail: false` Terraform IaC policy checks with locked-down VPC default SG and `ebs_optimized = true`), **Helm / kubeconform** schema validation, and **Trivy** (filesystem & Docker image CVE scanning).
- **Network & Container Hardening**: Edge Nginx enforces `HSTS`, `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and rate limiting; the API emits matching defense-in-depth headers directly; both backend (`appuser`, UID 1000) and frontend (`nginxinc/nginx-unprivileged:1.31-alpine`, UID 101 on port `8080`) run non-root in Docker and Helm; `docker-compose.prod.yml` sets `no-new-privileges:true`; PostgreSQL and Redis are isolated on internal Docker networks.
- **Repository Protections**: GitHub branch protection on `main` enforces all 6 CI status checks and blocks force-pushes/deletions, paired with Secret Scanning, Push Protection, Vulnerability Alerts, and Dependabot Security Updates.

## Reporting a Vulnerability

If you discover a security vulnerability, please **do not** open a public GitHub issue. Instead, report it privately via **GitHub Security Advisories** (`Security → Advisories → Report a vulnerability`) with:

1. A clear description of the issue and affected component.
2. Steps to reproduce or a minimal proof of concept.
3. Suggested remediation, if known.

We aim to acknowledge reports within **48 hours** and provide a fix or mitigation plan promptly.
