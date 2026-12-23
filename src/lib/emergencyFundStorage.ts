export type EmergencyFundSelectionMode = 'all' | 'custom';

export interface EmergencyFundConfig {
  mode: EmergencyFundSelectionMode;
  /** Selected cash account IDs when mode === 'custom'. Empty array means none selected (0 balance). */
  accountIds: string[];
  /** Target emergency runway duration in months. */
  targetMonths: number;
  /** Client/server epoch ms used for cross-device last-write-wins sync. */
  updatedAt: number;
}

export const EMERGENCY_FUND_CONFIG_KEY = 'emergency_fund_config_v1';
export const EMERGENCY_FUND_LEGACY_ACCOUNT_ID_KEY = 'emergency_fund_account_id';
export const EMERGENCY_FUND_TARGET_MONTHS_KEY = 'emergency_fund_target_months';
export const EMERGENCY_FUND_SYNC_EVENT = 'emergency-fund-sync';

const DEFAULT_TARGET_MONTHS = 6;
const ALLOWED_TARGET_MONTHS = new Set([3, 6, 9, 12]);

export const DEFAULT_EMERGENCY_FUND_CONFIG: EmergencyFundConfig = {
  mode: 'all',
  accountIds: [],
  targetMonths: DEFAULT_TARGET_MONTHS,
  updatedAt: 0,
};

function sanitizeAccountIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed === 'all' || trimmed === 'custom' || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

function sanitizeTargetMonths(raw: unknown, fallback: number = DEFAULT_TARGET_MONTHS): number {
  const num = Number(raw);
  if (Number.isFinite(num) && ALLOWED_TARGET_MONTHS.has(num)) return num;
  if (Number.isFinite(num) && num >= 1 && num <= 36) return Math.round(num);
  return fallback;
}

export function normalizeEmergencyFundConfig(raw: unknown): EmergencyFundConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_EMERGENCY_FUND_CONFIG };
  }
  const obj = raw as Record<string, unknown>;
  const mode: EmergencyFundSelectionMode = obj.mode === 'custom' ? 'custom' : 'all';
  const accountIds = mode === 'custom' ? sanitizeAccountIds(obj.accountIds) : [];
  const targetMonths = sanitizeTargetMonths(obj.targetMonths, DEFAULT_TARGET_MONTHS);
  const rawUpdatedAt = Number(obj.updatedAt);
  const updatedAt = Number.isFinite(rawUpdatedAt) && rawUpdatedAt > 0 ? rawUpdatedAt : 0;
  return { mode, accountIds, targetMonths, updatedAt };
}

function hasSavedLocalConfig(): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return (
      localStorage.getItem(EMERGENCY_FUND_CONFIG_KEY) !== null ||
      localStorage.getItem(EMERGENCY_FUND_LEGACY_ACCOUNT_ID_KEY) !== null ||
      localStorage.getItem(EMERGENCY_FUND_TARGET_MONTHS_KEY) !== null
    );
  } catch {
    return false;
  }
}

export function loadEmergencyFundConfig(): EmergencyFundConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_EMERGENCY_FUND_CONFIG };
  }

  try {
    const rawJson = localStorage.getItem(EMERGENCY_FUND_CONFIG_KEY);
    if (rawJson) {
      return normalizeEmergencyFundConfig(JSON.parse(rawJson));
    }
  } catch {}

  // Backward-compatible migration from legacy single-account & target-months keys
  try {
    const legacyId = localStorage.getItem(EMERGENCY_FUND_LEGACY_ACCOUNT_ID_KEY);
    const legacyTarget = localStorage.getItem(EMERGENCY_FUND_TARGET_MONTHS_KEY);
    const targetMonths = sanitizeTargetMonths(legacyTarget, DEFAULT_TARGET_MONTHS);
    if (legacyId && legacyId !== 'all' && legacyId !== 'custom') {
      return {
        mode: 'custom',
        accountIds: [legacyId],
        targetMonths,
        updatedAt: 0,
      };
    }
    return {
      mode: 'all',
      accountIds: [],
      targetMonths,
      updatedAt: 0,
    };
  } catch {
    return { ...DEFAULT_EMERGENCY_FUND_CONFIG };
  }
}

function toLegacyAccountIdValue(config: EmergencyFundConfig): string {
  if (config.mode === 'all') return 'all';
  if (config.accountIds.length === 1) return config.accountIds[0];
  return 'custom';
}

