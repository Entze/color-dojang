// SPDX-License-Identifier: AGPL-3.0-or-later
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const names = (page: Page) =>
	page
		.getByRole("textbox", { name: /^Name of color/ })
		.evaluateAll((fields) => fields.map((f) => (f as HTMLInputElement).value));
const initial = ["background", "text", "primary", "accent", "highlight"];
const button = (page: Page, name: string) =>
	page.getByRole("button", { name, exact: true });

test.beforeEach(async ({ page }) => {
	await page.goto("./");
});

test("colors can be added, moved and removed with the keyboard", async ({
	page,
}) => {
	await button(page, "Add color").press("Enter");
	await expect(button(page, "Edit color 6")).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	const up = button(page, "Move color 6 up");
	await up.focus();
	for (let i = 0; i < 7; i++) await page.keyboard.press("Enter");
	expect(await names(page)).toEqual(["color 6", ...initial]);
	await expect(up).toBeFocused();
	await button(page, "Remove color 6").press("Enter");
	expect(await names(page)).toEqual(initial);
	await expect(button(page, "Edit background")).toBeFocused();
});

test("names are unique and not empty", async ({ page }) => {
	const name = page.getByRole("textbox", { name: "Name of color 4" });
	await name.fill("Text");
	await name.press("Enter");
	await expect(page.getByText("already called “Text”")).toBeVisible();
	await name.fill(" ");
	await name.press("Enter");
	await expect(page.getByText("A color needs a name")).toBeVisible();
	expect(await names(page)).toEqual(initial);
	await name.fill("link");
	await name.press("Enter");
	await expect(button(page, "Remove link")).toBeVisible();
});

test("every color can be selected and changed", async ({ page }) => {
	const css = page.getByLabel("CSS color");
	await button(page, "Edit accent").click();
	await expect(
		page.getByRole("heading", { name: "Color: accent" }),
	).toBeVisible();
	await expect(css).toHaveValue("#c8553d");
	await css.fill("#123456");
	await css.press("Enter");
	await expect(button(page, "Edit accent").locator(".chip")).toHaveCSS(
		"background-color",
		"rgb(18, 52, 86)",
	);
	await button(page, "Edit text").click();
	await expect(css).toHaveValue("#1f2a2e");
	await button(page, "Edit accent").click();
	await expect(css).toHaveValue("#123456");
});

test("changes can be undone and redone", async ({ page }) => {
	const css = page.getByLabel("CSS color");
	const lightness = page.getByRole("slider", { name: "Lightness" });
	await expect(button(page, "Undo")).toHaveAttribute("aria-disabled", "true");
	await lightness.fill("80");
	await expect(css).not.toHaveValue("#2f6f5e");
	const changed = await css.inputValue();
	await page.getByLabel("Title").fill("Forest");
	await page.getByLabel("Title").blur();
	await button(page, "Remove text").click();

	await page.keyboard.press("Control+z");
	expect(await names(page)).toEqual(initial);
	await button(page, "Undo").click();
	await expect(page.getByLabel("Title")).toHaveValue("My palette");
	await button(page, "Undo").click();
	await expect(css).toHaveValue("#2f6f5e");
	await expect(button(page, "Undo")).toHaveAttribute("aria-disabled", "true");
	await button(page, "Redo").click();
	await expect(css).toHaveValue(changed);
	await page.keyboard.press("Control+Shift+z");
	await expect(page.getByLabel("Title")).toHaveValue("Forest");
});

test("a drag of a slider is undone at once", async ({ page }) => {
	const slider = page.getByRole("slider", { name: "Hue" });
	const box = await slider.boundingBox();
	if (!box) throw new Error("the slider is not visible");
	const y = box.y + box.height / 2;
	await page.mouse.move(box.x + box.width / 2, y);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.9, y, { steps: 10 });
	await page.mouse.up();
	await expect(page.getByLabel("CSS color")).not.toHaveValue("#2f6f5e");
	await button(page, "Undo").click();
	await expect(page.getByLabel("CSS color")).toHaveValue("#2f6f5e");
});

test("an empty palette is accessible and can be filled again", async ({
	page,
}) => {
	for (const name of initial) await button(page, `Remove ${name}`).click();
	await expect(button(page, "Add color")).toBeFocused();
	await expect(page.getByLabel("CSS color")).toBeHidden();
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
	await button(page, "Add color").click();
	await expect(page.getByLabel("CSS color")).toBeVisible();
});
