// The mail client signs in only through Cloudflare Access: the App, as it is. Replaces the hosted
// product's file of the same path when the mail client is exported (scripts/export-oss.mjs).
import type { ReactNode } from "react";

export function EditionGate({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
