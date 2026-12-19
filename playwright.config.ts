// SPDX-License-Identifier: AGPL-3.0-or-later
import { defineConfig, devices } from "@playwright/test";

const url = "http://localhost:4173/color-dojang/";

export default defineConfig({
	testDir: "e2e",
	fullyParallel: true,
	forbidOnly: Boolean(process.env["CI"]),
	reporter: "list",
	use: {
		...devices["Desktop Chrome"],
		baseURL: url,
		trace: "retain-on-failure",
	},
	webServer: {
		command: "pnpm exec vite preview --port 4173 --strictPort",
		url,
	},
});
