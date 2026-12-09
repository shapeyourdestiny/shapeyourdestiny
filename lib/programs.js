/**
 * Shared program definitions
 * Adding a new sport (basketball, flag football) means adding one line here and nothing else.
 */

export const PROGRAMS = [
  { key: "wellness", label: "Youth Wellness", short: "Wellness", category: "wellness", color: "#3E8FA0" },
  { key: "soccer",   label: "Soccer",         short: "Soccer",   category: "sports",   color: "#1F3F91" },
  { key: "softball", label: "Softball",       short: "Softball", category: "sports",   color: "#C9567A" },
];

/**
 * Get a program by key, falls back to wellness
 * @param {string} key - Program key
 * @returns {object} Program object
 */
export function getProgram(key) {
  return PROGRAMS.find((p) => p.key === key) || PROGRAMS[0];
}

/**
 * Get the full label for a program key
 * @param {string} key - Program key
 * @returns {string} Program label (e.g., "Youth Wellness")
 */
export function programLabel(key) {
  return getProgram(key).label;
}

/**
 * Get the short label for a program key
 * @param {string} key - Program key
 * @returns {string} Short program label (e.g., "Wellness")
 */
export function programShort(key) {
  return getProgram(key).short;
}

/**
 * Get the color for a program key
 * @param {string} key - Program key
 * @returns {string} Hex color code
 */
export function programColor(key) {
  return getProgram(key).color;
}

/**
 * Check if a program is a sports program
 * @param {string} key - Program key
 * @returns {boolean} True if the program is a sport
 */
export function isSportsProgram(key) {
  return getProgram(key).category === "sports";
}
