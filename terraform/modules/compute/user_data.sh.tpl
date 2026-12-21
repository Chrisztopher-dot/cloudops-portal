#!/bin/bash
set -euxo pipefail

# Ensure 2 GB swapfile exists on t3.micro (1 GB RAM) for smooth container operation
if [ ! -f /swapfile ]; then
  dd if=/dev/zero of=/swapfile bs=128M count=16 status=none
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile swap swap defaults 0 0' >> /etc/fstab
fi

# Install Docker, Docker Compose plugin, Git, OpenSSL, and SSM Agent on Amazon Linux 2023
dnf update -y
dnf install -y docker git openssl amazon-ssm-agent

systemctl enable --now amazon-ssm-agent
systemctl enable --now docker
usermod -aG docker ec2-user

mkdir -p /usr/local/lib/docker/cli-plugins
curl -SL "https://github.com/docker/compose/releases/download/v2.31.0/docker-compose-linux-x86_64" \
  -o /usr/local/lib/docker/cli-plugins/docker-compose
chmod +x /usr/local/lib/docker/cli-plugins/docker-compose

# Clone and bootstrap CloudOps Portal
mkdir -p /opt/cloudops-portal
if [ ! -d /opt/cloudops-portal/.git ]; then
  git clone "${repo_url}" /opt/cloudops-portal || true
fi

if [ -f /opt/cloudops-portal/docker-compose.prod.yml ]; then
  cd /opt/cloudops-portal
  if [ ! -f .env ]; then
    cp .env.example .env
    PG_PASS="$(openssl rand -hex 24)"
    JWT_SEC="$(openssl rand -hex 32)"
    ADM_PASS="$(openssl rand -hex 16)"
    GRAF_PASS="$(openssl rand -hex 16)"

    sed -i "s|^ENVIRONMENT=.*|ENVIRONMENT=${environment}|" .env
    sed -i "s|^MOCK_AWS=.*|MOCK_AWS=true|" .env
    sed -i "s|^ALLOW_DEMO_SWITCH=.*|ALLOW_DEMO_SWITCH=false|" .env
    sed -i "s|^REQUIRE_AUTH_FOR_READS=.*|REQUIRE_AUTH_FOR_READS=true|" .env
    sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$${PG_PASS}|" .env
    sed -i "s|^DATABASE_URL=.*|DATABASE_URL=postgresql+asyncpg://cloudops:$${PG_PASS}@postgres:5432/cloudops|" .env
    sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$${JWT_SEC}|" .env
    sed -i "s|^ADMIN_PASSWORD=.*|ADMIN_PASSWORD=$${ADM_PASS}|" .env
    sed -i "s|^GRAFANA_PASSWORD=.*|GRAFANA_PASSWORD=$${GRAF_PASS}|" .env
    chmod 600 .env
  fi
  docker compose -f docker-compose.prod.yml pull
  docker compose -f docker-compose.prod.yml up -d --remove-orphans
fi
