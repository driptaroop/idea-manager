import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, test } from "@playwright/test";

test("Export data downloads a snapshot holding the Ideas", async ({ page }) => {
	const title = `Export test ${Date.now().toString(36)}${test.info().repeatEachIndex}`;
	await page.request.post("/api/v1/ideas", { data: { title, shortDescription: "Exported", kind: "tool" } });
	await page.goto("/");

	await page.getByRole("button", { name: "Menu" }).click();
	const downloading = page.waitForEvent("download");
	await page.getByRole("menuitem", { name: /Export data/ }).click();
	const download = await downloading;

	expect(download.suggestedFilename()).toMatch(/^idea-manager-\d{8}T\d{6}Z\.sqlite$/);
	await expect(page.getByRole("banner").getByRole("status")).toHaveText(`Exported ${download.suggestedFilename()}.`);

	const path = test.info().outputPath("snapshot.sqlite");
	await download.saveAs(path);
	expect(readFileSync(path).subarray(0, 15).toString()).toBe("SQLite format 3");
	const db = new DatabaseSync(path, { readOnly: true });
	expect(db.prepare("SELECT COUNT(*) AS n FROM ideas WHERE title = ?").get(title)).toEqual({ n: 1 });
	db.close();
});

test("a failed export says so", async ({ page }) => {
	await page.route("**/api/v1/backup", (route) =>
		route.fulfill({
			status: 500,
			contentType: "application/problem+json",
			body: JSON.stringify({ type: "about:blank", title: "Internal server error", status: 500 }),
		}),
	);
	await page.goto("/");
	await page.getByRole("button", { name: "Menu" }).click();
	await page.getByRole("menuitem", { name: /Export data/ }).click();
	await expect(page.getByRole("banner").getByRole("status")).toHaveText("Couldn't export: Internal server error");
});
