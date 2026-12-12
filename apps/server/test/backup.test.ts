import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Idea } from "@idea-manager/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { backupStamp } from "../src/app.ts";
import { startTestServer, type TestServer } from "./helpers.ts";

let server: TestServer;
let scratch: string;
let originalTmp: string | undefined;

// Snapshots go through the OS temp directory; point it somewhere we can check is left empty.
beforeEach(async () => {
	originalTmp = process.env.TMPDIR;
	scratch = mkdtempSync(join(tmpdir(), "backup-test-"));
	process.env.TMPDIR = scratch;
	server = await startTestServer();
});
afterEach(async () => {
	await server.stop();
	if (originalTmp === undefined) delete process.env.TMPDIR;
	else process.env.TMPDIR = originalTmp;
	rmSync(scratch, { recursive: true, force: true });
});

const add = (title: string) =>
	server.post("/api/v1/ideas", { title, shortDescription: "d", kind: "tool", tags: ["t"] });

/** Saves a downloaded snapshot and opens it read-only. */
async function open(res: Response) {
	const path = join(scratch, "downloaded.sqlite");
	writeFileSync(path, Buffer.from(await res.arrayBuffer()));
	return new DatabaseSync(path, { readOnly: true });
}

describe("GET /backup", () => {
	it("downloads a valid SQLite database with every Idea, including ones written just before", async () => {
		for (const t of ["one", "two", "three"]) expect((await add(t)).status).toBe(201);
		const archived = Idea.parse(await (await add("archived")).json());
		await server.post(`/api/v1/ideas/${archived.id}/archive`, {});
		expect((await add("moments before")).status).toBe(201);

		const res = await server.get("/api/v1/backup");
		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toBe("application/vnd.sqlite3");
		expect(res.headers.get("cache-control")).toBe("no-store");
		expect(res.headers.get("content-disposition")).toMatch(
			/^attachment; filename="idea-manager-\d{8}T\d{6}Z\.sqlite"$/,
		);

		const db = await open(res);
		expect((db.prepare("PRAGMA integrity_check").get() as { integrity_check: string }).integrity_check).toBe("ok");
		const titles = (db.prepare("SELECT title FROM ideas ORDER BY position").all() as { title: string }[]).map(
			(r) => r.title,
		);
		expect(titles).toEqual(["one", "two", "three", "archived", "moments before"]);
		expect(db.prepare("SELECT COUNT(*) AS n FROM idea_tags").get()).toEqual({ n: 5 });
		expect((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version).toBeGreaterThan(0);
		db.close();
	});

	it("stays consistent while writes run alongside it", async () => {
		for (let i = 0; i < 20; i++) await add(`before ${i}`);
		const writes = Array.from({ length: 20 }, (_, i) => add(`during ${i}`));
		const res = await server.get("/api/v1/backup");
		await Promise.all(writes);
		const db = await open(res);
		expect((db.prepare("PRAGMA integrity_check").get() as { integrity_check: string }).integrity_check).toBe("ok");
		const n = (db.prepare("SELECT COUNT(*) AS n FROM ideas").get() as { n: number }).n;
		expect(n).toBeGreaterThanOrEqual(20);
		expect(n).toBeLessThanOrEqual(40);
		db.close();
	});

	it("leaves no temporary files behind", async () => {
		await add("x");
		await (await server.get("/api/v1/backup")).arrayBuffer();
		await (await server.get("/api/v1/backup")).arrayBuffer();
		// The override took: this server's own data directory was made there too.
		expect(server.dataDir.startsWith(scratch)).toBe(true);
		expect(readdirSync(scratch).filter((f) => f.startsWith("idea-manager-backup-"))).toEqual([]);
	});

	it("is documented in OpenAPI", async () => {
		// biome-ignore lint/suspicious/noExplicitAny: walking an untyped JSON document
		const spec: any = await (await server.get("/api/v1/openapi.json")).json();
		expect(spec.paths["/backup"].get.operationId).toBe("downloadBackup");
		expect(spec.paths["/backup"].get.responses["401"]).toBeDefined();
	});
});

describe("behind the API token", () => {
	it("needs the token when one is set", async () => {
		const locked = await startTestServer({ env: { IDEA_MANAGER_API_TOKEN: "tok" } });
		expect((await locked.get("/api/v1/backup")).status).toBe(401);
		const ok = await fetch(`${locked.url}/api/v1/backup`, { headers: { authorization: "Bearer tok" } });
		expect(ok.status).toBe(200);
		await ok.arrayBuffer();
		await locked.stop();
	});
});

describe("backupStamp", () => {
	it("is UTC in ISO 8601 basic format", () => {
		expect(backupStamp(new Date("2026-12-12T20:15:30.123Z"))).toBe("20261212T201530Z");
	});
});
