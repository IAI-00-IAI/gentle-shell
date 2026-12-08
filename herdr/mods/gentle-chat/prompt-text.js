// Text that came out of a terminal prompt, cleaned at the boundary.
//
// Pi's TUI draws the empty prompt's caret as APC markers:
//
//   \x1b_pi:c\x07                  opens the span
//   \x1b_pi:fc\x07 \x1b_pi:/fc\x07  the fake cursor and its close
//
// The host TUI consumes them. The desktop mod reads the same prompt text and paints it, so the
// markers arrived on screen as the literal `pi:cpi:fc pi:/fc` -- reported by the owner as "that
// shows up as if it were the cursor", which is exactly what it is: a cursor with its envelope
// stripped and its payload rendered.
//
// That is the same class as the native review diagnostics: a control sequence is control data,
// never text, and it has no textual stand-in. It is deleted here, at the edge where terminal
// bytes become something a person reads.
//
// Pure, and in this mod's folder because a mod can only import files beside it.

/** Strings (OSC/DCS/SOS/PM/APC) whose payload is control data, terminated by BEL or ST. */
const CONTROL_STRING = /\x1b[\]P_X^][\s\S]*?(?:\x07|\x1b\\|\x9c|$)/g;
/** The 8-bit introducers for the same families (C1), which some hosts emit instead of ESC. */
const CONTROL_STRING_C1 = /[\x90\x98\x9d\x9e\x9f][\s\S]*?(?:\x07|\x1b\\|\x9c|$)/g;
/** CSI: colours, cursor movement, erase. Never content. */
const CSI = /\x1b\[[0-?]*[ -/]*[@-~]/g;
/** Any remaining single-character escape, then the residue of a truncated one. */
const ESCAPE = /\x1b[@-_]?\x1b?/g;
/** Other C0/C1 controls except tab and newline, which are layout and are kept. */
const CONTROLS = /[\x00-\x08\x0b-\x1f\x7f-\x9f]/g;

/**
 * Delete terminal control data from a string, keeping what a person would have read.
 *
 * Order matters: multi-byte sequences go first, because stripping ESC alone would leave their
 * payload behind -- which is how `pi:c` reaches a textarea in the first place.
 */
export function cleanPromptText(value) {
  if (typeof value !== "string" || value === "") return typeof value === "string" ? value : "";
  return value
    .replace(CONTROL_STRING, "")
    .replace(CONTROL_STRING_C1, "")
    .replace(CSI, "")
    .replace(ESCAPE, "")
    .replace(CONTROLS, "");
}

/** True when the string carried control data, so a caller can tell "clean" from "cleaned". */
export function hadControlData(value) {
  if (typeof value !== "string") return false;
  return cleanPromptText(value) !== value;
}
