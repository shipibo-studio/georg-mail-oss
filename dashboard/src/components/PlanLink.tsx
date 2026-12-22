// "Pro Max plan" as a link to the account dialog, wherever a screen says a feature is part of it.

import type { ReactNode } from "react";
import { ApiError } from "../api/client";
import { useI18n } from "../i18n/I18nProvider";
import type { MessageKey } from "../i18n/translate";
import { requestAccountDialog } from "../lib/account-dialog";

/** Where a translated message says which words are the link: "…part of the {link}. …". */
const LINK_PLACEHOLDER = "{link}";
/** How the API's own messages name the plan (they are in English). */
const SERVER_PLAN_NAME = "Pro Max plan";

export function PlanLink({ children }: { children: ReactNode }) {
  return (
    <button type="button" className="link-button" onClick={requestAccountDialog}>
      {children}
    </button>
  );
}

/** A translated message whose {link} is the plan's name, opening the account dialog. */
export function PlanLinkMessage({ messageKey }: { messageKey: MessageKey }) {
  const { t } = useI18n();
  const [before, after = ""] = t(messageKey).split(LINK_PLACEHOLDER);
  return (
    <>
      {before}
      <PlanLink>{t("plan.proMaxLink")}</PlanLink>
      {after}
    </>
  );
}

/** The message cut around the plan's name, or null when it does not name the plan. */
export function splitAtPlanName(message: string): [string, string] | null {
  const at = message.indexOf(SERVER_PLAN_NAME);
  return at < 0 ? null : [message.slice(0, at), message.slice(at + SERVER_PLAN_NAME.length)];
}

/** Whether the API refused because the account's plan does not include the feature. */
export function isPlanLimited(error: unknown): boolean {
  return error instanceof ApiError && error.code === "plan_limit";
}

/** What a screen shows, in place of its list and forms, when its whole feature is Pro Max's. */
export function PlanLocked({ icon, title, messageKey }: { icon: ReactNode; title: string; messageKey: MessageKey }) {
  const { t } = useI18n();
  return (
    <div className="g-empty plan-locked">
      <span className="g-empty-icon">{icon}</span>
      <p className="g-empty-title">{title}</p>
      <p className="g-empty-body">
        <PlanLinkMessage messageKey={messageKey} />
      </p>
      <button type="button" className="g-button g-button-primary" onClick={requestAccountDialog}>
        {t("plan.see")}
      </button>
    </div>
  );
}

/** The API's refusal as it should be shown: a plan limit points at the plan, the rest says what it says. */
export function apiErrorMessage(error: unknown, fallback: string): ReactNode {
  if (!(error instanceof ApiError)) return fallback;
  const parts = isPlanLimited(error) ? splitAtPlanName(error.message) : null;
  if (!parts) return error.message;
  return (
    <>
      {parts[0]}
      <PlanLink>{SERVER_PLAN_NAME}</PlanLink>
      {parts[1]}
    </>
  );
}
