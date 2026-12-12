// Plan App Service Linux + Web App Node 22 hébergeant le serveur MCP.
param location string
param tags object
param planName string
param appName string
param sku string = 'B1'

@description('Resource ID de l\'identité managée user-assigned.')
param identityId string
@description('clientId de l\'identité managée (MANAGED_IDENTITY_CLIENT_ID).')
param identityClientId string
param appInsightsConnectionString string

param dataverseUrl string
param tenantId string
param apiClientId string
param apiAudience string = ''
param requiredScope string = 'access_as_user'
param corsOrigins string

@description('URI Key Vault du secret client (repli). Vide = identifiant fédéré via l\'identité managée.')
param clientSecretUri string = ''

var useSecret = !empty(clientSecretUri)

resource plan 'Microsoft.Web/serverfarms@2024-04-01' = {
  name: planName
  location: location
  tags: tags
  kind: 'linux'
  sku: { name: sku }
  properties: {
    reserved: true
  }
}

var baseSettings = {
  DATAVERSE_URL: dataverseUrl
  AUTH_MODE: 'obo'
  TENANT_ID: tenantId
  API_CLIENT_ID: apiClientId
  API_AUDIENCE: apiAudience
  REQUIRED_SCOPE: requiredScope
  CORS_ORIGINS: corsOrigins
  APPLICATIONINSIGHTS_CONNECTION_STRING: appInsightsConnectionString
  // Build fait par azd/CI ; le zip (avec node_modules) est monté tel quel.
  SCM_DO_BUILD_DURING_DEPLOYMENT: 'false'
  ENABLE_ORYX_BUILD: 'false'
  WEBSITE_RUN_FROM_PACKAGE: '1'
}
// L'application privilégie MANAGED_IDENTITY_CLIENT_ID s'il est défini : en mode
// secret, on ne le pose donc pas, sinon le secret serait ignoré.
var authSettings = useSecret
  ? { API_CLIENT_SECRET: '@Microsoft.KeyVault(SecretUri=${clientSecretUri})' }
  : { MANAGED_IDENTITY_CLIENT_ID: identityClientId }

resource web 'Microsoft.Web/sites@2024-04-01' = {
  name: appName
  location: location
  tags: union(tags, { 'azd-service-name': 'mcp' })
  kind: 'app,linux'
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${identityId}': {} }
  }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    clientAffinityEnabled: false
    keyVaultReferenceIdentity: identityId
    siteConfig: {
      linuxFxVersion: 'NODE|22-lts'
      appCommandLine: 'node server.mjs'
      alwaysOn: true
      http20Enabled: true
      minTlsVersion: '1.2'
      scmMinTlsVersion: '1.2'
      ftpsState: 'Disabled'
      healthCheckPath: '/health'
    }
  }
}

resource appSettings 'Microsoft.Web/sites/config@2024-04-01' = {
  parent: web
  name: 'appsettings'
  properties: union(baseSettings, authSettings)
}

resource logsConfig 'Microsoft.Web/sites/config@2024-04-01' = {
  parent: web
  name: 'logs'
  properties: {
    applicationLogs: { fileSystem: { level: 'Information' } }
    httpLogs: { fileSystem: { enabled: true, retentionInDays: 3, retentionInMb: 35 } }
  }
}

// Désactive l'authentification basique FTP/SCM (azd déploie via Entra).
resource ftpPolicy 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2024-04-01' = {
  parent: web
  name: 'ftp'
  properties: { allow: false }
}

resource scmPolicy 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2024-04-01' = {
  parent: web
  name: 'scm'
  properties: { allow: false }
}

output name string = web.name
output uri string = 'https://${web.properties.defaultHostName}'
