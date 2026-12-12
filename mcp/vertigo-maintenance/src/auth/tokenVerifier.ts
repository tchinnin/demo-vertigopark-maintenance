import { createRemoteJWKSet, jwtVerify } from "jose";
import type { AuthInfo, OAuthTokenVerifier } from "@modelcontextprotocol/server";
import type { Config } from "../config.js";

/**
 * Vérifie le jeton Entra présenté par l'agent : signature (JWKS du tenant),
 * émetteur, audience (l'API du serveur MCP) et scope délégué.
 */
export function createEntraTokenVerifier(config: Config): OAuthTokenVerifier {
  const tenant = config.TENANT_ID!;
  const jwks = createRemoteJWKSet(new URL(`https://login.microsoftonline.com/${tenant}/discovery/v2.0/keys`));
  const audiences = [config.audience, config.API_CLIENT_ID!].filter(Boolean);
  const issuers = [`https://login.microsoftonline.com/${tenant}/v2.0`, `https://sts.windows.net/${tenant}/`];

  return {
    async verifyAccessToken(token: string): Promise<AuthInfo> {
      const { payload } = await jwtVerify(token, jwks, { audience: audiences, issuer: issuers });
      const scopes = typeof payload.scp === "string" ? payload.scp.split(" ") : [];
      if (!scopes.includes(config.REQUIRED_SCOPE)) {
        throw new Error(`Scope ${config.REQUIRED_SCOPE} manquant`);
      }
      return {
        token,
        clientId: String(payload.azp ?? payload.appid ?? ""),
        scopes,
        expiresAt: payload.exp,
        extra: { oid: payload.oid, upn: payload.preferred_username ?? payload.upn },
      };
    },
  };
}
