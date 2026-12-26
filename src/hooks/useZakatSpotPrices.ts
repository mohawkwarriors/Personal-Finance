import { useState, useEffect, useCallback } from 'react';
import { FALLBACK_SPOT_PRICES, type ZakatSpotPrices } from '../lib/zakatEngine';

interface SpotPriceState extends ZakatSpotPrices {
  fxStale?: boolean;
  missingCryptoSymbols?: string[];
  isLoading: boolean;
}

const SPOT_EVENT = 'pf:zakat-spot-prices-updated';
const FRESH_TTL_MS = 5 * 60 * 1000;
const STALE_RETRY_TTL_MS = 15 * 1000;

let sharedState: SpotPriceState = {
  ...FALLBACK_SPOT_PRICES,
  stale: true,
  fxStale: true,
  missingCryptoSymbols: [],
  isLoading: false,
};
let inflightPromise: Promise<void> | null = null;
let inflightKey: string | null = null;
let lastFetchedKey = '';
let lastFetchedAt = 0;
let requestSeq = 0;

function emitState() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SPOT_EVENT));
  }
}

async function fetchSpotPricesInternal(cryptoSymbols: string[], force = false): Promise<void> {
  const cleanSymbols = Array.from(
    new Set(
      cryptoSymbols
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-Z0-9]{2,10}$/.test(s))
    )
  ).sort();
  const key = cleanSymbols.join(',');
  const now = Date.now();

  // Deduplicate concurrent & fresh fetches across multiple Zakat cards on the same tab
  const effectiveTtl = sharedState.stale || sharedState.fxStale ? STALE_RETRY_TTL_MS : FRESH_TTL_MS;
  if (!force && lastFetchedAt > 0 && now - lastFetchedAt < effectiveTtl && key === lastFetchedKey) {
    return;
  }
  if (inflightPromise && !force && inflightKey === key) {
    return inflightPromise;
  }

  const mySeq = ++requestSeq;
  inflightKey = key;
  sharedState = { ...sharedState, isLoading: true };
  emitState();

  const params = new URLSearchParams();
  if (key) params.set('crypto', key);
  if (force) params.set('force', '1');
  const qs = params.toString();

  const promise = fetch(`/api/zakat/spot-prices${qs ? `?${qs}` : ''}`)
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      // Ignore superseded out-of-order responses
      if (mySeq !== requestSeq) return;

      const goldPerGram = Number(data?.goldPerGram);
      const silverPerGram = Number(data?.silverPerGram);
      const incomingFx = data?.fxRates && typeof data.fxRates === 'object' ? data.fxRates : null;
      const hasIncomingLiveFx = Boolean(incomingFx && Object.keys(incomingFx).length > 1);
      const nextFxRates = hasIncomingLiveFx
        ? { ...sharedState.fxRates, ...incomingFx }
        : sharedState.fxRates;
      const nextFxStale =
        typeof data?.fxStale === 'boolean'
          ? data.fxStale
          : Object.keys(nextFxRates).length <= 1;
      const missingCryptoSymbols = Array.isArray(data?.missingCryptoSymbols)
        ? data.missingCryptoSymbols.filter((s: unknown): s is string => typeof s === 'string')
        : [];

      sharedState = {
        goldPerGram: Number.isFinite(goldPerGram) && goldPerGram > 0 ? goldPerGram : sharedState.goldPerGram,
        silverPerGram: Number.isFinite(silverPerGram) && silverPerGram > 0 ? silverPerGram : sharedState.silverPerGram,
        fxRates: nextFxRates,
        cryptoPrices: {
          ...sharedState.cryptoPrices,
          ...(data?.cryptoPrices && typeof data.cryptoPrices === 'object' ? data.cryptoPrices : {}),
        },
        source: typeof data?.source === 'string' ? data.source : sharedState.source,
        updatedAt: typeof data?.updatedAt === 'string' ? data.updatedAt : sharedState.updatedAt,
        stale: Boolean(data?.stale) || nextFxStale,
        fxStale: nextFxStale,
        missingCryptoSymbols,
        isLoading: false,
      };
      lastFetchedAt = Date.now();
      lastFetchedKey = key;
    })
    .catch(() => {
      if (mySeq !== requestSeq) return;
      sharedState = { ...sharedState, isLoading: false, stale: true };
    })
    .finally(() => {
      if (mySeq !== requestSeq) return;
      inflightPromise = null;
      inflightKey = null;
      emitState();
    });

  inflightPromise = promise;
  return promise;
}

export function useZakatSpotPrices(cryptoSymbols: string[] = []) {
  const [state, setState] = useState<SpotPriceState>(sharedState);
  const symbolKey = Array.from(
    new Set(
      cryptoSymbols
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-Z0-9]{2,10}$/.test(s))
    )
  )
    .sort()
    .join(',');

  useEffect(() => {
    const sync = () => setState(sharedState);
    setState(sharedState);
    window.addEventListener(SPOT_EVENT, sync);
    // Catch any sharedState update that landed between initial render and effect subscription
    sync();
    fetchSpotPricesInternal(symbolKey ? symbolKey.split(',') : [], false);
    return () => {
      window.removeEventListener(SPOT_EVENT, sync);
    };
  }, [symbolKey]);

  const refresh = useCallback(() => {
    fetchSpotPricesInternal(symbolKey ? symbolKey.split(',') : [], true);
  }, [symbolKey]);

  return {
    ...state,
    refresh,
  };
}
