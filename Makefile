.PHONY: lint typecheck test-unit test-ui test-coverage test-integration openapi-gen gen-api api-drift openapi-lint size e2e sql-lint semgrep migrate migrate-manage migrate-work db-check check ci

lint:
	pnpm lint

# Same command as the GitLab `semgrep` job (needs Docker).
semgrep:
	docker run --rm -v "$(CURDIR):/src" -w /src semgrep/semgrep:1.110.0 \
		semgrep scan --config .semgrep.yml --error --quiet app src scripts

typecheck:
	pnpm typecheck

test-unit:
	pnpm test-unit

test-ui:
	pnpm test-ui

test-coverage:
	pnpm test-coverage

test-integration:
	pnpm test-integration

openapi-gen:
	pnpm openapi:gen

gen-api:
	pnpm gen-api

api-drift:
	pnpm api-drift

openapi-lint:
	pnpm openapi-lint

size:
	pnpm size

e2e:
	pnpm e2e

sql-lint:
	pnpm sql-lint

migrate:
	pnpm migrate

migrate-manage:
	pnpm migrate:manage

migrate-work:
	pnpm migrate:work

db-check:
	pnpm db:check:manage
	pnpm db:check:work

check:
	pnpm check

ci:
	pnpm run ci
