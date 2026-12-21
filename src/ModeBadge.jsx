// Online / Physical: a small badge for a class, registration or expense, and
// the switch that picks which part's money Finance shows (classModes.js).

import { CLASS_MODES, modeOf } from "./classModes.js";

// Shows "Physical" on physical things; online is the usual part, so it is
// only shown when `always` is set.
export function ModeBadge({ mode, always = false, style }) {
  if (mode !== "physical" && !always) return null;
  const m = modeOf(mode);
  return (
    <span className="tp-count-badge" style={{ background: m.bg, color: m.color, fontWeight: 700, ...style }} title={`${m.en} class`}>
      {m.en}
    </span>
  );
}

export function ModeSwitch({ value, onChange, label = "Class part", style }) {
  return (
    <div className="tp-segment" role="group" aria-label={label} style={{ marginBottom: 0, ...style }}>
      {CLASS_MODES.map((m) => (
        <button key={m.key} type="button" aria-pressed={value === m.key} className={`tp-segment-btn ${value === m.key ? "tp-segment-btn-active" : ""}`} onClick={() => onChange(m.key)}>
          {m.en}
        </button>
      ))}
    </div>
  );
}
