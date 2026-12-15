# VertigoPark Maintenance

## Project overview

**VertigoPark Maintenance** is a demo project showcasing agentic development on Power Platform. It delivers a maintenance-management scenario through two front-ends built by AI agents: a **Power Apps Code App** and a **Managed App** (`ms` CLI), both backed by Dataverse.

### Business scenario

**Vertigo Parks** is a fictional group running **12 amusement parks** across Europe, with **1,200 assets**: about 400 rides (around 33 per park) and 800 technical assets.

**Persona — Claire, group maintenance director.** Today she juggles Excel files, an ageing CMMS and whiteboards, with no consolidated view of part wear. Interventions are often emergencies carried out during opening hours.

**The app** lets Claire:

1. drill down from the group view to a park, then to a ride, then to a worn part, shown in **3D**;
2. schedule the replacement in an intervention placed **outside opening hours**;
3. assign a **certified technician** and the **parts in stock**.

### Claude resources

The project relies on two Claude elements outside this repository:

| Resource | Content | Access |
|---|---|---|
| Claude project **"VertiPark-Maintenance"** | Project knowledge and design conversations | claude.ai only. Agents can use it **only if they can reach it** (for example through an MCP connector); otherwise rely on this README. |
| [Mockups artifact](https://claude.ai/artifact/WnMdsHkge4vSFr9Ho4SNzL#page-dcb81aee8d83) | UI mockups of the app screens | claude.ai artifact link — the visual reference for the Code App and Managed App |

**How a Claude Code agent reads the mockups:**

- Claude Code signed in with the claude.ai account that owns the artifact (or that it was shared with).
- The built-in **Artifact** tool: `list` with `scope: "files"` on the artifact URL, then `read` with `path` / `paths`. The design lives under `project/`: `canvas.json` (index of artboards), `Main.dc.html` (the whole interactive prototype; the other artboards only open it on a given screen), `DesignSystem.dc.html` and `ds/vertigo-park/tokens.json` (design tokens).
- The Claude Design MCP server (`/design-login`) is **not** required to read the files.

## Environments

| Environment | Descriptor | Purpose |
|---|---|---|
| Dev | [`.env.dev`](./.env.dev) | Active development (tenant chin-nin.tech, environment "DEV") |
| UAT | [`.env.uat`](./.env.uat) | QA / user acceptance — not provisioned |
| Prod | [`.env.prod`](./.env.prod) | Production — not provisioned |

## Publisher and project code

- **Publisher prefix:** `tchinnin_`
- **Project code:** `vtgmnt`
- **Shared environment:** Yes — DEV hosts other projects, so every solution name carries the project code

## Power Platform solutions

| Functional name | Unique name | Purpose |
|---|---|---|
| VertigoPark Maintenance Core | `tchinnin_vtgmnt_Core` | Core domain: Dataverse tables, relationships and business rules |

Publisher: `tchinnin` (prefix `tchinnin_`, option value prefix `99961`), shared with other projects owned by the same developer.

```mermaid
graph TD
  Core[tchinnin_vtgmnt_Core]
```

<!-- An App layer solution (Code App, Managed App) will be added on top of Core. The Code App was pushed by `pa app push` into the environment's preferred solution for now. -->

## Apps

| App | Type | Folder | Status |
|---|---|---|---|
| VertigoPark Maintenance MCP | MCP server + MCP App widget (Node, Azure App Service) | [`mcp/vertigo-maintenance`](./mcp/vertigo-maintenance) | Tools `search_rides`, `open_ride_3d`, `create_work_order`; 3D ride widget (wear, parts tree, work order) — not deployed yet |
| Vertigo Maintenance 360 | Power Apps Code App (React + Vite, `starter` template) | [`codeapps/maintenance-360`](./codeapps/maintenance-360) | Shell + Parcs path (Parcs › Parc › Attraction) with the 3-bar indicator; KPIs and work orders still on fixtures — [play in DEV](https://apps.powerapps.com/play/e/d6b0b2cd-588d-4cb1-b657-6a8ad7951d40/app/6d6b4a08-7ba6-4df8-aa04-0c26192c224f) |

The apps use the **Vertigo Park design system** (packages `@tchinnin-demo-vertigo/tokens`, `/icons`, `/ui` on GitHub Packages, repo [tchinnin-demo-vertigo/packages-frontend](https://github.com/tchinnin-demo-vertigo/packages-frontend)); screens follow the [mockups](https://claude.ai/artifact/WnMdsHkge4vSFr9Ho4SNzL), the design system wins where they differ. Installing needs a `GITHUB_TOKEN` with `read:packages`.

## Global architecture

<!-- Mermaid diagram: tables, apps, flows, external systems. -->

## Prerequisites

- `pac` CLI (Power Platform CLI) — authenticated on the chin-nin.tech tenant, environment "DEV"
- `ms` CLI (`@microsoft/managed-apps-cli`) — Managed App
- Node ≥ 22 (Code App)
- Python ≥ 3.10
- Azure CLI (`az login --tenant chin-nin.tech`) — authentication for Python tooling against Dataverse
- Agent skill sets installed (Claude Code or GitHub Copilot): `powerplatform-skills`, `dataverse-skills`, `managed-apps` (Microsoft) and `powerplatform-bestpractices-skills`, `dataverse-as-code` — see [AGENTS.md](./AGENTS.md)

## Getting started

```sh
git clone https://github.com/tchinnin/demo-vertigopark-maintenance.git
cd demo-vertigopark-maintenance
pac auth create --environment "$(grep DATAVERSE_URL .env.dev | cut -d= -f2)"
az login --tenant "$(grep TENANT_ID .env.dev | cut -d= -f2)"
```

## Repository map

| Path | Content |
|---|---|
| `AGENTS.md` | Agent instructions (Claude Code, GitHub Copilot) |
| `.env.dev` / `.env.uat` / `.env.prod` | Environment descriptors (no secrets) |
| `.claude/skills/` | Local project skills (`react-codeapp-bestpractices`, temporary until merged into `ppbp-codeapps-react`) |
| `dataverse/` | Dataverse model (review docs) and metadata as code (`*.dv.metadata.yaml`) |
| `codeapps/maintenance-360/` | Code App "Vertigo Maintenance 360" |
| `mcp/vertigo-maintenance/` | MCP server (Azure App Service, Dataverse on-behalf-of) with the MCP App 3D ride widget: part wear, parts tree, work-order creation — see its [README](./mcp/vertigo-maintenance/README.md) |
| `.github/workflows/mcp-server.yml` | CI of the MCP server (typecheck, tests, build, Bicep); manual deploy only |
| `3d-models/` | 3D models of the asset types (`.glb`): procedural generator, validator, preview — outputs uploaded to Dataverse File columns, not bundled in the Code App |
| `data/import/` | Data scripts (`prereq/prereq-assettype-models.py` uploads the `.glb` files) and `RUNLOG.md` |
| `uxui/` | UX/UI guidelines and logo files kept for reference — the source of truth is now the design system packages |
