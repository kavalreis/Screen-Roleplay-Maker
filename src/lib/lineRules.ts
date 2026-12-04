/**
 * Line-role detection (pipeline step 3: after timestamp removal, before colour-code parsing).
 *
 * A "rule" looks at ONE line and, if it recognises a roleplay format, returns the line's text to draw.
 * For /me the "*" stays visible (like in-game); it only decides the colour. Nothing is added to the text.
 * To support another format later (e.g. "/do" lines), add a role to `LineRole`, a rule to `RULES`
 * and a colour to `roleColor` — nothing else in the renderer needs to change.
 */
import type { TextStyle } from "./types";

export type LineRole = "me";

export interface ClassifiedLine {
  /** Line text to draw (leading indentation dropped; colour codes inside it are untouched). */
  text: string;
  /** Detected role, or null for a normal chat line. */
  role: LineRole | null;
}

interface LineRule {
  role: LineRole;
  /** Returns the text to draw when the line matches, otherwise null. */
  match: (line: string) => string | null;
}

// Optional indentation, optional colour codes, then a single "*" at the START of the line.
// "**" is not a marker (separators / emphasis), and a bare "*" with no content is left as text.
const ME_RE = /^(\s*)((?:\{#?[0-9a-fA-F]{6}\}\s*)*)\*(?!\*)(?=[ \t]*\S)/;

const RULES: LineRule[] = [
  {
    role: "me",
    match: (line) => {
      const m = ME_RE.exec(line);
      if (!m) return null;
      return m[2] + "*" + line.slice(m[0].length); // drop only the indentation; "*" and the text stay
    },
  },
];

export type EnabledRoles = Partial<Record<LineRole, boolean>>;

/** Classify one (timestamp-stripped) line. Disabled roles leave the line completely untouched. */
export function classifyLine(line: string, enabled: EnabledRoles): ClassifiedLine {
  for (const rule of RULES) {
    if (!enabled[rule.role]) continue;
    const text = rule.match(line);
    if (text !== null) return { text, role: rule.role };
  }
  return { text: line, role: null };
}

/** Base colour for a detected role (inline {RRGGBB} codes still override it from that point on). */
export function roleColor(role: LineRole, style: TextStyle): string {
  switch (role) {
    case "me":
      return style.meColor;
  }
}

export const DEFAULT_ME_COLOR = "#c2a2da";
