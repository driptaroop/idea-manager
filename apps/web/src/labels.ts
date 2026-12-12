import type { Kind, LongField, Status } from "@idea-manager/shared";

export const KIND_LABELS: Record<Kind, string> = {
	startup: "Startup",
	product: "Product",
	tool: "Tool",
	other: "Other",
};

export const STATUS_LABELS: Record<Status, string> = {
	raw: "Raw",
	exploring: "Exploring",
	building: "Building",
	shipped: "Shipped",
	shelved: "Shelved",
	rejected: "Rejected",
};

/** Each detail's label on the card, and the prompt shown while it's still blank. */
export const LONG_FIELD_TEXT: Record<LongField, { label: string; prompt: string }> = {
	pitch: { label: "Pitch", prompt: "What is it, and why is it compelling?" },
	targetAudience: { label: "Target audience", prompt: "Who is this for?" },
	gap: { label: "Gap", prompt: "What isn't being solved today?" },
	risks: { label: "Risks", prompt: "What could make this fail, or not worth building?" },
	whyBuild: { label: "Why build", prompt: "What's the case for building it?" },
	whyNotBuild: { label: "Why not build", prompt: "What's the case against?" },
	usp: { label: "USP", prompt: "What does it offer that competitors don't?" },
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** e.g. "12 Dec 2026" */
export const formatDate = (iso: string) => dateFormat.format(new Date(iso));
