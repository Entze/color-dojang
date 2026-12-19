// SPDX-License-Identifier: AGPL-3.0-or-later
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const panel = (page: Page) =>
	page.getByRole("region", { name: "Saved palettes", exact: true });
const press = (page: Page, name: string) =>
	panel(page).getByRole("button", { name, exact: true }).click();
const title = (page: Page) => page.getByLabel("Title", { exact: true });
const css = (page: Page) => page.getByLabel("CSS color");
const setTitle = async (page: Page, text: string) => {
	await title(page).fill(text);
	await title(page).press("Enter");
};

test.beforeEach(async ({ page }) => {
	await page.goto("./");
});

test("a palette is still there after a reload, with everything that belongs to it", async ({
	page,
}) => {
	await expect(
		panel(page).getByText("This palette is not saved."),
	).toBeVisible();
	await setTitle(page, "Forest");
	await css(page).fill("#123456");
	await css(page).press("Enter");
	await page
		.getByRole("button", { name: "Remove requirement for text and background" })
		.click();
	await page.getByRole("button", { name: "Remove group signals" }).click();
	await page
		.getByRole("region", { name: "Trial" })
		.getByLabel("Background")
		.selectOption("accent");
	await press(page, "Save");
	await expect(panel(page).getByText("All changes are saved.")).toBeVisible();
	await page.reload();
	await expect(title(page)).toHaveValue("My palette");
	await press(page, "Open Forest");
	await expect(title(page)).toHaveValue("Forest");
	await page.getByRole("button", { name: "Edit primary" }).click();
	await expect(css(page)).toHaveValue("#123456");
	await expect(page.getByText("text and background: ")).toHaveCount(0);
	await expect(page.getByText("There are no groups yet.")).toBeVisible();
	await expect(
		page
			.getByRole("region", { name: "Trial" })
			.getByLabel("Background")
			.locator("option:checked"),
	).toHaveText("accent");
});

test("saving updates the same palette, also after an undo", async ({
	page,
}) => {
	await setTitle(page, "One");
	await press(page, "Save");
	await setTitle(page, "Two");
	await expect(
		panel(page).getByText("There are unsaved changes."),
	).toBeVisible();
	await press(page, "Save");
	await page.getByRole("button", { name: "Undo" }).click();
	await press(page, "Save");
	await expect(panel(page).getByRole("listitem")).toHaveCount(1);
	await press(page, "New palette");
	await press(page, "Save");
	await expect(panel(page).getByRole("listitem")).toHaveCount(2);
});

test("palettes can be duplicated, deleted and restored", async ({ page }) => {
	await setTitle(page, "Sea");
	await press(page, "Save");
	await press(page, "Duplicate Sea");
	await expect(panel(page).getByRole("listitem")).toHaveCount(2);
	await panel(page)
		.getByRole("button", { name: "Delete Sea", exact: true })
		.press("Enter");
	await expect(panel(page).getByRole("listitem")).toHaveCount(1);
	await expect(
		panel(page).getByRole("button", { name: "Open Sea (copy)" }),
	).toBeFocused();
	await press(page, "Restore the deleted palette");
	await expect(
		panel(page).getByRole("button", { name: "Open Sea", exact: true }),
	).toBeVisible();
});

test("opening a palette can be undone", async ({ page }) => {
	await press(page, "Save");
	await setTitle(page, "Not saved");
	await press(page, "Open My palette");
	await expect(title(page)).toHaveValue("My palette");
	await page.getByRole("button", { name: "Undo" }).click();
	await expect(title(page)).toHaveValue("Not saved");
});

test("the user is told if the browser cannot save", async ({ page }) => {
	await page.evaluate(() => {
		Storage.prototype.setItem = () => {
			throw new DOMException("full", "QuotaExceededError");
		};
	});
	await press(page, "Save");
	await expect(panel(page).getByText("did not save the palette")).toBeVisible();
	await expect(
		panel(page).getByText("This palette is not saved."),
	).toBeVisible();
});

test("the application works without storage", async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(window, "localStorage", {
			get: () => {
				throw new DOMException("denied", "SecurityError");
			},
		});
	});
	await page.reload();
	await press(page, "Save");
	await expect(panel(page).getByText("did not save the palette")).toBeVisible();
});

test("the list is accessible and fits on narrow screens", async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await setTitle(page, "m".repeat(80));
	await press(page, "Save");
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
