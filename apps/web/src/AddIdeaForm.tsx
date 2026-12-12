import { type FieldError, IdeaCreate, KINDS, type Kind, LIMITS, toFieldErrors } from "@idea-manager/shared";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { ApiError, api } from "./api.ts";

const KIND_LABELS: Record<Kind, string> = { startup: "Startup", product: "Product", tool: "Tool", other: "Other" };

type Props = { onAdded: () => void; onCancel: () => void };

export function AddIdeaForm({ onAdded, onCancel }: Props) {
	const [errors, setErrors] = useState<FieldError[]>([]);
	const [formError, setFormError] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);

	const formRef = useRef<HTMLFormElement>(null);

	// The form opens because the user asked to add an Idea, so start them in the title.
	useEffect(() => {
		formRef.current?.querySelector<HTMLElement>('[name="title"]')?.focus();
	}, []);

	const errorFor = (field: string) => errors.find((e) => e.field === field)?.message;

	function showErrors(form: HTMLFormElement, found: FieldError[]) {
		setErrors(found);
		const first = found.find((e) => form.elements.namedItem(e.field));
		if (first) (form.elements.namedItem(first.field) as HTMLElement).focus();
	}

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = event.currentTarget;
		const data = new FormData(form);
		const input = {
			title: String(data.get("title") ?? ""),
			shortDescription: String(data.get("shortDescription") ?? ""),
			kind: String(data.get("kind") ?? ""),
		};
		// Same schema as the server, so most mistakes are caught before the round trip.
		const parsed = IdeaCreate.safeParse(input);
		if (!parsed.success) {
			showErrors(form, toFieldErrors(parsed.error));
			return;
		}
		setSaving(true);
		setErrors([]);
		setFormError(null);
		try {
			await api.createIdea(parsed.data);
			onAdded();
		} catch (err) {
			if (err instanceof ApiError && err.fieldErrors.length > 0) showErrors(form, err.fieldErrors);
			else setFormError(err instanceof Error ? err.message : "Couldn't add the idea");
		} finally {
			setSaving(false);
		}
	}

	return (
		<form ref={formRef} onSubmit={submit} noValidate aria-label="Add idea">
			<Field label="Title" name="title" error={errorFor("title")}>
				{(props) => <input {...props} maxLength={LIMITS.title} />}
			</Field>
			<Field label="Short description" name="shortDescription" error={errorFor("shortDescription")}>
				{(props) => <textarea {...props} maxLength={LIMITS.shortDescription} rows={2} />}
			</Field>
			<Field label="Kind" name="kind" error={errorFor("kind")}>
				{(props) => (
					<select {...props} defaultValue="">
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
			{formError && <p role="alert">{formError}</p>}
			<button type="submit" disabled={saving}>
				Add idea
			</button>
			<button type="button" onClick={onCancel}>
				Cancel
			</button>
		</form>
	);
}

type ControlProps = { id: string; name: string; "aria-invalid": boolean; "aria-describedby"?: string };

function Field({
	label,
	name,
	error,
	children,
}: {
	label: string;
	name: string;
	error?: string;
	children: (props: ControlProps) => React.ReactNode;
}) {
	const id = `field-${name}`;
	const errorId = `${id}-error`;
	return (
		<div>
			<label htmlFor={id}>{label}</label>
			{children({ id, name, "aria-invalid": Boolean(error), "aria-describedby": error ? errorId : undefined })}
			{error && <p id={errorId}>{error}</p>}
		</div>
	);
}
