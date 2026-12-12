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
import { KIND_LABELS, LONG_FIELD_TEXT } from "./labels.ts";
import { Markdown } from "./Markdown.tsx";
import { useUnsavedChangesGuard } from "./router.ts";

type FieldName = "title" | "shortDescription" | "kind" | LongField;
type Values = Record<FieldName, string>;

const EDITABLE: FieldName[] = ["title", "shortDescription", "kind", ...LONG_FIELDS];

const valuesOf = (idea?: Idea): Values =>
	Object.fromEntries(EDITABLE.map((f) => [f, idea ? ((idea[f] as string | null) ?? "") : ""])) as Values;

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
	const initial = useRef(valuesOf(props.mode === "edit" ? props.idea : undefined)).current;
	const [values, setValues] = useState(initial);
	const [errors, setErrors] = useState<FieldError[]>([]);
	const [formError, setFormError] = useState<string | null>(null);
	const [conflict, setConflict] = useState(false);
	const [saving, setSaving] = useState(false);
	const [showDetails, setShowDetails] = useState(props.mode === "edit");
	const formRef = useRef<HTMLFormElement>(null);

	const changed = EDITABLE.filter((f) => values[f] !== initial[f]);
	useUnsavedChangesGuard(changed.length > 0 && !saving);

	const startField = props.mode === "edit" ? (props.focusField ?? "title") : "title";
	useEffect(() => {
		const el = formRef.current?.elements.namedItem(startField) as HTMLElement | null;
		el?.focus();
		el?.scrollIntoView({ block: "center" });
	}, [startField]);

	const set = (field: FieldName) => (value: string) => setValues((v) => ({ ...v, [field]: value }));
	const errorFor = (field: string) => errors.find((e) => e.field === field)?.message;

	function showErrors(form: HTMLFormElement, found: FieldError[]) {
		setErrors(found);
		if (found.some((e) => (LONG_FIELDS as readonly string[]).includes(e.field))) setShowDetails(true);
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
		if (props.mode === "create") {
			// Same schema as the server, so most mistakes are caught before the round trip.
			const parsed = IdeaCreate.safeParse({ ...values, kind: values.kind || undefined });
			if (!parsed.success) return showErrors(form, toFieldErrors(parsed.error));
			request = () => api.createIdea(parsed.data);
		} else {
			if (changed.length === 0) return props.onCancel();
			const parsed = parseIdeaUpdate({
				version: props.idea.version,
				...Object.fromEntries(changed.map((f) => [f, values[f]])),
			});
			if (!parsed.success) return showErrors(form, parsed.errors);
			const { id } = props.idea;
			request = () => api.updateIdea(id, parsed.data);
		}

		setSaving(true);
		setErrors([]);
		try {
			props.onSaved(await request());
		} catch (err) {
			if (err instanceof ApiError && err.problem.status === 409) setConflict(true);
			else if (err instanceof ApiError && err.fieldErrors.length > 0) showErrors(form, err.fieldErrors);
			else setFormError(err instanceof Error ? err.message : "Couldn't save the idea");
		} finally {
			setSaving(false);
		}
	}

	async function copyChanges() {
		const text = changed.map((f) => `## ${fieldLabel(f)}\n\n${values[f]}`).join("\n\n");
		await navigator.clipboard.writeText(text);
		setFormError("Your changes are copied to the clipboard.");
	}

	const verb = props.mode === "create" ? "Add idea" : "Save changes";

	return (
		<form
			ref={formRef}
			onSubmit={submit}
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
						<span className={styles.hint}>pitch, audience, gap, risks and more</span>
					</button>
				</div>
			)}

			{showDetails && (
				<div id="idea-details">
					{LONG_FIELDS.map((f) => (
						<MarkdownField
							key={f}
							name={f}
							label={LONG_FIELD_TEXT[f].label}
							placeholder={LONG_FIELD_TEXT[f].prompt}
							value={values[f]}
							onChange={set(f)}
							error={errorFor(f)}
						/>
					))}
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

const fieldLabel = (f: FieldName) =>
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
