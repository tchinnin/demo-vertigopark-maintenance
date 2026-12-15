# Serveur MCP VertigoPark Maintenance

Serveur MCP qui donne à un agent (Copilot Studio, Microsoft 365 Copilot, Claude, VS Code…) l'accès aux
attractions des parcs VertigoPark, à l'usure de leurs pièces et aux ordres de travail (OT) dans Dataverse,
avec un **widget MCP App 3D** : le manège en 3D, chaque pièce colorée selon son usure. En plein écran, le widget
ajoute l'**arbre des pièces** et un formulaire pour **créer un OT** de remplacement des pièces usées.

Le serveur agit toujours **au nom de l'utilisateur connecté** (on-behalf-of) et ne stocke rien : Dataverse reste
la seule source de vérité, et les rôles de sécurité de l'utilisateur s'appliquent à chaque lecture et écriture.

Architecture reprise du serveur MCP NovaezhOps (dépôt `Novaezh/operations`, dossier `mcp/NovaezhOps`) :

- Node 22, Express 5, SDK MCP v2 (`@modelcontextprotocol/server`, transport Streamable HTTP sans état sur `/mcp`),
  `@modelcontextprotocol/ext-apps` pour le widget.
- Azure App Service Linux (B1, Always On) via `azd` + Bicep, identité managée en identifiant fédéré (aucun secret).
- Widget : React 19, three.js / react-three-fiber (code 3D porté de `codeapps/maintenance-360/src/components/ride-3d`),
  design system Vertigo Park (`@tchinnin-demo-vertigo/tokens`, `/ui` : tokens, polices, Button, Badge, Banner,
  SegmentedControl, Checkbox, TextField, Combobox…), compilé en un seul fichier HTML.

```mermaid
flowchart LR
  U[Utilisateur] --> A[Agent<br/>Copilot Studio / M365 Copilot / Claude]
  A -- "OAuth Entra<br/>scope access_as_user" --> S[App Service<br/>serveur MCP /mcp]
  A -. "ui://vertigo/ride-3d.html" .-> W[Widget 3D<br/>iframe de l'hôte]
  W -- "callServerTool<br/>get_ride_model, create_work_order" --> A
  S -- "jeton échangé on-behalf-of<br/>user_impersonation" --> D[(Dataverse DEV<br/>tchinnin_vtgmnt_*)]
```

## Outils

| Outil | Paramètres | Effet | Widget |
| --- | --- | --- | --- |
| `search_rides` | `query?`, `park?`, `minWear?`, `limit?` | Attractions triées par usure maximale (code, parc, zone, type, statut, pièces critiques) | - |
| `open_ride_3d` | `ride` (code `EQ-…`, id ou nom), `park?` | Attraction, pièces installées avec usure, stock du parc, OT ouverts, calendrier d'ouverture sur 14 jours | 3D |
| `create_work_order` | `ride`, `partIds`, `title?`, `type?`, `priority?`, `plannedStart?`, `plannedEnd?`, `description?` | Crée un OT (statut Créé) et une ligne « Remplacement » par pièce, dans un seul `$batch` transactionnel | 3D |
| `get_ride_model` | `assetTypeId`, `chunk` | **Réservé au widget** (`visibility: ["app"]`) : le `.glb` du type d'équipement en morceaux base64 | - |

Règles métier (`src/domain.ts`, testées dans `test/domain.test.ts`) :

- **Usure** d'une pièce installée = `min(100, compteur / durée de vie de la référence × 100)` (formule de la colonne
  *% d'usure* du modèle). Couleurs : vert < 50 %, jaune 50–70 %, orange 70–85 %, rouge > 85 % (critique).
- **Créneau proposé** pour l'OT : premier jour fermé (08:00 + durée) ou première matinée qui se termine à
  l'ouverture du parc (début ≥ 06:00), d'après `tchinnin_vtgmnt_parkcalendarday` ; l'impact visiteurs est alors 0.
  Heures en heure locale des parcs (Europe/Paris), converties en UTC pour Dataverse.
- **Durée estimée** = somme des durées d'intervention des références (60 min par défaut), au quart d'heure.
- **Priorité proposée** : urgente si une pièce est à 100 %, haute au-delà de 85 %, normale sinon.
- `create_work_order` refuse une pièce déjà présente dans un OT ouvert (créé, planifié ou en cours). Les instructions
  du serveur demandent à l'agent un récapitulatif et un oui explicite avant de l'appeler depuis la conversation.
- Chaque réponse a un résumé texte en français (hôtes sans UI) et reste sous 64 Ko.

## Widget `ui://vertigo/ride-3d.html`

