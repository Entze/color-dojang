// SPDX-License-Identifier: AGPL-3.0-or-later
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const panel = (page: Page) =>
	page.getByRole("region", { name: "Next color", exact: true });
const map = (page: Page) => panel(page).getByRole("application");
const button = (page: Page, name: string) =>
	panel(page).getByRole("button", { name, exact: true });
const constrain = async (
	page: Page,
	color: string,
	limit: string,
	ratio: string,
) => {
	await panel(page)
		.getByLabel("Contrast with", { exact: true })
		.selectOption(color);
	await panel(page).getByLabel("Limit").selectOption(limit);
	await panel(page).getByLabel("Contrast ratio (x:1)").fill(ratio);
	await button(page, "Add constraint").click();
};
/** Counts the colors in the middle row of cells at the given lightness. */
const isStriped = (page: Page, row: number) =>
	map(page).evaluate((element, y) => {
		const canvas = element as HTMLCanvasElement;
		const { data } = canvas
			.getContext("2d")
			?.getImageData(120, y * 12, 12, 12) ?? { data: [] };
		const seen = new Set<string>();
		for (let i = 0; i < data.length; i += 4)
			seen.add(`${data[i]} ${data[i + 1]} ${data[i + 2]}`);
		return seen.size > 1;
	}, row);

test.beforeEach(async ({ page }) => {
	await page.goto("./");
});

test("unavailable colors are striped, and all constraints count", async ({
	page,
}) => {
	await panel(page).getByLabel("Chroma of the color space").fill("0");
	expect([
		await isStriped(page, 4),
		await isStriped(page, 20),
		await isStriped(page, 36),
	]).toEqual([false, false, false]);
	await constrain(page, "background", "at least", "4.5");
	expect([await isStriped(page, 4), await isStriped(page, 36)]).toEqual([
		true,
		false,
	]);
	await constrain(page, "text", "at least", "2");
	expect([
		await isStriped(page, 4),
		await isStriped(page, 20),
		await isStriped(page, 36),
	]).toEqual([true, false, true]);
	await panel(page)
		.getByRole("button", {
			name: /^Remove constraint: Contrast with background/,
		})
		.click();
	expect([await isStriped(page, 4), await isStriped(page, 36)]).toEqual([
		false,
		true,
	]);
});

test("an available color is picked and added with the keyboard", async ({
	page,
}) => {
	await constrain(page, "background", "at least", "7");
	await map(page).focus();
	for (let i = 0; i < 4; i++) await page.keyboard.press("PageUp");
	await expect(panel(page).getByText(/^✗/)).toBeVisible();
	await page.keyboard.press("Enter");
	await expect(page.getByRole("button", { name: "Edit color 6" })).toHaveCount(
		0,
	);
	await button(page, "Go to the nearest available color").press("Enter");
	await expect(panel(page).getByText(/^✓ Available: #/)).toBeVisible();
	await map(page).focus();
	await page.keyboard.press("Enter");
	await expect(
		page.getByRole("button", { name: "Edit color 6" }),
	).toHaveAttribute("aria-pressed", "true");
	const ratio = await page
		.getByRole("region", { name: "Contrast of all pairs" })
		.getByRole("row", { name: /^color 6/ })
		.getByRole("cell")
		.first()
		.textContent();
	expect(Number.parseFloat(ratio ?? "")).toBeGreaterThanOrEqual(7);
	await page.keyboard.press("Control+z");
	await expect(page.getByRole("button", { name: "Edit color 6" })).toHaveCount(
		0,
	);
});

test("a color is picked with the pointer", async ({ page }) => {
	await map(page).scrollIntoViewIfNeeded();
	const box = await map(page).boundingBox();
	if (!box) throw new Error("the map is not visible");
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	await expect(panel(page).getByText("lightness 50%, hue 180°")).toBeVisible();
});

test("the artist is told if no color is available", async ({ page }) => {
	await constrain(page, "background", "at least", "5");
	await expect(panel(page).locator(".verdict")).toHaveText(
		"Some colors are available.",
	);
	await constrain(page, "background", "at most", "4");
	await expect(panel(page).locator(".verdict")).toContainText(
		"No color on the map meets all constraints.",
	);
	await expect(button(page, "Add this color")).toHaveAttribute(
		"aria-disabled",
		"true",
	);
	await page
		.getByRole("button", { name: "Remove background", exact: true })
		.click();
	await expect(panel(page).locator(".verdict")).toHaveText(
		"Some colors are available.",
	);
});

test("the panel is accessible and fits on narrow screens", async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await constrain(page, "background", "at least", "4.5");
	const { violations } = await new AxeBuilder({ page })
		.exclude("iframe")
		.analyze();
	expect(violations).toEqual([]);
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= window.innerWidth,
		),
	).toBe(true);
});

test("a constraint comes back together with its color", async ({ page }) => {
	await constrain(page, "accent", "at least", "3");
	await page
		.getByRole("button", { name: "Remove accent", exact: true })
		.click();
	await expect(panel(page).getByRole("listitem")).toHaveCount(0);
	await page.getByRole("button", { name: "Add color" }).click();
	await expect(panel(page).getByRole("listitem")).toHaveCount(0);
	for (let i = 0; i < 2; i++)
		await page.getByRole("button", { name: "Undo" }).click();
	await expect(panel(page).getByRole("listitem")).toContainText(
		"Contrast with accent: at least 3:1",
	);
});

test("a new color does not inherit the constraint of a removed one", async ({
	page,
}) => {
	// The last color has the highest id, and nothing was added before.
	await constrain(page, "highlight", "at least", "3");
	await page
		.getByRole("button", { name: "Remove highlight", exact: true })
		.click();
	await page.getByRole("button", { name: "Add color" }).click();
	await expect(
		page.getByRole("button", { name: "Edit color 5" }),
	).toBeVisible();
	await expect(panel(page).getByRole("listitem")).toHaveCount(0);
});

test("the shortcut for undo works in the field for the ratio", async ({
	page,
}) => {
	await constrain(page, "accent", "at least", "3");
	await page.getByRole("button", { name: "Add color" }).click();
	await panel(page).getByLabel("Contrast ratio (x:1)").press("ControlOrMeta+z");
	await expect(page.getByRole("button", { name: "Edit color 6" })).toHaveCount(
		0,
	);
});
