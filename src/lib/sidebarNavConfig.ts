import { AppTabId } from '../types';

export interface SidebarNavGroup {
  id: string;
  label: string;
  ids: AppTabId[];
}

export const SIDEBAR_NAV_GROUPS_STORAGE_KEY = 'finance_sidebar_nav_groups_v1';

export const ALL_KNOWN_TAB_IDS: readonly AppTabId[] = [
  'overview',
  'networth',
  'cash',
  'investments',
  'retirement',
  'rentals',
  'goals',
  'zakat',
  'spending',
  'income',
] as const;

const KNOWN_TAB_SET = new Set<string>(ALL_KNOWN_TAB_IDS);

export const DEFAULT_SIDEBAR_NAV_GROUPS: SidebarNavGroup[] = [
  { id: 'core', label: 'Core', ids: ['overview', 'networth', 'cash'] },
  { id: 'wealth', label: 'Wealth', ids: ['investments', 'retirement', 'rentals', 'goals', 'zakat'] },
  { id: 'flow', label: 'Flow', ids: ['spending', 'income'] },
];

export function cloneDefaultSidebarNavGroups(): SidebarNavGroup[] {
  return DEFAULT_SIDEBAR_NAV_GROUPS.map((g) => ({
    id: g.id,
    label: g.label,
    ids: [...g.ids],
  }));
}

/**
 * Validates and normalizes persisted sidebar navigation groups:
 * - Strips invalid/duplicate tab IDs
 * - Ensures every known AppTabId appears exactly once (automatically placing any newly added tab into its default group)
 * - Keeps custom/empty groups intact so users can populate them in Edit Mode
 */
export function sanitizeSidebarNavGroups(raw: unknown): SidebarNavGroup[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return cloneDefaultSidebarNavGroups();
  }

  const seenTabs = new Set<AppTabId>();
  const seenGroupIds = new Set<string>();
  const cleaned: SidebarNavGroup[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const rawId = typeof (item as any).id === 'string' && (item as any).id.trim()
      ? (item as any).id.trim().slice(0, 40)
      : `group_${i + 1}`;
    const id = seenGroupIds.has(rawId) ? `${rawId}_${i + 1}` : rawId;
    seenGroupIds.add(id);

    const label =
      typeof (item as any).label === 'string' && (item as any).label.trim()
        ? (item as any).label.trim().slice(0, 28)
        : `Group ${i + 1}`;

    const rawIds = Array.isArray((item as any).ids) ? (item as any).ids : [];
    const ids: AppTabId[] = [];
    for (const candidate of rawIds) {
      if (typeof candidate === 'string' && KNOWN_TAB_SET.has(candidate)) {
        const tabId = candidate as AppTabId;
        if (!seenTabs.has(tabId)) {
          seenTabs.add(tabId);
          ids.push(tabId);
        }
      }
    }

    cleaned.push({ id, label, ids });
  }

  if (cleaned.length === 0) {
    return cloneDefaultSidebarNavGroups();
  }

  // Ensure any missing known tab (e.g., newly introduced tab after an app upgrade) is placed cleanly
  for (const defGroup of DEFAULT_SIDEBAR_NAV_GROUPS) {
    for (const tabId of defGroup.ids) {
      if (!seenTabs.has(tabId)) {
        const matchingGroup = cleaned.find((g) => g.id === defGroup.id) || cleaned[cleaned.length - 1];
        matchingGroup.ids.push(tabId);
        seenTabs.add(tabId);
      }
    }
  }

  return cleaned;
}

export function loadSidebarNavGroups(): SidebarNavGroup[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return cloneDefaultSidebarNavGroups();
  }
  try {
    const raw = localStorage.getItem(SIDEBAR_NAV_GROUPS_STORAGE_KEY);
    if (!raw) return cloneDefaultSidebarNavGroups();
    return sanitizeSidebarNavGroups(JSON.parse(raw));
  } catch {
    try {
      localStorage.removeItem(SIDEBAR_NAV_GROUPS_STORAGE_KEY);
    } catch {}
    return cloneDefaultSidebarNavGroups();
  }
}

export function saveSidebarNavGroups(groups: SidebarNavGroup[]): SidebarNavGroup[] {
  const sanitized = sanitizeSidebarNavGroups(groups);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(SIDEBAR_NAV_GROUPS_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {}
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sidebarNavGroups: sanitized }),
    }).catch(() => {});
  }
  return sanitized;
}

/** Flattens group order into a linear AppTabId[] for MobileBottomNav & swipe order parity */
export function flattenSidebarTabOrder(groups: SidebarNavGroup[]): AppTabId[] {
  const out: AppTabId[] = [];
  for (const g of groups) {
    for (const id of g.ids) {
      out.push(id);
    }
  }
  return out;
}

/** Moves a tab up (-1) or down (+1), seamlessly crossing into adjacent groups at boundaries */
export function stepTabInNavGroups(
  groups: SidebarNavGroup[],
  tabId: AppTabId,
  direction: -1 | 1
): SidebarNavGroup[] {
  const next = groups.map((g) => ({ ...g, ids: [...g.ids] }));
  const gIdx = next.findIndex((g) => g.ids.includes(tabId));
  if (gIdx < 0) return groups;
  const tIdx = next[gIdx].ids.indexOf(tabId);
  const targetIdx = tIdx + direction;

  if (targetIdx >= 0 && targetIdx < next[gIdx].ids.length) {
    [next[gIdx].ids[tIdx], next[gIdx].ids[targetIdx]] = [next[gIdx].ids[targetIdx], next[gIdx].ids[tIdx]];
    return next;
  }

  // Cross group boundary cleanly
  const adjGroupIdx = gIdx + direction;
  if (adjGroupIdx < 0 || adjGroupIdx >= next.length) return groups;
  next[gIdx].ids.splice(tIdx, 1);
  if (direction === -1) {
    next[adjGroupIdx].ids.push(tabId);
  } else {
    next[adjGroupIdx].ids.unshift(tabId);
  }
  return next;
}

/** Moves a tab via drag-and-drop to a target group and optional target index */
export function moveTabToGroup(
  groups: SidebarNavGroup[],
  tabId: AppTabId,
  targetGroupId: string,
  targetTabId?: AppTabId
): SidebarNavGroup[] {
  if (targetTabId && tabId === targetTabId) return groups;
  const next = groups.map((g) => ({ ...g, ids: [...g.ids] }));
  const srcGroup = next.find((g) => g.ids.includes(tabId));
  const dstGroup = next.find((g) => g.id === targetGroupId);
  if (!srcGroup || !dstGroup) return groups;

  const srcIdx = srcGroup.ids.indexOf(tabId);
  srcGroup.ids.splice(srcIdx, 1);

  if (targetTabId) {
    const dstIdx = dstGroup.ids.indexOf(targetTabId);
    if (dstIdx >= 0) {
      dstGroup.ids.splice(dstIdx, 0, tabId);
      return next;
    }
  }
  dstGroup.ids.push(tabId);
  return next;
}

/** Reorders an entire group up (-1) or down (+1) or to a specific target group index */
export function moveNavGroup(
  groups: SidebarNavGroup[],
  groupId: string,
  targetIndex: number
): SidebarNavGroup[] {
  const srcIdx = groups.findIndex((g) => g.id === groupId);
  if (srcIdx < 0) return groups;
  const clamped = Math.max(0, Math.min(groups.length - 1, targetIndex));
  if (srcIdx === clamped) return groups;
  const next = groups.map((g) => ({ ...g, ids: [...g.ids] }));
  const [removed] = next.splice(srcIdx, 1);
  next.splice(clamped, 0, removed);
  return next;
}
