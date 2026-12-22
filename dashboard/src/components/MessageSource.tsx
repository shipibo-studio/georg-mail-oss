// The Original tab of a personal message: its source as plain text, headers first, with invisible
// characters written out. The original is untrusted, so it is only ever rendered as text.
import { IconAlertTriangle } from "@tabler/icons-react";
import { useId, useMemo } from "react";
import { downloads } from "../api/client";
import { useMessageSource } from "../api/queries";
import { useI18n } from "../i18n/I18nProvider";
import { formatBytes } from "../lib/format";
import { prepareSource } from "../lib/message-source";
import { CopyButton } from "./controls";
import { useToast } from "./Toasts";

export function MessageSourcePanel({ messageId }: { messageId: string }) {
  const { t, plural, locale } = useI18n();
  const toast = useToast();
  const query = useMessageSource(messageId, true);
  const headersId = useId();
  const bodyId = useId();
  const prepared = useMemo(() => (query.data ? prepareSource(query.data.source) : null), [query.data]);

  if (query.isLoading) return <p className="muted small">{t("detail.sourceLoading")}</p>;
  if (!query.data || !prepared) return <p className="muted small notice">{t("detail.sourceError")}</p>;

  const { source, sizeBytes, truncated } = query.data;
  return (
    <div className="message-source">
      <div className="message-source-head">
        <span className="muted small">{t("detail.sourceSize", { size: formatBytes(sizeBytes, locale) })}</span>
        <CopyButton
          className="g-button g-button-ghost"
          text={source}
          label={t("detail.sourceCopy")}
          copiedLabel={t("detail.copied")}
          onCopied={() => toast(t("detail.sourceCopied"))}
        />
      </div>
      {prepared.invisibleCount > 0 && (
        <p className="setting-warning">
          <IconAlertTriangle size={14} stroke={1.5} /> {plural("detail.sourceInvisible", prepared.invisibleCount)}
        </p>
      )}
      <section className="message-source-part" aria-labelledby={headersId}>
        <h3 id={headersId} className="message-source-label">
          {t("detail.sourceHeaders")}
        </h3>
        <pre className="raw">{prepared.headers}</pre>
      </section>
      {prepared.body && (
        <section className="message-source-part" aria-labelledby={bodyId}>
          <h3 id={bodyId} className="message-source-label">
            {t("detail.sourceBody")}
          </h3>
          <pre className="raw">{prepared.body}</pre>
        </section>
      )}
      {truncated && (
        <p className="muted small notice">
          {t("detail.sourceTruncated")}{" "}
          <a href={downloads.original(messageId)} download>
            {t("detail.downloadOriginal")}
          </a>
        </p>
      )}
    </div>
  );
}
