# ADR-002: Prebuilt GHCR Container Images & 2 GB Swap on Free-Tier EC2

- **Status**: Accepted
- **Date**: 2026-12-21
- **Deciders**: Platform Engineering

## Context
Initial production deployments built the React/Vite frontend and Python backend directly on a Free-Tier `t3.micro` EC2 host (1 GB RAM). Running TypeScript compilation and Vite bundling alongside PostgreSQL, Redis, Prometheus, and Grafana caused Out-Of-Memory (OOM) kills and slow, non-reproducible deployments.

## Decision
1. **Build Once in CI, Pull Everywhere**: `.github/workflows/ci-cd.yml` builds multi-stage Docker images for `backend` and `frontend`, scans them with **Trivy** for CVEs, and publishes immutable tags (`latest` + `github.sha`) to **GitHub Container Registry (GHCR)**.
2. **Production Compose Uses Prebuilt Images**: `docker-compose.prod.yml` references `ghcr.io/<owner>/cloudops-portal/cloudops-{backend,frontend}:latest` with `pull_policy: always`, eliminating on-host builds completely.
3. **2 GB Swapfile Provisioning**: `terraform/modules/compute/user_data.sh.tpl` provisions a persistent 2 GB `/swapfile` (`chmod 600`) to absorb transient memory spikes during container restarts.

## Consequences
- **Positive**: Deployments complete in ~15 seconds instead of minutes; zero OOM events on `t3.micro`; identical bit-for-bit artifacts scanned by Trivy are what run in production.
- **Trade-off**: Requires public GHCR package visibility or a registry pull token on the host.
