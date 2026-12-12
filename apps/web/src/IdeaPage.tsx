import { type Idea, STATUSES, type Status } from "@idea-manager/shared";
import { ArrowLeft, Check } from "lucide-react";
import { AlertDialog, DropdownMenu } from "radix-ui";
import { type MouseEvent, useCallback, useEffect, useState } from "react";
import { ApiError, api } from "./api.ts";
import { noticeForDashboard } from "./Dashboard.tsx";
import dialog from "./Dialog.module.css";
import { IdeaForm } from "./IdeaForm.tsx";
import { returnFocusTo } from "./IdeaIndex.tsx";
import styles from "./IdeaPage.module.css";
import {
	DETAILS,
	type Detail,
	formatDate,
	isList,
	KIND_LABELS,
	LIST_TEXT,
	LONG_FIELD_TEXT,
	STATUS_LABELS,
} from "./labels.ts";
import { Markdown } from "./Markdown.tsx";
import menu from "./Menu.module.css";
import { lastDashboardUrl, linkClick, navigate } from "./router.ts";
import { StatusStamp } from "./StatusStamp.tsx";
import { useShortcut } from "./shortcuts.ts";
import { Tags } from "./Tags.tsx";

type Editing = { field?: Detail } | null;

export function IdeaPage({ id }: { id: string }) {
	const [idea, setIdea] = useState<Idea | null>(null);
	const [error, setError] = useState<{ status: number; message: string } | null>(null);
	const [editing, setEditing] = useState<Editing>(null);
	const [statusNote, setStatusNote] = useState<string | null>(null);
	const [stampLanded, setStampLanded] = useState(false);
	const [notice, setNotice] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	const load = useCallback(async () => {
		try {
			setIdea(await api.getIdea(id));
			setError(null);
		} catch (err) {
			setError(
				err instanceof ApiError
					? { status: err.problem.status, message: err.message }
					: { status: 0, message: "Couldn't load this idea" },
			);
		}
	}, [id]);

	useEffect(() => {
		void load();
	}, [load]);

	useEffect(() => returnFocusTo(id), [id]);
	useShortcut("e", () => setEditing({}), idea !== null && !editing);
	useShortcut("Escape", () => navigate(lastDashboardUrl()), !editing);

	useEffect(() => {
		document.title = idea ? `${idea.title} · Idea Manager` : "Idea Manager";
		return () => {
			document.title = "Idea Manager";
		};
	}, [idea]);

	async function changeStatus(status: Status) {
		if (!idea || status === idea.status) return;
		setStatusNote(null);
		try {
			setIdea(await api.updateIdea(idea.id, { version: idea.version, status }));
			setStampLanded(true);
		} catch (err) {
			if (err instanceof ApiError && err.problem.status === 409) {
				await load();
				setStatusNote(
					"This idea changed since you opened it, so the Status wasn't changed. Here's the latest version.",
				);
			} else {
				setStatusNote(err instanceof Error ? err.message : "Couldn't change the Status");
			}
		}
	}

	/** Archive or restore. Neither needs a version: they change nothing an edit could lose. */
	async function setArchived(archived: boolean) {
		if (!idea) return;
		setStatusNote(null);
		setNotice(null);
		setBusy(true);
		try {
			setIdea(archived ? await api.archiveIdea(idea.id) : await api.restoreIdea(idea.id));
			setNotice(archived ? `Archived “${idea.title}”.` : `Restored “${idea.title}”.`);
		} catch (err) {
			setStatusNote(
				`Couldn't ${archived ? "archive" : "restore"} this idea: ${err instanceof Error ? err.message : "the server refused"}`,
			);
		} finally {
			setBusy(false);
		}
	}

	const back = (
		<a href={lastDashboardUrl()} className={styles.back} onClick={linkClick(lastDashboardUrl())}>
			<ArrowLeft aria-hidden size={18} />
			All ideas
		</a>
	);

	if (error) {
		return (
			<>
				{back}
				<div className={styles.card}>
					<p className={styles.missing}>
						{error.status === 404 ? "There's no idea at this address. It may have been deleted." : error.message}
					</p>
				</div>
			</>
		);
	}
	if (!idea) return back;

	if (editing) {
		return (
			<>
				{back}
				<h1 className="visually-hidden">Edit {idea.title}</h1>
				<IdeaForm
					mode="edit"
					idea={idea}
					focusField={editing.field}
					onSaved={(saved) => {
						setIdea(saved);
						setEditing(null);
					}}
					onCancel={() => setEditing(null)}
					onReload={() => {
						setEditing(null);
						void load();
					}}
				/>
			</>
		);
	}

	return (
		<>
			{back}
			<article className={styles.card} aria-labelledby="idea-title" data-archived={idea.archived || undefined}>
				{idea.archived && (
					<div className={styles.archivedBar}>
						<p>
							<strong>Archived.</strong> It's hidden from the Dashboard, with its Status and place kept.
						</p>
						<div className={styles.actions}>
							<button type="button" className="button" disabled={busy} onClick={() => void setArchived(false)}>
								Restore
							</button>
							<DeleteButton idea={idea} onRefused={() => void load()} />
						</div>
					</div>
				)}
				<header className={styles.head}>
					<span className={styles.kind}>
						<span className="visually-hidden">Kind: </span>
						{KIND_LABELS[idea.kind]}
					</span>
					<div className={styles.headMain}>
						<div className={styles.status}>
							<StatusStamp key={idea.status} status={idea.status} land={stampLanded} />
							<DropdownMenu.Root modal={false}>
								<DropdownMenu.Trigger className={styles.quiet}>Change status</DropdownMenu.Trigger>
								<DropdownMenu.Portal>
									<DropdownMenu.Content className={menu.menu} align="end" sideOffset={6}>
										<DropdownMenu.RadioGroup value={idea.status} onValueChange={(v) => void changeStatus(v as Status)}>
											{STATUSES.map((s) => (
												<DropdownMenu.RadioItem key={s} value={s} className={menu.item}>
													<span className={menu.indicator}>
														<DropdownMenu.ItemIndicator>
															<Check aria-hidden size={16} />
														</DropdownMenu.ItemIndicator>
													</span>
													{STATUS_LABELS[s]}
												</DropdownMenu.RadioItem>
											))}
										</DropdownMenu.RadioGroup>
									</DropdownMenu.Content>
								</DropdownMenu.Portal>
							</DropdownMenu.Root>
						</div>
						<h1 id="idea-title" className={styles.title}>
							{idea.title}
						</h1>
						<p className={styles.short}>{idea.shortDescription}</p>
						<Tags tags={idea.tags} />
						<dl className={styles.facts}>
							<div>
								<dt>Source</dt>
								<dd>{idea.source}</dd>
							</div>
							<div>
								<dt>Added</dt>
								<dd>
									<time dateTime={idea.createdAt}>{formatDate(idea.createdAt)}</time>
								</dd>
							</div>
							<div>
								<dt>Updated</dt>
								<dd>
									<time dateTime={idea.updatedAt}>{formatDate(idea.updatedAt)}</time>
								</dd>
							</div>
						</dl>
						<div className={styles.actions}>
							<button type="button" className="button" onClick={() => setEditing({})}>
								Edit
							</button>
							{!idea.archived && (
								<button type="button" className="button" disabled={busy} onClick={() => void setArchived(true)}>
									Archive
								</button>
							)}
						</div>
					</div>
				</header>
				{statusNote && (
					<p role="status" className={styles.note}>
						{statusNote}
					</p>
				)}
				{notice && (
					<p role="status" className={styles.success}>
						{notice}
					</p>
				)}

				<dl className={styles.details}>
					{DETAILS.map((f) => {
						const { label, prompt } = isList(f) ? LIST_TEXT[f] : LONG_FIELD_TEXT[f];
						const empty = isList(f) ? idea[f].length === 0 : idea[f] === null;
						return (
							<div key={f} className={styles.detail}>
								<dt className={styles.label}>{label}</dt>
								<dd className={styles.value}>
									{empty ? (
										<button type="button" className={styles.prompt} onClick={() => setEditing({ field: f })}>
											<span className="visually-hidden">Add {label}: </span>
											{prompt}
										</button>
									) : f === "competitors" ? (
										<Competitors idea={idea} />
									) : f === "links" ? (
										<Links idea={idea} />
									) : (
										<Markdown>{idea[f] ?? ""}</Markdown>
									)}
								</dd>
							</div>
						);
					})}
				</dl>
			</article>
		</>
	);
}

