import {
	DEFAULT_ORDER,
	DEFAULT_QUERY,
	type Idea,
	type IdeaQuery,
	isFiltered,
	KINDS,
	type Order,
	readIdeaQuery,
	SORTS,
	type Sort,
	STATUSES,
	type TagCount,
	writeIdeaQuery,
} from "@idea-manager/shared";
import { ArrowDownUp, Check, ChevronDown, X } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api.ts";
import styles from "./Dashboard.module.css";
import { IdeaForm } from "./IdeaForm.tsx";
import { IdeaIndex } from "./IdeaIndex.tsx";
import { KIND_LABELS, ORDER_LABELS, SORT_LABELS, STATUS_LABELS } from "./labels.ts";
import menu from "./Menu.module.css";
import { navigate, useSearch } from "./router.ts";

/** The Dashboard loads this many Ideas at a time (the API's maximum page), with "Show more" past it. */
const PAGE_SIZE = 200;

type FilterKey = "kind" | "status" | "tag" | "source";

/** A message for the Dashboard to show once it opens, e.g. after an Idea is deleted from its page. */
let pendingNotice: string | null = null;
export const noticeForDashboard = (message: string) => {
	pendingNotice = message;
};

/**
 * The Dashboard's view (filters, search, sort) lives in the URL, so Back, reload and bookmarks keep it.
 * Reading and writing go through the same shared functions as the API, so the two can't drift apart.
 */
export function useDashboardQuery() {
	const search = useSearch();
	const query = useMemo(() => ({ ...readIdeaQuery(new URLSearchParams(search)).query, offset: 0 }), [search]);
	const setQuery = useCallback(
		(changes: Partial<IdeaQuery>) => {
			// Paging isn't part of the view; the Dashboard pages on its own.
			const params = writeIdeaQuery({ ...query, ...changes, limit: DEFAULT_QUERY.limit, offset: 0 }).toString();
			navigate(params ? `/?${params}` : "/");
		},
		[query],
	);
	return [query, setQuery] as const;
}

export function Dashboard({ adding, setAdding }: { adding: boolean; setAdding: (adding: boolean) => void }) {
	const [query, setQuery] = useDashboardQuery();
	const [page, setPage] = useState<{ items: Idea[]; total: number } | null>(null);
	const [loadError, setLoadError] = useState<string | null>(null);
	const latest = useRef(0);
	const [moveError, setMoveError] = useState<string | null>(null);
	const [notice] = useState(() => pendingNotice);
	// How many Ideas are Archived, checked only when the default view is empty, to say where they all went.
	const [archivedCount, setArchivedCount] = useState(0);
	const filtered = isFiltered(query);
	const showingArchived = query.archived !== "false";

	useEffect(() => {
		pendingNotice = null;
	}, []);

	const load = useCallback(
		async (offset = 0) => {
			// Only the newest request may update the list, so a slow old response can't overwrite a newer view.
			const request = ++latest.current;
			try {
				const res = await api.listIdeas({ ...query, limit: PAGE_SIZE, offset });
				if (request !== latest.current) return;
				setPage((p) => ({
					items: offset === 0 || !p ? res.items : [...p.items, ...res.items],
					total: res.total,
				}));
				setLoadError(null);
				if (res.total === 0 && query.archived === "false" && !isFiltered(query)) {
					const archived = await api.listIdeas({ archived: "true", limit: 1 });
					if (request === latest.current) setArchivedCount(archived.total);
				}
			} catch (err) {
				if (request !== latest.current) return;
				setLoadError(err instanceof Error ? err.message : "Couldn't load ideas");
			}
		},
		[query],
	);

	useEffect(() => {
		void load();
	}, [load]);

	// Agents add Ideas while you're elsewhere: refresh when the window is back in view.
	useEffect(() => {
		const refresh = () => {
			if (document.visibilityState === "visible") void load();
		};
		window.addEventListener("focus", refresh);
		document.addEventListener("visibilitychange", refresh);
		return () => {
			window.removeEventListener("focus", refresh);
			document.removeEventListener("visibilitychange", refresh);
		};
	}, [load]);

	/**
	 * Moves the Idea at `from` to `to` in the list on screen, then tells the server where it went relative to
	 * its new neighbour there. That keeps a move in a filtered view next to the Ideas you can see, without
	 * shifting any you can't. Shows at once; rolls back if the server refuses.
	 */
	async function move(from: number, to: number) {
		if (!page) return;
		const before = page.items;
		const moved = before[from];
		const neighbour = before[to];
		if (!moved || !neighbour || from === to) return;
		const items = [...before];
		items.splice(to, 0, ...items.splice(from, 1));
		setPage({ ...page, items });
		setMoveError(null);
		// Moving down the screen means after the neighbour, unless the screen shows Priority bottom first.
		const after = to > from !== (query.order === "desc");
		try {
			const updated = await api.moveIdea(moved.id, after ? { after: neighbour.id } : { before: neighbour.id });
			setPage((p) => p && { ...p, items: p.items.map((i) => (i.id === updated.id ? updated : i)) });
		} catch (err) {
			setPage((p) => p && { ...p, items: before });
			setMoveError(
				`Couldn't move “${moved.title}”: ${err instanceof Error ? err.message : "the server refused"}. It's back where it was.`,
			);
			void load();
		}
	}

	const clearFilters = () => setQuery({ kind: [], status: [], tag: [], source: [], q: "" });

	return (
		<>
			<h1 className="visually-hidden">All ideas</h1>
			{adding && (
				<IdeaForm
					mode="create"
					onSaved={() => {
						setAdding(false);
						void load();
					}}
					onCancel={() => setAdding(false)}
				/>
			)}
			{notice && (
				<p role="status" className={styles.success}>
					{notice}
				</p>
			)}
			{(page === null || page.total > 0 || filtered || showingArchived) && (
				<Toolbar query={query} setQuery={setQuery} />
			)}
			{filtered && <ActiveFilters query={query} setQuery={setQuery} total={page?.total} onClear={clearFilters} />}
			{loadError && (
				<p role="alert" className={styles.notice}>
					{loadError}
				</p>
			)}

			{page?.total === 0 && !filtered && !showingArchived && archivedCount > 0 && !adding && (
				<div className={styles.empty}>
					<p>Every idea is archived ({archivedCount}). Restore one to bring it back, or add a new idea.</p>
					<button type="button" className="button" onClick={() => setQuery({ archived: "all" })}>
						Show archived
					</button>
				</div>
			)}
			{page?.total === 0 && !filtered && !showingArchived && archivedCount === 0 && !adding && (
				<div className={styles.empty}>
					<p>No ideas yet. Capture the first one: a title, a line about it and its kind are enough.</p>
					<button type="button" className="button" data-variant="primary" onClick={() => setAdding(true)}>
						Add idea
					</button>
				</div>
			)}
			{page?.total === 0 && !filtered && showingArchived && (
				<div className={styles.empty}>
					<p>{query.archived === "true" ? "No archived ideas." : "No ideas yet."}</p>
				</div>
			)}
			{page?.total === 0 && filtered && (
				<div className={styles.empty}>
					<p>No ideas match these filters.</p>
					<button type="button" className="button" onClick={clearFilters}>
						Clear filters
					</button>
				</div>
			)}

			{moveError && (
				<p role="alert" className={styles.error}>
					{moveError}
				</p>
			)}
			{page && page.items.length > 0 && (
				<IdeaIndex
					ideas={page.items}
					onMove={query.sort === "priority" ? (from, to) => void move(from, to) : undefined}
				/>
			)}
			{page && page.items.length < page.total && (
				<div className={styles.more}>
					<button type="button" className="button" onClick={() => void load(page.items.length)}>
						Show more
					</button>
					<span className={styles.count}>
						Showing {page.items.length} of {page.total}
					</span>
				</div>
			)}
		</>
	);
}

