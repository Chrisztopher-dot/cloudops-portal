#!/usr/bin/env bash
# Automated Let's Encrypt HTTPS (TLS 1.3 + HSTS) setup for CloudOps Portal on EC2
# Usage: sudo ./scripts/setup-https.sh portal.yourdomain.com admin@yourdomain.com
set -euo pipefail

DOMAIN="${1:-}"
EMAIL="${2:-}"

if [[ -z "$DOMAIN" || -z "$EMAIL" ]]; then
  echo "Usage: $0 <domain> <email>"
  exit 1
fi

echo "==> Requesting Let's Encrypt certificate for ${DOMAIN}..."
docker compose -f docker-compose.prod.yml --profile ssl run --rm certbot certonly \
  --webroot -w /var/www/certbot \
  --email "${EMAIL}" \
  --agree-tos \
  --no-eff-email \
  -d "${DOMAIN}"

echo "==> Generating TLS 1.3 + HSTS nginx/nginx.conf for ${DOMAIN}..."
sed -i "s|cloudops.example.com|${DOMAIN}|g" nginx/nginx.conf
echo "Uncomment the HTTPS server block in nginx/nginx.conf and run:"
echo "  docker compose -f docker-compose.prod.yml exec nginx nginx -s reload"
