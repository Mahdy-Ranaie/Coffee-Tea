/**
 * Trims and lowercases an applicable business input before field validation.
 * @param {string} value - User-supplied display text or search text.
 * @returns {string} Text with surrounding whitespace removed and Unicode lowercase applied.
 */
export function normalizeBusinessText(value) {
  return value.trim().toLowerCase();
}
