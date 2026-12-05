/** Escapes SQL Server LIKE metacharacters for literal grid search. */
export function gridContains(text: string) {
  return "%" + text.normalize("NFC").replace(/[~%_\[]/g, "~$&") + "%";
}
