# CloudOps Portal — Enterprise Infrastructure & Platform Control Plane

[![CI/CD & DevSecOps](https://github.com/Chrisztopher-dot/cloudops-portal/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/Chrisztopher-dot/cloudops-portal/actions/workflows/ci-cd.yml)
[![Release](https://img.shields.io/github/v/release/Chrisztopher-dot/cloudops-portal?label=Release)](https://github.com/Chrisztopher-dot/cloudops-portal/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Python 3.14](https://img.shields.io/badge/Python-3.14-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Async-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React 19](https://img.shields.io/badge/React-19%20%2B%20TypeScript-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis 7](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)](https://redis.io/)
[![Terraform](https://img.shields.io/badge/Terraform-Modular%20IaC-7B42BC?logo=terraform&logoColor=white)](https://www.terraform.io/)
[![AWS EC2](https://img.shields.io/badge/AWS-EC2%20%7C%20VPC%20%7C%20IAM%20%7C%20SSM-FF9900?logo=amazonaws&logoColor=white)](https://aws.amazon.com/)
[![Docker](https://img.shields.io/badge/Docker-Multi--Stage%20%2B%20GHCR-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![Kubernetes Helm](https://img.shields.io/badge/Kubernetes-Helm%20Chart-326CE5?logo=kubernetes&logoColor=white)](./helm/cloudops-portal)

A production-oriented, containerized **Internal Developer Platform (IDP) & Cloud Operations Control Plane** designed to demonstrate end-to-end engineering across **IT infrastructure, networking, AWS, Terraform (IaC), Kubernetes (Helm), observability, FinOps, and DevSecOps**.

Built with an **Obsidian Aurora Glass** dark-mode UI (responsive across desktop, tablet, and mobile PWA), real-time WebSocket telemetry, RBAC/JWT security, a companion Python CLI (`cloudops`), and a fully automated DevSecOps CI/CD pipeline with keyless AWS OIDC + SSM deployment.

> **Quick Review for Hiring Managers**
> - **Visual Walkthrough**: Watch the interactive demo below ([`docs/demo.gif`](./docs/demo.gif)) or browse the [Screenshots](#screenshots).
> - **Zero-Credential Local Run**: Runs out-of-the-box with `docker compose up --build` — **no AWS keys required** (`MOCK_AWS=true` and `AUTO_SEED=true` enabled by default).
> - **Key Engineering Highlights to Inspect**:
>   - [`.github/workflows/ci-cd.yml`](./.github/workflows/ci-cd.yml) — End-to-end DevSecOps pipeline (Ruff, Pytest, Vitest, Terraform validate, Helm lint/kubeconform, Checkov, Trivy, GHCR builds, keyless AWS OIDC + SSM deploy).
>   - [`terraform/`](./terraform/) — Modular AWS IaC (VPC, Security Groups, Least-Privilege IAM, EC2 + Elastic IP, CloudWatch, GitHub OIDC) + remote state pattern ([`backend.tf.example`](./terraform/backend.tf.example)).
>   - [`helm/cloudops-portal/`](./helm/cloudops-portal/) — Production-hardened Kubernetes Helm chart (non-root `securityContext`, HPA, TLS Ingress, `NetworkPolicy`), validated in CI with `helm lint`, `helm template`, and `kubeconform`.
>   - [`docs/adr/`](./docs/adr/) — 5 Architecture Decision Records documenting key security, cost, state management, and reliability trade-offs.

![CloudOps Portal Interactive Walkthrough](./docs/demo.gif)

---

## Core Modules & Capabilities

1. **Live Observability, SLO & Chaos Engineering**
   - Real-time endpoint health, HTTP status codes, and latency time-series via **Recharts** + live **WebSocket (`/ws/telemetry`)** streaming.
   - **Live SLO & Error Budget (`GET /api/observability/slo`)**: tracks 30-day `99.9%` availability (`43.2m` budget) and burn rate reacting in real time to Chaos Engineering.
   - Real host telemetry (CPU, RAM, disk) via `psutil`, plus live **AWS EC2 / CloudWatch** inventory via `boto3` (with automatic `MOCK_AWS=true` fallback for zero-credential local demos).
   - **Chaos Engineering simulator**: inject latency spikes or downtime, observe Prometheus metrics, SLO burn rate & event logs react, and trigger outbound **Alerting Webhooks** (Slack / Discord / Microsoft Teams).

2. **VPC Topology & Terraform Drift Detection**
   - Interactive animated SVG network topology diagram (Internet Gateway → Public/Private Subnets → EC2 instances) with live health pulses.
   - **Terraform Drift Detection** comparing live AWS state against expected IaC state, highlighting out-of-band console changes with remediation hints.

3. **FinOps & Cloud Cost Explorer**
   - Monthly AWS spend breakdown by service and environment (`Prod`, `Staging`, `Dev`), idle resource detection, right-sizing savings recommendations, and **CSV / JSON / Printable PDF** export.

4. **Self-Service IaC & Blueprint Generator**
   - Interactive infrastructure builder for environment, instance type, VPC layout (`Single-AZ` / `Multi-AZ`), snapshot backup policy, and network hardening.
   - Real-time syntax-highlighted **Terraform (HCL)** generation split across `main.tf`, `security.tf`, and `variables.tf` with one-click copy or `.zip` bundle download.

5. **Incident & Change Management (ITSM + SLA + Runbook Automation)**
   - Full CRUD incident workflow backed by **PostgreSQL** (`P1–P4` priority, status transitions, automatic SLA deadline countdowns) plus **Markdown Post-Mortems & Runbooks**.
   - **One-Click Self-Service Runbook Actions**: execute automated SRE actions (`Rolling Restart`, `Scale Replicas (+2 Pods) & Fix`, `Flush Cache`, `Rotate Credentials`) directly from open incidents with live step output and Audit Trail correlation.

6. **Cloud Security & Compliance Auditor**
   - Automated AWS security posture checks (e.g., open SSH `0.0.0.0/0`, unencrypted EBS volumes, missing backup tags, IMDSv2 enforcement, HTTPS).
   - Animated radial **Security Readiness Score (0–100%)**, exportable **Markdown / JSON / Printable PDF** compliance reports, **Dry-Run / One-Click Auto-Remediation**, and ready-to-use AWS CLI + Terraform (HCL) remediation snippets.

7. **System Logs & Audit Trail**
   - Searchable, filterable audit log capturing every mutation, security scan, IaC generation, runbook execution, and RBAC event with **`X-Request-ID` and W3C Distributed Tracing (`X-Trace-ID` / `traceparent`)** correlation.

8. **Platform Engineering Extras**
   - **RBAC & JWT Authentication**: `admin`, `sre`, and `viewer` roles with a strict production auth gate (`ENVIRONMENT=production` enforces JWT on all `/api/*` endpoints and disables demo role switching).
   - **30-Second Guided Demo Tour**, **Command Palette (`⌘K` / `Ctrl+K`)**, and **5-Language Flag Switcher** (`🇬🇧 EN` default, `🇸🇪 SV`, `🇩🇪 DE`, `🇪🇸 ES`, `🇫🇷 FR`).
   - **Companion CLI (`cli/cloudops.py`)**: inspect health, EC2 inventory, FinOps, incidents/SLA, security scores, and Terraform drift directly from the terminal (supports `CLOUDOPS_API_URL` and `CLOUDOPS_TOKEN` Bearer auth against production HTTPS).

---

## Screenshots

### Live Observability & Chaos Control Plane
![Live Observability Dashboard](./docs/dashboard.png)

### VPC Network Topology & Terraform Drift Detection
![VPC Topology & Drift](./docs/topology-drift.png)

### Self-Service Terraform (IaC) Blueprint Generator
![Self-Service IaC Generator](./docs/iac-generator.png)

### Cloud Security & Compliance Auditor
![Cloud Security Auditor](./docs/security-auditor.png)

---

## Architecture

### Runtime Architecture

```mermaid
flowchart LR
    User["User / Browser / CLI"] -->|HTTPS 443 / HTTP 80| Nginx["Nginx Reverse Proxy\n(HSTS, CSP, Rate Limit, Gzip)"]
    Nginx -->|Static SPA| Frontend["React + TypeScript + Vite\n(Obsidian Aurora UI)"]
    Nginx -->|/api & /ws/telemetry| Backend["FastAPI Async Backend\n(JWT/RBAC, WebSocket, /metrics)"]
    Backend -->|SQLAlchemy Async + Alembic| Postgres[("PostgreSQL 16")]
    Backend -->|Cache & Rate Limit| Redis[("Redis 7")]
    Backend -->|boto3 IAM Role / MOCK_AWS| AWS["AWS APIs\n(EC2, CloudWatch, Cost Explorer)"]
    Prometheus["Prometheus"] -->|Scrape /metrics| Backend
    Grafana["Grafana"] -->|PromQL| Prometheus
    Backend -.->|Alert Webhooks| Hooks["Slack / Discord / Teams"]
```

### DevSecOps CI/CD & Keyless Deployment Flow

```mermaid
flowchart LR
    Dev["Git Push / PR"] --> GHA["GitHub Actions\n(Ruff, Pytest, Vitest, Terraform,\nHelm/kubeconform, Checkov, Trivy)"]
    GHA -->|Build & CVE Scan| GHCR["GitHub Container Registry\n(ghcr.io)"]
    GHA -->|Assume Role via JWT| OIDC["AWS IAM OIDC\n(Zero Static Keys)"]
    OIDC -->|SendCommand| SSM["AWS Systems Manager\n(SSM)"]
    SSM -->|docker compose pull & up| EC2["AWS EC2 Production Host\n(docker-compose.prod.yml)"]
    GHCR -->|Pull Prebuilt Images| EC2
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 7, Vite 8, Tailwind CSS 4, Recharts 3, Lucide Icons, Vitest 5, React Testing Library, PWA Manifest |
| **Backend** | Python 3.14, FastAPI, SQLAlchemy 2 (async), Alembic, Pydantic v2, `boto3`, `psutil`, `prometheus-fastapi-instrumentator`, Ruff, Pytest |
| **Data & Caching** | PostgreSQL 16 (production / Docker), SQLite + `aiosqlite` (lightweight local mode), Redis 7 |
| **Edge & Observability** | Nginx (reverse proxy, non-root `nginx-unprivileged` frontend on `:8080`, HSTS, CSP, X-Frame-Options, gzip, rate limiting), Prometheus 3.17, Grafana 13.4 |
| **Infrastructure & CI/CD** | Modular Terraform (1.17 in CI, AWS Provider v6; VPC, Security Groups, IAM Instance Profile, EC2, CloudWatch, GitHub OIDC), Docker multi-stage builds, GHCR, GitHub Actions (Node 24-ready), Helm / `kubeconform`, Trivy, Checkov, AWS SSM |

---

## Repository Structure

```text
.
├── .github/
│   ├── workflows/ci-cd.yml       # Lint, Pytest, Postgres CI, Vitest, Terraform, Helm, Checkov, Trivy, GHCR & OIDC/SSM deploy
│   ├── PULL_REQUEST_TEMPLATE.md  # Security, IaC, Helm & test verification checklist for PRs
│   └── dependabot.yml            # Weekly automated CVE updates (pip, npm, Docker, Terraform, Actions)
├── backend/                      # FastAPI async API, SQLAlchemy models, Alembic migrations, Pytest suite
├── frontend/                     # React + TypeScript + Tailwind SPA, i18n (5 languages), Vitest suite
├── cli/cloudops.py               # Companion Python CLI (supports CLOUDOPS_TOKEN Bearer auth for prod HTTPS)
├── helm/cloudops-portal/         # Production Kubernetes Helm Chart (Deployments, HPA, TLS Ingress, NetworkPolicy)
├── nginx/
│   ├── nginx.conf                # Production reverse proxy with security headers, rate limiting & tls.d include
│   └── tls.d/                    # Deploy-safe runtime TLS 1.3 + HSTS server blocks (gitignored)
├── monitoring/                   # Prometheus scrape config & Grafana provisioning/dashboards
├── terraform/                    # Modular AWS IaC (VPC, SG, IAM, EC2 + Elastic IP, CloudWatch, GitHub OIDC)
├── scripts/
│   ├── setup-https.sh            # Automated Let's Encrypt TLS 1.3 + HSTS + CORS_ORIGINS setup for EC2
│   └── renew-https.sh            # Zero-cost Let's Encrypt renewal & Nginx reload script
├── docs/                         # Portfolio walkthrough GIF, screenshots & ADRs (docs/adr/)
├── docker-compose.yml            # Local fullstack development stack
├── docker-compose.prod.yml       # Production stack pulling prebuilt GHCR images
├── .pre-commit-config.yaml       # Local Ruff, Gitleaks & Terraform fmt/validate hooks
├── SECURITY.md                   # Security architecture & vulnerability disclosure policy
├── README.md                     # Project overview, architecture diagrams & setup guide
├── Makefile                      # Developer shortcuts (make up, make test, make logs, etc.)
└── LICENSE                       # MIT License
```

---

## Quick Start (Local Development)

### Option 1: Docker Compose (Recommended — Full Stack with PostgreSQL, Redis, Prometheus & Grafana)

```bash
git clone https://github.com/Chrisztopher-dot/cloudops-portal.git
cd cloudops-portal
cp .env.example .env

# Start frontend, backend, PostgreSQL, Redis, Prometheus, and Grafana
docker compose up --build
```

| Service | URL |
| :--- | :--- |
| **CloudOps Portal UI** | `http://localhost:5173` |
| **FastAPI Swagger / OpenAPI** | `http://localhost:8000/docs` |
| **Prometheus Metrics** | `http://localhost:8000/metrics` |
| **Prometheus UI** | `http://localhost:9090` |
| **Grafana Dashboard** | `http://localhost:3001` |

> **Zero-Credential Local Mode**: By default `.env.example` sets `MOCK_AWS=true` and `AUTO_SEED=true`, so the portal starts immediately with realistic EC2, CloudWatch, FinOps, Incident, and Security Audit data without requiring AWS credentials.

### Option 2: Native Local Dev (SQLite — No Docker Required)

```bash
# Backend
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
DATABASE_URL=sqlite+aiosqlite:///./local_demo.db MOCK_AWS=true AUTO_SEED=true \
  uvicorn app.main:app --reload --port 8000

# Frontend (in a second terminal)
cd frontend
npm install
npm run dev
```

---

## Deploying to AWS EC2 with Terraform

The `/terraform` directory provisions an isolated, hardened AWS environment (`vpc`, `security`, `iam`, `compute`, `monitoring`, and `github_oidc` modules):

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars: set allowed_ssh_cidr = "<YOUR_IP>/32" and key_name / github_repo

terraform init
terraform plan
terraform apply
```

### Production Security & Operational Hardening
- **Least-Privilege IAM**: EC2 runs with an IAM Instance Profile scoped to read-only EC2/CloudWatch/Cost Explorer + AWS SSM (`AmazonSSMManagedInstanceCore`) — zero long-lived AWS access keys on the host.
- **Strict Network Ingress**: Security Groups restrict SSH (`22`) and management traffic to an explicit `/32` CIDR block; PostgreSQL (`5432`) and Redis (`6379`) are bound strictly to internal Docker networks and never exposed publicly.
- **Prebuilt GHCR Images & 2 GB Swap**: `docker-compose.prod.yml` pulls prebuilt container images directly from GitHub Container Registry (`ghcr.io`) instead of compiling on the instance, while `user_data.sh.tpl` configures a 2 GB swapfile so even a Free-Tier `t3.micro` (1 GB RAM) runs smoothly.
- **Production Auth Gate & Fail-Fast Secrets**: Setting `ENVIRONMENT=production` requires valid `HS256`-pinned JWT authentication on all `/api/*` endpoints and the live `/ws/telemetry` WebSocket stream, disables `/docs`, `/redoc`, `/openapi.json`, and demo role-switching (`403 Forbidden`), skips seeding demo `sre`/`viewer` passwords, hashes passwords with OWASP-recommended **PBKDF2-SHA256 (600k iterations)**, and refuses startup if `JWT_SECRET`, `ADMIN_PASSWORD`, or `CORS_ORIGINS` use weak/default values. `docker-compose.prod.yml` enforces fail-closed `${VAR:?...}` secrets and `no-new-privileges:true`.
- **RBAC, SSRF, Webhook Masking & Non-Root Containers**: Incident and post-mortem mutations enforce `admin`/`sre` RBAC (`admin`-only deletes); outbound alert webhooks enforce HTTPS + public-IP resolution (blocking loopback, RFC1918, and `169.254.169.254` IMDS) and mask URLs in API responses (`...****`); FastAPI mirrors Nginx security headers; both backend (`appuser`) and frontend (`nginx-unprivileged` on `:8080`) run non-root.
- **Strict IaC & Repository Governance**: Terraform locks down the VPC default Security Group (`aws_default_security_group`, `CKV2_AWS_12`), enforces `ebs_optimized = true`, guards EC2 against accidental AMI-drift replacement (`lifecycle { ignore_changes = [ami] }`), and passes a strict blocking **Checkov (`soft_fail: false`)** CI gate; `main` branch protection requires all 6 CI validation checks (blocking force-pushes and deletions), alongside GitHub Secret Scanning, Push Protection, Vulnerability Alerts, and Dependabot Security Updates.
- **Static Elastic IP (`aws_eip`) & Deploy-Safe HTTPS / TLS 1.3**: Terraform attaches a persistent Elastic IP so DNS never breaks across restarts. Run `./scripts/setup-https.sh <your-domain> [your-email]` on EC2 to provision Let's Encrypt certificates via Certbot, generate a gitignored `nginx/tls.d/https.conf` (so automated SSM `git pull` deployments never conflict), enforce `HTTP → HTTPS 301` redirects, enable **HSTS (`max-age=63072000; includeSubDomains; preload`)** + `wss:` CSP, and sync `CORS_ORIGINS`. Renew cleanly anytime with `./scripts/renew-https.sh`.
- **Secret Hygiene**: `.env`, `terraform.tfvars`, `*.tfstate`, `*.pem`, `*.key`, and local SQLite databases are excluded via `.gitignore`.
- **Team Remote State & Locking**: For shared/production state, copy [`terraform/backend.tf.example`](./terraform/backend.tf.example) to `terraform/backend.tf` (encrypted, versioned S3 + DynamoDB locking, or Terraform 1.10+ native S3 `use_lockfile = true`). Rationale is documented in [ADR-005](./docs/adr/005-terraform-remote-state-and-locking.md).

### Deploying to Kubernetes (Helm Chart)

CloudOps Portal also ships with a hardened Helm chart (`helm/cloudops-portal/`) including non-root `securityContext`, liveness/readiness probes, `HorizontalPodAutoscaler`, TLS Ingress with WebSocket support, and `NetworkPolicy` — automatically linted and schema-validated against Kubernetes APIs in CI (`helm lint --strict`, `helm template`, and `kubeconform`):

```bash
helm upgrade --install cloudops ./helm/cloudops-portal \
  --namespace cloudops --create-namespace \
  --set ingress.host=cloudops.yourdomain.com
```

---

## Architecture Decision Records (ADRs)

Key engineering trade-offs are documented in [`docs/adr/`](./docs/adr/):
- [ADR-001: Keyless GitHub Actions Deployment via AWS OIDC & SSM](./docs/adr/001-keyless-oidc-ssm-over-ssh.md)
- [ADR-002: Prebuilt GHCR Container Images & 2 GB Swap on Free-Tier EC2](./docs/adr/002-ghcr-prebuilt-images-and-swap.md)
- [ADR-003: Strict Production Auth Gate & RBAC](./docs/adr/003-production-auth-gate-and-rbac.md)
- [ADR-004: Observability Stack — Prometheus, Correlation IDs & WebSockets](./docs/adr/004-observability-prometheus-websocket.md)
- [ADR-005: Terraform Remote State & State Locking Strategy](./docs/adr/005-terraform-remote-state-and-locking.md)

---

## Testing & DevSecOps CI/CD Pipeline

Run all linters and tests locally:

```bash
# Backend linting & API/security test suite
cd backend && ruff check app tests && pytest -v

# Frontend unit tests & TypeScript production build
cd frontend && npm test && npm run build

# Terraform formatting & validation
cd terraform && terraform fmt -check -recursive && terraform validate

# Helm chart lint & Kubernetes schema validation
helm lint helm/cloudops-portal --strict
helm template cloudops-portal helm/cloudops-portal | kubeconform -strict -summary -kubernetes-version 1.35.0
```

Every push and pull request triggers [`.github/workflows/ci-cd.yml`](./.github/workflows/ci-cd.yml):
1. **Backend Quality**: `ruff` lint + `pytest` (`16` async API, SLO, Runbook & RBAC security tests using pinned `backend/requirements.lock`).
2. **PostgreSQL 16 & Alembic Integration**: runs `alembic upgrade head` and full `pytest` suite against a real `postgres:16-alpine` service container.
3. **Frontend Quality**: `vitest` (`8` component, RBAC & i18n unit tests) + code-split `vite build` type-checked production bundle (Node 26 LTS).
4. **IaC & Supply-Chain Security**: `terraform validate` (with automated PR validation summary comments), strict blocking **Checkov** IaC policy scan (`soft_fail: false`), and **Trivy** filesystem vulnerability scan.
5. **Kubernetes / Helm Validation**: `helm lint --strict`, `helm template` rendering checks (default values + optional toggles disabled), and **`kubeconform -strict`** schema validation against Kubernetes 1.35 APIs.
6. **Container Build & CVE Scan**: Multi-stage Docker builds for backend & frontend, **Trivy** image CVE scanning, and publish to **GHCR**.
7. **Keyless Deployment**: Assumes an AWS IAM role via **GitHub OIDC** (no static AWS keys in GitHub Secrets) and triggers remote pull + restart on EC2 via **AWS Systems Manager (SSM)**.

---

## Troubleshooting & Lessons Learned

- **Free-Tier `t3.micro` OOM during remote builds**: Building Vite + TypeScript directly on a 1 GB RAM EC2 instance exhausted memory. Solved by moving all container builds into GitHub Actions (publishing to GHCR), switching `docker-compose.prod.yml` to pull prebuilt images, and provisioning a 2 GB swapfile in Terraform `user_data`.
- **Reproducible Python builds across local & Docker Python 3.14**: Separated flexible local development ranges (`backend/requirements.txt`) from strictly pinned production/CI dependencies (`backend/requirements.lock`) to keep local `.venv`, Docker, and CI aligned.
- **Node 20 `undici` / Vitest compatibility in CI**: Upgraded the CI frontend runner to Node 26 LTS to eliminate `undici` stream decompression errors in Vitest while keeping local dev, Docker, and CI aligned.
- **GitHub OIDC ID-annotated `sub` claims & SSM `$HOME` environment**: AWS CloudTrail revealed that GitHub Actions emits ID-annotated OIDC subjects (`repo:<owner>@<id>/<repo>@<id>:ref:refs/heads/main`), and AWS SSM `AWS-RunShellScript` executes with an unset `$HOME`. Updated Terraform's `github_oidc` trust policy to match both standard and ID-annotated `refs/heads/main` subjects and exported `HOME=/root` in the SSM deploy step.
- **Preventing Terraform lock files from leaking into Git**: Added `*.tfstate.lock.info` alongside `*.tfstate*` and `terraform.tfvars` in `.gitignore` after an interrupted local plan left a temporary lock file behind.

---

## Roadmap ("What I'd Do Next")

- **OpenTelemetry Exporter (Grafana Tempo / Jaeger)**: Export the existing W3C `traceparent` correlation headers as full distributed traces via OTLP so API latency, DB queries, and runbook executions share a single trace waterfall.
- **Managed Terraform Remote State & CI Plan/Apply**: Bootstrap the [`terraform/backend.tf.example`](./terraform/backend.tf.example) S3 + DynamoDB backend (or native S3 `use_lockfile = true`) with dedicated read-only plan and protected apply OIDC roles.
- **End-to-End Browser Tests with Playwright**: Add automated E2E tests in CI covering RBAC login, Chaos → SLO burn-rate updates, Runbook execution, and PDF/JSON exports.
- **Multi-Environment GitOps Delivery (Argo CD)**: Promote the CI-validated Helm chart across `dev`, `staging`, and `prod` Kubernetes namespaces with automated drift sync and rollback policies.

---

## License

This project is licensed under the [MIT License](./LICENSE).
