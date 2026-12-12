import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DEFAULT_QUERY } from "@idea-manager/shared";
import { describe, expect, it } from "vitest";
import { applyMigration, DB_FILE, MIGRATIONS, openSqliteStorage } from "../src/storage/sqlite.ts";
import { silentLog, startTestServer, tempDir } from "./helpers.ts";

const idea = { title: "t", shortDescription: "d", kind: "tool" } as const;

/** A database as an older release left it: the first `version` migrations applied, plus one Idea. */
function oldDatabase(dir: string, version: number) {
	const db = new DatabaseSync(join(dir, DB_FILE));
	for (const m of MIGRATIONS.slice(0, version)) applyMigration(db, m);
	db.exec(`PRAGMA user_version = ${version}`);
	db.prepare(
		`INSERT INTO ideas (id, title, short_description, kind, status, source, archived, version, created_at, updated_at)
		 VALUES ('01a26b20-dd2a-7570-905e-b60c65bf06ba', 'old', 'd', 'tool', 'raw', 'manual', 0, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
	).run();
	db.close();
}

describe("migrations", () => {
	it("doesn't make a backup when creating a brand-new database", async () => {
		const dir = tempDir();
		(await openSqliteStorage(dir.path, silentLog)).close();
		expect(readdirSync(dir.path).filter((f) => f.includes("pre-migration"))).toEqual([]);
		dir.remove();
	});

	it("backs up an existing database, then upgrades it keeping its Ideas", async () => {
		const dir = tempDir();
		oldDatabase(dir.path, 1);

		const storage = await openSqliteStorage(dir.path, silentLog);
		const [upgraded] = (await storage.listIdeas(DEFAULT_QUERY)).items;
		expect(upgraded).toMatchObject({ title: "old", pitch: null, usp: null });
		storage.close();

		const backups = readdirSync(dir.path).filter((f) => f.startsWith(`${DB_FILE}.pre-migration-v1-`));
		expect(backups).toHaveLength(1);
		const copy = new DatabaseSync(join(dir.path, backups[0] as string), { readOnly: true });
		expect(copy.prepare("SELECT title FROM ideas").all()).toEqual([{ title: "old" }]);
		expect(copy.prepare("PRAGMA user_version").get()).toEqual({ user_version: 1 });
		copy.close();

		const db = new DatabaseSync(join(dir.path, DB_FILE), { readOnly: true });
		expect(db.prepare("PRAGMA user_version").get()).toEqual({ user_version: MIGRATIONS.length });
		db.close();
		dir.remove();
	});

	it("gives Ideas from before Priority order existed their creation order, then adds new ones below", async () => {
		const dir = tempDir();
		const db = new DatabaseSync(join(dir.path, DB_FILE));
		for (const m of MIGRATIONS.slice(0, 4)) applyMigration(db, m);
		db.exec("PRAGMA user_version = 4");
		// Inserted out of creation order, as nothing promised the rows were stored in order.
		for (const [n, created] of [
			[2, "2026-02-01T00:00:00.000Z"],
			[3, "2026-03-01T00:00:00.000Z"],
			[1, "2026-01-01T00:00:00.000Z"],
		] as const) {
			db.prepare(
				`INSERT INTO ideas (id, title, short_description, kind, status, source, archived, version, created_at, updated_at)
				 VALUES (?, ?, 'd', 'tool', 'raw', 'manual', 0, 1, ?, ?)`,
			).run(`01a26b20-dd2a-7570-905e-b60c65bf06b${n}`, `old ${n}`, created, created);
		}
		db.close();

		const storage = await openSqliteStorage(dir.path, silentLog);
		await storage.createIdea(idea);
		const titles = (await storage.listIdeas(DEFAULT_QUERY)).items.map((i) => i.title);
		expect(titles).toEqual(["old 1", "old 2", "old 3", "t"]);
		storage.close();
		dir.remove();
	});

	it("refuses to open a database from a newer version of the app", async () => {
		const dir = tempDir();
		oldDatabase(dir.path, MIGRATIONS.length);
		const db = new DatabaseSync(join(dir.path, DB_FILE));
		db.exec(`PRAGMA user_version = ${MIGRATIONS.length + 1}`);
		db.close();
		await expect(openSqliteStorage(dir.path, silentLog)).rejects.toThrow(/newer than this server knows/);
		dir.remove();
	});

	it("keeps data across restarts", async () => {
		const dir = tempDir();
		const a = await openSqliteStorage(dir.path, silentLog);
		await a.createIdea(idea);
		a.close();
		const b = await openSqliteStorage(dir.path, silentLog);
		expect((await b.listIdeas(DEFAULT_QUERY)).total).toBe(1);
		b.close();
		dir.remove();
	});
});

describe("serving the web app", () => {
	it("serves the entry page for client-side routes but not for the API", async () => {
		const web = tempDir();
		writeFileSync(join(web.path, "index.html"), "<!doctype html><title>Idea Manager</title>");
		const server = await startTestServer({ webDir: web.path });

		for (const path of ["/", "/ideas/some-id"]) {
			const res = await server.get(path);
			expect(res.status).toBe(200);
			expect(await res.text()).toContain("<title>Idea Manager</title>");
		}
		const api = await server.get("/api/v1/missing");
		expect(api.headers.get("content-type")).toContain("application/problem+json");

		await server.stop();
		web.remove();
	});
});
