/**
 * Manifest V3 background service worker scaffold.
 * Phase 2 will wire Chrome action clicks, keyboard commands, and local dashboard tabs.
 */

export const DASHBOARD_PATH = 'dashboard/index.html';

export function getDashboardPath(): string {
  return DASHBOARD_PATH;
}
