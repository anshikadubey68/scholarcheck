import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./prisma";
import bcrypt from "bcryptjs";
import { headers } from "next/headers";

const cleanEnv = (value?: string) =>
  value?.trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "");

const resolvedBaseURL =
  cleanEnv(process.env.BETTER_AUTH_URL) ||
  cleanEnv(process.env.NEXT_PUBLIC_APP_URL) ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${cleanEnv(process.env.VERCEL_PROJECT_PRODUCTION_URL)}`
    : undefined) ||
  "http://localhost:3000";

const googleClientId = cleanEnv(process.env.GOOGLE_CLIENT_ID);
const googleClientSecret = cleanEnv(process.env.GOOGLE_CLIENT_SECRET);
const githubClientId = cleanEnv(process.env.GITHUB_CLIENT_ID);
const githubClientSecret = cleanEnv(process.env.GITHUB_CLIENT_SECRET);

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  secret: process.env.BETTER_AUTH_SECRET || process.env.JWT_SECRET || "scholarcheck-default-fallback-secret-key-32chars-min",
  baseURL: resolvedBaseURL,
  trustedOrigins: Array.from(
    new Set(
      [
        "http://localhost:3000",
        resolvedBaseURL,
        cleanEnv(process.env.BETTER_AUTH_URL),
        cleanEnv(process.env.NEXT_PUBLIC_APP_URL),
      ].filter((origin): origin is string => Boolean(origin))
    )
  ),
  emailAndPassword: {
    enabled: true,
    password: {
      hash: async (password: string) => bcrypt.hash(password, 10),
      verify: async ({ password, hash }: { password: string; hash: string }) => bcrypt.compare(password, hash),
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "student",
      },
    },
  },
  socialProviders: {
    ...(googleClientId && googleClientSecret
      ? {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
          },
        }
      : {}),
    ...(githubClientId && githubClientSecret
      ? {
          github: {
            clientId: githubClientId,
            clientSecret: githubClientSecret,
          },
        }
      : {}),
  },
});

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role?: string;
}

export async function getCurrentUser(): Promise<SessionPayload | null> {
  try {
    const reqHeaders = await headers();
    const session = await auth.api.getSession({
      headers: reqHeaders,
    });
    if (session?.user) {
      return {
        userId: session.user.id,
        email: session.user.email,
        name: session.user.name,
        role: ((session.user as Record<string, unknown>).role as string) || "student",
      };
    }

    return null;
  } catch {
    return null;
  }
}
