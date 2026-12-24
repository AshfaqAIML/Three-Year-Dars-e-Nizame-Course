/**
 * Small presentation helpers shared by dashboard, library and admin UI.
 */

/** Joins conditional class names (mini clsx — no dependency needed). */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

/** Clamps an arbitrary number to a 0–100 integer percentage. */
export function clampPercentage(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** Formats a global syllabus order number as a zero-padded badge (#01…#35). */
export function formatOrderBadge(order: number): string {
  return `#${String(order).padStart(2, "0")}`;
}
