# ADR-005: Terraform Remote State & State Locking Strategy

- **Status**: Accepted
- **Date**: 2026-12-22
- **Deciders**: Platform Engineering & Cloud Infrastructure

## Context
By default, Terraform stores infrastructure state in a local `terraform.tfstate` file. While acceptable for solo sandboxes (and excluded from Git via `.gitignore` along with `*.tfstate.backup` and `*.tfstate.lock.info`), local state creates serious operational and security risks in team or production environments:
1. **Concurrent Modification Corruption**: Two engineers or CI runs executing `terraform apply` simultaneously can overwrite or corrupt state.
2. **State Drift & Loss**: Storing state on a single laptop risks losing the source of truth if the disk fails or the file diverges from what teammates applied.
3. **Sensitive Data Exposure**: State files can contain plaintext resource attributes, ARNs, outputs, or secrets that must never be committed to version control.

## Decision
We standardize on an **encrypted, versioned Amazon S3 remote backend** with **state locking**, provided as a ready-to-enable template in [`terraform/backend.tf.example`](../../terraform/backend.tf.example):
1. **Amazon S3 (Versioning + Encryption)**: Stores `terraform.tfstate` centrally with server-side encryption (`encrypt = true`), bucket versioning enabled (for point-in-time recovery), and public access blocked.
2. **State Locking**:
   - **S3 + DynamoDB (`PAY_PER_REQUEST`)**: Configured in `terraform/backend.tf.example` via `dynamodb_table = "cloudops-tflock"` (compatible with our pinned `>= 1.6.0` / CI `1.9.8` Terraform version).
   - **Native S3 Locking (Alternative, Terraform 1.10+)**: Documented as a commented option using `use_lockfile = true`, removing the need to provision a separate DynamoDB table once upgraded.
3. **Zero-Credential CI Validation**: Because `backend.tf` is intentionally gitignored and left as `.example`, GitHub Actions validates IaC syntax and Checkov policies safely using `terraform init -backend=false && terraform validate` without requiring production AWS state credentials on pull requests.

## Consequences
- **Positive**: Safe team collaboration with atomic state locking, full version history for disaster recovery, encrypted-at-rest state, and zero risk of committing live state files to Git.
- **Trade-off**: Bootstrapping a new AWS account requires a one-time setup step to create the S3 state bucket (and optional DynamoDB lock table) before renaming `backend.tf.example` to `backend.tf` and running `terraform init -migrate-state`.
