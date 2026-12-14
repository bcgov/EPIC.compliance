/// <reference types="cypress" />
import { OidcConfig } from "@/utils/config";

// Seeds the OIDC session that useAuth and the API client read.
export const login = (username: string, roles: string[] = []) => {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  const accessToken = [
    encode({ alg: "none" }),
    encode({ resource_access: { [OidcConfig.client_id]: { roles } } }),
    "sig",
  ].join(".");
  sessionStorage.setItem(
    `oidc.user:${OidcConfig.authority}:${OidcConfig.client_id}`,
    JSON.stringify({
      access_token: accessToken,
      token_type: "Bearer",
      profile: { sub: username, preferred_username: username },
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    })
  );
};
