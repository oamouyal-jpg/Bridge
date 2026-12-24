import { defineConfig } from "@playwright/test";

/**
 * Runs the built app against a fake AI, with its own throwaway database.
 * Nothing here touches the live site, real rooms or the OpenAI account.
 * `npm test` builds first. Uses the installed Edge; on other machines set
 * BRIDGE_TEST_CHANNEL (for example "chrome").
 */
const PORT = 3012;
const AI_PORT = 3998;

export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 3,
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: process.env.BRIDGE_TEST_CHANNEL ?? "msedge",
    screenshot: "only-on-failure",
  },
  webServer: [
    { command: `node tests/fake-ai.mjs ${AI_PORT}`, url: `http://localhost:${AI_PORT}/log` },
    {
      command: `node node_modules/next/dist/bin/next start -p ${PORT}`,
      url: `http://localhost:${PORT}/api/health`,
      env: {
        OPENAI_BASE_URL: `http://localhost:${AI_PORT}/v1`,
        OPENAI_API_KEY: "fake",
        RESEND_API_KEY: "",
        BRIDGE_DB_PATH: `node_modules/.cache/bridge-test/${Date.now()}.db`,
        BRIDGE_FREE_MODE: "true",
        BRIDGE_REMINDERS: "off",
        BRIDGE_FOLLOWUP_HOURS: "0",
        BRIDGE_LEARN_EVERY: "100000",
      },
    },
  ],
});
