# Infrastructure du serveur MCP VertigoPark Maintenance

Déploiement par **Azure Developer CLI (azd) + Bicep**, sur le modèle du Power CAT copilot-agent-kit.
Rien n'est déployé automatiquement : toutes les étapes ci-dessous sont manuelles.

## Ce que crée le Bicep

`main.bicep` a `targetScope = 'subscription'` : il **crée le groupe de ressources** `rg-<AZURE_ENV_NAME>`
(ou `AZURE_RESOURCE_GROUP` s'il est défini), puis via `modules/` :

| Ressource | Détail |
|---|---|
| Plan App Service | Linux, B1 (`appServicePlanSku`) |
| Web App | `NODE\|24-lts`, alwaysOn, httpsOnly, TLS ≥ 1.2, FTPS désactivé, auth basique FTP/SCM désactivée, `healthCheckPath=/health`, démarrage `node server.mjs` |
| Identité managée **user-assigned** | attachée à la Web App ; sert d'identifiant fédéré pour l'OBO (aucun secret) |
| Log Analytics + Application Insights | `APPLICATIONINSIGHTS_CONNECTION_STRING` en app setting |
| Key Vault (optionnel) | seulement si `USE_KEY_VAULT_SECRET=true` (repli par secret client) |

App settings posés : `DATAVERSE_URL`, `AUTH_MODE=obo`, `TENANT_ID`, `API_CLIENT_ID`, `API_AUDIENCE`
(vide = `api://<API_CLIENT_ID>`), `REQUIRED_SCOPE`, `MANAGED_IDENTITY_CLIENT_ID` (= clientId de l'identité),
`CORS_ORIGINS` (défaut `https://*.widget-renderer.usercontent.microsoft`), `SCM_DO_BUILD_DURING_DEPLOYMENT=false`,
`WEBSITE_RUN_FROM_PACKAGE=1`. `PORT` est fourni par App Service.

Outputs (écrits dans `.azure/<env>/.env` par azd) : `SERVICE_MCP_URI`, `MCP_ENDPOINT` (`https://…/mcp`),
`MANAGED_IDENTITY_CLIENT_ID`, `MANAGED_IDENTITY_PRINCIPAL_ID`, `AZURE_RESOURCE_GROUP`, `KEY_VAULT_NAME`.

Packaging : le hook `prepackage` installe les dépendances du dossier (`npx -y npm@11 ci`) puis lance
`npm run build`, qui produit un `dist/` autonome : `server.mjs` (serveur et dépendances regroupés par esbuild),
`widgets/ride-3d.html` et un `package.json` sans dépendance. `azure.yaml` (`dist: dist`, `remoteBuild: false`) ne
zippe que ce dossier ; App Service le monte (run-from-package) et lance `node server.mjs`, sans build Oryx.
À valider au premier `azd up`.

## Prérequis

- Azure CLI ≥ 2.60 (`az`), Azure Developer CLI (`azd`), Node 22, Bicep (`az bicep install`).
- Droits : *Contributor* + *User Access Administrator* (ou *Owner*) sur l'abonnement (le Bicep crée un RG et,
  en mode Key Vault, une attribution de rôle) ; *Application Administrator* (ou équivalent) dans Entra ;
  *Global/Privileged Role Administrator* pour le consentement admin.
- L'environnement Dataverse DEV : `https://chinnin-tech-dev.crm4.dynamics.com` (voir `.env.dev` à la racine du dépôt).

Placeholders utilisés ci-dessous :

```bash
TENANT_ID="be91cf8c-1bdb-4e16-9c30-5276f42e7e8b"   # chin-nin.tech (.env.dev)
SUBSCRIPTION_ID="<subscription-guid>"
DATAVERSE_URL="https://chinnin-tech-dev.crm4.dynamics.com"
ENV_NAME="vertigo-maintenance-mcp-dev"
LOCATION="francecentral"
```

## 1. Inscription Entra de l'API MCP

```bash
az login --tenant "$TENANT_ID"

API_CLIENT_ID=$(az ad app create \
  --display-name "VertigoPark Maintenance MCP API" \
  --sign-in-audience AzureADMyOrg \
  --query appId -o tsv)
API_OBJECT_ID=$(az ad app show --id "$API_CLIENT_ID" --query id -o tsv)
az ad sp create --id "$API_CLIENT_ID"

# Expose an API : URI api://<appId>, jetons v2, scope délégué access_as_user
SCOPE_ID=$(uuidgen)
az ad app update --id "$API_CLIENT_ID" --identifier-uris "api://$API_CLIENT_ID"
az rest --method PATCH \
  --uri "https://graph.microsoft.com/v1.0/applications/$API_OBJECT_ID" \
  --headers "Content-Type=application/json" \
  --body "{
    \"api\": {
      \"requestedAccessTokenVersion\": 2,
      \"oauth2PermissionScopes\": [{
        \"id\": \"$SCOPE_ID\",
        \"value\": \"access_as_user\",
        \"type\": \"User\",
        \"isEnabled\": true,
        \"adminConsentDisplayName\": \"Accéder à VertigoPark Maintenance MCP au nom de l'utilisateur\",
        \"adminConsentDescription\": \"Permet à l'agent d'appeler le serveur MCP VertigoPark Maintenance au nom de l'utilisateur connecté.\",
        \"userConsentDisplayName\": \"Accéder à VertigoPark Maintenance MCP en votre nom\",
        \"userConsentDescription\": \"Permet à l'agent d'appeler VertigoPark Maintenance MCP en votre nom.\"
      }]
    }
  }"

# Permission déléguée Dynamics CRM user_impersonation (nécessaire à l'OBO vers Dataverse)
CRM_APP_ID="00000007-0000-0000-c000-000000000000"
CRM_IMPERSONATION_ID=$(az ad sp show --id "$CRM_APP_ID" \
  --query "oauth2PermissionScopes[?value=='user_impersonation'].id | [0]" -o tsv)
az ad app permission add --id "$API_CLIENT_ID" \
  --api "$CRM_APP_ID" --api-permissions "$CRM_IMPERSONATION_ID=Scope"

# Consentement administrateur
az ad app permission admin-consent --id "$API_CLIENT_ID"
```

`accessTokenAcceptedVersion` = `api.requestedAccessTokenVersion` = 2 (le serveur accepte aussi les émetteurs v1,
mais v2 est la cible). Vérification : `az ad app show --id "$API_CLIENT_ID" --query api`.

## 2. Provisionner l'infrastructure (pour obtenir l'identité managée)

```bash
cd mcp/vertigo-maintenance
azd auth login --tenant-id "$TENANT_ID"
azd env new "$ENV_NAME" --subscription "$SUBSCRIPTION_ID" --location "$LOCATION"
azd env set DATAVERSE_URL "$DATAVERSE_URL"
azd env set TENANT_ID "$TENANT_ID"
azd env set API_CLIENT_ID "$API_CLIENT_ID"
# Optionnels (valeurs par défaut entre parenthèses)
# azd env set API_AUDIENCE "api://$API_CLIENT_ID"      # (vide = api://<API_CLIENT_ID>)
# azd env set REQUIRED_SCOPE access_as_user
# azd env set CORS_ORIGINS "https://*.widget-renderer.usercontent.microsoft"
# azd env set AZURE_RESOURCE_GROUP rg-vertigo-maintenance-mcp  # (vide = rg-<env>)
# azd env set USE_KEY_VAULT_SECRET true               # repli secret, voir plus bas

azd provision
MI_PRINCIPAL_ID=$(azd env get-value MANAGED_IDENTITY_PRINCIPAL_ID)
```

## 3. Identifiant fédéré : l'identité managée authentifie l'inscription de l'API

L'app obtient un jeton `api://AzureADTokenExchange` avec l'identité managée et le présente comme
`client_assertion` pour l'échange on-behalf-of (`src/auth/dataverseToken.ts`). Le **subject** est
l'**object (principal) ID** de l'identité managée.

```bash
az ad app federated-credential create --id "$API_CLIENT_ID" --parameters "{
  \"name\": \"vertigo-maintenance-mcp-managed-identity\",
  \"issuer\": \"https://login.microsoftonline.com/$TENANT_ID/v2.0\",
  \"subject\": \"$MI_PRINCIPAL_ID\",
  \"audiences\": [\"api://AzureADTokenExchange\"],
  \"description\": \"Identité managée user-assigned de l'App Service VertigoPark Maintenance MCP\"
}"

az ad app federated-credential list --id "$API_CLIENT_ID" -o table
```

### Repli : secret client dans Key Vault (si l'identifiant fédéré est impossible)

```bash
azd env set USE_KEY_VAULT_SECRET true
azd provision
SECRET=$(az ad app credential reset --id "$API_CLIENT_ID" --display-name mcp-obo --years 1 --query password -o tsv)
# Votre compte doit avoir le rôle "Key Vault Secrets Officer" sur le coffre (RBAC).
az keyvault secret set --vault-name "$(azd env get-value KEY_VAULT_NAME)" \
  --name api-client-secret --value "$SECRET"
az webapp restart -g "$(azd env get-value AZURE_RESOURCE_GROUP)" -n "$(azd env get-value SERVICE_MCP_NAME)"
```

Dans ce mode, `MANAGED_IDENTITY_CLIENT_ID` n'est pas posé (sinon l'application l'utiliserait en priorité)
et `API_CLIENT_SECRET` est une référence `@Microsoft.KeyVault(...)` résolue par l'identité managée.

## 4. Client OAuth de l'agent (connecteur MCP Copilot Studio)

Le connecteur MCP de Copilot Studio (authentification OAuth 2.0 / Entra ID) a besoin de sa propre inscription.

```bash
CLIENT_APP_ID=$(az ad app create \
  --display-name "VertigoPark Maintenance MCP - connecteur agent" \
  --sign-in-audience AzureADMyOrg \
  --query appId -o tsv)
az ad sp create --id "$CLIENT_APP_ID"

# Permission déléguée vers le scope access_as_user de l'API, puis consentement admin
az ad app permission add --id "$CLIENT_APP_ID" \
  --api "$API_CLIENT_ID" --api-permissions "$SCOPE_ID=Scope"
az ad app permission admin-consent --id "$CLIENT_APP_ID"

# Secret du client (à saisir dans le connecteur, pas dans Azure)
az ad app credential reset --id "$CLIENT_APP_ID" --display-name copilot-studio --years 1 --query password -o tsv
```

Dans Copilot Studio : *Outils > Ajouter un outil > Model Context Protocol*, URL = `MCP_ENDPOINT`
(`azd env get-value MCP_ENDPOINT`), authentification OAuth 2.0 :
client ID = `$CLIENT_APP_ID`, secret ci-dessus,
authorization URL `https://login.microsoftonline.com/<TENANT_ID>/oauth2/v2.0/authorize`,
token URL `https://login.microsoftonline.com/<TENANT_ID>/oauth2/v2.0/token`,
refresh URL identique au token URL, scope `api://<API_CLIENT_ID>/access_as_user offline_access`.
Copilot Studio affiche alors l'**URL de redirection** du connecteur ; ajoutez-la au client :

```bash
az ad app update --id "$CLIENT_APP_ID" --web-redirect-uris "<redirect-uri-affichée-par-copilot-studio>"
```

(Si vous avez déjà d'autres redirect URIs, passez-les toutes : `--web-redirect-uris` remplace la liste.)

## 5. Déployer le code

```bash
azd up        # ou : azd deploy (infra déjà provisionnée)
azd env get-value MCP_ENDPOINT
```

`azd up` = `azd provision` + `azd deploy` ; il est idempotent et peut être relancé après tout changement.

## 6. Tester

```bash
APP_URI=$(azd env get-value SERVICE_MCP_URI)
curl -s "$APP_URI/health"            # {"status":"ok","version":"0.1.0"}
curl -si -X POST "$APP_URI/mcp" | head -n 1   # 401 attendu sans jeton
```

MCP Inspector (`npm run inspect`, transport *Streamable HTTP*, URL = `MCP_ENDPOINT`) : il faut un jeton
utilisateur pour l'API, par exemple :

```bash
az account get-access-token --scope "api://$API_CLIENT_ID/access_as_user" --query accessToken -o tsv
```

Si Azure CLI n'est pas pré-autorisé sur l'API, ajoutez-le (*Expose an API > Authorized client applications*,
client ID Azure CLI `04b07795-8ddb-461a-bbee-02f9e1bf7b46`) ou utilisez le client du connecteur.
Collez le jeton en *Bearer token* dans l'Inspector, puis listez les outils.

Logs : `az webapp log tail -g "$(azd env get-value AZURE_RESOURCE_GROUP)" -n "$(azd env get-value SERVICE_MCP_NAME)"`
ou Application Insights.

## 7. Droits Dataverse

Le serveur agit **avec l'identité de l'utilisateur** (OBO) : aucun utilisateur applicatif n'est créé.
Chaque utilisateur de l'agent doit donc être utilisateur de l'environnement Dataverse avec un **rôle de
sécurité** donnant accès aux tables VertigoPark (`tchinnin_vtgmnt_*`, solution `tchinnin_vtgmnt_Core`) (centre d'administration Power Platform >
Environnements > *env* > Paramètres > Utilisateurs > Gérer les rôles de sécurité). Les données visibles et
modifiables sont exactement celles de ses rôles.

## CI / déploiement GitHub

`.github/workflows/mcp-server.yml` : typecheck, tests, build (Node 22) et `az bicep build` à chaque PR/push
touchant `mcp/vertigo-maintenance/**`. Le job `deploy` ne tourne que sur `workflow_dispatch` avec `deploy=true`. Pour l'activer :
créez une inscription (ou identité managée) de déploiement avec un identifiant fédéré GitHub
(`repo:<org>/<repo>:environment:production`), rôles *Contributor* + *User Access Administrator* sur
l'abonnement, l'environnement GitHub `production` et les variables `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`,
`AZURE_SUBSCRIPTION_ID`, `AZURE_ENV_NAME`, `AZURE_LOCATION`, `DATAVERSE_URL`, `API_CLIENT_ID`.

## Valider hors ligne

```bash
az bicep build --file infra/main.bicep --stdout > /dev/null
```
