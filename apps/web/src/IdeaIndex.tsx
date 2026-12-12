import { Accessibility, type DragEndEvent, type DragOverEvent, type DragStartEvent } from "@dnd-kit/dom";
import { DragDropProvider } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import type { Idea } from "@idea-manager/shared";
import { GripVertical } from "lucide-react";
import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./IdeaIndex.module.css";
import { formatDate, KIND_LABELS } from "./labels.ts";
import { ideaPath, linkClick } from "./router.ts";
import { StatusStamp } from "./StatusStamp.tsx";
import { useShortcut } from "./shortcuts.ts";
import { Tags } from "./Tags.tsx";

type Props = {
	ideas: Idea[];
	/** Given only when the list is in Priority order: moves the Idea at `from` to sit at `to` in this list. */
	onMove?: (from: number, to: number) => void;
};

const HELP_ID = "reorder-help";

// The Idea last opened, so the Dashboard can put focus back on its row when you return.
let returnTo: string | null = null;
export const returnFocusTo = (id: string | null) => {
	returnTo = id;
};

const rowLinks = (list: HTMLElement | null) => [
	...(list?.querySelectorAll<HTMLAnchorElement>("a[data-row-link]") ?? []),
];

/** The Dashboard's ruled card index: one Idea per row, Kind in the margin column. */
export function IdeaIndex({ ideas, onMove }: Props) {
	const [announcement, setAnnouncement] = useState("");
	// Reordering moves a row's DOM node, which drops focus; this puts it back after React has moved it.
	const refocus = useRef<HTMLElement | null>(null);
	useLayoutEffect(() => {
		if (refocus.current?.isConnected && document.activeElement !== refocus.current) refocus.current.focus();
		refocus.current = null;
	});

	// Screen reader messages speak of titles and places, not ids. Read through a ref so the drag plugin,
	// set up once, always sees the current list.
	const current = useRef(ideas);
	current.current = ideas;

	const listRef = useRef<HTMLUListElement>(null);
	useEffect(() => {
		const id = returnTo;
		returnTo = null;
		if (id && ideas.some((i) => i.id === id))
			rowLinks(listRef.current)
				.find((a) => a.dataset.rowLink === id)
				?.focus();
	}, [ideas]);

	/** `j` / `k`: the next or previous row; from outside the list, the first or last. */
	const step = (by: 1 | -1) => {
		const all = rowLinks(listRef.current);
		const at = all.findIndex((a) => a.contains(document.activeElement));
		const next = at === -1 ? (by === 1 ? 0 : all.length - 1) : Math.min(Math.max(at + by, 0), all.length - 1);
		all[next]?.focus();
	};
	useShortcut("j", () => step(1));
	useShortcut("k", () => step(-1));
	const describe = (id: unknown, index: number) => {
		const idea = current.current.find((i) => i.id === id);
		return `“${idea?.title ?? "Idea"}” at position ${index + 1} of ${current.current.length}`;
	};

	function keyMove(e: KeyboardEvent, index: number) {
		if (!onMove || !e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
		e.preventDefault();
		const to = index + (e.key === "ArrowUp" ? -1 : 1);
		const idea = ideas[index] as Idea;
		if (to < 0 || to >= ideas.length) {
			setAnnouncement(`“${idea.title}” is already ${to < 0 ? "first" : "last"}`);
			return;
		}
		refocus.current = document.activeElement as HTMLElement | null;
		onMove(index, to);
		setAnnouncement(`Moved ${describe(idea.id, to)}`);
	}

	const list = (
		<ul ref={listRef} className={styles.index} aria-label="Ideas">
			{ideas.map((idea, index) => (
				<Row key={idea.id} idea={idea} index={index} reorderable={!!onMove} onKeyDown={(e) => keyMove(e, index)} />
			))}
		</ul>
	);

	const announcements = {
		dragstart: ({ operation: { source } }: DragStartEvent) =>
			source && isSortable(source) ? `Picked up ${describe(source.id, source.index)}` : undefined,
		dragover: ({ operation: { source } }: DragOverEvent) =>
			source && isSortable(source) ? `Now ${describe(source.id, source.index)}` : undefined,
		dragend: ({ operation: { source }, canceled }: DragEndEvent) => {
			if (!source || !isSortable(source)) return undefined;
			return canceled
				? `Move cancelled. ${describe(source.id, source.initialIndex)}`
				: `Dropped ${describe(source.id, source.index)}`;
		},
	};

	if (!onMove) return list;
	return (
		<DragDropProvider
			plugins={(defaults) => [
				...defaults.filter((p) => p !== Accessibility),
				Accessibility.configure({
					announcements,
				}),
			]}
			onDragEnd={({ operation: { source }, canceled }) => {
				if (canceled || !source || !isSortable(source)) return;
				if (source.initialIndex !== source.index) onMove(source.initialIndex, source.index);
			}}
		>
			<p id={HELP_ID} className="visually-hidden">
				Alt+Up and Alt+Down move this idea in your priority order.
			</p>
			{list}
			<div className="visually-hidden" aria-live="polite">
				{announcement}
			</div>
		</DragDropProvider>
	);
}

function Row({
	idea,
	index,
	reorderable,
	onKeyDown,
}: {
	idea: Idea;
	index: number;
	reorderable: boolean;
	onKeyDown: (e: KeyboardEvent) => void;
}) {
	const { ref, handleRef, isDragging } = useSortable({ id: idea.id, index, disabled: !reorderable });
	return (
		<li
			ref={ref}
			className={styles.row}
			data-dragging={isDragging || undefined}
			data-archived={idea.archived || undefined}
			onKeyDown={onKeyDown}
		>
			<span className={styles.kind}>
				{reorderable && (
					<button
						ref={handleRef}
						type="button"
						className={styles.handle}
						aria-label={`Reorder “${idea.title}”`}
						aria-describedby={HELP_ID}
					>
						<GripVertical aria-hidden size={16} />
					</button>
				)}
				<span className="visually-hidden">Kind: </span>
				{KIND_LABELS[idea.kind]}
			</span>
			<div className={styles.body}>
				<h2 className={styles.title}>
					<a
						href={ideaPath(idea.id)}
						className={styles.link}
						data-row-link={idea.id}
						onClick={linkClick(ideaPath(idea.id))}
						aria-describedby={reorderable ? HELP_ID : undefined}
					>
						{idea.title}
					</a>
				</h2>
				<p className={styles.description}>{idea.shortDescription}</p>
				<Tags tags={idea.tags} />
			</div>
			<div className={styles.meta}>
				{idea.archived && <span className={styles.archived}>Archived</span>}
				<StatusStamp status={idea.status} />
				<time className={styles.updated} dateTime={idea.updatedAt}>
					<span className="visually-hidden">Updated </span>
					{formatDate(idea.updatedAt)}
				</time>
			</div>
		</li>
	);
}
