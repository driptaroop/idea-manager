import { z } from "zod";

export const TAG_LIMITS = { length: 40, perIdea: 20 } as const;

/**
 * The one spelling of a Tag: trimmed, lowercased, each run of whitespace turned into a hyphen.
 * "Dev Tools", " dev   tools" and "dev-tools" are all the Tag "dev-tools".
 */
export function normalizeTag(raw: string): string {
	// NFC first, so "é" typed as one character or as e + accent is the same Tag.
	return raw.normalize("NFC").trim().toLowerCase().replace(/\s+/g, "-");
}

/** Length in characters as a person counts them, so one emoji isn't two. */
const length = (s: string) => [...s].length;

const Tag = z
	.string({ error: (i) => (i.input === undefined ? "Required" : "Must be text") })
	.transform(normalizeTag)
	.refine((t) => t.length > 0, "Required")
	.refine((t) => length(t) <= TAG_LIMITS.length, `Must be at most ${TAG_LIMITS.length} characters`);

/** Tags as sent by a client: normalised, then de-duplicated, at most 20 distinct. Order isn't kept. */
export const Tags = z
	.array(Tag, { error: (i) => (i.input === undefined ? "Required" : "Must be a list") })
	.transform((tags) => [...new Set(tags)].sort())
	.refine((tags) => tags.length <= TAG_LIMITS.perIdea, `Must have at most ${TAG_LIMITS.perIdea} Tags`)
	.meta({
		description:
			"Lowercased, trimmed, whitespace runs turned into '-', duplicates removed; 1–40 characters each, at most 20.",
	});

export const TagCount = z.object({ name: z.string(), count: z.int().min(1) });
export const TagList = z.object({ items: z.array(TagCount) });
/** Sources in use, with counts: the same shape as Tags. */
export const SourceList = TagList;
export type TagCount = z.infer<typeof TagCount>;
export type TagList = z.infer<typeof TagList>;
