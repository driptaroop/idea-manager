import { expect, test } from "@playwright/test";

test("add an Idea and see it on the Dashboard", async ({ page }) => {
	await page.goto("/");
	await expect(page.getByRole("heading", { name: "Idea Manager" })).toBeVisible();

	await page.getByRole("button", { name: "Add idea" }).click();
	const form = page.getByRole("form", { name: "Add idea" });

	// Client-side validation, from the shared schema
	await form.getByRole("button", { name: "Add idea" }).click();
	await expect(form.getByText("Required").first()).toBeVisible();
	await expect(form.getByLabel("Title")).toHaveAttribute("aria-invalid", "true");

	await form.getByLabel("Title").fill("tuigrep");
	await form.getByLabel("Short description").fill("A TUI for interactive grep");
	await form.getByLabel("Kind").selectOption("tool");
	await form.getByRole("button", { name: "Add idea" }).click();

	const list = page.getByRole("list", { name: "Ideas" });
	await expect(list.getByText("tuigrep")).toBeVisible();
	await expect(list.getByText("A TUI for interactive grep")).toBeVisible();

	await page.reload();
	await expect(page.getByRole("list", { name: "Ideas" }).getByText("tuigrep")).toBeVisible();
});
