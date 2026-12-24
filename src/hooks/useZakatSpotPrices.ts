import { useState, useEffect, useCallback } from 'react';
import { FALLBACK_SPOT_PRICES, type ZakatSpotPrices } from '../lib/zakatEngine';

interface SpotPriceState extends ZakatSpotPrices {
  isLoading: boolean;
}

const SPOT_EVENT = 'pf:zakat-spot-prices-updated';

let sharedState: SpotPriceState = {
  ...FALLBACK_SPOT_PRICES,
  stale: true,
  isLoading: false,
};
let inflightPromise: Promise<void> | null = null;
let lastFetchedKey = '';
let lastFetchedAt = 0;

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
  if (!force && lastFetchedAt > 0 && now - lastFetchedAt < 5 * 60 * 1000 && key === lastFetchedKey) {
    return;
  }
  if (inflightPromise && !force && key === lastFetchedKey) {
    return inflightPromise;
  }

  sharedState = { ...sharedState, isLoading: true };
  emitState();

  const params = new URLSearchParams();
  if (key) params.set('crypto', key);
  if (force) params.set('force', '1');
  const qs = params.toString();

  inflightPromise = fetch(`/api/zakat/spot-prices${qs ? `?${qs}` : ''}`)
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const goldPerGram = Number(data?.goldPerGram);
      const silverPerGram = Number(data?.silverPerGram);
      sharedState = {
        goldPerGram: Number.isFinite(goldPerGram) && goldPerGram > 0 ? goldPerGram : sharedState.goldPerGram,
        silverPerGram: Number.isFinite(silverPerGram) && silverPerGram > 0 ? silverPerGram : sharedState.silverPerGram,
        fxRates: data?.fxRates && typeof data.fxRates === 'object' ? data.fxRates : sharedState.fxRates,
        cryptoPrices: {
          ...sharedState.cryptoPrices,
          ...(data?.cryptoPrices && typeof data.cryptoPrices === 'object' ? data.cryptoPrices : {}),
        },
        source: typeof data?.source === 'string' ? data.source : sharedState.source,
        updatedAt: typeof data?.updatedAt === 'string' ? data.updatedAt : sharedState.updatedAt,
        stale: Boolean(data?.stale),
        isLoading: false,
      };
      lastFetchedKey = key;
      lastFetchedAt = Date.now();
    })
    .catch(() => {
      sharedState = { ...sharedState, isLoading: false, stale: true };
    })
    .finally(() => {
      inflightPromise = null;
      emitState();
    });

  return inflightPromise;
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
    window.addEventListener(SPOT_EVENT, sync);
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