| Vue | Contenu |
| --- | --- |
| Inline | Scène 3D (vue normale / éclatée, survol avec usure, clic = fiche courte), 5 pièces les plus usées, compteurs (critiques, à surveiller, OT ouverts), bouton « Planifier un remplacement » (plein écran) |
| Plein écran | Arbre des pièces (chemin `tchinnin_treepath`, filtre texte, « usées seulement », cases à cocher), scène 3D (écartement, isoler, recadrer), fiche pièce (compteur, fin de vie, stock du parc, coût, délai), formulaire d'OT (pièces critiques cochées d'office, créneau hors ouverture proposé, alerte si chevauchement), OT ouverts |

Interface : composants et tokens du design system Vertigo Park (packages `@tchinnin-demo-vertigo/*`, GitHub Packages),
thème clair ou sombre d'après l'hôte (`data-theme` sur `<html>`). Restent propres au widget : la scène 3D, l'arbre
des pièces, les barres d'usure et les tokens métier (`widgets/shared/maintenance-tokens.css`, copie de la Code App).

Le widget n'a aucun accès réseau (CSP `connectDomains: []`) : le modèle 3D, stocké dans la colonne Fichier
`tchinnin_modelfile` du type d'équipement, arrive par l'outil `get_ride_model` (morceaux de 256 Ko, cache mémoire
côté serveur, droits de lecture vérifiés à chaque appel). Après une création d'OT, le widget prévient le modèle
(`updateModelContext`) pour que la conversation reste cohérente.

Prévisualisation hors hôte, avec des données réelles de DEV figées (Hyperloop X, `EQ-06-004` ; stock fictif) et le
modèle de `3d-models/output` :

```bash
npm run dev:widget   # http://localhost:5173/dev.html  (?mode=fullscreen, ?theme=light)
```

## Développement local

```bash
cd mcp/vertigo-maintenance
export GITHUB_TOKEN=…         # jeton GitHub (classic) read:packages : design system sur GitHub Packages (.npmrc)
npx -y npm@11 install        # npm 11 requis
cp .env.example .env         # AUTH_MODE=local : jeton de `az login`, pas d'Entra
az login --tenant chin-nin.tech
npm run build:widgets
npm run dev                  # http://localhost:3000/mcp
npm run inspect              # MCP Inspector, transport Streamable HTTP, URL ci-dessus
```

En mode `local`, le serveur n'exige pas de jeton : ne l'exposez pas hors de votre poste. Pour voir le widget dans
un vrai hôte, branchez l'URL sur un client qui gère les MCP Apps (Claude, VS Code), via un tunnel si besoin.

| Commande | Rôle |
| --- | --- |
| `npm run typecheck` | Serveur et widget |
| `npm test` | Tests Vitest (règles métier, outils sur un faux client Dataverse) |
| `npm run build` | `dist/` autonome : `server.mjs` (esbuild), `widgets/ride-3d.html`, `package.json` |
| `npm start` | `node dist/server.mjs` |

## Authentification

1. L'agent connecte l'utilisateur (OAuth 2.0 Entra, inscription client de l'agent) et appelle `/mcp` avec un jeton
   pour l'API du serveur, scope `access_as_user`.
2. Le serveur valide le jeton (JWKS du tenant, émetteur, audience, scope).
3. Il l'échange en on-behalf-of (MSAL) contre un jeton Dataverse (`user_impersonation`). L'inscription de l'API
   s'authentifie avec l'identité managée de l'App Service déclarée en identifiant fédéré, ou un secret en repli.
4. Les appels Dataverse portent les droits de l'utilisateur.

Variables : voir `.env.example`. Déploiement et étapes Entra : [infra/README.md](infra/README.md).
La CI (`.github/workflows/mcp-server.yml`) vérifie typecheck, tests, build et Bicep ; le déploiement par la CI
n'est lancé qu'à la main. Elle lit le design system avec le secret `VERTIGO_PACKAGES_TOKEN` (jeton `read:packages`
qui voit l'organisation `tchinnin-demo-vertigo`), le `GITHUB_TOKEN` du dépôt n'y ayant pas accès.

## Limites connues

- Pas encore déployé ni testé contre Dataverse DEV avec un vrai jeton : les requêtes ont été vérifiées sur le
  schéma et les données DEV (SQL), le protocole MCP de bout en bout avec le serveur compilé.
- Écriture d'OT : le `$batch` lie les lignes à l'OT par `$1` (Content-ID) ; à confirmer au premier essai réel.
- Le widget pèse ~1,8 Mo (three.js, react-three-fiber, polices et styles du design system) ; le modèle 3D (~1 Mo) passe en 4 à 5 appels.
- Pas de métadonnées OAuth (RFC 9728) : Claude ou VS Code demandent un client OAuth Entra configuré à la main.
- Pas de technicien ni de pièces de stock réservées sur l'OT : il est créé au statut « Créé », à compléter dans la
  Code App ou la Managed App.
