import { expect, type Page, test } from "@playwright/test";

async function newIdea(page: Page) {
	const title = `lists ${test.info().testId} ${Date.now()}`;
	const res = await page.request.post("/api/v1/ideas", {
		data: { title, shortDescription: "For Competitors and Links", kind: "tool" },
	});
	expect(res.status()).toBe(201);
	const { id } = (await res.json()) as { id: string };
	await page.goto(`/ideas/${id}`);
	return id;
}

const names = (page: Page) =>
	page.getByRole("article").getByRole("listitem").getByRole("heading", { level: 3 }).allTextContents();

test("add, reorder by keyboard and remove Competitors", async ({ page }) => {
	await newIdea(page);
	await page.getByRole("button", { name: /Add Competitors/ }).click();
	const form = page.getByRole("form", { name: "Edit idea" });

	// The prompt opens the editor with a first, blank entry ready to type into.
	await expect(form.locator('[name="competitors.0.name"]')).toBeFocused();
	await page.keyboard.type("fzf");
	await form.locator('[name="competitors.0.url"]').fill("https://github.com/junegunn/fzf");
	await form.locator('[name="competitors.0.notes"]').fill("No **preview**");
	await form.getByRole("button", { name: "Add competitor" }).click();
	await expect(form.locator('[name="competitors.1.name"]')).toBeFocused();
	await page.keyboard.type("ripgrep");
	await form.getByRole("button", { name: "Add competitor" }).click();
	// Focus moves to the new entry on the next frame; wait for it, or typing lands in the old field.
	await expect(form.locator('[name="competitors.2.name"]')).toBeFocused();
	await page.keyboard.type("ag");

	// Keyboard-only reorder: focus stays on the moved entry's button, and the move is announced.
	await form.getByRole("button", { name: "Move ag up" }).focus();
	await page.keyboard.press("Enter");
	await page.keyboard.press("Enter");
	await expect(form.getByRole("button", { name: "Move ag up" })).toBeFocused();
	await expect(form.locator("[aria-live]").first()).toHaveText("ag moved to position 1 of 3");

	await form.getByRole("button", { name: "Remove ripgrep" }).click();
	await form.getByRole("button", { name: "Save changes" }).click();

	await expect.poll(() => names(page)).toEqual(["ag", "fzf"]);
	const article = page.getByRole("article");
	await expect(article.getByRole("link", { name: "fzf" })).toHaveAttribute("href", "https://github.com/junegunn/fzf");
	await expect(article.getByRole("link", { name: "fzf" })).toHaveAttribute("rel", "noopener noreferrer");
	await expect(article.locator("strong", { hasText: "preview" })).toBeVisible();

	await page.reload();
	await expect.poll(() => names(page)).toEqual(["ag", "fzf"]);
});

test("add Links, and only accept http(s) addresses", async ({ page }) => {
	const id = await newIdea(page);
	await page.getByRole("button", { name: /Add Links/ }).click();
	const form = page.getByRole("form", { name: "Edit idea" });
	await form.locator('[name="links.0.label"]').fill("Repo");
	await form.locator('[name="links.0.url"]').fill("javascript:alert(1)");
	await form.getByRole("button", { name: "Save changes" }).click();
	await expect(form.locator('[name="links.0.url"]')).toBeFocused();
	await expect(form.getByText("Must be an http or https link")).toBeVisible();

	await form.locator('[name="links.0.url"]').fill("https://github.com/example/repo");
	await form.getByRole("button", { name: "Save changes" }).click();
	const article = page.getByRole("article");
	await expect(article.getByRole("link", { name: "Repo" })).toHaveAttribute("href", "https://github.com/example/repo");
	await expect(article.getByText("github.com", { exact: true })).toBeVisible();

	const saved = (await (await page.request.get(`/api/v1/ideas/${id}`)).json()) as { links: unknown[] };
	expect(saved.links).toEqual([{ label: "Repo", url: "https://github.com/example/repo" }]);
});

test("a blank entry left behind doesn't block saving or count as a change", async ({ page }) => {
	await newIdea(page);
	await page.getByRole("button", { name: /Add Competitors/ }).click();
	// Nothing typed: leaving needs no confirmation, and Save just closes the editor.
	await page.getByRole("form", { name: "Edit idea" }).getByRole("button", { name: "Save changes" }).click();
	await expect(page.getByRole("button", { name: /Add Competitors/ })).toBeVisible();
});
