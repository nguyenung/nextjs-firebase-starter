import type { z } from "zod";

type EnvSource = Record<string, string | undefined>;

/**
 * Validates env against a schema. On failure the error lists only the variable names,
 * never their values, so secrets do not end up in logs.
 */
export function parseEnv<T extends z.ZodType>(schema: T, source: EnvSource, label: string): z.infer<T> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(`Invalid ${label} environment variables: ${names.join(", ")}`);
  }
  return result.data;
}