/** Asks before deleting an Archived Idea for good, then goes to the Dashboard and says it's gone. */
function DeleteButton({ idea, onRefused }: { idea: Idea; onRefused: () => void }) {
	const [error, setError] = useState<string | null>(null);
	const [deleting, setDeleting] = useState(false);
	const [refused, setRefused] = useState(false);

	async function remove(event: MouseEvent) {
		event.preventDefault(); // keep the dialog open until the server answers
		setDeleting(true);
		setError(null);
		try {
			await api.deleteIdea(idea.id);
			noticeForDashboard(`Deleted “${idea.title}”.`);
			navigate("/");
		} catch (err) {
			setDeleting(false);
			setError(err instanceof Error ? err.message : "Couldn't delete this idea");
			// Restored somewhere else in the meantime: show it as it is now once the dialog closes.
			if (err instanceof ApiError && err.problem.status === 409) setRefused(true);
		}
	}

	return (
		<AlertDialog.Root
			onOpenChange={(open) => {
				if (open) return;
				setError(null);
				if (refused) onRefused();
			}}
		>
			<AlertDialog.Trigger className={`button ${styles.danger}`}>Delete permanently</AlertDialog.Trigger>
			<AlertDialog.Portal>
				<AlertDialog.Overlay className={dialog.overlay} />
				<AlertDialog.Content className={dialog.content}>
					<AlertDialog.Title className={dialog.title}>Delete “{idea.title}” permanently?</AlertDialog.Title>
					<AlertDialog.Description className={dialog.text}>
						This deletes the idea with its details, tags, competitors and links. It can't be undone.
					</AlertDialog.Description>
					{error && (
						<p role="alert" className={dialog.error}>
							{error}
						</p>
					)}
					<div className={dialog.actions}>
						<AlertDialog.Cancel className="button">Cancel</AlertDialog.Cancel>
						<AlertDialog.Action
							className={`button ${styles.dangerSolid}`}
							disabled={deleting}
							onClick={(e) => void remove(e)}
						>
							{deleting ? "Deleting…" : "Delete permanently"}
						</AlertDialog.Action>
					</div>
				</AlertDialog.Content>
			</AlertDialog.Portal>
		</AlertDialog.Root>
	);
}

const external = { target: "_blank", rel: "noopener noreferrer" } as const;

function Competitors({ idea }: { idea: Idea }) {
	return (
		<ol className={styles.competitors}>
			{idea.competitors.map((c, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: entries have no id; position is their identity here
				<li key={i} className={styles.competitor}>
					<h3 className={styles.competitorName}>
						{c.url ? (
							<a href={c.url} {...external}>
								{c.name}
							</a>
						) : (
							c.name
						)}
					</h3>
					{c.notes && <Markdown>{c.notes}</Markdown>}
				</li>
			))}
		</ol>
	);
}

function Links({ idea }: { idea: Idea }) {
	return (
		<ul className={styles.links}>
			{idea.links.map((l, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: entries have no id; position is their identity here
				<li key={i}>
					<a href={l.url} {...external}>
						{l.label}
					</a>{" "}
					<span className={styles.host}>{hostOf(l.url)}</span>
				</li>
			))}
		</ul>
	);
}

/** Shows where a link goes, since the label alone could say anything. */
const hostOf = (url: string) => {
	try {
		return new URL(url).host;
	} catch {
		return "";
	}
};
