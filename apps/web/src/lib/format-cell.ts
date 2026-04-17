/**
 * Safe cell value formatter for Sense record data.
 * Handles objects, arrays, nulls, booleans, and primitives.
 * Use this everywhere record data is rendered to prevent [object Object].
 */
export function formatCellValue(val: unknown): string {
  if (val == null) return '—';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    if (val.length === 0) return '[]';
    const first = val[0];
    const label = first && typeof first === 'object'
      ? (first.title || first.name || first.identifier || first.id || JSON.stringify(first).slice(0, 40))
      : String(first);
    return val.length === 1 ? String(label) : `[${val.length}] ${label}, …`;
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    // Prefer human-readable display fields
    const display = obj.title || obj.name || obj.displayName || obj.label || obj.identifier || obj.id;
    if (display && typeof display === 'string') return display;
    // Fallback: compact JSON
    const json = JSON.stringify(val);
    return json.length > 60 ? json.slice(0, 57) + '…' : json;
  }
  return String(val);
}
