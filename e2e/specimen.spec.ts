// SPDX-License-Identifier: AGPL-3.0-or-later
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const panel = (page: Page) =>
	page.getByRole("region", { name: "Trial", exact: true });
const specimen = (page: Page) => page.frameLocator("iframe:not([aria-hidden])");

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

test("changes of the palette do not fill the history of the browser", async ({
	page,
}) => {
	const before = await page.evaluate(() => history.length);
	const css = page.getByLabel("CSS color");
	for (const color of ["#111111", "#222222", "#123456"]) {
		await css.fill(color);
		await css.press("Enter");
	}
	await expect(specimen(page).getByRole("navigation")).toHaveCSS(
		"background-color",
		"rgb(18, 52, 86)",
	);
	expect(await page.evaluate(() => history.length)).toBe(before);
});

test("rapid clicks on a link do not leave the specimen empty", async ({
	page,
}) => {
	const link = specimen(page).getByRole("link", { name: "Products" });
	// Browsers pause an isolated frame while it is off screen.
	await page.locator(".stage").first().scrollIntoViewIfNeeded();
	await link.scrollIntoViewIfNeeded();
	const box = await link.boundingBox();
	if (!box) throw new Error("the link is not visible");
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	for (let round = 0; round < 5; round++) {
		for (let i = 0; i < 4; i++) {
			await page.mouse.down();
			await page.mouse.up();
			await page.waitForTimeout(5);
		}
		await expect(
			specimen(page).getByText("Set sail this summer"),
		).toBeVisible();
	}
});

test("text stays readable when the background is removed", async ({ page }) => {
	await page
		.getByRole("button", { name: "Remove background", exact: true })
		.click();
	const body = specimen(page).locator("body");
	await expect(body).toHaveCSS("background-color", "rgb(255, 255, 255)");
	await expect(body).toHaveCSS("color", "rgb(31, 42, 46)");
});

test("activated links change neither the history, the focus nor the specimen", async ({
	page,
	context,
}) => {
	await page.locator(".stage").first().scrollIntoViewIfNeeded();
	const before = await page.evaluate(() => history.length);
	const link = specimen(page).getByRole("link", { name: "Products" });
	for (let i = 0; i < 3; i++) await link.click();
	await link.focus();
	await page.keyboard.press("Enter");
	// A color that arrives in the specimen proves that the clicks are over.
	await page.getByLabel("CSS color").fill("#123456");
	await link.focus();
	await page.keyboard.press("Enter");
	await expect(page.locator("iframe:not([aria-hidden])")).toBeFocused();
	await expect(specimen(page).getByText("Set sail this summer")).toBeVisible();
	expect(await page.evaluate(() => history.length)).toBe(before);
	expect(context.pages()).toHaveLength(1);
});

test("no specimen is wider than a narrow frame", async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	const choice = panel(page).getByLabel("Specimen", { exact: true });
	const values = await choice
		.locator("option")
		.evaluateAll((options) =>
			options.map((o) => (o as HTMLOptionElement).value),
		);
	for (const value of values) {
		await choice.selectOption(value);
		const label = await choice.locator("option:checked").textContent();
		await expect(
			page.locator(
				`iframe[title="Specimen: ${label}, Normal"]:not([aria-hidden])`,
			),
		).toHaveCount(1);
		const excess = await specimen(page)
			.locator("html")
			.evaluate((html) => html.scrollWidth - html.clientWidth);
		expect(excess, value).toBeLessThanOrEqual(0);
	}
});
