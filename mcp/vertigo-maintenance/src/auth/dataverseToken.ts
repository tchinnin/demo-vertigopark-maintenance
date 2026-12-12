import { ConfidentialClientApplication } from "@azure/msal-node";
import { AzureCliCredential, ManagedIdentityCredential } from "@azure/identity";
import type { Config } from "../config.js";

/** Fournit un jeton Dataverse pour l'utilisateur à l'origine de la requête MCP. */
export type DataverseTokenProvider = (userToken: string | undefined) => Promise<string>;

export function createDataverseTokenProvider(config: Config): DataverseTokenProvider {
  const scope = `${config.DATAVERSE_URL}/.default`;

  if (config.AUTH_MODE === "local") {
    // Développement : le jeton de `az login` du développeur, sans échange OBO.
    const cli = new AzureCliCredential();
    return async () => {
      const t = await cli.getToken(scope);
      return t.token;
    };
  }

  // Production : on-behalf-of. L'inscription de l'API s'authentifie soit avec
  // l'identité managée de l'App Service déclarée comme identifiant fédéré
  // (aucun secret), soit avec un secret client en repli.
  const mi = config.MANAGED_IDENTITY_CLIENT_ID
    ? new ManagedIdentityCredential({ clientId: config.MANAGED_IDENTITY_CLIENT_ID })
    : undefined;
  const cca = new ConfidentialClientApplication({
    auth: {
      clientId: config.API_CLIENT_ID!,
      authority: `https://login.microsoftonline.com/${config.TENANT_ID}`,
      ...(mi
        ? {
            clientAssertion: async () =>
              (await mi.getToken("api://AzureADTokenExchange/.default")).token,
          }
        : { clientSecret: config.API_CLIENT_SECRET! }),
    },
  });

  return async (userToken) => {
    if (!userToken) throw new Error("Requête non authentifiée");
    // MSAL met en cache le jeton obtenu, indexé par le jeton utilisateur.
    const result = await cca.acquireTokenOnBehalfOf({ oboAssertion: userToken, scopes: [scope] });
    if (!result?.accessToken) throw new Error("Échange on-behalf-of sans jeton Dataverse");
    return result.accessToken;
  };
}