function Toolbar({ query, setQuery }: { query: IdeaQuery; setQuery: (changes: Partial<IdeaQuery>) => void }) {
	const [tags, setTags] = useState<TagCount[] | null>(null);
	const [sources, setSources] = useState<TagCount[] | null>(null);
	const set = (key: FilterKey) => (values: string[]) => setQuery({ [key]: values });

	return (
		<section className={styles.toolbar} aria-label="Sort and filter">
			<div className={styles.filters}>
				<FilterMenu
					label="Kind"
					options={KINDS.map((k) => ({ value: k, label: KIND_LABELS[k] }))}
					selected={query.kind}
					onChange={set("kind")}
				/>
				<FilterMenu
					label="Status"
					options={STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }))}
					selected={query.status}
					onChange={set("status")}
				/>
				<FilterMenu
					label="Tags"
					hint="Ideas with every Tag you pick"
					options={withSelected(tags, query.tag)}
					selected={query.tag}
					onChange={set("tag")}
					onOpen={() =>
						void api.listTags().then(
							(r) => setTags(r.items),
							() => setTags([]),
						)
					}
					loading={tags === null}
				/>
				<FilterMenu
					label="Source"
					options={withSelected(sources, query.source)}
					selected={query.source}
					onChange={set("source")}
					onOpen={() =>
						void api.listSources().then(
							(r) => setSources(r.items),
							() => setSources([]),
						)
					}
					loading={sources === null}
				/>
				<label className={styles.toggle}>
					<input
						type="checkbox"
						checked={query.archived !== "false"}
						onChange={(e) => setQuery({ archived: e.target.checked ? "all" : "false" })}
					/>
					Show archived
				</label>
			</div>
			<div className={styles.sort}>
				<label htmlFor="dashboard-sort" className={styles.sortLabel}>
					Sort by
				</label>
				<select
					id="dashboard-sort"
					className={styles.select}
					value={query.sort}
					onChange={(e) => {
						const sort = e.target.value as Sort;
						setQuery({ sort, order: DEFAULT_ORDER[sort] });
					}}
				>
					{SORTS.map((s) => (
						<option key={s} value={s}>
							{SORT_LABELS[s]}
						</option>
					))}
				</select>
				<button
					type="button"
					className={styles.order}
					onClick={() => setQuery({ order: flip(query.order) })}
					aria-label={`${ORDER_LABELS[query.sort][query.order]}. Switch to ${ORDER_LABELS[query.sort][flip(query.order)]}`}
				>
					<ArrowDownUp aria-hidden size={16} />
					{ORDER_LABELS[query.sort][query.order]}
				</button>
			</div>
		</section>
	);
}

