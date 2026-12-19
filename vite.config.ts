// SPDX-License-Identifier: AGPL-3.0-or-later
import { defineConfig } from "vitest/config";

export default defineConfig({
	base: "/color-dojang/",
	build: { target: "es2022" },
	test: { include: ["{src,tooling}/**/*.test.ts"] },
});
