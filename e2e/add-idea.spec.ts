import { expect, test } from "@playwright/test";

test("add an Idea and see it on the Dashboard", async ({ page }) => {
	const title = `tuigrep ${Date.now().toString(36)}`;
	await page.goto("/");
	await expect(page.getByRole("link", { name: "Idea Manager" })).toBeVisible();

	await page.getByRole("banner").getByRole("button", { name: "Add idea" }).click();
	const form = page.getByRole("form", { name: "Add idea" });

	// Client-side validation, from the shared schema
	await form.getByRole("button", { name: "Add idea" }).click();
	await expect(form.getByText("Required").first()).toBeVisible();
	await expect(form.getByLabel("Title")).toHaveAttribute("aria-invalid", "true");

	await form.getByLabel("Title").fill(title);
	await form.getByLabel("Short description").fill("A TUI for interactive grep");
	await form.getByLabel("Kind").selectOption("tool");
	await form.getByRole("button", { name: "Add idea" }).click();

	const list = page.getByRole("list", { name: "Ideas" });
	await expect(list.getByText(title)).toBeVisible();
	const row = list.getByRole("listitem").filter({ hasText: title });
	await expect(row.getByText("A TUI for interactive grep")).toBeVisible();

	await page.reload();
	await expect(page.getByRole("list", { name: "Ideas" }).getByText(title)).toBeVisible();
});