const flip = (o: Order): Order => (o === "asc" ? "desc" : "asc");

type Option = { value: string; label: string; count?: number };

/** Menu options from the server's counts, plus any value already in the URL that no Idea has now. */
function withSelected(counts: TagCount[] | null, selected: string[]): Option[] {
	const options: Option[] = (counts ?? []).map((c) => ({ value: c.name, label: c.name, count: c.count }));
	for (const v of selected) if (!options.some((o) => o.value === v)) options.push({ value: v, label: v });
	return options;
}

/** A filter as a menu of checkboxes. Picking one keeps the menu open, so several can be picked in a row. */
function FilterMenu({
	label,
	hint,
	options,
	selected,
	onChange,
	onOpen,
	loading = false,
}: {
	label: string;
	hint?: string;
	options: Option[];
	selected: string[];
	onChange: (values: string[]) => void;
	onOpen?: () => void;
	loading?: boolean;
}) {
	return (
		<DropdownMenu.Root modal={false} onOpenChange={(open) => open && onOpen?.()}>
			<DropdownMenu.Trigger className={styles.filter} data-active={selected.length > 0 || undefined}>
				{label}
				{selected.length > 0 && (
					<span className={styles.badge}>
						{selected.length}
						<span className="visually-hidden"> selected</span>
					</span>
				)}
				<ChevronDown aria-hidden size={16} />
			</DropdownMenu.Trigger>
			<DropdownMenu.Portal>
				<DropdownMenu.Content className={menu.menu} align="start" sideOffset={6}>
					{hint && <DropdownMenu.Label className={menu.label}>{hint}</DropdownMenu.Label>}
					{options.length === 0 && (
						<div className={menu.empty}>{loading && onOpen ? "Loading…" : `No ${label.toLowerCase()} yet`}</div>
					)}
					{options.map((o) => (
						<DropdownMenu.CheckboxItem
							key={o.value}
							className={menu.item}
							checked={selected.includes(o.value)}
							onCheckedChange={(checked) =>
								onChange(checked ? [...selected, o.value] : selected.filter((v) => v !== o.value))
							}
							onSelect={(e) => e.preventDefault()}
						>
							<span className={menu.indicator}>
								<DropdownMenu.ItemIndicator>
									<Check aria-hidden size={16} />
								</DropdownMenu.ItemIndicator>
							</span>
							{o.label}
							{o.count !== undefined && <span className={menu.aside}>{o.count}</span>}
						</DropdownMenu.CheckboxItem>
					))}
					{selected.length > 0 && (
						<>
							<DropdownMenu.Separator className={menu.separator} />
							<DropdownMenu.Item className={menu.item} onSelect={() => onChange([])}>
								<span className={menu.indicator} />
								Clear {label.toLowerCase()}
							</DropdownMenu.Item>
						</>
					)}
				</DropdownMenu.Content>
			</DropdownMenu.Portal>
		</DropdownMenu.Root>
	);
}

/** What's narrowing the list, each removable on its own, plus how many Ideas match. */
function ActiveFilters({
	query,
	setQuery,
	total,
	onClear,
}: {
	query: IdeaQuery;
	setQuery: (changes: Partial<IdeaQuery>) => void;
	total: number | undefined;
	onClear: () => void;
}) {
	const chips: { key: string; label: string; remove: () => void }[] = [];
	const add = (key: FilterKey, name: string, label: (v: string) => string) => {
		for (const v of query[key] as string[]) {
			chips.push({
				key: `${key}:${v}`,
				label: `${name}: ${label(v)}`,
				remove: () => setQuery({ [key]: (query[key] as string[]).filter((x) => x !== v) }),
			});
		}
	};
	add("kind", "Kind", (v) => KIND_LABELS[v as keyof typeof KIND_LABELS] ?? v);
	add("status", "Status", (v) => STATUS_LABELS[v as keyof typeof STATUS_LABELS] ?? v);
	add("tag", "Tag", (v) => v);
	add("source", "Source", (v) => v);
	if (query.q) chips.push({ key: "q", label: `Search: “${query.q}”`, remove: () => setQuery({ q: "" }) });

	return (
		<div className={styles.active}>
			<p className={styles.count} aria-live="polite">
				{total === undefined ? "" : `${total} ${total === 1 ? "idea matches" : "ideas match"}`}
			</p>
			<ul className={styles.chips} aria-label="Active filters">
				{chips.map((c) => (
					<li key={c.key}>
						<button type="button" className={styles.chip} onClick={c.remove} aria-label={`Remove filter ${c.label}`}>
							{c.label}
							<X aria-hidden size={14} />
						</button>
					</li>
				))}
			</ul>
			{/* With no matches, the empty state below offers the same button. */}
			{total !== 0 && (
				<button type="button" className={styles.clear} onClick={onClear}>
					Clear filters
				</button>
			)}
		</div>
	);
}
