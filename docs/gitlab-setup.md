# Mario — GitLab branch & protection setup

Repo: `nintendo770/mario2/supermario`

This file is the **manual** part. CI (`.gitlab-ci.yml`), hooks, and local `dev` branch live in the repo; protected-branch clicks happen in GitLab UI.

## Branch model

| Branch | Role |
|--------|------|
| `dev` | Integration / default working branch. Feature MRs target `dev`. |
| `main` | Production. Only accepts MRs **from `dev`** (releases). |

```text
feature/*  →  MR →  dev  →  MR →  main
```

Recommended default branch in GitLab: **`dev`**.

## One-time local / remote branch

After the enforcement commit is on `main` (or your current tip):

```bash
git checkout -b dev
git push -u origin dev
```

Then in GitLab: **Settings → Repository → Default branch** → set to `dev` → Save.

## Protected branches

**Settings → Repository → Protected branches**

### `main`

- Allowed to merge: **Maintainers**
- Allowed to push and merge: **No one** (merge via MR only)
- Allowed to force push: **No**
- Code owner approval: optional if you add a CODEOWNERS file later

### `dev`

- Allowed to merge: **Developers + Maintainers** (or Maintainers only for a smaller team)
- Allowed to push and merge: **No one** (or Maintainers only for hotfixes)
- Allowed to force push: **No**

## Merge requests

**Settings → Merge requests**

Enable:

- **Pipelines must succeed**
- **Delete source branch** (optional but recommended)
- **Squash commits** — “Encourage” or “Require” per team taste
- Prevent merging unless all threads resolved (recommended)

**Approval rules** (Settings → Merge requests → Merge request approvals):

- Target `main`: at least **1** approval; optionally require that source branch is `dev`
- Target `dev`: at least **1** approval for non-trivial changes

GitLab does not always enforce “source must be `dev`” natively for `main`. Convention + review checklist; optional CI job can fail if `CI_MERGE_REQUEST_SOURCE_BRANCH_NAME != "dev"` when targeting `main`.

## CI / CD

**Settings → CI/CD**

- Ensure a shared runner is enabled for the project
- Optional: increase job timeout if `build-size` / Playwright are slow
- Caching uses `.pnpm-store` from `.gitlab-ci.yml`

Required green jobs on MR to `dev` / `main`: lint, typecheck, tests, api-drift, openapi-lint, build-size, e2e, audit, gitleaks.

## Security

If available on your GitLab plan:

- **Settings → Security → Secret Push Protection** → enable
- Pre-receive secret detection as defense in depth (hooks still run gitleaks in CI)

## Developer workflow (day to day)

```bash
git fetch origin
git checkout dev
git pull
git checkout -b feature/short-name

# work… IDE + format on save warn; commit blocked if lint fails; push blocked if make check fails

git push -u origin HEAD
# open MR → dev
```

Release:

```bash
# MR: dev → main after QA on dev
```

## Local enforcement reminder

After `pnpm install`, lefthook installs:

- **pre-commit** → lint-staged (Prettier + ESLint)
- **pre-push** → `pnpm check`
- **commit-msg** → commitlint (conventional commits)

Do not use `--no-verify`. CI will still block the MR.
