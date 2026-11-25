import { startMockBackend } from "./mock-backend";

// Playwright runs the returned function as the global teardown.
export default async function globalSetup() {
  return startMockBackend();
}
