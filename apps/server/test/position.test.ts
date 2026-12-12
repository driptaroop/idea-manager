import { describe, expect, it } from "vitest";
import { keyBetween, keysInOrder } from "../src/storage/position.ts";

/** Byte-wise order, as SQLite's BINARY collation compares. */
const sorted = (keys: string[]) => [...keys].sort((a, b) => (Buffer.from(a) < Buffer.from(b) ? -1 : 1));

describe("position keys", () => {
	it("makes a first key, and keys before and after any key", () => {
		const first = keyBetween(null, null);
		const before = keyBetween(null, first);
		const after = keyBetween(first, null);
		expect(sorted([after, first, before])).toEqual([before, first, after]);
	});

	it("makes a key strictly between two neighbours, even adjacent ones", () => {
		const [a, b] = keysInOrder(2) as [string, string];
		const mid = keyBetween(a, b);
		expect(a < mid && mid < b).toBe(true);
		const nearA = keyBetween(a, mid);
		expect(a < nearA && nearA < mid).toBe(true);
	});

	it("gives a whole list ascending, distinct keys", () => {
		const keys = keysInOrder(500);
		expect(new Set(keys).size).toBe(500);
		expect(sorted(keys)).toEqual(keys);
	});

	it("handles none at all", () => {
		expect(keysInOrder(0)).toEqual([]);
	});

	it.each([
		["right after the same Idea", (keys: string[]) => keyBetween(keys[0] as string, keys[1] as string)],
		["at the very top", (keys: string[]) => keyBetween(null, keys[0] as string)],
		["at the very bottom", (keys: string[]) => keyBetween(keys.at(-1) as string, null)],
	])("stays ordered after 1,000 inserts %s, with keys still short", (_, insert) => {
		let keys = keysInOrder(2);
		for (let i = 0; i < 1000; i++) keys = sorted([...keys, insert(keys)]);
		expect(new Set(keys).size).toBe(1002);
		expect(sorted(keys)).toEqual(keys);
		// Text keys grow as inserts pile up in one gap, but slowly: a few hundred bytes at worst here.
		expect(Math.max(...keys.map((k) => k.length))).toBeLessThan(300);
	});

	it("refuses bounds that are equal or the wrong way round", () => {
		const [a, b] = keysInOrder(2) as [string, string];
		expect(() => keyBetween(a, a)).toThrow();
		expect(() => keyBetween(b, a)).toThrow();
	});
});
