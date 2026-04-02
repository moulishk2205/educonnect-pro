.PHONY: dev db-migrate db-seed db-reset test build lint dockerup dockerdown help

## Start all services (docker) + all apps in dev mode
dev:
	docker compose up -d && npm run dev

## Run Prisma database migration
db-migrate:
	npm run db:migrate

## Seed the database with demo data
db-seed:
	npm run db:seed

## Reset database (destructive - drops all data)
db-reset:
	cd packages/db && npx prisma migrate reset --force

## Run Prisma Studio (DB browser)
db-studio:
	cd packages/db && npx prisma studio

## Run all tests
test:
	npm run test

## Run linting + typechecking
lint:
	npm run lint && npm run typecheck

## Build all apps
build:
	npm run build

## Start Docker Compose services only
dockerup:
	docker compose up -d

## Stop Docker Compose services
dockerdown:
	docker compose down

## Build Docker images
docker-build:
	docker build -f apps/api/Dockerfile -t educonnect-api:latest .
	docker build -f apps/web-admin/Dockerfile -t educonnect-web:latest .

## Install dependencies
install:
	npm install

## Generate Prisma client
prisma-generate:
	cd packages/db && npx prisma generate

## Validate Prisma schema
prisma-validate:
	cd packages/db && npx prisma validate

## Push Prisma schema to DB (skips migrations - dev only)
prisma-push:
	cd packages/db && npx prisma db push

## Display this help
help:
	@grep -E '^## ' Makefile | sed 's/## /  /'
