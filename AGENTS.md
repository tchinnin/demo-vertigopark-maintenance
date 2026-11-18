# VertigoPark Maintenance — Agent Instructions

Project context: see [README.md](./README.md).

## Skill sources

Only these skill sets are used in this project:

| Skill set | Owner | Plugins used here |
|---|---|---|
| `powerplatform-skills` | Microsoft (official) | `code-apps-preview` |
| `dataverse-skills` | Microsoft (official) | `dataverse` |
| `managed-apps` | Microsoft (official) | `microsoft-managed-apps` |
| `powerplatform-bestpractices-skills` | Project owner | `ppbp-overview`, `ppbp-alm`, `ppbp-dataverse-metadata`, `ppbp-dataverse-data`, `ppbp-codeapps` |
| `dataverse-as-code` | Project owner | `dataverse-metadata-as-code`, `dataverse-data-as-code` |

Official Microsoft skills define *how* to do things; `ppbp-*` skills add the project conventions on top; `dvac-*` skills are the tool that applies Dataverse schema and data changes (plan → confirm → apply). Do not use skills from other sets.

## Active skills

- `ppbp-overview` — project layout and skill routing
- `ppbp-init` — new project setup
- `ppbp-readme` — README maintenance
- `dataverse:dv-solution` + `ppbp-alm-overview` + `ppbp-alm-solutions` + `ppbp-alm-pipelines` — ALM / solution lifecycle
- `dataverse:dv-metadata` + `ppbp-dv-metadata-overview` + `ppbp-dv-tables` + `ppbp-dv-columns` + `ppbp-dv-global-choices` + `ppbp-dv-metadata-review` + `dvac-metadata` (agent `dvac-metadata-planner`) — Dataverse schema, applied as code
- `dataverse:dv-data` + `ppbp-dv-data-overview` + `ppbp-dv-data-scripts` + `ppbp-dv-data-import` + `dvac-data` (agent `dvac-data-planner`) — Dataverse data, applied as code
- `code-apps-preview:create-code-app` + `ppbp-codeapps-overview` + `ppbp-codeapps-setup` + `ppbp-codeapps-react` + `ppbp-codeapps-connectors` + `ppbp-codeapps-uxui` — Code Apps
  - Plus the local project skill `react-codeapp-bestpractices` (`.claude/skills/`), temporary until merged into `ppbp-codeapps-react`. Where it differs from ppbp, ppbp wins (notably: no Zustand).
- `microsoft-managed-apps:create-app` (+ `dev`, `deploy`, `add-dataverse`, …) — Managed App (`ms` CLI). No ppbp counterpart: follow the `ppbp-codeapps-*` React / UX conventions where they apply.

## Conventions

- Target environment is **DEV only** (see `.env.dev`). Use the `pac` profile signed in as the project owner on the chin-nin.tech tenant; never run against another profile.
- This is a demo of agentic Power Platform development: keep each change small, explained, and reproducible from the repo.

## Out of scope

- Dataverse plug-ins and Custom APIs (so `dvac-plugins` and `ppbp-dv-plugins-*` are not used)
- Generative Pages, Canvas Apps, Power Pages, Copilot Studio agents
- UAT / Prod deployments (no such environments for now)
