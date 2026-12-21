# ADR-003: Strict Production Auth Gate & Role-Based Access Control (RBAC)

- **Status**: Accepted
- **Date**: 2026-12-21
- **Deciders**: Security & Platform Engineering

## Context
CloudOps Portal serves two distinct modes:
- **Local Portfolio / Demo Mode** (`ENVIRONMENT=development`, `MOCK_AWS=true`): reviewers should be able to explore all modules and switch between `admin`, `sre`, and `viewer` roles effortlessly.
- **Production AWS Deployment** (`ENVIRONMENT=production`): unauthenticated access to infrastructure telemetry, AWS inventory, or demo role-switching endpoints would constitute a critical security vulnerability.

## Decision
We implemented an environment-driven **Production Auth Gate** in FastAPI (`backend/app/config.py`, `backend/app/auth.py`, `backend/app/main.py`):
1. When `ENVIRONMENT=production`, `ALLOW_DEMO_SWITCH` defaults to `false` (returning `403 Forbidden` on `/api/auth/demo-switch`) and `REQUIRE_AUTH_FOR_READS` defaults to `true` (returning `401 Unauthorized` on all `/api/*` endpoints except `/api/health` and `/api/auth/login`).
2. All mutating operations (Chaos triggers, Auto-Remediation, Incident CRUD, Webhook tests) enforce role-based dependencies (`require_role("admin", "sre")`).
3. Automated `pytest` regression tests (`test_production_mode_blocks_demo_switch_and_unauthenticated_reads`) verify this boundary on every CI run.

## Consequences
- **Positive**: Safe-by-default production posture with zero accidental exposure of AWS account data, while keeping local evaluation frictionless.
- **Trade-off**: Production operators must authenticate with their provisioned JWT credentials (`ADMIN_PASSWORD` generated randomly via `openssl rand` during Terraform bootstrap).
