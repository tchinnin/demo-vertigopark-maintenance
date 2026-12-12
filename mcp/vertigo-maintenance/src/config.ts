import { z } from "zod";

const Env = z
  .object({
    DATAVERSE_URL: z.url().transform((u) => u.replace(/\/+$/, "")),
    AUTH_MODE: z.enum(["obo", "local"]).default("obo"),
    TENANT_ID: z.string().optional(),
    API_CLIENT_ID: z.string().optional(),
    API_AUDIENCE: z.string().optional(),
    REQUIRED_SCOPE: z.string().default("access_as_user"),
    MANAGED_IDENTITY_CLIENT_ID: z.string().optional(),
    API_CLIENT_SECRET: z.string().optional(),
    PORT: z.coerce.number().int().default(3000),
    CORS_ORIGINS: z.string().default(""),
    PUBLIC_BASE_URL: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.AUTH_MODE === "obo") {
      for (const key of ["TENANT_ID", "API_CLIENT_ID"] as const) {
        if (!env[key]) ctx.addIssue({ code: "custom", path: [key], message: `${key} est requis en mode obo` });
      }
      if (!env.MANAGED_IDENTITY_CLIENT_ID && !env.API_CLIENT_SECRET) {
        ctx.addIssue({
          code: "custom",
          path: ["MANAGED_IDENTITY_CLIENT_ID"],
          message: "MANAGED_IDENTITY_CLIENT_ID ou API_CLIENT_SECRET est requis en mode obo",
        });
      }
    }
  });

export type Config = z.infer<typeof Env> & { corsOrigins: string[]; audience: string };

export function loadConfig(source: NodeJS.ProcessEnv = process.env): Config {
  const env = Env.parse(source);
  return {
    ...env,
    corsOrigins: env.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean),
    audience: env.API_AUDIENCE || (env.API_CLIENT_ID ? `api://${env.API_CLIENT_ID}` : ""),
  };
}
