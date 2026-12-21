// Interim Azure hosting for the portfolio while the AWS account (CloudFront/Amplify) is blocked.
// Deploys into an existing resource group:
//   - Azure Static Web App (Free plan): HTTPS, security headers from staticwebapp.config.json
//   - User-assigned managed identity that GitHub Actions signs in as through OIDC (no stored secrets)
//   - Federated credential trusting only this repo's main branch
//   - Contributor role on the Static Web App only (lets the workflow read the deploy token)
//
// Deploy (see README):
//   az deployment group create -g rg-portfolio-site -f infra/azure/site.bicep

@description('Static Web Apps Free is only offered in a few regions; eastus2 is the closest to Philadelphia.')
@allowed(['eastus2', 'centralus', 'westus2', 'westeurope', 'eastasia'])
param location string = 'eastus2'

param siteName string = 'gianluca-decristofaro'

@description('GitHub owner/repo whose main branch may deploy, in the form GitHub puts in its OIDC token: names with their immutable IDs (owner@id/repo@id), so a deleted-and-recreated repo with the same name cannot sign in.')
param githubRepo string = 'Gman4002@214655379/portfolio-website@1478438416'

resource site 'Microsoft.Web/staticSites@2023-12-01' = {
  name: siteName
  location: location
  sku: {
    name: 'Free'
    tier: 'Free'
  }
  properties: {
    // Deploys come from our own GitHub Actions workflow, not Azure's auto-generated one.
    provider: 'None'
    allowConfigFileUpdates: true
    stagingEnvironmentPolicy: 'Disabled'
  }
}

resource deployIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: '${siteName}-github-deploy'
  location: location
}

resource githubFederation 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = {
  parent: deployIdentity
  name: 'github-main'
  properties: {
    issuer: 'https://token.actions.githubusercontent.com'
    // Only workflow runs on main can sign in; no `environment:` in the job, or the subject changes.
    subject: 'repo:${githubRepo}:ref:refs/heads/main'
    audiences: ['api://AzureADTokenExchange']
  }
}

// Built-in Contributor role, scoped to this one Static Web App.
var contributorRoleId = 'b24988ac-6180-42a0-ab88-20f7382dd24c'

resource deployRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(site.id, deployIdentity.id, contributorRoleId)
  scope: site
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', contributorRoleId)
    principalId: deployIdentity.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

output siteUrl string = 'https://${site.properties.defaultHostname}'
output AZURE_CLIENT_ID string = deployIdentity.properties.clientId
output AZURE_TENANT_ID string = tenant().tenantId
output AZURE_SUBSCRIPTION_ID string = subscription().subscriptionId
output AZURE_STATIC_WEB_APP string = site.name
output AZURE_RESOURCE_GROUP string = resourceGroup().name
