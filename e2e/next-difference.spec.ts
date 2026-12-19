// SPDX-License-Identifier: AGPL-3.0-or-later
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const panel = (page: Page) =>
	page.getByRole("region", { name: "Next color", exact: true });
const button = (page: Page, name: string) =>
	panel(page).getByRole("button", { name, exact: true });
const verdict = (page: Page) => panel(page).locator(".verdict");

test.beforeEach(async ({ page }) => {
	await page.goto("./");
});

test("an added color is distinguishable from the chosen ones", async ({
	page,
}) => {
	for (const name of ["background", "text"])
		await panel(page).getByRole("checkbox", { name }).uncheck();
	await panel(page)
		.getByLabel("Minimum difference of the next color")
		.fill("15");
	await button(page, "Add difference constraint").click();
	await expect(
		panel(page).getByText(
			"Difference from primary, accent, highlight: at least 15 for Normal, Protan (red), Deutan (green), Tritan (blue)",
		),
	).toBeVisible();
	const position = panel(page).locator(".picked");
	if (!(await position.textContent())?.includes("✓"))
		await button(page, "Go to the nearest available color").click();
	await button(page, "Add this color").click();

	const group = page.getByRole("region", { name: "signals", exact: true });
	await group.getByRole("checkbox", { name: "color 6" }).check();
	await group.getByLabel("Minimum difference").fill("15");
	await group.getByLabel("Minimum difference").press("Enter");
	await expect(group.getByRole("table")).toBeVisible();
	await expect(group.getByRole("cell", { name: /color 6 \(/ })).toHaveCount(0);
});

test("the constraint can be limited to some kinds of vision and combined with contrast", async ({
	page,
}) => {
	for (const name of ["Normal", "Protan (red)", "Tritan (blue)"])
		await panel(page).getByRole("checkbox", { name }).uncheck();
	await button(page, "Add difference constraint").click();
	const item = panel(page).getByRole("listitem");
	await expect(item).toContainText("at least 10 for Deutan (green)");
	await expect(item).not.toContainText("Normal");
	await expect(verdict(page)).toHaveText("Some colors are available.");
	await button(page, "Add constraint").click();
	await expect(panel(page).getByRole("listitem")).toHaveCount(2);
	await expect(verdict(page)).toHaveText("Some colors are available.");
	await panel(page)
		.getByLabel("Minimum difference of the next color")
		.fill("100");
	await button(page, "Add difference constraint").click();
	await expect(verdict(page)).toContainText(
		"No color on the map meets all constraints.",
	);
});

test("a constraint needs a color and a vision", async ({ page }) => {
	await panel(page).getByRole("checkbox", { name: "Normal" }).uncheck();
	for (const name of ["Protan (red)", "Deutan (green)", "Tritan (blue)"])
		await panel(page).getByRole("checkbox", { name }).uncheck();
	await button(page, "Add difference constraint").click();
	await expect(
		panel(page).getByText("Choose at least one color and one vision."),
	).toBeVisible();
	await expect(panel(page).getByRole("listitem")).toHaveCount(0);
});

test("the form is accessible and fits on narrow screens", async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await button(page, "Add difference constraint").click();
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

test("a constraint on several colors survives the removal of one", async ({
	page,
}) => {
	await button(page, "Add difference constraint").click();
	const item = panel(page).getByRole("listitem");
	await expect(item).toContainText(
		"background, text, primary, accent, highlight",
	);
	await page
		.getByRole("button", { name: "Remove accent", exact: true })
		.click();
	await expect(item).toContainText("background, text, primary, highlight");
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(item).toContainText(
		"background, text, primary, accent, highlight",
	);
	await page
		.getByRole("button", { name: "Remove accent", exact: true })
		.click();
	await item.getByRole("button").click();
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(panel(page).getByRole("listitem")).toHaveCount(0);
});

test("the choice of colors belongs to its palette and survives undo", async ({
	page,
}) => {
	const accent = panel(page).getByRole("checkbox", { name: "accent" });
	await accent.uncheck();
	await page
		.getByRole("button", { name: "Remove accent", exact: true })
		.click();
	await expect(accent).toHaveCount(0);
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(accent).not.toBeChecked();
	await page.getByRole("button", { name: "New palette" }).click();
	await expect(accent).toBeChecked();
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(accent).not.toBeChecked();
});
