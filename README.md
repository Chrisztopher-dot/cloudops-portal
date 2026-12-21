# CloudOps Portal — Enterprise Infrastructure & Platform Control Plane

En produktionsnära, fullt containeriserad fullstack-plattform och kontrollpanel byggd för att demonstrera praktisk kompetens inom **IT-infrastruktur, nätverk, AWS, Infrastructure as Code (Terraform), Observability, FinOps och DevSecOps**.

![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?style=flat-square&logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?style=flat-square&logo=redis&logoColor=white)
![Terraform](https://img.shields.io/badge/Terraform-Modular-7B42BC?style=flat-square&logo=terraform&logoColor=white)
![AWS EC2](https://img.shields.io/badge/AWS-EC2%20%7C%20CloudWatch%20%7C%20IAM-FF9900?style=flat-square&logo=amazonaws&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)
![Nginx](https://img.shields.io/badge/Nginx-Reverse%20Proxy-009639?style=flat-square&logo=nginx&logoColor=white)
![Prometheus](https://img.shields.io/badge/Prometheus-Metrics-E6522C?style=flat-square&logo=prometheus&logoColor=white)
![Grafana](https://img.shields.io/badge/Grafana-Provisioned-F46800?style=flat-square&logo=grafana&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/CI%2FCD-GitHub%20Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white)

---

## Huvudfunktioner

- **Live Infrastructure & Network Observability**: Realtidsströmning av systemtelemetri via **WebSockets** (`/ws/telemetry` + `psutil`), latensgrafer (Recharts), konfigurerbara HTTP-probes, live AWS EC2-instanser & CloudWatch-larm (`boto3` med `MOCK_AWS`-fallback), **Chaos Engineering**-simulering (latensspik / HTTP 503) samt Slack/Teams/PagerDuty-webhooks.
- **VPC Topology & Terraform Drift Detection**: Interaktiv VPC-karta (Internet → IGW → Security Groups → Public/Private Subnets → EC2) med animerade trafiklinjer och realtidsjämförelse mellan önskat Terraform-läge och live AWS-resurser.
- **Cloud FinOps & Cost Optimization**: 14-dagars kostnadstrend per tjänst (EC2, RDS, Network, Storage), budgetprognos, **Idle Resource & Rightsizing Detector** och CSV-export.
- **Self-Service IaC & Blueprint Generator**: Interaktiv generator som skapar valideringsbar Terraform-kod (`main.tf`, `security.tf`, `variables.tf`) med HCL-syntaxmarkering, radnummer, kopiering och nedladdning som `.tf` eller `.zip`.
- **Incident & Change Management (ITSM + SLA)**: PostgreSQL-backed ärendehantering (`P1–P4`, `Öppen`/`Pågår`/`Väntar`/`Löst`) med automatisk SLA-nedräkning samt Markdown-bibliotek för **Post-mortems & Runbooks**.
- **Cloud Security & Compliance Auditor**: Automatiserade AWS-kontroller (SSH `0.0.0.0/0`, EBS-kryptering, Backup-taggar, HTTPS/HSTS, IMDSv2, CloudTrail), manuell checklista, animerad **Readiness Score (0–100%)**, **One-Click Auto-Remediation** (Dry-Run / Apply) och Markdown-rapportexport.
- **System Logs & Audit Trail + RBAC**: Sökbar revisionslogg med `X-Request-ID` Correlation IDs, CSV/JSON-export, **JWT/RBAC** (`Admin`, `SRE`, `Viewer`), Command Palette (`Cmd+K` / `Ctrl+K`) samt egen Python-CLI (`./cli/cloudops.py`).

---

## Arkitekturdiagram

```mermaid
flowchart TD
    User["Användare (Desktop / Tablet / Mobil)"] -->|HTTPS / WSS| Nginx["Nginx Reverse Proxy\n(HSTS, CSP, Gzip, Rate Limit, Certbot)"]

    Nginx -->|"/"| Frontend["React + TypeScript SPA\n(Vite, Tailwind, Recharts, PWA)"]
    Nginx -->|"/api/* & /ws/*"| Backend["FastAPI Backend\n(Async Python, JWT/RBAC, psutil)"]

    Backend --> Postgres[("PostgreSQL 16\n(Incidenter, Endpoints, Audit, Users)")]
    Backend --> Redis[("Redis 7\n(Caching & Rate Limiting)")]
    Backend -->|"boto3 (LIVE / MOCK)"| AWS["AWS Cloud\n(EC2, Security Groups, CloudWatch, Budgets)"]
    Backend -->|Webhooks| Alerts["Slack / Teams / PagerDuty"]

    Prometheus["Prometheus\n(/metrics scrape)"] -->|Scrape| Backend
    Grafana["Grafana\n(Auto-provisioned Dashboard)"] --> Prometheus
```

---

## Teknisk stack

| Lager | Teknologier & Verktyg |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite (code-split med `React.lazy`), Tailwind CSS, Recharts, Lucide Icons, PWA (`manifest.webmanifest`) |
| **Backend** | Python 3.12+, FastAPI, SQLAlchemy (Async), Alembic, Pydantic v2, JWT (HS256) + RBAC, `boto3`, `psutil`, `prometheus-fastapi-instrumentator`, strukturerad JSON-loggning |
| **Databas & Cache** | PostgreSQL 16 (primär databas), Redis 7 (caching & sliding-window rate limiting med in-memory fallback), SQLite (`aiosqlite`) för isolerade tester |
| **Infrastruktur, Drift & CI/CD** | Docker & Docker Compose (dev + prod), Nginx, modulär Terraform (`/terraform/modules/{vpc,security,iam,compute,monitoring}`), Prometheus, Grafana, GitHub Actions (`.github/workflows/ci-cd.yml`), `cli/cloudops.py` |

---

## Kom igång lokalt

### Alternativ A: Docker Compose (Rekommenderat — full stack)

```bash
git clone https://github.com/Chrisztopher-dot/cloudops-portal.git
cd cloudops-portal
cp .env.example .env
make up
```

Tjänster och portar lokalt:
- **Frontend (Vite Dev)**: `http://localhost:5173`
- **Backend API & Swagger Docs**: `http://localhost:8000/docs`
- **Prometheus Metrics & UI**: `http://localhost:8000/metrics` och `http://localhost:9090`
- **Grafana Dashboard**: `http://localhost:3001` (`admin` / lösenord från `.env`)

### Alternativ B: Snabbstart utan Docker (SQLite + lokal venv)

```bash
# Backend
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
DATABASE_URL=sqlite+aiosqlite:///./local_demo.db MOCK_AWS=true AUTO_SEED=true \
  .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# Frontend (ny terminal)
cd frontend
npm install
npm run dev
```

### Använda `cloudops` CLI

```bash
./cli/cloudops.py status       # API-hälsa & live host-telemetri
./cli/cloudops.py ec2          # Lista EC2-instanser via API/AWS
./cli/cloudops.py audit        # Kör Security & Compliance audit
./cli/cloudops.py drift        # Kontrollera Terraform state drift
./cli/cloudops.py tf validate  # Validera /terraform-konfigurationen
./cli/cloudops.py tf plan      # Kör terraform plan
```

---

## Driftsättning på AWS EC2

Infrastrukturen ligger i `/terraform` uppdelad i 5 moduler (`vpc`, `security`, `iam`, `compute`, `monitoring`):

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars
# Ange din egen publika IP i admin_ssh_cidr (t.ex. "203.0.113.10/32") och alert_email
terraform init
terraform validate
terraform plan
terraform apply
```

*(För produktionsteam: kopiera `terraform/backend.tf.example` till `backend.tf` för Remote State i S3 med DynamoDB-låsning.)*

### Inbyggda säkerhetsprinciper
- **Strict Ingress Security Groups**: Endast port `80`/`443` publika; SSH (port `22`) låses alltid till `admin_ssh_cidr` — aldrig `0.0.0.0/0`.
- **Least-Privilege IAM & SSM**: EC2 Instance Profile har enbart read-only-behörighet för EC2/CloudWatch samt `AmazonSSMManagedInstanceCore` för nyckelfri administration via AWS Session Manager.
- **Compute & Data Hardening**: Krypterad GP3 EBS-rotvolym och tvingande **IMDSv2** (`http_tokens = "required"`).
- **Automatisk hemlighetsgenerering**: `user_data.sh.tpl` genererar unika, kryptografiskt starka `JWT_SECRET`, `POSTGRES_PASSWORD` och `GRAFANA_PASSWORD` med `openssl rand -hex` vid första uppstart (`.env` har `chmod 600`).
- **Git-hygien**: `.env`, `*.tfvars`, `*.tfstate*`, `*.pem`/`*.key` och lokala databasfiler ignoreras alltid i `.gitignore`.

---

## Tester & CI/CD

### Köra tester lokalt

```bash
# Backend lint & API-tester (pytest)
cd backend
.venv/bin/ruff check app tests
.venv/bin/pytest -v

# Frontend typkontroll & produktionsbygge
cd frontend
npm run build
```

### GitHub Actions Pipeline (`.github/workflows/ci-cd.yml`)
Vid varje `push` och `pull_request` mot `main` körs:
1. **Backend Lint & Pytest**: `ruff check` + `pytest -v` (verifierar hälsa, Correlation ID, JWT/RBAC 403, Chaos, Webhooks, FinOps, Topology/Drift, Auto-Remediation, IaC ZIP och ITSM/SLA).
2. **Frontend Build**: `tsc -b && vite build` med code-splitting.
3. **Terraform Validate**: `terraform init -backend=false` och `terraform validate`.
4. **Docker Build & Push (GHCR)** *(på `main`)*: Bygger och pushar `cloudops-backend` och `cloudops-frontend` till GitHub Container Registry.
5. **Keyless Deploy till EC2 (OIDC + SSM)** *(på `main`)*: Autentiserar utan statiska nycklar via **GitHub OIDC → AWS IAM Role** och kör `aws ssm send-command` på EC2-instansen — helt utan öppen SSH-port.

### Aktivera HTTPS (Let's Encrypt / Certbot)
När en egen domän pekar mot EC2-instansen aktiveras TLS 1.3 + HSTS med ett kommando:
```bash
sudo ./scripts/setup-https.sh portal.dindoman.se din@epost.se
```

---

## Skärmdumpar

![Live Observability & AWS Dashboard](./docs/dashboard.png)

![VPC Topology & Terraform Drift](./docs/topology-drift.png)

![Cloud Security & Compliance Auditor](./docs/security-auditor.png)

---

## Troubleshooting & Lessons Learned

- **IPv4/IPv6 & Reverse Proxy (`localhost` vs `127.0.0.1`)**: Vid lokal utveckling löste Vite-proxyn `localhost` mot IPv6 (`::1`) medan Uvicorn lyssnade på IPv4 (`127.0.0.1`), vilket gav HTTP 500. Åtgärdades genom att peka proxy-target explicit mot `http://127.0.0.1:8000` och lägga till WebSocket-proxning (`/ws`) i både Vite och Nginx.
- **Python 3.14 & native wheels**: Hårt låsta äldre versioner av `pydantic-core` försökte kompilera Rust/PyO3 lokalt på Python 3.14. Genom att använda kompatibla `>=`-intervall i `requirements.txt` installeras förbyggda wheels smidigt på både Python 3.12 (Docker/CI) och 3.14 (lokal macOS).
- **Bundle-storlek & laddningstid**: Recharts gjorde initiala JS-bundlen stor (~665 kB). Med `React.lazy()` per modul och Vite `manualChunks` reducerades startbundlen till ~36 kB (~10.8 kB gzip).
