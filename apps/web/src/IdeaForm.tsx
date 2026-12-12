import {
	type FieldError,
	type Idea,
	IdeaCreate,
	KINDS,
	LIMITS,
	LONG_FIELDS,
	type LongField,
	parseIdeaUpdate,
	toFieldErrors,
} from "@idea-manager/shared";
import { ChevronDown, ChevronRight } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { ApiError, api } from "./api.ts";
import styles from "./IdeaForm.module.css";
import { type Draft, ListField, newDraft, type SubField } from "./ListField.tsx";
import { DETAILS, isList, KIND_LABELS, LIST_TEXT, type ListName, LONG_FIELD_TEXT } from "./labels.ts";
import { Markdown } from "./Markdown.tsx";
import { useUnsavedChangesGuard } from "./router.ts";
import { TagField } from "./TagField.tsx";

type TextField = "title" | "shortDescription" | "kind" | LongField;
type FieldName = TextField | ListName;
type Values = Record<TextField, string>;
type Lists = Record<ListName, Draft[]>;

const EDITABLE: TextField[] = ["title", "shortDescription", "kind", ...LONG_FIELDS];

const valuesOf = (idea?: Idea): Values =>
	Object.fromEntries(EDITABLE.map((f) => [f, idea ? ((idea[f] as string | null) ?? "") : ""])) as Values;

const LIST_FIELDS: Record<ListName, SubField[]> = {
	competitors: [
		{ key: "name", label: "Name", maxLength: LIMITS.competitorName },
		{ key: "url", label: "Link", maxLength: LIMITS.url, type: "url", placeholder: "https://" },
		{
			key: "notes",
			label: "How it differs",
			maxLength: LIMITS.competitorNotes,
			multiline: true,
			placeholder: "Markdown is fine",
		},
	],
	links: [
		{ key: "label", label: "Label", maxLength: LIMITS.linkLabel, placeholder: "e.g. Repo" },
		{ key: "url", label: "URL", maxLength: LIMITS.url, type: "url", placeholder: "https://" },
	],
};
const LIST_NAMES = Object.keys(LIST_FIELDS) as ListName[];

const listsOf = (idea?: Idea): Lists => ({
	competitors: (idea?.competitors ?? []).map((c) => newDraft(LIST_FIELDS.competitors, c)),
	links: (idea?.links ?? []).map((l) => newDraft(LIST_FIELDS.links, l)),
});

/** What will be sent: entries left completely blank are dropped. `at` maps each sent entry to its draft. */
function cleanList(name: ListName, drafts: Draft[]) {
	const keys = LIST_FIELDS[name].map((f) => f.key);
	const at: number[] = [];
	const data: Record<string, string>[] = [];
	drafts.forEach((d, i) => {
		if (keys.every((k) => !d[k]?.trim())) return;
		at.push(i);
		data.push(Object.fromEntries(keys.map((k) => [k, d[k] ?? ""])));
	});
	return { data, at };
}

const sameList = (name: ListName, a: Draft[], b: Draft[]) =>
	JSON.stringify(cleanList(name, a).data) === JSON.stringify(cleanList(name, b).data);

type Props =
	| { mode: "create"; onSaved: (idea: Idea) => void; onCancel: () => void }
	| {
			mode: "edit";
			idea: Idea;
			/** The field to start in, e.g. after clicking an empty detail's prompt. */
			focusField?: FieldName;
			onSaved: (idea: Idea) => void;
			onCancel: () => void;
			/** Drop local changes and show the latest version of the Idea. */
			onReload: () => void;
	  };

