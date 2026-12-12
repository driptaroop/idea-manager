import { expect, type Page, test } from "@playwright/test";

/** Two Ideas whose titles share a word unique to this test, so a search shows only this test's Ideas. */
async function seed(page: Page) {
	const word = `kb${Date.now().toString(36)}${test.info().workerIndex}${test.info().repeatEachIndex}`;
	for (const code of ["A", "B"]) {
		await page.request.post("/api/v1/ideas", {
			data: { title: `${word} ${code}`, shortDescription: "Keyboard test", kind: "tool" },
		});
	}
	return word;
}

const rowLink = (page: Page, title: string) =>
	page.getByRole("list", { name: "Ideas" }).getByRole("link", { name: title });

test("keyboard only: add, browse, open, edit, and back to the same row", async ({ page }) => {
	const word = await seed(page);
	await page.goto(`/?q=${word}`);
	await expect(rowLink(page, `${word} B`)).toBeVisible();
	await page.locator("body").click({ position: { x: 1, y: 1 } }); // start with focus on the page, not a field

	// n: add an Idea; Enter in the title submits.
	await page.keyboard.press("n");
	const form = page.getByRole("form", { name: "Add idea" });
	await expect(form.getByLabel("Title")).toBeFocused();
	await page.keyboard.type(`${word} C`);
	await page.keyboard.press("Tab");
	await page.keyboard.type("Added from the keyboard");
	await page.keyboard.press("Tab");
	await expect(form.getByLabel("Kind")).toBeFocused();
	await page.keyboard.type("Tool");
	await page.keyboard.press("Shift+Tab");
	await page.keyboard.press("Shift+Tab");
	await page.keyboard.press("Enter");
	await expect(form).toHaveCount(0);
	await expect(rowLink(page, `${word} C`)).toBeVisible();

	// j / k: move through the rows; the focused row is outlined.
	await page.keyboard.press("j");
	await expect(rowLink(page, `${word} A`)).toBeFocused();
	await page.keyboard.press("j");
	await page.keyboard.press("j");
	await expect(rowLink(page, `${word} C`)).toBeFocused();
	await page.keyboard.press("j"); // stays on the last row
	await expect(rowLink(page, `${word} C`)).toBeFocused();
	await page.keyboard.press("k");
	await expect(rowLink(page, `${word} B`)).toBeFocused();
	const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: `${word} B` }) });
	await expect(row).toHaveCSS("outline-style", "solid");

	// Enter opens it; e edits; Esc with no changes just closes the form.
	await page.keyboard.press("Enter");
	await expect(page.getByRole("heading", { level: 1, name: `${word} B` })).toBeVisible();
	await page.keyboard.press("e");
	const edit = page.getByRole("form", { name: "Edit idea" });
	await expect(edit.getByLabel("Title")).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(edit).toHaveCount(0);

	// With a change, Esc asks first; declining keeps the form.
	await page.keyboard.press("e");
	await page.keyboard.press("End");
	await page.keyboard.type(" edited");
	page.once("dialog", (d) => void d.dismiss());
	await page.keyboard.press("Escape");
	await expect(edit.getByLabel("Title")).toHaveValue(`${word} B edited`);
	await page.keyboard.press("Enter");
	await expect(page.getByRole("heading", { level: 1, name: `${word} B edited` })).toBeVisible();

	// Esc goes back to the Dashboard as it was, with focus on the row just visited.
	await page.keyboard.press("Escape");
	await expect(page).toHaveURL(`/?q=${word}`);
	await expect(rowLink(page, `${word} B edited`)).toBeFocused();
});

test("/ focuses search, ? lists shortcuts, and letters typed in fields stay text", async ({ page }) => {
	const word = await seed(page);
	await page.goto(`/?q=${word}`);
	await expect(rowLink(page, `${word} A`)).toBeVisible();

	await page.keyboard.press("/");
	const search = page.getByRole("searchbox", { name: "Search ideas" });
	await expect(search).toBeFocused();
	await expect(search).toHaveValue(word);
	await page.keyboard.type("n j e");
	await expect(search).toHaveValue("n j e");
	await expect(page.getByRole("form", { name: "Add idea" })).toHaveCount(0);

	await page.locator("body").click({ position: { x: 1, y: 1 } });
	await page.keyboard.press("?");
	const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
	await expect(help).toBeVisible();
	await expect(help.getByText("Edit the open idea")).toBeVisible();
	// Shortcuts are off while a dialog is open.
	await page.keyboard.press("n");
	await expect(page.getByRole("form", { name: "Add idea" })).toHaveCount(0);
	await page.keyboard.press("Escape");
	await expect(help).toHaveCount(0);

	// Also reachable from the header menu.
	await page.getByRole("button", { name: "Menu" }).click();
	await page.getByRole("menuitem", { name: /Keyboard shortcuts/ }).click();
	await expect(help).toBeVisible();
});

test("n on an Idea page goes to the Dashboard and opens the add form", async ({ page }) => {
	const word = await seed(page);
	await page.goto(`/?q=${word}`);
	await rowLink(page, `${word} A`).click();
	await expect(page.getByRole("heading", { level: 1, name: `${word} A` })).toBeVisible();
	await page.keyboard.press("n");
	await expect(page).toHaveURL(`/?q=${word}`);
	await expect(page.getByRole("form", { name: "Add idea" }).getByLabel("Title")).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(page.getByRole("form", { name: "Add idea" })).toHaveCount(0);
});
