#!/usr/bin/env bash
# Automated Let's Encrypt HTTPS (TLS 1.2/1.3 + HSTS + HTTP->HTTPS 301) setup for CloudOps Portal on EC2
# Usage: sudo ./scripts/setup-https.sh portal.yourdomain.com admin@yourdomain.com
set -euo pipefail

DOMAIN="${1:-}"
EMAIL="${2:-}"

if [[ -z "$DOMAIN" ]]; then
  echo "Usage: $0 <domain> [email]"
  exit 1
fi

EMAIL_ARGS=(--register-unsafely-without-email)
if [[ -n "$EMAIL" ]]; then
  EMAIL_ARGS=(--email "${EMAIL}" --no-eff-email)
fi

echo "==> Requesting Let's Encrypt certificate for ${DOMAIN}..."
docker compose -f docker-compose.prod.yml --profile ssl run --rm certbot certonly \
  --webroot -w /var/www/certbot \
  "${EMAIL_ARGS[@]}" \
  --agree-tos \
  --non-interactive \
  -d "${DOMAIN}"

mkdir -p nginx/tls.d
echo "==> Writing deploy-safe TLS 1.3 + HSTS config to nginx/tls.d/https.conf..."
cat > nginx/tls.d/https.conf <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN};

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        return 301 https://\$host\$request_uri;
    }
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name ${DOMAIN};

    ssl_certificate     /etc/letsencrypt/live/${DOMAIN}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${DOMAIN}/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache   shared:SSL:10m;
    ssl_session_timeout 10m;

    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
    add_header X-Frame-Options "DENY" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' wss:;" always;

    location /api/ {
        limit_req zone=api_limit burst=40 nodelay;
        proxy_pass http://backend_api;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_read_timeout 60s;
    }

    location /ws/ {
        proxy_pass http://backend_api;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_read_timeout 3600s;
    }

    location /metrics {
        allow 127.0.0.1;
        allow 10.0.0.0/8;
        allow 172.16.0.0/12;
        allow 192.168.0.0/16;
        deny all;
        proxy_pass http://backend_api/metrics;
        proxy_set_header Host \$host;
    }

    location / {
        limit_req zone=general_limit burst=60 nodelay;
        proxy_pass http://frontend_app;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }
}
EOF

if [[ -f .env ]]; then
  if grep -q '^CORS_ORIGINS=' .env; then
    sed -i "s|^CORS_ORIGINS=.*|CORS_ORIGINS=https://${DOMAIN}|" .env
  else
    echo "CORS_ORIGINS=https://${DOMAIN}" >> .env
  fi
fi

echo "==> Reloading Nginx and backend with HTTPS enabled..."
docker compose -f docker-compose.prod.yml up -d nginx backend
docker compose -f docker-compose.prod.yml exec -T nginx nginx -t
docker compose -f docker-compose.prod.yml exec -T nginx nginx -s reload
echo "==> Done! CloudOps Portal is now live over HTTPS: https://${DOMAIN}"
