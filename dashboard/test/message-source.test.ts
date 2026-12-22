import { describe, expect, test } from "vitest";
import { prepareSource, visibleText } from "../src/lib/message-source";

const char = (code: number) => String.fromCodePoint(code);

describe("an original prepared to read", () => {
  test("splits the headers from the body at the first blank line, with line feeds only", () => {
    const source = "From: a@example.com\r\nSubject: Hi\r\n\r\nLine one\r\n\r\nLine two\r\n";
    expect(prepareSource(source)).toEqual({
      headers: "From: a@example.com\nSubject: Hi",
      body: "Line one\n\nLine two\n",
      invisibleCount: 0,
    });
  });

  test("a source with no blank line is all headers", () => {
    expect(prepareSource("From: a@example.com\r\nSubject: cut")).toMatchObject({
      headers: "From: a@example.com\nSubject: cut",
      body: "",
    });
  });

  test("keeps tabs, folded headers and ordinary Unicode as they are", () => {
    const folded = "Subject: a long\r\n\tsubject, café ñandú 日本 🎉\r\n\r\n";
    expect(prepareSource(folded)).toMatchObject({
      headers: "Subject: a long\n\tsubject, café ñandú 日本 🎉",
      invisibleCount: 0,
    });
  });

  test.each([
    [0x202e, "⟨U+202E⟩"], // right-to-left override
    [0x2066, "⟨U+2066⟩"], // left-to-right isolate
    [0x200b, "⟨U+200B⟩"], // zero-width space
    [0x200d, "⟨U+200D⟩"], // zero-width joiner
    [0xfeff, "⟨U+FEFF⟩"], // byte order mark
    [0x00ad, "⟨U+00AD⟩"], // soft hyphen
    [0x0000, "⟨U+0000⟩"], // NUL
    [0x001b, "⟨U+001B⟩"], // escape
    [0x007f, "⟨U+007F⟩"], // DEL
    [0x0085, "⟨U+0085⟩"], // next line (C1)
    [0xe0041, "⟨U+E0041⟩"], // tag character
  ])("writes out U+%s as a visible label", (code, label) => {
    expect(visibleText(`a${char(code)}b`)).toEqual({ text: `a${label}b`, invisibleCount: 1 });
  });

  test("a spoofed header shows the characters that would reorder it", () => {
    const spoof = `From: support@bank.example${char(0x202e)}moc.liame-live${char(0x202c)}\r\n\r\n`;
    const prepared = prepareSource(spoof);
    expect(prepared.headers).toBe("From: support@bank.example⟨U+202E⟩moc.liame-live⟨U+202C⟩");
    expect(prepared.invisibleCount).toBe(2);
  });

  test("a lone carriage return is shown, a CRLF is a plain line break", () => {
    expect(visibleText("a\rb\r\nc")).toEqual({ text: "a⟨U+000D⟩b\nc", invisibleCount: 1 });
  });
});
