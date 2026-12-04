/**
 * Guard shared by the dev scripts: the seed scripts write to Firestore and `sepay:webhook` signs with
 * the webhook secret, so they must only ever run against the local emulator setup.
 * Plain Node TypeScript like the scripts themselves (no `@/` aliases, no app env helpers).
 */

/**
 * Stops unless every sign points to a local machine talking to the local emulator. Each check
 * alone would usually suffice; together they survive one misconfigured variable.
 */
export function assertLocalEnv(): { projectId: string; emulatorHost: string } {
  const env = process.env;
  const problems: string[] = [];

  // Deployed or CI environments: Vercel sets VERCEL, most CI providers set CI
  if (env.NODE_ENV === "production") problems.push("NODE_ENV is production");
  if (env.VERCEL) problems.push("running on Vercel");
  if (env.CI) problems.push("running in CI");

  // With FIRESTORE_EMULATOR_HOST set, the Admin SDK sends every call to the emulator instead of Google
  const emulatorHost = env.FIRESTORE_EMULATOR_HOST;
  const hostname = emulatorHost?.replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
  if (!emulatorHost) {
    problems.push("FIRESTORE_EMULATOR_HOST is not set");
  } else if (!["127.0.0.1", "localhost", "::1"].includes(hostname ?? "")) {
    problems.push(`FIRESTORE_EMULATOR_HOST "${emulatorHost}" is not on this machine`);
  }

  // `demo-` projects cannot exist in Firebase, so even a stray call cannot reach real data
  const projectId = env.FIREBASE_PROJECT_ID;
  if (!projectId?.startsWith("demo-")) problems.push("FIREBASE_PROJECT_ID does not start with `demo-`");

  // Service account credentials mean the env is set up for a real project
  if (env.FIREBASE_PRIVATE_KEY || env.FIREBASE_CLIENT_EMAIL) {
    problems.push("service account credentials are set (FIREBASE_PRIVATE_KEY / FIREBASE_CLIENT_EMAIL)");
  }

  if (problems.length > 0 || !projectId || !emulatorHost) {
    fail(`Refusing to run: this script is for the local emulator only.\n- ${problems.join("\n- ")}`);
  }
  return { projectId, emulatorHost };
}

export function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
