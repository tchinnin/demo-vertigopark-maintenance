// Infrastructure du serveur MCP VertigoPark Maintenance (azd + Bicep).
// targetScope = subscription : le groupe de ressources rg-<env> est créé par ce modèle.
targetScope = 'subscription'

@minLength(1)
@maxLength(64)
@description('Nom de l\'environnement azd (AZURE_ENV_NAME), utilisé pour nommer les ressources.')
param environmentName string

@minLength(1)
@description('Région Azure de toutes les ressources (AZURE_LOCATION).')
param location string

@description('Nom du groupe de ressources. Vide = rg-<environmentName>.')
param resourceGroupName string = ''

@description('URL de l\'environnement Dataverse, ex. https://contoso.crm4.dynamics.com')
param dataverseUrl string

@description('Tenant Entra. Vide = tenant de l\'abonnement.')
param tenantId string = ''

@description('Application (client) ID de l\'inscription Entra de l\'API MCP.')
param apiClientId string

@description('Audience attendue dans les jetons. Vide = api://<apiClientId> (défaut applicatif).')
param apiAudience string = ''

@description('Scope délégué exigé dans les jetons.')
param requiredScope string = 'access_as_user'

@description('Origines CORS autorisées, séparées par des virgules.')
param corsOrigins string = 'https://*.widget-renderer.usercontent.microsoft'

@description('Repli : lire API_CLIENT_SECRET depuis un Key Vault au lieu de l\'identifiant fédéré. Le secret est déposé à la main après déploiement.')
param useKeyVaultSecret bool = false

@description('SKU du plan App Service.')
param appServicePlanSku string = 'B1'

var abbrs = {
  plan: 'asp-'
  web: 'app-'
  identity: 'id-'
  logs: 'log-'
  appInsights: 'appi-'
  keyVault: 'kv-'
}
var resourceToken = toLower(uniqueString(subscription().id, environmentName, location))
var tags = { 'azd-env-name': environmentName }
var effectiveTenantId = empty(tenantId) ? tenant().tenantId : tenantId

resource rg 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: !empty(resourceGroupName) ? resourceGroupName : 'rg-${environmentName}'
  location: location
  tags: tags
}

module monitoring 'modules/monitoring.bicep' = {
  name: 'monitoring'
  scope: rg
  params: {
    location: location
    tags: tags
    logAnalyticsName: '${abbrs.logs}${resourceToken}'
    appInsightsName: '${abbrs.appInsights}${resourceToken}'
  }
}

module identity 'modules/identity.bicep' = {
  name: 'identity'
  scope: rg
  params: {
    location: location
    tags: tags
    name: '${abbrs.identity}mcp-${resourceToken}'
  }
}

module keyVault 'modules/keyvault.bicep' = if (useKeyVaultSecret) {
  name: 'keyvault'
  scope: rg
  params: {
    location: location
    tags: tags
    name: '${abbrs.keyVault}${resourceToken}'
    tenantId: effectiveTenantId
    readerPrincipalId: identity.outputs.principalId
  }
}

module web 'modules/appservice.bicep' = {
  name: 'web'
  scope: rg
  params: {
    location: location
    tags: tags
    planName: '${abbrs.plan}${resourceToken}'
    appName: '${abbrs.web}mcp-${resourceToken}'
    sku: appServicePlanSku
    identityId: identity.outputs.id
    identityClientId: identity.outputs.clientId
    appInsightsConnectionString: monitoring.outputs.appInsightsConnectionString
    dataverseUrl: dataverseUrl
    tenantId: effectiveTenantId
    apiClientId: apiClientId
    apiAudience: apiAudience
    requiredScope: requiredScope
    corsOrigins: corsOrigins
    clientSecretUri: useKeyVaultSecret ? keyVault!.outputs.clientSecretUri : ''
  }
}

output AZURE_LOCATION string = location
output AZURE_TENANT_ID string = effectiveTenantId
output AZURE_RESOURCE_GROUP string = rg.name
output SERVICE_MCP_NAME string = web.outputs.name
output SERVICE_MCP_URI string = web.outputs.uri
output MCP_ENDPOINT string = '${web.outputs.uri}/mcp'
output MANAGED_IDENTITY_CLIENT_ID string = identity.outputs.clientId
output MANAGED_IDENTITY_PRINCIPAL_ID string = identity.outputs.principalId
output KEY_VAULT_NAME string = useKeyVaultSecret ? keyVault!.outputs.name : ''
