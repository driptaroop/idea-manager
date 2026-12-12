import { expect, type Page, test } from "@playwright/test";

/** Ideas A–C under a Tag unique to this test, so other tests' Ideas stay out of view. */
async function seed(page: Page) {
	const tag = `arc${Date.now().toString(36)}${test.info().workerIndex}${test.info().repeatEachIndex}`;
	const ids: Record<string, string> = {};
	for (const code of ["A", "B", "C"]) {
		const res = await page.request.post("/api/v1/ideas", {
			data: { title: `${tag} ${code}`, shortDescription: "Archive test", kind: "tool", tags: [tag] },
		});
		ids[code] = (await res.json()).id;
	}
	return { tag, ids };
}

const titles = async (page: Page, tag: string) =>
	(await page.getByRole("list", { name: "Ideas" }).getByRole("heading", { level: 2 }).allTextContents())
		.map((t) => t.replace(`${tag} `, ""))
		.join("");

test("archive → restore → archive → delete, from the Idea page", async ({ page }) => {
	const { tag, ids } = await seed(page);
	await page.request.patch(`/api/v1/ideas/${ids.B}`, { data: { version: 1, status: "exploring" } });

	await page.goto(`/ideas/${ids.B}`);
	await expect(page.getByRole("button", { name: "Delete permanently" })).toHaveCount(0);
	await page.getByRole("button", { name: "Archive" }).click();
	await expect(page.getByRole("main").getByRole("status")).toHaveText(`Archived “${tag} B”.`);
	await expect(page.getByText("Archived.", { exact: false }).first()).toBeVisible();
	await expect(page.getByRole("button", { name: "Archive" })).toHaveCount(0);

	// Hidden from the Dashboard, shown and marked with "Show archived", Status kept.
	await page.goto(`/?tag=${tag}`);
	await expect.poll(() => titles(page, tag)).toBe("AC");
	await page.getByRole("checkbox", { name: "Show archived" }).check();
	await expect(page).toHaveURL(/archived=all/);
	await expect.poll(() => titles(page, tag)).toBe("ABC");
	const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: `${tag} B` }) });
	await expect(row).toHaveAttribute("data-archived", "true");
	await expect(row.getByText("Archived", { exact: true })).toBeVisible();
	await expect(row.getByText("Exploring")).toBeVisible();
	await page.reload();
	await expect(page.getByRole("checkbox", { name: "Show archived" })).toBeChecked();

	// Restore puts it back in its old place.
	await row.getByRole("link").click();
	await page.getByRole("button", { name: "Restore" }).click();
	await expect(page.getByRole("main").getByRole("status")).toHaveText(`Restored “${tag} B”.`);
	await page.goto(`/?tag=${tag}`);
	await expect.poll(() => titles(page, tag)).toBe("ABC");

	// Archive again, then delete permanently, cancelling once first.
	await page.goto(`/ideas/${ids.B}`);
	await page.getByRole("button", { name: "Archive" }).click();
	await expect(page.getByRole("main").getByRole("status")).toHaveText(`Archived “${tag} B”.`);
	await page.getByRole("button", { name: "Delete permanently" }).click();
	const dialog = page.getByRole("alertdialog", { name: `Delete “${tag} B” permanently?` });
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
	await dialog.getByRole("button", { name: "Cancel" }).click();
	await expect(dialog).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Delete permanently" })).toBeFocused();

	await page.getByRole("button", { name: "Delete permanently" }).click();
	await dialog.getByRole("button", { name: "Delete permanently" }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole("status").filter({ hasText: "Deleted" })).toHaveText(`Deleted “${tag} B”.`);
	expect((await page.request.get(`/api/v1/ideas/${ids.B}`)).status()).toBe(404);
	await page.goto(`/?tag=${tag}&archived=all`);
	await expect.poll(() => titles(page, tag)).toBe("AC");
});

test("a delete the server refuses keeps the dialog open and says why", async ({ page }) => {
	const { tag, ids } = await seed(page);
	await page.request.post(`/api/v1/ideas/${ids.A}/archive`);
	await page.goto(`/ideas/${ids.A}`);
	await page.getByRole("button", { name: "Delete permanently" }).click();
	// Restored from somewhere else while the dialog was open.
	await page.request.post(`/api/v1/ideas/${ids.A}/restore`);
	const dialog = page.getByRole("alertdialog");
	await dialog.getByRole("button", { name: "Delete permanently" }).click();
	await expect(dialog.getByRole("alert")).toContainText("Only an Archived Idea can be deleted");
	await dialog.getByRole("button", { name: "Cancel" }).click();
	await expect(page.getByRole("button", { name: "Archive" })).toBeVisible();
	await expect(page.getByRole("heading", { level: 1, name: `${tag} A` })).toBeVisible();
});
