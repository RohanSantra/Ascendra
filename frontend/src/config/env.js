import { z } from "zod";

const environmentSchema = z.object({
  VITE_APP_NAME: z.string().trim().min(1).default("Ascendra"),
  VITE_APP_ENV: z
    .enum(["development", "test", "staging", "production"])
    .default("development"),
  VITE_API_BASE_URL: z
    .string()
    .url()
    .refine((value) => ["http:", "https:"].includes(new URL(value).protocol), {
      message: "API base URL must use HTTP or HTTPS."
    })
    .default("http://localhost:5000/api/v1")
});

const parsedEnvironment = environmentSchema.safeParse(import.meta.env);

if (!parsedEnvironment.success) {
  throw new Error(
    `Invalid frontend environment configuration:\n${z.treeifyError(parsedEnvironment.error)}`
  );
}

const values = parsedEnvironment.data;

export const appConfig = Object.freeze({
  name: values.VITE_APP_NAME,
  environment: values.VITE_APP_ENV,
  apiBaseUrl: values.VITE_API_BASE_URL.replace(/\/$/, "")
});
