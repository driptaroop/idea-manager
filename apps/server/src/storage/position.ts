import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";

/**
 * Priority order is a text key per Idea, compared byte by byte (SQLite's default BINARY collation; on
 * Postgres the column needs COLLATE "C"). Keys use 0-9A-Za-z, which sort the same way in every byte-wise
 * comparison, so a key between two others can always be made and a move rewrites only one row.
 */

/** A key that sorts after `before` and before `after`; null means the start or end of the order. */
export function keyBetween(before: string | null, after: string | null): string {
	// The library quietly swaps bounds given the wrong way round; here that can only mean a bug, so stop.
	if (before !== null && after !== null && before >= after) {
		throw new Error(`Position ${before} isn't before ${after}`);
	}
	return generateKeyBetween(before, after);
}

/** `n` keys in ascending order, evenly spread, for giving a whole list its first order. */
export function keysInOrder(n: number): string[] {
	return generateNKeysBetween(null, null, n);
}
