import { Dialog } from "radix-ui";
import { type FormEvent, useState } from "react";
import dialog from "./Dialog.module.css";
import { answerTokenRequest, useTokenRequest } from "./token.ts";

/** Asks for the server's API token when it answers 401, and keeps it in this browser. */
export function TokenPrompt() {
	const request = useTokenRequest();
	const [token, setToken] = useState("");
	const [blank, setBlank] = useState(false);

	function submit(event: FormEvent) {
		event.preventDefault();
		if (!token.trim()) {
			setBlank(true);
			return;
		}
		answerTokenRequest(token.trim());
		setToken("");
		setBlank(false);
	}

	return (
		<Dialog.Root
			open={request !== null}
			onOpenChange={(open) => {
				if (!open) answerTokenRequest(null);
			}}
		>
			<Dialog.Portal>
				<Dialog.Overlay className={dialog.overlay} />
				<Dialog.Content className={dialog.content}>
					<Dialog.Title className={dialog.title}>This server needs an API token</Dialog.Title>
					<Dialog.Description className={dialog.text}>
						Enter the token set in <code>IDEA_MANAGER_API_TOKEN</code>. It's kept in this browser, so you're asked only
						once.
					</Dialog.Description>
					{request?.rejected && (
						<p role="alert" className={dialog.error}>
							That token wasn't accepted. Check it and try again.
						</p>
					)}
					<form onSubmit={submit} className={dialog.form} noValidate>
						<div className={dialog.field}>
							<label htmlFor="api-token" className={dialog.label}>
								API token
							</label>
							<input
								id="api-token"
								className={dialog.input}
								type="password"
								autoComplete="off"
								spellCheck={false}
								value={token}
								onChange={(e) => {
									setToken(e.target.value);
									setBlank(false);
								}}
								aria-invalid={blank || undefined}
								aria-describedby={blank ? "api-token-error" : undefined}
							/>
							{blank && (
								<p id="api-token-error" className={dialog.fieldError}>
									Enter the token
								</p>
							)}
						</div>
						<div className={dialog.actions}>
							<Dialog.Close className="button">Cancel</Dialog.Close>
							<button type="submit" className="button" data-variant="primary">
								Use token
							</button>
						</div>
					</form>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}
