// Repli optionnel (useKeyVaultSecret=true) : Key Vault RBAC contenant le secret
// client de l'API. Le secret N'EST PAS créé ici : déposez-le après déploiement
// (az keyvault secret set --name api-client-secret ...).
param location string
param tags object
param name string
param tenantId string
@description('principalId de l\'identité managée autorisée à lire les secrets.')
param readerPrincipalId string
param secretName string = 'api-client-secret'

resource vault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: name
  location: location
  tags: tags
  properties: {
    tenantId: tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 7
    publicNetworkAccess: 'Enabled'
  }
}

// Key Vault Secrets User
var secretsUserRoleId = '4633458b-17de-408a-b874-0445c86b69e6'

resource secretsUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(vault.id, readerPrincipalId, secretsUserRoleId)
  scope: vault
  properties: {
    principalId: readerPrincipalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', secretsUserRoleId)
  }
}

output name string = vault.name
// URI sans version : App Service suit la dernière version du secret.
output clientSecretUri string = '${vault.properties.vaultUri}secrets/${secretName}'
