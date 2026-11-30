import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  // Tokens never reach the client; only the refresh error does
  interface Session extends DefaultSession {
    error?: "RefreshAccessTokenError";
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    accessToken?: string;
    refreshToken?: string;
    expiresAt?: number;
    error?: "RefreshAccessTokenError";
  }
}
