// Any screen can ask the workspace to open the account dialog, where the plan is shown and
// Pro Max is bought: a window event, so a view needs no props from the shell to point at it.
const OPEN_ACCOUNT_EVENT = "georg:open-account";

export function requestAccountDialog(): void {
  window.dispatchEvent(new Event(OPEN_ACCOUNT_EVENT));
}

/** Calls `open` whenever a screen asks for the account dialog; returns how to stop listening. */
export function onAccountDialogRequested(open: () => void): () => void {
  window.addEventListener(OPEN_ACCOUNT_EVENT, open);
  return () => window.removeEventListener(OPEN_ACCOUNT_EVENT, open);
}
