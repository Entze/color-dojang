// SPDX-License-Identifier: AGPL-3.0-or-later
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const SCHEMAS = {
	OKLCH: ["Lightness (%)", "Chroma", "Hue (°)"],
	HWB: ["Hue (°)", "Whiteness (%)", "Blackness (%)"],
	HSL: ["Hue (°)", "Saturation (%)", "Lightness (%)"],
	HSV: ["Hue (°)", "Saturation (%)", "Value (%)"],
	RGB: ["Red", "Green", "Blue"],
};

test.beforeEach(async ({ page }) => {
	await page.goto("./");
});

test("every schema has a slider and a number for each coordinate", async ({
	page,
}) => {
	for (const [schema, names] of Object.entries(SCHEMAS)) {
		await page.getByLabel("Coordinate schema").selectOption(schema);
		await expect(page.locator(".coordinates").getByRole("slider")).toHaveCount(
			3,
		);
		for (const name of names) {
			await expect(
				page.getByRole("slider", { name: `${name} slider` }),
			).toBeVisible();
			await expect(
				page.getByRole("spinbutton", { name, exact: true }),
			).toBeVisible();
		}
	}
});

test("the color follows the coordinates and survives a change of schema", async ({
	page,
}) => {
	const css = page.getByLabel("CSS color");
	const schema = page.getByLabel("Coordinate schema");
	await schema.selectOption("RGB");
	await page.getByRole("spinbutton", { name: "Red" }).fill("255");
	await page.getByRole("spinbutton", { name: "Green" }).fill("128");
	await page.getByRole("spinbutton", { name: "Blue" }).fill("0");
	await expect(css).toHaveValue("#ff8000");
	await expect(page.locator(".swatch")).toHaveCSS(
		"background-color",
		"rgb(255, 128, 0)",
	);
	await schema.selectOption("HSV");
	await expect(css).toHaveValue("#ff8000");
	await expect(page.getByRole("spinbutton", { name: "Hue" })).toHaveValue("30");
	await expect(page.getByRole("spinbutton", { name: "Value" })).toHaveValue(
		"100",
	);
});

test("sliders work with the keyboard and do not move each other", async ({
	page,
}) => {
	const chroma = page.getByRole("spinbutton", { name: "Chroma" });
	const before = await chroma.inputValue();
	const lightness = page.getByRole("slider", { name: "Lightness" });
	await lightness.focus();
	for (let i = 0; i < 20; i++) await page.keyboard.press("ArrowLeft");
	await expect(lightness).toBeFocused();
	await expect(chroma).toHaveValue(before);
	await expect(page.getByLabel("CSS color")).not.toHaveValue("#2f6f5e");
});

test("CSS notation is accepted, and other text is explained", async ({
	page,
}) => {
	const css = page.getByLabel("CSS color");
	await css.fill("rebeccapurple");
	await css.press("Enter");
	await expect(css).toHaveValue("#663399");
	await css.fill("nonsense");
	await css.press("Enter");
	await expect(page.locator(".color-editor").getByRole("status")).toContainText(
		"cannot be read as an opaque color",
	);
	await expect(page.locator(".swatch")).toHaveCSS(
		"background-color",
		"rgb(102, 51, 153)",
	);
});

test("the user is told when a color had to be moved into sRGB", async ({
	page,
}) => {
	const status = page.locator(".color-editor").getByRole("status");
	await page.getByRole("spinbutton", { name: "Chroma" }).fill("0.33");
	await expect(status).toContainText("nearest displayable color");
	await page.getByRole("spinbutton", { name: "Chroma" }).fill("0.01");
	await expect(status).toBeEmpty();
	await page.getByLabel("CSS color").fill("color(display-p3 0 1 0)");
	await page.getByLabel("CSS color").press("Enter");
	await expect(status).toContainText("nearest displayable color");
});

for (const colorScheme of ["light", "dark"] as const)
	test(`there are no accessibility violations (${colorScheme})`, async ({
		page,
	}) => {
		await page.emulateMedia({ colorScheme });
		const { violations } = await new AxeBuilder({ page })
			.exclude("iframe")
			.analyze();
		expect(violations).toEqual([]);
	});

test("the source code is linked and narrow screens do not scroll sideways", async ({
	page,
}) => {
	await expect(page.getByRole("link", { name: "Source code" })).toHaveAttribute(
		"href",
		"https://github.com/Entze/color-dojang",
	);
	await page.setViewportSize({ width: 320, height: 640 });
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= window.innerWidth,
		),
	).toBe(true);
});

test("numbers outside of the range are limited and explained", async ({
	page,
}) => {
	await page.getByLabel("Coordinate schema").selectOption("RGB");
	const red = page.getByRole("spinbutton", { name: "Red" });
	await red.fill("300");
	await expect(page.locator(".color-editor").getByRole("status")).toHaveText(
		"Red ranges from 0 to 255.",
	);
	await red.blur();
	await expect(red).toHaveValue("255");
	await red.fill("200");
	await expect(page.locator(".color-editor").getByRole("status")).toBeEmpty();
});

test("a gray keeps its hue when the schema changes", async ({ page }) => {
	const schema = page.getByLabel("Coordinate schema");
	await schema.selectOption("HSL");
	await page.getByRole("spinbutton", { name: "Hue" }).fill("164");
	await page.getByRole("spinbutton", { name: "Saturation" }).fill("0");
	await schema.selectOption("HSV");
	await expect(page.getByRole("spinbutton", { name: "Hue" })).toHaveValue(
		"164",
	);
});

test("a limited number can also lead to a color outside of sRGB", async ({
	page,
}) => {
	await page.getByRole("spinbutton", { name: "Chroma" }).fill("5");
	await expect(page.locator(".color-editor").getByRole("status")).toContainText(
		"ranges from 0 to 0.33",
	);
	await expect(page.locator(".color-editor").getByRole("status")).toContainText(
		"nearest displayable color",
	);
});
