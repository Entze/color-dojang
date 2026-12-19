// SPDX-License-Identifier: AGPL-3.0-or-later
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const group = (page: Page, name: string) =>
	page.getByRole("region", { name, exact: true });
const row = (page: Page, name: string, vision: string) =>
	group(page, name).getByRole("row", { name: new RegExp(`^${vision}`) });
const setColor = async (page: Page, name: string, css: string) => {
	await page.getByRole("button", { name: `Edit ${name}`, exact: true }).click();
	await page.getByLabel("CSS color").fill(css);
	await page.getByLabel("CSS color").press("Enter");
};

test.beforeEach(async ({ page }) => {
	await page.goto("./");
});

test("overlaps are shown for each vision and follow the palette", async ({
	page,
}) => {
	await setColor(page, "primary", "#9c5a3c");
	await setColor(page, "accent", "#6f7030");
	await expect(row(page, "signals", "Normal")).toContainText("✓ None");
	await expect(row(page, "signals", "Deutan")).toContainText(
		"✗ primary and accent",
	);
	await setColor(page, "accent", "#1c2fa0");
	await expect(row(page, "signals", "Deutan")).toContainText("✓ None");
});

test("the threshold decides what overlaps", async ({ page }) => {
	const threshold = group(page, "signals").getByLabel("Minimum difference");
	await threshold.fill("100");
	await threshold.press("Enter");
	for (const vision of ["Normal", "Protan", "Deutan", "Tritan"])
		await expect(row(page, "signals", vision)).toContainText("✗");
	await threshold.fill("101");
	await threshold.press("Enter");
	await expect(page.getByText("between 0 and 100")).toBeVisible();
	await expect(threshold).toHaveValue("100");
	await threshold.fill("0");
	await threshold.press("Enter");
	await expect(row(page, "signals", "Protan")).toContainText("✓ None");
});

test("the colors are shown as each vision sees them", async ({ page }) => {
	await setColor(page, "primary", "#ff0000");
	const chip = (vision: string) =>
		row(page, "signals", vision).locator(".chip").first();
	await expect(chip("Normal")).toHaveCSS("background-color", "rgb(255, 0, 0)");
	await expect(chip("Protan")).toHaveCSS("background-color", "rgb(109, 95, 0)");
	await expect(chip("Deutan")).toHaveCSS(
		"background-color",
		"rgb(163, 144, 0)",
	);
});

test("groups are composed with the keyboard, and colors can be in several", async ({
	page,
}) => {
	await page.getByRole("button", { name: "Add group" }).press("Enter");
	const added = group(page, "group 2");
	await expect(added.getByLabel("Group name")).toBeFocused();
	for (const name of ["primary", "accent"])
		await added.getByRole("checkbox", { name }).press("Space");
	await expect(row(page, "group 2", "Normal").locator(".chip")).toHaveCount(2);
	await expect(
		group(page, "signals").getByRole("checkbox", { name: "primary" }),
	).toBeChecked();
	await expect(page.getByText("group 2: no overlaps.")).toBeVisible();
	await added.getByLabel("Group name").fill("links");
	await added.getByLabel("Group name").press("Enter");
	await page.getByRole("button", { name: "Remove group links" }).press("Enter");
	await expect(group(page, "links")).toHaveCount(0);
	await expect(
		page.getByRole("button", { name: "Remove group signals" }),
	).toBeFocused();
	await page.keyboard.press("Control+z");
	await expect(row(page, "links", "Normal").locator(".chip")).toHaveCount(2);
});

test("the panel is accessible and fits on narrow screens", async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	// The verdict is visible without scrolling the table.
	const verdict = row(page, "signals", "Normal").getByText("✓ None");
	await verdict.scrollIntoViewIfNeeded();
	await expect(verdict).toBeInViewport({ ratio: 1 });
	expect(
		(await new AxeBuilder({ page }).exclude("iframe").analyze()).violations,
	).toEqual([]);
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth <= window.innerWidth,
		),
	).toBe(true);
});

test("a click on remove counts while a number is being edited", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 900 });
	await group(page, "signals").getByLabel("Minimum difference").fill("100");
	const remove = page.getByRole("button", { name: "Remove group signals" });
	// The mouse only reaches what is visible, unlike click(), which scrolls.
	await remove.scrollIntoViewIfNeeded();
	const box = await remove.boundingBox();
	if (!box) throw new Error("the button is not visible");
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.up();
	await expect(page.getByText("There are no groups yet.")).toBeVisible();
});

test("removing a group focuses its neighbor, also after an undo", async ({
	page,
}) => {
	for (let i = 0; i < 2; i++)
		await page.getByRole("button", { name: "Add group" }).click();
	const remove = (name: string) =>
		page.getByRole("button", { name: `Remove group ${name}`, exact: true });
	await remove("signals").click();
	await page.keyboard.press("Control+z");
	await remove("group 2").press("Enter");
	await expect(remove("group 3")).toBeFocused();
});
