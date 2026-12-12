import { defineConfig, devices } from "@playwright/test";

const port = 18181;

// Runs against the production build: `pnpm build` first.
export default defineConfig({
	testDir: "e2e",
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
	use: { baseURL: `http://127.0.0.1:${port}`, trace: "retain-on-failure" },
	projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
	webServer: {
		command: "rm -rf .e2e-data && node apps/server/src/main.ts",
		url: `http://127.0.0.1:${port}/api/v1/health`,
		env: { IDEA_MANAGER_PORT: String(port), IDEA_MANAGER_DATA_DIR: ".e2e-data", IDEA_MANAGER_LOG_LEVEL: "warn" },
		reuseExistingServer: false,
	},
});
