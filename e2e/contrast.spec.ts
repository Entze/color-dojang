// SPDX-License-Identifier: AGPL-3.0-or-later
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const panel = (page: Page) =>
	page.getByRole("region", { name: "Contrast", exact: true });
const items = (page: Page) => panel(page).getByRole("listitem");
const setColor = async (page: Page, name: string, css: string) => {
	await page.getByRole("button", { name: `Edit ${name}`, exact: true }).click();
	await page.getByLabel("CSS color").fill(css);
	await page.getByLabel("CSS color").press("Enter");
};

test.beforeEach(async ({ page }) => {
	await page.goto("./");
});

test("the contrast of all pairs is shown as a ratio and follows the palette", async ({
	page,
}) => {
	const cells = panel(page).getByRole("cell", { name: /^\d+\.\d\d:1$/ });
	await expect(cells).toHaveCount(20);
	await setColor(page, "background", "white");
	await setColor(page, "text", "black");
	await expect(cells.filter({ hasText: "21.00:1" })).toHaveCount(2);
});

test("requirements can be added with each threshold and removed", async ({
	page,
}) => {
	await panel(page).getByLabel("First color").selectOption("accent");
	await panel(page).getByLabel("Second color").selectOption("text");
	const add = panel(page).getByRole("button", { name: "Require contrast" });
	for (const [option, shown] of [
		["3", "3:1"],
		["4.5", "4.5:1"],
		["7", "7:1"],
	] as const) {
		await panel(page).getByLabel("Minimum contrast").selectOption(option);
		await add.click();
		await expect(items(page)).toHaveCount(3);
		await expect(items(page).last()).toContainText(
			`at least ${shown} required`,
		);
	}
	await panel(page).getByLabel("Minimum contrast").selectOption("other");
	await panel(page).getByLabel("Ratio (x:1)").fill("30");
	await add.click();
	await expect(panel(page).getByText("between 1 and 21")).toBeVisible();
	await panel(page).getByLabel("Ratio (x:1)").fill("1.5");
	await add.click();
	await expect(items(page).last()).toContainText("at least 1.5:1 required");
	await expect(items(page).last()).toContainText("✓ Met");
	for (let i = 0; i < 3; i++)
		await items(page).first().getByRole("button").press("Enter");
	await expect(
		panel(page).getByText("There are no requirements yet."),
	).toBeVisible();
	await expect(add).toBeFocused();
});

test("the result follows the palette and is told in words", async ({
	page,
}) => {
	const item = items(page).filter({ hasText: "text and background" });
	await expect(item).toContainText("✓ Met");
	await setColor(page, "text", "#777777");
	await setColor(page, "background", "white");
	await expect(item).toContainText("✗ Not met");
	await expect(item).toContainText("4.47:1");
	await page.getByRole("button", { name: "Remove text", exact: true }).click();
	await expect(item).toHaveCount(0);
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(item).toContainText("✗ Not met");
});

test("the panel is accessible and fits on narrow screens", async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	const header = panel(page).getByRole("rowheader", { name: "background" });
	expect((await header.boundingBox())?.height).toBeLessThan(50);
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= window.innerWidth,
		),
	).toBe(true);
});
