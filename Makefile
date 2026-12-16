.DEFAULT_GOAL := help
.PHONY: help demo data app stop warehouse sample test test-app airflow

VENV := data_platform/.venv

help: ## Affiche cette aide
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F ':.*## ' '{printf "  make %-10s %s\n", $$1, $$2}'

$(VENV)/bin/dbt: data_platform/requirements.txt data_platform/requirements-dev.txt data_platform/requirements-dbt.txt
	./data_platform/scripts/bootstrap_venv.sh
	@touch $@

warehouse: $(VENV)/bin/dbt ## Démarre PostgreSQL
	./data_platform/scripts/postgres_up.sh

sample: warehouse ## Charge les données d'exemple et construit les modèles dbt
	./data_platform/scripts/load_sample_demo.sh

data: warehouse ## Charge les données nationales complètes (remplace l'extrait, environ 20 Go)
	./data_platform/scripts/load_all_default.sh

demo: sample app ## Lance toute la démo (base, données d'exemple, API, application)

app: ## Lance l'API et l'application sur les données déjà chargées
	docker compose -f docker-compose.demo.yml up -d --build
	@echo "Application : http://localhost:3000"
	@echo "API         : http://localhost:3001/docs"

test: warehouse ## Teste les chargements et les modèles dbt (base isolée)
	./data_platform/scripts/test.sh

test-app: ## Teste l'API et l'application (Node.js 20+)
	cd backend && npm ci && npm test
	cd frontend && npm ci && npm test

airflow: warehouse ## Démarre Airflow sur http://localhost:8080
	cd data_platform/airflow && (test -f .env || cp .env.example .env)
	cd data_platform/airflow && docker compose up -d --build

stop: ## Arrête les conteneurs (les données sont conservées)
	docker compose -f docker-compose.demo.yml down
	-cd data_platform/airflow && test -f .env && docker compose down
	./data_platform/scripts/postgres_down.sh
