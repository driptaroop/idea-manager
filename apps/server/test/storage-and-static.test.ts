import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { DB_FILE, openSqliteStorage } from "../src/storage/sqlite.ts";
import { silentLog, startTestServer, tempDir } from "./helpers.ts";

const idea = { title: "t", shortDescription: "d", kind: "tool" } as const;
const m1 =
	"CREATE TABLE ideas (id TEXT PRIMARY KEY, title TEXT NOT NULL, short_description TEXT NOT NULL, kind TEXT NOT NULL, status TEXT NOT NULL, source TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)";
const m2 = "CREATE TABLE extra (x TEXT)";

describe("migrations", () => {
	it("doesn't make a backup when creating a brand-new database", async () => {
		const dir = tempDir();
		(await openSqliteStorage(dir.path, silentLog, [m1])).close();
		expect(readdirSync(dir.path).filter((f) => f.includes("pre-migration"))).toEqual([]);
		dir.remove();
	});

	it("backs up an existing database before applying pending migrations", async () => {
		const dir = tempDir();
		const first = await openSqliteStorage(dir.path, silentLog, [m1]);
		await first.createIdea(idea);
		first.close();

		(await openSqliteStorage(dir.path, silentLog, [m1, m2])).close();

		const backups = readdirSync(dir.path).filter((f) => f.startsWith(`${DB_FILE}.pre-migration-v1-`));
		expect(backups).toHaveLength(1);
		const copy = new DatabaseSync(join(dir.path, backups[0] as string), { readOnly: true });
		expect(copy.prepare("SELECT title FROM ideas").all()).toEqual([{ title: "t" }]);
		expect(copy.prepare("PRAGMA user_version").get()).toEqual({ user_version: 1 });
		copy.close();

		const db = new DatabaseSync(join(dir.path, DB_FILE), { readOnly: true });
		expect(db.prepare("PRAGMA user_version").get()).toEqual({ user_version: 2 });
		db.close();
		dir.remove();
	});

	it("refuses to open a database from a newer version of the app", async () => {
		const dir = tempDir();
		(await openSqliteStorage(dir.path, silentLog, [m1, m2])).close();
		await expect(openSqliteStorage(dir.path, silentLog, [m1])).rejects.toThrow(/newer than this server knows/);
		dir.remove();
	});

	it("keeps data across restarts", async () => {
		const dir = tempDir();
		const a = await openSqliteStorage(dir.path, silentLog);
		await a.createIdea(idea);
		a.close();
		const b = await openSqliteStorage(dir.path, silentLog);
		expect((await b.listIdeas()).total).toBe(1);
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
