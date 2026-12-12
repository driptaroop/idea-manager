import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Idea, IdeaList, ProblemDetails, TagList } from "@idea-manager/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DB_FILE } from "../src/storage/sqlite.ts";
import { startTestServer, type TestServer } from "./helpers.ts";

let server: TestServer;
let ids: Map<string, string>;

/** Ideas A–C in that order. B has a Tag, a Competitor and a Link, and is Exploring. */
beforeEach(async () => {
	server = await startTestServer();
	ids = new Map();
	for (const code of ["A", "B", "C"]) {
		const extra =
			code === "B"
				? { tags: ["cli"], competitors: [{ name: "ripgrep" }], links: [{ label: "Repo", url: "https://example.com" }] }
				: {};
		const res = await server.post("/api/v1/ideas", { title: code, shortDescription: "d", kind: "tool", ...extra });
		ids.set(code, Idea.parse(await res.json()).id);
	}
	const b = Idea.parse(await (await server.get(`/api/v1/ideas/${id("B")}`)).json());
	await server.patch(`/api/v1/ideas/${id("B")}`, { version: b.version, status: "exploring" });
});
afterEach(() => server.stop());

const id = (code: string) => ids.get(code) as string;
const getIdea = async (code: string) => Idea.parse(await (await server.get(`/api/v1/ideas/${id(code)}`)).json());
const archive = (code: string) => server.post(`/api/v1/ideas/${id(code)}/archive`, {});
const restore = (code: string) => server.post(`/api/v1/ideas/${id(code)}/restore`, {});
const remove = (code: string) => server.delete(`/api/v1/ideas/${id(code)}`);

async function titles(search = "") {
	const list = IdeaList.parse(await (await server.get(`/api/v1/ideas${search}`)).json());
	return list.items.map((i) => i.title).join("");
}

describe("archive and restore", () => {
	it("archives an Idea, keeping its Status and lists, and bumps version and updatedAt", async () => {
		const before = await getIdea("B");
		const res = await archive("B");
		expect(res.status).toBe(200);
		const archived = Idea.parse(await res.json());
		expect(archived).toMatchObject({
			archived: true,
			status: "exploring",
			version: before.version + 1,
			tags: ["cli"],
			competitors: [{ name: "ripgrep" }],
		});
		expect(archived.updatedAt > before.updatedAt).toBe(true);
		expect(await getIdea("B")).toEqual(archived);
	});

	it("hides Archived Ideas by default, and lists them with archived=true or all", async () => {
		await archive("B");
		expect(await titles()).toBe("AC");
		expect(await titles("?archived=false")).toBe("AC");
		expect(await titles("?archived=true")).toBe("B");
		expect(await titles("?archived=all")).toBe("ABC");
		const list = IdeaList.parse(await (await server.get("/api/v1/ideas?archived=true")).json());
		expect(list.total).toBe(1);
	});

	it("combines archived with other filters", async () => {
		await archive("B");
		await archive("C");
		expect(await titles("?archived=true&tag=cli")).toBe("B");
		expect(await titles("?archived=all&status=raw")).toBe("AC");
	});

	it("restores an Idea to its old place in the Priority order, with its Status", async () => {
		await archive("B");
		const res = await restore("B");
		expect(res.status).toBe(200);
		const restored = Idea.parse(await res.json());
		expect(restored).toMatchObject({ archived: false, status: "exploring" });
		expect(await titles()).toBe("ABC");
	});

	it("keeps the Priority order position through archive and restore", async () => {
		const db = new DatabaseSync(join(server.dataDir, DB_FILE));
		const position = () =>
			(db.prepare("SELECT position FROM ideas WHERE id = ?").get(id("B")) as { position: string }).position;
		const before = position();
		await archive("B");
		expect(position()).toBe(before);
		await restore("B");
		expect(position()).toBe(before);
		db.close();
	});

	it("changes nothing when archiving an Archived Idea or restoring a listed one", async () => {
		const archived = Idea.parse(await (await archive("A")).json());
		expect(Idea.parse(await (await archive("A")).json())).toEqual(archived);
		const restored = Idea.parse(await (await restore("A")).json());
		expect(Idea.parse(await (await restore("A")).json())).toEqual(restored);
		expect(restored.version).toBe(archived.version + 1);
	});

	it("answers 404 for an unknown Idea", async () => {
		for (const action of ["archive", "restore"]) {
			const res = await server.post(`/api/v1/ideas/01900000-0000-7000-8000-000000000000/${action}`, {});
			expect(res.status).toBe(404);
			expect(ProblemDetails.parse(await res.json()).title).toBe("Idea not found");
		}
	});
});

describe("DELETE /ideas/:id", () => {
	it("refuses to delete an Idea that isn't Archived", async () => {
		const res = await remove("B");
		expect(res.status).toBe(409);
		expect(res.headers.get("content-type")).toContain("application/problem+json");
		expect(ProblemDetails.parse(await res.json())).toMatchObject({
			status: 409,
			title: "Idea isn't archived",
			detail: expect.stringContaining("Archive it first"),
		});
		expect((await getIdea("B")).title).toBe("B");
	});

	it("deletes an Archived Idea with its Tags, Competitors and Links", async () => {
		await archive("B");
		const res = await remove("B");
		expect(res.status).toBe(204);
		expect(await res.text()).toBe("");
		expect((await server.get(`/api/v1/ideas/${id("B")}`)).status).toBe(404);
		expect(await titles("?archived=all")).toBe("AC");
		expect(TagList.parse(await (await server.get("/api/v1/tags")).json()).items).toEqual([]);

		const db = new DatabaseSync(join(server.dataDir, DB_FILE));
		for (const table of ["idea_tags", "competitors", "links"]) {
			expect(db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE idea_id = ?`).get(id("B"))).toEqual({ n: 0 });
		}
		db.close();
	});

	it("answers 404 for an unknown or already deleted Idea", async () => {
		await archive("A");
		expect((await remove("A")).status).toBe(204);
		const res = await remove("A");
		expect(res.status).toBe(404);
		expect(ProblemDetails.parse(await res.json()).title).toBe("Idea not found");
	});

	it("leaves the others' order alone", async () => {
		await archive("B");
		await remove("B");
		expect(await titles()).toBe("AC");
		const res = await server.post("/api/v1/ideas", { title: "D", shortDescription: "d", kind: "tool" });
		expect(res.status).toBe(201);
		expect(await titles()).toBe("ACD");
	});
});

describe("OpenAPI", () => {
	it("documents archive, restore, delete and the archived parameter", async () => {
		// biome-ignore lint/suspicious/noExplicitAny: walking an untyped JSON document
		const spec: any = await (await server.get("/api/v1/openapi.json")).json();
		expect(spec.paths["/ideas/{id}/archive"].post.operationId).toBe("archiveIdea");
		expect(spec.paths["/ideas/{id}/restore"].post.operationId).toBe("restoreIdea");
		expect(Object.keys(spec.paths["/ideas/{id}"].delete.responses)).toEqual(["204", "401", "404", "409"]);
		const param = spec.paths["/ideas"].get.parameters.find((p: { name: string }) => p.name === "archived");
		expect(param.schema).toMatchObject({ enum: ["false", "true", "all"], default: "false" });
	});
});
