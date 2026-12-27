#!/usr/bin/env bash
# Zero-cost Let's Encrypt TLS certificate renewal & Nginx reload for CloudOps Portal on EC2
# Usage: sudo ./scripts/renew-https.sh
set -euo pipefail

cd /opt/cloudops-portal

echo "==> Checking and renewing Let's Encrypt certificates..."
docker compose -f docker-compose.prod.yml --profile ssl run --rm certbot renew --webroot -w /var/www/certbot

echo "==> Validating and reloading Nginx..."
docker compose -f docker-compose.prod.yml exec -T nginx nginx -t
docker compose -f docker-compose.prod.yml exec -T nginx nginx -s reload
echo "==> TLS certificate renewal check complete."
