// Small shared utilities: timing, deterministic pseudo-randomness, and
// plain-text table formatting for the CLI demo.

/** @param {number} ms */
export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Hash an arbitrary string into a 32-bit unsigned integer seed. */
export function hashStringToSeed(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * mulberry32 PRNG: fast, deterministic, good enough for simulation noise.
 * @param {number} seed
 * @returns {() => number} a function producing floats in [0, 1)
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param {number} min
 * @param {number} max
 * @param {() => number} [rng] defaults to Math.random
 */
export function randomInRange(min, max, rng = Math.random) {
  return min + rng() * (max - min);
}

/** Exponential backoff delay in ms for a given retry attempt (0-indexed). */
export function backoffDelayMs(attempt, baseMs = 12) {
  return baseMs * 2 ** attempt;
}

/**
 * Render an array of row objects as a plain-text ASCII table.
 * @param {string[]} columns
 * @param {Record<string, string>[]} rows
 */
export function formatTable(columns, rows) {
  const widths = columns.map((col) =>
    Math.max(col.length, ...rows.map((row) => String(row[col] ?? "").length))
  );

  const renderRow = (cells) =>
    "| " + cells.map((cell, i) => String(cell).padEnd(widths[i])).join(" | ") + " |";

  const separator = "+-" + widths.map((w) => "-".repeat(w)).join("-+-") + "-+";

  const lines = [separator, renderRow(columns), separator];
  for (const row of rows) {
    lines.push(renderRow(columns.map((col) => row[col] ?? "")));
  }
  lines.push(separator);
  return lines.join("\n");
}

/** Format a 0..1 ratio as a percentage string, e.g. 0.4321 -> "43.2%". */
export function pct(ratio) {
  if (Number.isNaN(ratio)) return "n/a";
  return `${(ratio * 100).toFixed(1)}%`;
}

/** Format a 0..1 confidence value to 3 decimals, or "n/a". */
export function fixed3(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return "n/a";
  return value.toFixed(3);
}
