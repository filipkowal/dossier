const vercelEnv = process.env.VERCEL_ENV || process.env.NEXT_PUBLIC_VERCEL_ENV;
// On Vercel, NODE_ENV is always "production". Use VERCEL_ENV to distinguish preview vs production.
const isProduction = vercelEnv
  ? vercelEnv === "production"
  : process.env.NODE_ENV === "production";

// Only for automated tests, which point the app at a local mock backend (tests/e2e).
// Baked in at build time because the login form calls the backend from the browser.
// Never set this on Vercel.
const testApiUrl = process.env.NEXT_PUBLIC_TEST_API_URL;

export const SERVER_URL =
  testApiUrl ||
  (isProduction
    ? "https://vertical.digitalent.cloud/api/dossier"
    : "https://merge.digitalent.cloud/api/dossier");
