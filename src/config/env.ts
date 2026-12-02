import dotenv from "dotenv";
import { randomBytes } from "node:crypto";
import { open, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";

const backendRoot = resolve(__dirname, "../../");
const persistedJwtSecretPath = resolve(backendRoot, ".jwt-secret");
const exampleJwtSecret = "82a6d1cbf7e4a0c9190da393791388160567c836a526eacb70f96951e9e2e504";
const hostedAdminOrigin = "https://bulls-admin.pxxl.click";

dotenv.config({ path: resolve(backendRoot, ".env") });

const optionalNonEmpty = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().optional(),
);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().min(1).default("mongodb://127.0.0.1:27017/boutique_store"),
  JWT_SECRET: z.preprocess(
    (value) => (value === "" || value === exampleJwtSecret ? undefined : value),
    z.string().min(32, "JWT_SECRET must be at least 32 characters").optional(),
  ),
  FRONTEND_ORIGINS: z
    .string()
    .default(
      `http://localhost:3000,http://localhost:5174,https://bulls-empire.pxxl.click,${hostedAdminOrigin}`,
    ),
  STORE_NAME: z.string().min(1).default("My Boutique"),
  STORE_DESCRIPTION: z.string().default(""),
  STORE_EMAIL: optionalNonEmpty.pipe(z.string().email().optional()),
  STORE_PHONE: z.string().default(""),
  STORE_WHATSAPP: z.string().default(""),
  STORE_ADDRESS: z.string().default(""),
  STORE_ANNOUNCEMENT: z.string().default(""),
  STORE_DELIVERY_FEE_KES: z.coerce.number().int().min(0).default(0),
  STORE_FREE_DELIVERY_FROM_KES: z.preprocess(
    (value) => (value === "" || value === undefined ? undefined : value),
    z.coerce.number().int().min(0).optional(),
  ),
  STORE_PICKUP_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  MPESA_ENVIRONMENT: z.enum(["sandbox", "production"]).default("sandbox"),
  MPESA_CONSUMER_KEY: optionalNonEmpty,
  MPESA_CONSUMER_SECRET: optionalNonEmpty,
  MPESA_SHORTCODE: optionalNonEmpty,
  MPESA_PASSKEY: optionalNonEmpty,
  MPESA_CALLBACK_URL: optionalNonEmpty,
  MPESA_CALLBACK_TOKEN: optionalNonEmpty.pipe(z.string().min(32).optional()),
  MPESA_TRANSACTION_TYPE: z
    .enum(["CustomerPayBillOnline", "CustomerBuyGoodsOnline"])
    .default("CustomerPayBillOnline"),
  MPESA_ACCOUNT_REFERENCE: z.string().min(1).default("Boutique"),
}).superRefine((config, context) => {
  if (!config.MPESA_CALLBACK_URL) return;
  let callbackUrl: URL;
  try {
    callbackUrl = new URL(config.MPESA_CALLBACK_URL);
  } catch {
    context.addIssue({
      code: "custom",
      path: ["MPESA_CALLBACK_URL"],
      message: "Must be a valid public HTTPS URL.",
    });
    return;
  }
  if (callbackUrl.protocol !== "https:") {
    context.addIssue({
      code: "custom",
      path: ["MPESA_CALLBACK_URL"],
      message: "Must use HTTPS.",
    });
  }
  if (
    config.MPESA_CALLBACK_TOKEN &&
    callbackUrl.searchParams.get("token") !== config.MPESA_CALLBACK_TOKEN
  ) {
    context.addIssue({
      code: "custom",
      path: ["MPESA_CALLBACK_URL"],
      message: "The callback URL token must match MPESA_CALLBACK_TOKEN.",
    });
  }
});

const result = envSchema.safeParse(process.env);
if (!result.success) {
  const issues = result.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("\n");
  throw new Error(`Invalid environment configuration:\n${issues}`);
}

export const env = {
  ...result.data,
  frontendOrigins: [
    ...new Set([
      ...result.data.FRONTEND_ORIGINS.split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
      hostedAdminOrigin,
    ]),
  ],
};

export function requireJwtSecret(): string {
  if (!env.JWT_SECRET) {
    throw new Error(
      "JWT_SECRET is required to start the API. Copy backend/.env.example to backend/.env and set JWT_SECRET to a random value of at least 32 characters.",
    );
  }
  return env.JWT_SECRET;
}

function isFileSystemError(
  error: unknown,
  code: string,
): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === code;
}

async function readPersistedJwtSecret(waitForWrite = false): Promise<string | undefined> {
  const attempts = waitForWrite ? 20 : 1;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const secret = (await readFile(persistedJwtSecretPath, "utf8")).trim();
      if (secret.length >= 32) return secret;
      if (!waitForWrite) {
        throw new Error(
          `The saved development JWT secret at ${persistedJwtSecretPath} is invalid. Remove or repair that file.`,
        );
      }
    } catch (error) {
      if (isFileSystemError(error, "ENOENT")) return undefined;
      throw error;
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 50));
  }
  throw new Error(`Could not read the generated JWT secret at ${persistedJwtSecretPath}.`);
}

function useJwtSecret(secret: string): string {
  env.JWT_SECRET = secret;
  process.env.JWT_SECRET = secret;
  return secret;
}

export async function ensureJwtSecret(): Promise<string> {
  if (env.JWT_SECRET) return env.JWT_SECRET;
  if (env.NODE_ENV !== "development") return requireJwtSecret();

  const existingSecret = await readPersistedJwtSecret();
  if (existingSecret) return useJwtSecret(existingSecret);

  const generatedSecret = randomBytes(32).toString("hex");
  try {
    const file = await open(persistedJwtSecretPath, "wx", 0o600);
    try {
      await file.writeFile(`${generatedSecret}\n`, "utf8");
      await file.sync();
    } finally {
      await file.close();
    }
    console.log(`Created a persistent development JWT secret at ${persistedJwtSecretPath}.`);
    return useJwtSecret(generatedSecret);
  } catch (error) {
    if (!isFileSystemError(error, "EEXIST")) throw error;
    const winningSecret = await readPersistedJwtSecret(true);
    if (!winningSecret) {
      throw new Error(`Could not read the generated JWT secret at ${persistedJwtSecretPath}.`);
    }
    return useJwtSecret(winningSecret);
  }
}
