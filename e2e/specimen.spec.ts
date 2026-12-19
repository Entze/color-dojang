// SPDX-License-Identifier: AGPL-3.0-or-later
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const panel = (page: Page) =>
	page.getByRole("region", { name: "Trial", exact: true });
const specimen = (page: Page) => page.frameLocator("iframe");

test.beforeEach(async ({ page }) => {
	await page.goto("./");
});

test("every specimen can be chosen and shows its content", async ({ page }) => {
	const choice = panel(page).getByLabel("Specimen", { exact: true });
	for (const [label, text] of [
		["Buttons", "Upgrade"],
		["Form", "E-mail"],
		["Alerts", "The payment failed."],
		["Navigation", "Products"],
		["Table", "Overdue"],
		["Chart", "Sails"],
		["Landing page", "Set sail this summer"],
		["Article", "How to read the tides"],
		["Dashboard", "Sales per quarter"],
	] as const) {
		await choice.selectOption(label);
		await expect(specimen(page).getByText(text).first()).toBeVisible();
	}
});

test("the specimen follows the palette", async ({ page }) => {
	const nav = specimen(page).getByRole("navigation");
	await expect(nav).toHaveCSS("background-color", "rgb(47, 111, 94)");
	await page.getByLabel("CSS color").fill("#123456");
	await page.getByLabel("CSS color").press("Enter");
	await expect(nav).toHaveCSS("background-color", "rgb(18, 52, 86)");
});

test("colors can be assigned to roles", async ({ page }) => {
	const body = specimen(page).locator("body");
	const background = panel(page).getByLabel("Background");
	await background.selectOption("text");
	await panel(page)
		.getByLabel("Text", { exact: true })
		.selectOption("background");
	await expect(body).toHaveCSS("background-color", "rgb(31, 42, 46)");
	await expect(body).toHaveCSS("color", "rgb(247, 245, 240)");
	await page.getByRole("button", { name: "Remove text", exact: true }).click();
	await expect(background).toHaveValue("");
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(body).toHaveCSS("background-color", "rgb(31, 42, 46)");
});

test("links in a specimen lead nowhere", async ({ page }) => {
	const before = page.url();
	await specimen(page).getByRole("link", { name: "Products" }).click();
	await expect(specimen(page).getByText("Set sail this summer")).toBeVisible();
	expect(page.url()).toBe(before);
});

test("the page has no policy violations, is accessible and fits narrow screens", async ({
	page,
}) => {
	const problems: string[] = [];
	page.on("console", (message) => {
		if (message.text().includes("Content Security Policy"))
			problems.push(message.text());
	});
	await page.setViewportSize({ width: 320, height: 640 });
	await page.reload();
	await expect(specimen(page).getByRole("navigation")).toBeVisible();
	// The colors inside of the frame are the user's, so they are not judged here.
	const { violations } = await new AxeBuilder({ page })
		.exclude("iframe")
		.analyze();
	expect(violations).toEqual([]);
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= window.innerWidth,
		),
	).toBe(true);
	expect(problems).toEqual([]);
});
