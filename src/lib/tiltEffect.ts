/**
 * Global tilt loop removed because the CSS tilt variables were unused and forced
 * unnecessary per-frame style recalculations across the entire document.
 */
export function initGlobalGyroTilt(): () => void {
  return () => {};
}
