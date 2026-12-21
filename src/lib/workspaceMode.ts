export type WorkspaceWorld = 'room' | 'work';

export const WORK_TABS = new Set<string>(['job', 'mess', 'messenger']);

export const ROOM_TABS = new Set<string>([
  'dashboard',
  'khata',
  'settlements',
  'personal_dues',
  'autopilot',
  'personal_wallet',
  'music',
  'grocery',
  'notices',
  'members',
  'reports',
  'settings',
]);

export function getWorldForTab(tab: string): WorkspaceWorld {
  return WORK_TABS.has(tab) ? 'work' : 'room';
}