/** The one form for adding and editing an Idea (ticket 03: "the same form for both"). */
export function IdeaForm(props: Props) {
	const idea = props.mode === "edit" ? props.idea : undefined;
	const focusField = props.mode === "edit" ? props.focusField : undefined;
	const initial = useRef(valuesOf(idea)).current;
	const initialLists = useRef(listsOf(idea)).current;
	const initialTags = useRef(idea?.tags ?? []).current;
	const [tags, setTags] = useState(initialTags);
	const [values, setValues] = useState(initial);
	// Opening an empty list from its prompt starts it with one blank entry to type into.
	const [lists, setLists] = useState<Lists>(() =>
		focusField && isList(focusField) && initialLists[focusField].length === 0
			? { ...initialLists, [focusField]: [newDraft(LIST_FIELDS[focusField])] }
			: initialLists,
	);
	const [errors, setErrors] = useState<FieldError[]>([]);
	const [formError, setFormError] = useState<string | null>(null);
	const [conflict, setConflict] = useState(false);
	const [saving, setSaving] = useState(false);
	const [showDetails, setShowDetails] = useState(props.mode === "edit");
	const formRef = useRef<HTMLFormElement>(null);

	const changed = EDITABLE.filter((f) => values[f] !== initial[f]);
	const changedLists = LIST_NAMES.filter((l) => !sameList(l, lists[l], initialLists[l]));
	const tagsChanged = tags.join("\n") !== initialTags.join("\n");
	const changeCount = changed.length + changedLists.length + (tagsChanged ? 1 : 0);
	useUnsavedChangesGuard(changeCount > 0 && !saving);

	const startField = !focusField
		? "title"
		: isList(focusField)
			? `${focusField}.0.${LIST_FIELDS[focusField][0]?.key}`
			: focusField;
	useEffect(() => {
		const el = formRef.current?.elements.namedItem(startField) as HTMLElement | null;
		el?.focus();
		el?.scrollIntoView({ block: "center" });
	}, [startField]);

	const set = (field: TextField) => (value: string) => setValues((v) => ({ ...v, [field]: value }));
	const errorFor = (field: string) => errors.find((e) => e.field === field)?.message;
	// One message for the Tag field, whether it's about the list or one Tag in it.
	const tagError = errors.find((e) => e.field === "tags" || e.field.startsWith("tags."))?.message;

	/** Body fields for the lists, plus how to point their errors back at the entries on screen. */
	function listPayload(names: ListName[]) {
		const cleaned = names.map((n) => [n, cleanList(n, lists[n])] as const);
		return {
			body: Object.fromEntries(cleaned.map(([n, c]) => [n, c.data])),
			// Errors name the sent entry ("links.1.url"); blank entries were skipped, so map back to the draft.
			locate: (found: FieldError[]) =>
				found.map((e) => {
					const [list, index, ...rest] = e.field.split(".");
					const c = cleaned.find(([n]) => n === list)?.[1];
					const draft = c && index !== undefined ? c.at[Number(index)] : undefined;
					return draft === undefined ? e : { ...e, field: [list, draft, ...rest].join(".") };
				}),
		};
	}

	function showErrors(form: HTMLFormElement, found: FieldError[]) {
		setErrors(found);
		const top = (e: FieldError) => e.field.split(".")[0] as string;
		if (found.some((e) => DETAILS.includes(top(e) as never))) setShowDetails(true);
		// Wait for the details section to render before focusing a field inside it.
		requestAnimationFrame(() => {
			const first = found.find((e) => form.elements.namedItem(e.field));
			if (first) (form.elements.namedItem(first.field) as HTMLElement).focus();
		});
	}

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = event.currentTarget;
		setFormError(null);
		setConflict(false);

		let request: () => Promise<Idea>;
		let locate: (found: FieldError[]) => FieldError[];
		if (props.mode === "create") {
			const sent = listPayload(LIST_NAMES.filter((l) => cleanList(l, lists[l]).data.length > 0));
			locate = sent.locate;
			// Same schema as the server, so most mistakes are caught before the round trip.
			const parsed = IdeaCreate.safeParse({
				...values,
				kind: values.kind || undefined,
				...(tags.length > 0 && { tags }),
				...sent.body,
			});
			if (!parsed.success) return showErrors(form, locate(toFieldErrors(parsed.error)));
			request = () => api.createIdea(parsed.data);
		} else {
			if (changeCount === 0) return props.onCancel();
			const sent = listPayload(changedLists);
			locate = sent.locate;
			const parsed = parseIdeaUpdate({
				version: props.idea.version,
				...Object.fromEntries(changed.map((f) => [f, values[f]])),
				...(tagsChanged && { tags }),
				...sent.body,
			});
			if (!parsed.success) return showErrors(form, locate(parsed.errors));
			const { id } = props.idea;
			request = () => api.updateIdea(id, parsed.data);
		}

		setSaving(true);
		setErrors([]);
		try {
			props.onSaved(await request());
		} catch (err) {
			if (err instanceof ApiError && err.problem.status === 409) setConflict(true);
			else if (err instanceof ApiError && err.fieldErrors.length > 0) showErrors(form, locate(err.fieldErrors));
			else setFormError(err instanceof Error ? err.message : "Couldn't save the idea");
		} finally {
			setSaving(false);
		}
	}

	async function copyChanges() {
		const text = [
			...changed.map((f) => `## ${fieldLabel(f)}\n\n${values[f]}`),
			...(tagsChanged ? [`## Tags\n\n${tags.join(", ")}`] : []),
			...changedLists.map(
				(l) =>
					`## ${LIST_TEXT[l].label}\n\n${cleanList(l, lists[l])
						.data.map((entry) => `- ${Object.values(entry).filter(Boolean).join(" | ")}`)
						.join("\n")}`,
			),
		].join("\n\n");
		await navigator.clipboard.writeText(text);
		setFormError("Your changes are copied to the clipboard.");
	}

	const verb = props.mode === "create" ? "Add idea" : "Save changes";

	return (
		<form
			ref={formRef}
			onSubmit={submit}
			onKeyDown={(e) => {
				// Esc cancels, from any field. An open suggestion list takes it first, to close itself.
				if (e.key !== "Escape" || e.defaultPrevented) return;
				if ((e.target as HTMLElement).getAttribute("aria-expanded") === "true") return;
				e.preventDefault();
				if (changeCount === 0 || window.confirm("Leave without saving? Your changes will be lost.")) props.onCancel();
			}}
			noValidate
			aria-label={props.mode === "create" ? "Add idea" : "Edit idea"}
			className={styles.card}
		>
			<Field label="Title" name="title" error={errorFor("title")}>
				{(p) => (
					<input
						{...p}
						className={`${styles.control} ${styles.title}`}
						maxLength={LIMITS.title}
						value={values.title}
						onChange={(e) => set("title")(e.target.value)}
					/>
				)}
			</Field>
			<Field label="Short description" name="shortDescription" error={errorFor("shortDescription")}>
				{(p) => (
					<textarea
						{...p}
						className={styles.control}
						maxLength={LIMITS.shortDescription}
						rows={2}
						value={values.shortDescription}
						onChange={(e) => set("shortDescription")(e.target.value)}
					/>
				)}
			</Field>
			<Field label="Kind" name="kind" error={errorFor("kind")}>
				{(p) => (
					<select
						{...p}
						className={`${styles.control} ${styles.select}`}
						value={values.kind}
						onChange={(e) => set("kind")(e.target.value)}
					>
						<option value="" disabled>
							Choose a kind
						</option>
						{KINDS.map((k) => (
							<option key={k} value={k}>
								{KIND_LABELS[k]}
							</option>
						))}
					</select>
				)}
			</Field>
			<TagField tags={tags} onChange={setTags} error={tagError} />

			{props.mode === "create" && (
				<div className={styles.disclosure}>
					<button
						type="button"
						className={styles.disclosureButton}
						aria-expanded={showDetails}
						aria-controls="idea-details"
						onClick={() => setShowDetails((s) => !s)}
					>
						{showDetails ? <ChevronDown aria-hidden size={18} /> : <ChevronRight aria-hidden size={18} />}
						Add details
						<span className={styles.hint}>pitch, audience, gap, risks, competitors and more</span>
					</button>
				</div>
			)}

			{showDetails && (
				<div id="idea-details">
					{DETAILS.map((f) =>
						isList(f) ? (
							<ListField
								key={f}
								name={f}
								label={LIST_TEXT[f].label}
								itemLabel={LIST_TEXT[f].item}
								addLabel={LIST_TEXT[f].add}
								max={f === "competitors" ? LIMITS.competitors : LIMITS.links}
								fields={LIST_FIELDS[f]}
								items={lists[f]}
								onChange={(items) => setLists((l) => ({ ...l, [f]: items }))}
								errorFor={errorFor}
							/>
						) : (
							<MarkdownField
								key={f}
								name={f}
								label={LONG_FIELD_TEXT[f].label}
								placeholder={LONG_FIELD_TEXT[f].prompt}
								value={values[f]}
								onChange={set(f)}
								error={errorFor(f)}
							/>
						),
					)}
				</div>
			)}

			{conflict && props.mode === "edit" && (
				<div role="alert" className={styles.conflict}>
					<p>
						<strong>This idea changed since you opened it.</strong> Your edits are still here and haven't been saved.
						Reloading shows the latest version and discards your edits.
					</p>
					<div className={styles.buttons}>
						<button type="button" className="button" onClick={() => void copyChanges()}>
							Copy my changes
						</button>
						<button type="button" className="button" onClick={props.onReload}>
							Reload latest
						</button>
					</div>
				</div>
			)}
			{formError && (
				<p role="alert" className={styles.formError}>
					{formError}
				</p>
			)}

			<div className={styles.buttons}>
				<button type="submit" className="button" data-variant="primary" disabled={saving}>
					{verb}
				</button>
				<button type="button" className="button" onClick={props.onCancel}>
					Cancel
				</button>
			</div>
		</form>
	);
}

