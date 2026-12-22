// An email's original, prepared to read as plain text: its headers apart from its body, and every
// character that does not show on screen made visible. The original is untrusted: bidirectional
// overrides, zero-width and control characters can make a header read as something it is not, so
// each one is written out as its code point instead of being rendered.

// Built from escapes, never literal characters (AGENTS.md, "No literal invisible characters").
const INVISIBLE_RANGES = [
  "\\u0000-\\u0008", // C0 controls, except tab and line feed
  "\\u000B\\u000C",
  "\\u000E-\\u001F",
  "\\u007F-\\u009F", // DEL and C1 controls
  "\\u00AD", // soft hyphen
  "\\u061C", // Arabic letter mark
  "\\u180E", // Mongolian vowel separator
  "\\u200B-\\u200F", // zero-width characters, LRM and RLM
  "\\u202A-\\u202E", // bidirectional embeddings and overrides
  "\\u2060-\\u2064", // word joiner and invisible operators
  "\\u2066-\\u2069", // bidirectional isolates
  "\\uFEFF", // byte order mark
  "\\u{E0000}-\\u{E007F}", // tag characters
].join("");
const INVISIBLE = new RegExp(`[${INVISIBLE_RANGES}]`, "gu");
const LONE_CARRIAGE_RETURN = /\r(?!\n)/g;

function codePointLabel(character: string): string {
  const code = character.codePointAt(0) ?? 0;
  return `⟨U+${code.toString(16).toUpperCase().padStart(4, "0")}⟩`;
}

export interface PreparedSource {
  headers: string;
  body: string;
  /** How many invisible characters were written out, so the view can say why it shows them. */
  invisibleCount: number;
}

/** Line endings as line feeds, and invisible characters as ⟨U+XXXX⟩ labels. */
export function visibleText(text: string): { text: string; invisibleCount: number } {
  let invisibleCount = 0;
  const visible = text
    .replace(/\r\n/g, "\n")
    .replace(LONE_CARRIAGE_RETURN, () => {
      invisibleCount += 1;
      return "⟨U+000D⟩";
    })
    .replace(INVISIBLE, (character) => {
      invisibleCount += 1;
      return codePointLabel(character);
    });
  return { text: visible, invisibleCount };
}

/** Splits an original at its first blank line: the headers above, the body below. */
export function prepareSource(source: string): PreparedSource {
  const { text, invisibleCount } = visibleText(source);
  const blankLine = text.indexOf("\n\n");
  if (blankLine === -1) return { headers: text, body: "", invisibleCount };
  return { headers: text.slice(0, blankLine), body: text.slice(blankLine + 2), invisibleCount };
}
