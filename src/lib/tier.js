"use strict";

// Severity and confidence each carry part of the "is this worth a human's attention"
// signal, but neither alone answers it: an "info" is always cosmetic regardless of how
// sure we are about it, while a "warning"/"error" built on a low-confidence status (a
// 403 that might just be bot protection) still needs a human to confirm it's real
// before it's actionable. Collapsing both into one tier lets a reader (or an LLM) sort
// straight to what matters without re-deriving this logic themselves.
//   - "action": a confirmed, worth-fixing problem (dead link, real console error)
//   - "review": the signal itself is unreliable and needs a human to verify
//   - "noise": safe to ignore by default (a redirect that still works, just outdated)
function tierFor( severity, confidence ) {
  if ( severity === "info" ) { return "noise"; }
  if ( confidence !== "high" ) { return "review"; }
  return "action";
}

module.exports = { tierFor };
