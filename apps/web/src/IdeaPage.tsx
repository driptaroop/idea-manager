import { type Idea, LONG_FIELDS, type LongField, STATUSES, type Status } from "@idea-manager/shared";
import { ArrowLeft, Check } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "./api.ts";
import { IdeaForm } from "./IdeaForm.tsx";
import styles from "./IdeaPage.module.css";
import { formatDate, KIND_LABELS, LONG_FIELD_TEXT, STATUS_LABELS } from "./labels.ts";
import { Markdown } from "./Markdown.tsx";
import { linkClick } from "./router.ts";
import { StatusStamp } from "./StatusStamp.tsx";

type Editing = { field?: "title" | LongField } | null;

export function IdeaPage({ id }: { id: string }) {
	const [idea, setIdea] = useState<Idea | null>(null);
	const [error, setError] = useState<{ status: number; message: string } | null>(null);
	const [editing, setEditing] = useState<Editing>(null);
	const [statusNote, setStatusNote] = useState<string | null>(null);
	const [stampLanded, setStampLanded] = useState(false);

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

	const back = (
		<a href="/" className={styles.back} onClick={linkClick("/")}>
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
			<article className={styles.card} aria-labelledby="idea-title">
				<header className={styles.head}>
					<span className={styles.kind}>
						<span className="visually-hidden">Kind: </span>
						{KIND_LABELS[idea.kind]}
					</span>
					<div className={styles.headMain}>
						<div className={styles.status}>
							<StatusStamp key={idea.status} status={idea.status} land={stampLanded} />
							<DropdownMenu.Root>
								<DropdownMenu.Trigger className={styles.quiet}>Change status</DropdownMenu.Trigger>
								<DropdownMenu.Portal>
									<DropdownMenu.Content className={styles.menu} align="end" sideOffset={6}>
										<DropdownMenu.RadioGroup value={idea.status} onValueChange={(v) => void changeStatus(v as Status)}>
											{STATUSES.map((s) => (
												<DropdownMenu.RadioItem key={s} value={s} className={styles.menuItem}>
													<span className={styles.indicator}>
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
						<button type="button" className={`button ${styles.edit}`} onClick={() => setEditing({})}>
							Edit
						</button>
					</div>
				</header>
				{statusNote && (
					<p role="status" className={styles.note}>
						{statusNote}
					</p>
				)}

				<dl className={styles.details}>
					{LONG_FIELDS.map((f) => {
						const value = idea[f];
						const { label, prompt } = LONG_FIELD_TEXT[f];
						return (
							<div key={f} className={styles.detail}>
								<dt className={styles.label}>{label}</dt>
								<dd className={styles.value}>
									{value === null ? (
										<button type="button" className={styles.prompt} onClick={() => setEditing({ field: f })}>
											<span className="visually-hidden">Add {label}: </span>
											{prompt}
										</button>
									) : (
										<Markdown>{value}</Markdown>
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
