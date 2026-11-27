export const ZAKAT_STORAGE_KEY = 'personal_finance_zakat_settings_v1';
export const LEGACY_ZAKAT_STORAGE_KEY = 'persoanal_finance_zakat_settings_v1';
export const ZAKAT_UPDATED_EVENT = 'zakat-settings-updated';

export interface ZakatSettings {
  includeRetirement: boolean;
  rateType: 'solar' | 'lunar'; // 2.50% vs 2.577%
  nisabStandard: 'gold' | 'silver';
  customCash: number | null;
  customInvestments: number | null;
  customRetirement: number | null;
  customLiabilities: number | null;
  additionalGold: number;
  additionalBusiness: number;
  paidAmount: number;
  selectedYear: number;
}

export const DEFAULT_ZAKAT_SETTINGS: ZakatSettings = {
  includeRetirement: false,
  rateType: 'solar',
  nisabStandard: 'gold',
  customCash: null,
  customInvestments: null,
  customRetirement: null,
  customLiabilities: null,
  additionalGold: 0,
  additionalBusiness: 0,
  paidAmount: 0,
  selectedYear: 2026,
};

export function sanitizeZakatSettings(raw: any): ZakatSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_ZAKAT_SETTINGS;
  const toFiniteNonNegative = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  const parsedYear = Number(raw.selectedYear);
  const safeYear =
    Number.isFinite(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100
      ? Math.round(parsedYear)
      : DEFAULT_ZAKAT_SETTINGS.selectedYear;
  return {
    includeRetirement: typeof raw.includeRetirement === 'boolean' ? raw.includeRetirement : DEFAULT_ZAKAT_SETTINGS.includeRetirement,
    rateType: raw.rateType === 'lunar' ? 'lunar' : 'solar',
    nisabStandard: raw.nisabStandard === 'silver' ? 'silver' : 'gold',
    customCash: raw.customCash != null && Number.isFinite(Number(raw.customCash)) ? Number(raw.customCash) : null,
    customInvestments: raw.customInvestments != null && Number.isFinite(Number(raw.customInvestments)) ? Number(raw.customInvestments) : null,
    customRetirement: raw.customRetirement != null && Number.isFinite(Number(raw.customRetirement)) ? Number(raw.customRetirement) : null,
    customLiabilities: raw.customLiabilities != null && Number.isFinite(Number(raw.customLiabilities)) ? Number(raw.customLiabilities) : null,
    additionalGold: toFiniteNonNegative(raw.additionalGold),
    additionalBusiness: toFiniteNonNegative(raw.additionalBusiness),
    paidAmount: toFiniteNonNegative(raw.paidAmount),
    selectedYear: safeYear,
  };
}

export function loadZakatSettings(): ZakatSettings {
  if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_ZAKAT_SETTINGS;
  try {
    const raw = localStorage.getItem(ZAKAT_STORAGE_KEY) || localStorage.getItem(LEGACY_ZAKAT_STORAGE_KEY);
    if (!raw) return DEFAULT_ZAKAT_SETTINGS;
    return sanitizeZakatSettings(JSON.parse(raw));
  } catch {
    try {
      localStorage.removeItem(ZAKAT_STORAGE_KEY);
      localStorage.removeItem(LEGACY_ZAKAT_STORAGE_KEY);
    } catch {}
    return DEFAULT_ZAKAT_SETTINGS;
  }
}

export function saveZakatSettings(settings: ZakatSettings) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(ZAKAT_STORAGE_KEY, JSON.stringify(settings));
    localStorage.removeItem(LEGACY_ZAKAT_STORAGE_KEY);
    window.dispatchEvent(new Event(ZAKAT_UPDATED_EVENT));
  } catch (e) {
    console.warn('Failed to save Zakat settings', e);
  }
  fetch('/api/account-settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ zakatSettings: settings }),
  }).catch(() => {});
}

export function syncZakatSettingsFromServer(serverSettings: any): void {
  if (!serverSettings || typeof window === 'undefined' || !window.localStorage) return;
  try {
    const merged = sanitizeZakatSettings(serverSettings);
    localStorage.setItem(ZAKAT_STORAGE_KEY, JSON.stringify(merged));
    window.dispatchEvent(new Event(ZAKAT_UPDATED_EVENT));
  } catch (e) {
    console.warn('Failed to sync Zakat settings from server', e);
  }
}
