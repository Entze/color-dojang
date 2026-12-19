// SPDX-License-Identifier: AGPL-3.0-or-later
import { defineConfig, devices } from "@playwright/test";

// Worktrees that test at the same time need different ports.
const port = process.env["E2E_PORT"] ?? "4173";
const url = `http://localhost:${port}/color-dojang/`;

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
		command: `pnpm exec vite preview --port ${port} --strictPort`,
		url,
	},
});