const fieldLabel = (f: TextField) =>
	(LONG_FIELDS as readonly string[]).includes(f)
		? LONG_FIELD_TEXT[f as LongField].label
		: { title: "Title", shortDescription: "Short description", kind: "Kind" }[f as "title"];

type ControlProps = { id: string; name: string; "aria-invalid": boolean; "aria-describedby"?: string };

function Field({
	label,
	name,
	error,
	extra,
	children,
}: {
	label: string;
	name: string;
	error?: string;
	extra?: ReactNode;
	children: (props: ControlProps) => ReactNode;
}) {
	const id = `field-${name}`;
	const errorId = `${id}-error`;
	return (
		<div className={styles.field}>
			<div className={styles.label}>
				<label htmlFor={id}>{label}</label>
				{extra}
			</div>
			{children({ id, name, "aria-invalid": Boolean(error), "aria-describedby": error ? errorId : undefined })}
			{error && (
				<p id={errorId} className={styles.error}>
					{error}
				</p>
			)}
		</div>
	);
}

/** A markdown textarea with a Write/Preview switch. */
function MarkdownField({
	name,
	label,
	placeholder,
	value,
	onChange,
	error,
}: {
	name: LongField;
	label: string;
	placeholder: string;
	value: string;
	onChange: (value: string) => void;
	error?: string;
}) {
	const [preview, setPreview] = useState(false);
	return (
		<Field
			label={label}
			name={name}
			error={error}
			extra={
				<fieldset className={styles.modes}>
					<legend className="visually-hidden">{label}: write or preview</legend>
					<button type="button" className={styles.mode} aria-pressed={!preview} onClick={() => setPreview(false)}>
						Write
					</button>
					<button type="button" className={styles.mode} aria-pressed={preview} onClick={() => setPreview(true)}>
						Preview
					</button>
				</fieldset>
			}
		>
			{(p) =>
				preview ? (
					<div className={styles.preview}>
						{/* Keep the field in the form (for focus on errors and FormData) while previewing. */}
						<input type="hidden" name={p.name} value={value} />
						{value.trim() ? <Markdown>{value}</Markdown> : <p className={styles.hint}>Nothing to preview yet.</p>}
					</div>
				) : (
					<textarea
						{...p}
						className={`${styles.control} ${styles.long}`}
						rows={4}
						maxLength={LIMITS.longField}
						placeholder={placeholder}
						value={value}
						onChange={(e) => onChange(e.target.value)}
					/>
				)
			}
		</Field>
	);
}
