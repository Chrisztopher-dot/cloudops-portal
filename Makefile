.PHONY: up down prod logs test lint seed build-frontend tf-validate tf-plan helm-lint cli-status clean

up:
	docker compose up -d --build

down:
	docker compose down

prod:
	docker compose -f docker-compose.prod.yml up -d --build

logs:
	docker compose logs -f --tail=100

test:
	cd backend && pytest -v
	cd frontend && npm test

lint:
	cd backend && ruff check app tests

seed:
	docker compose exec backend python -m app.seed

build-frontend:
	cd frontend && npm install && npm run build

tf-validate:
	terraform -chdir=terraform init -backend=false && terraform -chdir=terraform validate

tf-plan:
	terraform -chdir=terraform plan -compact-warnings

helm-lint:
	helm lint helm/cloudops-portal --strict && helm template cloudops-portal helm/cloudops-portal | kubeconform -strict -summary -kubernetes-version 1.38.0

cli-status:
	./cli/cloudops.py status && ./cli/cloudops.py audit

clean:
	docker compose down -v --remove-orphans
