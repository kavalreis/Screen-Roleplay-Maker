import type { Segment } from "./types";

/**
 * Timestamp formats removed from the START of a line (optionally preceded by colour codes):
 *   [21:45:32]  [21:45]  (21:45:32)  [9:05 PM]  21:45:32<space>
 * A bare HH:MM:SS is only treated as a timestamp when it has seconds and is followed by whitespace,
 * so roleplay text such as "10:30 tomorrow" or a line that merely starts with a number is left alone.
 */
const COLOR_PREFIX = "((?:\\{#?[0-9a-fA-F]{6}\\})*)";
const BRACKETED = new RegExp(
  "^" + COLOR_PREFIX + "[ \\t]*[\\[(]\\s*(\\d{1,2}):(\\d{2})(?::(\\d{2}))?(?:\\s?([AaPp][Mm]))?\\s*[\\])][ \\t]?"
);
const BARE = new RegExp("^" + COLOR_PREFIX + "[ \\t]*(\\d{1,2}):(\\d{2}):(\\d{2})(?=\\s)[ \\t]*");

function validTime(h: string, m: string, s: string | undefined, ampm?: string): boolean {
  const hh = parseInt(h, 10);
  const mm = parseInt(m, 10);
  const ss = s === undefined ? 0 : parseInt(s, 10);
  if (mm > 59 || ss > 59) return false;
  if (ampm) return hh >= 1 && hh <= 12;
  return hh <= 23;
}

export function stripTimestamp(line: string): string {
  let m = BRACKETED.exec(line);
  if (m && validTime(m[2], m[3], m[4], m[5])) return m[1] + line.slice(m[0].length);
  m = BARE.exec(line);
  if (m && validTime(m[2], m[3], m[4])) return m[1] + line.slice(m[0].length);
  return line;
}

/** Split raw text into display lines. Source text is never modified. */
export function processText(text: string, removeTimestamp: boolean): string[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  return removeTimestamp ? lines.map(stripTimestamp) : lines;
}

const COLOR_RE = /\{#?([0-9a-fA-F]{6})\}/g;

/** Turn "{FF0000}red {00FF00}green" into coloured segments. Colour codes are never emitted as text. */
export function parseColorSegments(line: string, defaultColor: string): Segment[] {
  const segments: Segment[] = [];
  let color = defaultColor;
  let last = 0;
  COLOR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = COLOR_RE.exec(line)) !== null) {
    if (m.index > last) segments.push({ text: line.slice(last, m.index), color });
    color = "#" + m[1].toLowerCase();
    last = m.index + m[0].length;
  }
  if (last < line.length) segments.push({ text: line.slice(last), color });
  return segments;
}

export type Measure = (text: string) => number;

const isSpace = (s: string) => /^\s+$/.test(s);

function pushToken(line: Segment[], text: string, color: string) {
  const prev = line[line.length - 1];
  if (prev && prev.color === color) prev.text += text;
  else line.push({ text, color });
}

/** Greedy word wrap that keeps per-segment colours. maxWidth <= 0 disables wrapping. */
export function wrapSegments(segments: Segment[], maxWidth: number, measure: Measure): Segment[][] {
  if (maxWidth <= 0) return [segments];
  const lines: Segment[][] = [];
  let cur: Segment[] = [];
  let width = 0;

  const flush = () => {
    while (cur.length > 0) {
      const last = cur[cur.length - 1];
      const trimmed = last.text.replace(/\s+$/, "");
      if (trimmed === "") cur.pop();
      else {
        last.text = trimmed;
        break;
      }
    }
    lines.push(cur);
    cur = [];
    width = 0;
  };

  for (const seg of segments) {
    for (const tok of seg.text.split(/(\s+)/)) {
      if (!tok) continue;
      const space = isSpace(tok);
      if (space && cur.length === 0 && lines.length > 0) continue; // no leading space on wrapped lines
      let tw = measure(tok);
      if (!space && width + tw > maxWidth && cur.length > 0) flush();
      if (!space && tw > maxWidth) {
        // A single word wider than the box: break it by characters.
        let chunk = "";
        for (const ch of Array.from(tok)) {
          if (chunk !== "" && measure(chunk + ch) > maxWidth - width) {
            pushToken(cur, chunk, seg.color);
            flush();
            chunk = "";
          }
          chunk += ch;
        }
        if (chunk) {
          pushToken(cur, chunk, seg.color);
          width += measure(chunk);
        }
        continue;
      }
      pushToken(cur, tok, seg.color);
      width += tw;
    }
  }
  if (cur.length > 0 || lines.length === 0) flush();
  return lines;
}
