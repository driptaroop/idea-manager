import { describe, expect, it } from "vitest";
import { normalizeTag, Tags } from "./tags.ts";

describe("normalizeTag", () => {
	it.each([
		["rust", "rust"],
		["Rust", "rust"],
		["  rust  ", "rust"],
		["Dev Tools", "dev-tools"],
		["dev   tools", "dev-tools"],
		["dev\ttools\nnow", "dev-tools-now"],
		["dev tools", "dev-tools"], // no-break space counts as whitespace
		["dev-tools", "dev-tools"],
		["dev - tools", "dev---tools"], // only whitespace becomes a hyphen; hyphens are kept as typed
		["C++", "c++"],
		["Ünïcödé", "ünïcödé"],
		["café", "café"], // e + combining accent becomes the single character é
		["ÉCOLE", "école"],
		["İstanbul", "i̇stanbul"], // locale-independent lowercasing, the same on every machine
		["🦀 Rust", "🦀-rust"],
		["   ", ""],
		["", ""],
	])("%j → %j", (raw, tag) => {
		expect(normalizeTag(raw)).toBe(tag);
	});

	it("is idempotent", () => {
		for (const raw of ["Dev Tools", " A  b ", "café", "🦀 Rust"]) {
			expect(normalizeTag(normalizeTag(raw))).toBe(normalizeTag(raw));
		}
	});
});

describe("Tags", () => {
	it("normalises, removes duplicates and sorts", () => {
		expect(Tags.parse(["Rust", "rust", " RUST ", "Dev Tools", "dev-tools", "cli"])).toEqual([
			"cli",
			"dev-tools",
			"rust",
		]);
	});

	it("counts the limit after duplicates are removed", () => {
		const twenty = Array.from({ length: 20 }, (_, i) => `t${i}`);
		expect(Tags.parse([...twenty, "T0", "t1 "])).toHaveLength(20);
		expect(Tags.safeParse([...twenty, "t20"]).error?.issues[0]?.message).toBe("Must have at most 20 Tags");
	});

	it("measures length after normalising, in characters", () => {
		expect(Tags.parse([`  ${"a".repeat(40)}  `])).toEqual(["a".repeat(40)]);
		expect(Tags.safeParse(["a".repeat(41)]).error?.issues[0]?.message).toBe("Must be at most 40 characters");
		expect(Tags.parse(["🦀".repeat(40)])).toHaveLength(1);
	});

	it("rejects blank and non-text Tags", () => {
		const issues = Tags.safeParse(["ok", "  ", 3]).error?.issues ?? [];
		expect(issues.map((i) => [i.path.join("."), i.message])).toEqual([
			["1", "Required"],
			["2", "Must be text"],
		]);
	});

	it("accepts an empty list", () => {
		expect(Tags.parse([])).toEqual([]);
	});
});