function writeEmergencyFundLocal(config: EmergencyFundConfig): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(EMERGENCY_FUND_CONFIG_KEY, JSON.stringify(config));
    localStorage.setItem(EMERGENCY_FUND_LEGACY_ACCOUNT_ID_KEY, toLegacyAccountIdValue(config));
    localStorage.setItem(EMERGENCY_FUND_TARGET_MONTHS_KEY, String(config.targetMonths));
  } catch {}
}

function notifyEmergencyFundSync(config: EmergencyFundConfig): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(EMERGENCY_FUND_SYNC_EVENT, { detail: config }));
}

export function saveEmergencyFundConfig(
  input: Omit<EmergencyFundConfig, 'updatedAt'> & { updatedAt?: number },
  pushToServer: boolean = true
): EmergencyFundConfig {
  const next = normalizeEmergencyFundConfig({
    ...input,
    updatedAt: input.updatedAt && input.updatedAt > 0 ? input.updatedAt : Date.now(),
  });

  writeEmergencyFundLocal(next);
  notifyEmergencyFundSync(next);

  if (pushToServer && typeof window !== 'undefined') {
    fetch('/api/account-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        emergencyFundConfig: next,
        emergencyFundAccountId: toLegacyAccountIdValue(next),
        updatedAt: next.updatedAt,
      }),
    }).catch(() => {});
  }

  return next;
}

/**
 * Reconciles server settings payload with local cache using updatedAt timestamps
 * so fresh local edits are never clobbered while updates from other devices propagate immediately.
 */
export function syncEmergencyFundConfigFromServer(
  serverConfigRaw: unknown,
  legacyServerAccountIdRaw: unknown
): { config: EmergencyFundConfig; shouldPushLocal: boolean } {
  const localHasAny = hasSavedLocalConfig();
  const localConfig = loadEmergencyFundConfig();

  let serverConfig: EmergencyFundConfig | null = null;
  if (serverConfigRaw && typeof serverConfigRaw === 'object' && !Array.isArray(serverConfigRaw)) {
    serverConfig = normalizeEmergencyFundConfig(serverConfigRaw);
  } else if (typeof legacyServerAccountIdRaw === 'string' && legacyServerAccountIdRaw.trim()) {
    const trimmed = legacyServerAccountIdRaw.trim();
    if (trimmed !== 'all' && trimmed !== 'custom') {
      serverConfig = {
        mode: 'custom',
        accountIds: [trimmed],
        targetMonths: localConfig.targetMonths,
        updatedAt: 0,
      };
    } else if (trimmed === 'all') {
      serverConfig = {
        mode: 'all',
        accountIds: [],
        targetMonths: localConfig.targetMonths,
        updatedAt: 0,
      };
    }
  }

  if (!serverConfig) {
    return {
      config: localConfig,
      shouldPushLocal: localHasAny && (localConfig.mode === 'custom' || localConfig.targetMonths !== DEFAULT_TARGET_MONTHS),
    };
  }

  const localIsNewer =
    localHasAny &&
    localConfig.updatedAt > 0 &&
    serverConfig.updatedAt > 0 &&
    localConfig.updatedAt > serverConfig.updatedAt;

  if (localIsNewer) {
    return { config: localConfig, shouldPushLocal: true };
  }

  const changed =
    localConfig.mode !== serverConfig.mode ||
    localConfig.targetMonths !== serverConfig.targetMonths ||
    localConfig.updatedAt !== serverConfig.updatedAt ||
    localConfig.accountIds.length !== serverConfig.accountIds.length ||
    localConfig.accountIds.some((id, idx) => id !== serverConfig!.accountIds[idx]);

  writeEmergencyFundLocal(serverConfig);
  if (changed) {
    notifyEmergencyFundSync(serverConfig);
  }

  // Upgrade legacy-only server records to structured emergencyFundConfig
  const shouldUpgradeServer = !serverConfigRaw && localConfig.mode === 'custom' && localConfig.accountIds.length > 0;
  return { config: serverConfig, shouldPushLocal: shouldUpgradeServer };
}

export function resolveSelectedEmergencyAccounts<T extends { id: string }>(
  config: EmergencyFundConfig,
  cashAccounts: T[]
): {
  mode: EmergencyFundSelectionMode;
  selectedAccounts: T[];
  matchedCustomIds: string[];
} {
  if (config.mode === 'all') {
    return {
      mode: 'all',
      selectedAccounts: cashAccounts,
      matchedCustomIds: [],
    };
  }
  const idSet = new Set(config.accountIds);
  const selectedAccounts = cashAccounts.filter((acc) => idSet.has(acc.id));
  return {
    mode: 'custom',
    selectedAccounts,
    matchedCustomIds: selectedAccounts.map((acc) => acc.id),
  };
}
