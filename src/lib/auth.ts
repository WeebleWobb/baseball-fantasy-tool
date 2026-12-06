import type { NextAuthOptions, Session } from "next-auth";
import type { OAuthConfig } from "next-auth/providers/oauth";
import type { JWT } from "next-auth/jwt";
import { jwtDecode } from "jwt-decode";
import type { YahooProfile } from "@/types/auth";
import { parseYahooTokenResponse, yahooIdTokenSchema } from "@/lib/schemas/auth";
import { getEnv } from "@/lib/schemas/env";
import {
  YAHOO_TOKEN_URL,
  YahooRefreshError,
  isAccessTokenFresh,
  refreshYahooAccessToken,
  yahooBasicAuthHeader,
} from "@/lib/yahoo-oauth";

export const authOptions: NextAuthOptions = {
  providers: [
    {
      id: "yahoo",
      name: "Yahoo",
      type: "oauth",
      authorization: {
        url: "https://api.login.yahoo.com/oauth2/request_auth",
        params: {
          response_type: "code",
          scope: "openid fspt-r",
          redirect_uri: `${process.env.NEXTAUTH_URL}/api/auth/callback/yahoo`,
        },
      },
      token: {
        url: YAHOO_TOKEN_URL,
        async request({ params }) {
          const redirectUri = `${getEnv().NEXTAUTH_URL}/api/auth/callback/yahoo`;

          const response = await fetch(YAHOO_TOKEN_URL, {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
              Authorization: yahooBasicAuthHeader(),
            },
            body: new URLSearchParams({
              grant_type: "authorization_code",
              code: params.code || "",
              redirect_uri: redirectUri,
            } as Record<string, string>),
          });
          
          const data = await response.json();
          const result = parseYahooTokenResponse(data);

          if (!result.success) {
            throw new Error(result.error.error_description || result.error.error);
          }

          return { tokens: result.tokens };
        },
      },
      clientId: process.env.YAHOO_CLIENT_ID,
      clientSecret: process.env.YAHOO_CLIENT_SECRET,
      checks: ["state"],
      profile(profile: YahooProfile, tokens: { id_token?: string }) {
        if (tokens.id_token) {
          const decoded = jwtDecode(tokens.id_token);
          const idToken = yahooIdTokenSchema.parse(decoded);
          return {
            id: idToken.sub,
            name: idToken.sub, // Yahoo doesn't provide name in ID token
            email: undefined,
            image: undefined,
          };
        }
        return {
          id: profile.sub,
          name: profile.name,
          email: profile.email,
          image: profile.picture,
        };
      },
    } as OAuthConfig<YahooProfile>,
  ],
  callbacks: {
    async jwt({ token, account }) {
      // Persist the OAuth access_token and refresh_token to the token right after signin
      if (account) {
        token.accessToken = account.access_token;
        token.refreshToken = account.refresh_token;
        token.expiresAt = account.expires_at;
      }

      // Return previous token while it has more than the refresh buffer left
      if (isAccessTokenFresh(token.expiresAt)) {
        return token;
      }

      // Access token is expired or about to expire, try to refresh it
      if (token.refreshToken) {
        try {
          const refreshed = await refreshYahooAccessToken(token.refreshToken);
          return {
            ...token,
            accessToken: refreshed.accessToken,
            refreshToken: refreshed.refreshToken ?? token.refreshToken,
            expiresAt: refreshed.expiresAt,
            error: undefined,
          };
        } catch (error) {
          if (error instanceof YahooRefreshError && error.terminal) {
            // Yahoo rejected the refresh token; the client signs the user out
            return { ...token, error: "RefreshAccessTokenError" as const };
          }
          // Transient failure (network, 429, 5xx): keep the current tokens so the next request retries
          return token;
        }
      }

      return token;
    },
    async session({ session, token }: { session: Session; token: JWT }) {
      // Tokens stay in the encrypted JWT cookie; only the refresh error reaches the client
      session.error = token.error;
      return session;
    },
  },
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/auth/signin",
    error: "/auth/error",
  },
  events: {
    async signOut({ token }: { token: JWT | null }) {
      // Revoke Yahoo session
      if (token?.accessToken) {
        try {
          await fetch("https://api.login.yahoo.com/oauth2/revoke", {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded",
              Authorization: yahooBasicAuthHeader(),
            },
            body: new URLSearchParams({
              token: token.accessToken,
            }),
          });
        } catch (error) {
          console.error("Error revoking Yahoo token:", error);
        }
      }
    }
  }
}; 