import { ENDPOINTS } from '../../config/endpoints';
import { storage } from '../../core/storage';
import type { NormalizedDonation } from '../../core/types';
import { extractDonationsArray, normalizeDonateXPayload } from './normalizer';

export interface DonateXApiPollResult {
  ok: boolean;
  donations: NormalizedDonation[];
  error?: string;
}

const INITIAL_LOOKBACK_MS = 5 * 60_000; // Catch donations from the last 5 minutes on first run

export async function pollDonateXApi(apiToken: string): Promise<DonateXApiPollResult> {
  const token = apiToken.trim();
  if (!token) {
    return { ok: false, donations: [], error: 'API токен не указан' };
  }

  const url = `${ENDPOINTS.donatex.apiBaseUrl}${ENDPOINTS.donatex.donationsPath}`;
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: ENDPOINTS.donatex.getApiHeaders(token),
    });

    if (!response.ok) {
      const msg =
        response.status === 401 || response.status === 403
          ? 'Неверный или истекший API токен'
          : `HTTP ${response.status}`;
      return { ok: false, donations: [], error: msg };
    }

    const json = await response.json();
    const rawItems = extractDonationsArray(json);
    const normalized = rawItems
      .map((item) => normalizeDonateXPayload(item, 'api'))
      .filter((d): d is NormalizedDonation => d !== null)
      .sort((a, b) => a.timestamp - b.timestamp);

    const cursor = await storage.getDonateXCursor();
    const lastTs = cursor?.lastProcessedTimestamp ?? Date.now() - INITIAL_LOOKBACK_MS;
    const lastId = cursor?.lastProcessedId;

    const fresh = normalized.filter((d) => {
      if (d.id === lastId) return false;
      return d.timestamp > lastTs;
    });

    if (fresh.length > 0) {
      const latest = fresh[fresh.length - 1];
      await storage.saveDonateXCursor({
        lastProcessedId: latest.id,
        lastProcessedTimestamp: latest.timestamp,
      });
    } else if (!cursor?.lastProcessedTimestamp) {
      await storage.saveDonateXCursor({
        lastProcessedId: normalized[normalized.length - 1]?.id,
        lastProcessedTimestamp: Date.now(),
      });
    }

    return { ok: true, donations: fresh };
  } catch (err) {
    return {
      ok: false,
      donations: [],
      error: err instanceof Error ? err.message : 'Ошибка сети DonateX API',
    };
  }
}

export async function testDonateXApi(apiToken: string): Promise<{ ok: boolean; error?: string }> {
  const token = apiToken.trim();
  if (!token) return { ok: false, error: 'Введите API токен' };

  const url = `${ENDPOINTS.donatex.apiBaseUrl}${ENDPOINTS.donatex.donationsPath}`;
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: ENDPOINTS.donatex.getApiHeaders(token),
    });
    if (!res.ok) {
      return {
        ok: false,
        error: res.status === 401 || res.status === 403 ? 'Ошибка авторизации (401/403)' : `HTTP ${res.status}`,
      };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Сетевая ошибка' };
  }
}
