// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";

const panel = (page: Page) =>
	page.getByRole("region", { name: "Export", exact: true });
const result = (page: Page) => panel(page).getByLabel("Result");

test.beforeEach(async ({ page }) => {
	await page.goto("./");
});

test("every schema and format can be chosen, and the browser reads the colors", async ({
	page,
}) => {
	for (const schema of ["OKLCH", "HWB", "HSL", "RGB"]) {
		await panel(page).getByLabel("Coordinates").selectOption(schema);
		await expect(result(page)).toHaveValue(
			new RegExp(`--primary: ${schema.toLowerCase()}\\(`),
		);
		const css = await result(page).inputValue();
		// The browser is the judge here, not our own parser.
		const seen = await page.evaluate((text) => {
			const value = /--primary: ([^;]+);/.exec(text)?.[1] ?? "";
			const canvas = document.createElement("canvas").getContext("2d");
			if (!canvas || !CSS.supports("color", value)) return undefined;
			canvas.fillStyle = value;
			canvas.fillRect(0, 0, 1, 1);
			return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
		}, css);
		expect(seen, schema).toEqual([47, 111, 94]);
	}
	await panel(page).getByLabel("Coordinates").selectOption("HSV");
	await expect(result(page)).toHaveValue(/CSS has no hsv/);
	await panel(page).getByLabel("Format").selectOption("JSON");
	await expect(result(page)).toHaveValue(/"schema": "hsv"/);
	await panel(page).getByLabel("Format").selectOption("SCSS variables");
	await expect(result(page)).toHaveValue(/\$primary: /);
});

test("the export follows the palette", async ({ page }) => {
	await page
		.getByRole("textbox", { name: "Name of color 3" })
		.fill("Main color");
	await page.getByRole("textbox", { name: "Name of color 3" }).press("Enter");
	await expect(result(page)).toHaveValue(/--main-color: /);
});

test("the export can be copied", async ({ page, context, browserName }) => {
	test.skip(
		browserName !== "chromium",
		"Only Chromium lets tests read the clipboard.",
	);
	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	await panel(page).getByRole("button", { name: "Copy" }).click();
	await expect(panel(page).getByText("Copied to the clipboard.")).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
		await result(page).inputValue(),
	);
});

test("the text is selected if the clipboard is not available", async ({
	page,
}) => {
	await page.evaluate(() => {
		Object.defineProperty(navigator, "clipboard", { value: undefined });
	});
	await panel(page).getByRole("button", { name: "Copy" }).click();
	await expect(panel(page).getByText("does not allow access")).toBeVisible();
	await expect(result(page)).toBeFocused();
});

test("the export can be downloaded", async ({ page }) => {
	await panel(page).getByLabel("Format").selectOption("JSON");
	const started = page.waitForEvent("download");
	await panel(page).getByRole("button", { name: "Download" }).click();
	const download = await started;
	expect(download.suggestedFilename()).toBe("my-palette.json");
	expect(await readFile(await download.path(), "utf8")).toBe(
		await result(page).inputValue(),
	);
});
