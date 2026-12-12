import { expect, type Page, test } from "@playwright/test";

/** Tags unique to one test, since every test shares one server and its Tag suggestions. */
const unique = () => `t${Date.now().toString(36)}${test.info().workerIndex}`;

async function seed(page: Page, tags: string[]) {
	const title = `tagged ${test.info().testId} ${Date.now()}`;
	const res = await page.request.post("/api/v1/ideas", {
		data: { title, shortDescription: "Has Tags", kind: "tool", tags },
	});
	expect(res.status()).toBe(201);
	return { ...((await res.json()) as { id: string }), title };
}

const chips = (page: Page) => page.locator('[aria-description="Press Delete to remove"]');
const shownTags = (page: Page) =>
	page.getByRole("article").getByRole("list", { name: "Tags" }).getByRole("listitem").allTextContents();

test("pick an existing Tag from suggestions, add a new one, and remove one, by keyboard", async ({ page }) => {
	const u = unique();
	await seed(page, [`${u}-rust`, `${u}-rust-cli`]);
	const idea = await seed(page, [`${u}-web`]);
	await page.goto(`/ideas/${idea.id}`);
	await page.getByRole("button", { name: "Edit" }).click();

	const box = page.getByRole("combobox", { name: "Tags" });
	await box.focus();
	await box.pressSequentially(`${u}-ru`);
	const listbox = page.getByRole("listbox");
	await expect(listbox.getByRole("option")).toHaveText([
		new RegExp(`^${u}-rust1 idea$`),
		new RegExp(`^${u}-rust-cli1 idea$`),
		new RegExp(`Add new Tag ${u}-ru$`),
	]);
	await page.keyboard.press("Enter"); // the best existing match, not a near-duplicate

	// Matching ignores hyphens, so a near-duplicate spelling still finds the existing Tag.
	await box.pressSequentially(`${u}rustcli`);
	await expect(listbox.getByRole("option").first()).toHaveText(new RegExp(`^${u}-rust-cli1 idea$`));
	await page.keyboard.press("Escape");
	await box.fill("");
	await expect(box).toHaveValue("");
	await expect(chips(page)).toHaveText([`${u}-rust`, `${u}-web`]);

	// A new Tag is normalised as typed: the hint shows what will be saved.
	await box.pressSequentially(`${u} Home  Cooking`);
	await expect(page.getByText(`Will be saved as “${u}-home-cooking”.`)).toBeVisible();
	await page.keyboard.press("Enter");
	await expect(chips(page)).toHaveText([`${u}-home-cooking`, `${u}-rust`, `${u}-web`]);

	// Backspace in the empty input removes the last Tag.
	await page.keyboard.press("Escape");
	await page.keyboard.press("Backspace");
	await expect(chips(page)).toHaveText([`${u}-home-cooking`, `${u}-rust`]);

	await page.getByRole("button", { name: "Save changes" }).click();
	await expect.poll(() => shownTags(page)).toEqual([`${u}-home-cooking`, `${u}-rust`]);
});

test("a Tag typed but not confirmed is kept when saving straight away", async ({ page }) => {
	const u = unique();
	const idea = await seed(page, []);
	await page.goto(`/ideas/${idea.id}`);
	await page.getByRole("button", { name: "Edit" }).click();
	await page.getByRole("combobox", { name: "Tags" }).fill(`${u} Typed`);
	await page.getByRole("button", { name: "Save changes" }).click();
	await expect.poll(() => shownTags(page)).toEqual([`${u}-typed`]);
});

test("Tags show on Dashboard rows and can be added when creating", async ({ page }) => {
	const u = unique();
	await page.goto(`/?q=${encodeURIComponent(`with tags ${u}`)}`);
	await page.getByRole("button", { name: "Add idea" }).click();
	const form = page.getByRole("form", { name: "Add idea" });
	await form.getByLabel("Title").fill(`with tags ${u}`);
	await form.getByLabel("Short description").fill("Tagged at birth");
	await form.getByLabel("Kind").selectOption("tool");
	const box = form.getByRole("combobox", { name: "Tags" });
	await box.fill(`${u}-a`);
	await page.keyboard.press(",");
	await box.fill(`${u}-A`); // the same Tag again, differently cased: not added twice
	await page.keyboard.press(",");
	await expect(chips(page)).toHaveText([`${u}-a`]);
	await form.getByRole("button", { name: "Add idea" }).click();

	const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: `with tags ${u}` }) });
	await expect(row.getByRole("list", { name: "Tags" }).getByRole("listitem")).toHaveText([`${u}-a`]);
});
