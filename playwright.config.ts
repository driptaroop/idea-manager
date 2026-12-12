import { defineConfig, devices } from "@playwright/test";

const port = 18181;
/** A second server with an API token set, for the token prompt flow (e2e/api-token.spec.ts). */
export const AUTH_PORT = 18182;
export const AUTH_TOKEN = "e2e-test-token";

// Runs against the production build: `pnpm build` first.
export default defineConfig({
	testDir: "e2e",
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
	use: { baseURL: `http://127.0.0.1:${port}`, trace: "retain-on-failure" },
	projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
	webServer: [
		{
			command: "rm -rf .e2e-data && node apps/server/src/main.ts",
			url: `http://127.0.0.1:${port}/api/v1/health`,
			env: { IDEA_MANAGER_PORT: String(port), IDEA_MANAGER_DATA_DIR: ".e2e-data", IDEA_MANAGER_LOG_LEVEL: "warn" },
			reuseExistingServer: false,
		},
		{
			command: "rm -rf .e2e-data-auth && node apps/server/src/main.ts",
			url: `http://127.0.0.1:${AUTH_PORT}/api/v1/health`,
			env: {
				IDEA_MANAGER_PORT: String(AUTH_PORT),
				IDEA_MANAGER_DATA_DIR: ".e2e-data-auth",
				IDEA_MANAGER_LOG_LEVEL: "warn",
				IDEA_MANAGER_API_TOKEN: AUTH_TOKEN,
			},
			reuseExistingServer: false,
		},
	],
});
