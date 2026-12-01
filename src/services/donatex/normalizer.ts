import type { DonationSourceId, NormalizedDonation } from '../../core/types';
import { fnv1aHash } from '../../utils/hash';

type RawDonateXPayload = Record<string, unknown>;

function readString(obj: RawDonateXPayload, keys: string[], fallback = ''): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) return val.trim();
    if (typeof val === 'number') return String(val);
  }
  return fallback;
}

function readNumber(obj: RawDonateXPayload, keys: string[], fallback = 0): number {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string') {
      const parsed = Number.parseFloat(val.replace(',', '.'));
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return fallback;
}

function readTimestamp(obj: RawDonateXPayload): number {
  const raw = obj.createdAt ?? obj.timestamp ?? obj.date ?? obj.paidAt;
  if (typeof raw === 'number') {
    return raw < 1e12 ? raw * 1000 : raw;
  }
  if (typeof raw === 'string') {
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return ms;
  }
  return Date.now();
}

export function normalizeDonateXPayload(
  raw: unknown,
  source: DonationSourceId,
): NormalizedDonation | null {
  if (!raw || typeof raw !== 'object') return null;

  const container = raw as RawDonateXPayload;
  const payload =
    container.donation && typeof container.donation === 'object'
      ? (container.donation as RawDonateXPayload)
      : container.data && typeof container.data === 'object' && !Array.isArray(container.data)
        ? (container.data as RawDonateXPayload)
        : container;

  const username = readString(
    payload,
    ['username', 'donorName', 'senderName', 'nickname', 'name', 'author'],
    'Аноним',
  );
  const amount = readNumber(payload, ['amount', 'sum', 'value', 'amountInRub'], 0);
  const currency = readString(payload, ['currency', 'currencyCode'], 'RUB').toUpperCase();
  const message = readString(payload, ['message', 'text', 'comment', 'description'], '');
  const timestamp = readTimestamp(payload);

  const rawId = readString(payload, ['id', 'donationId', 'transactionId', 'guid']);
  const id =
    rawId ||
    `dx_${fnv1aHash(`${username}|${timestamp}|${amount}|${message}`)}`;

  return {
    id,
    username,
    amount,
    currency,
    message,
    timestamp,
    source,
  };
}

export function extractDonationsArray(responseJson: unknown): unknown[] {
  if (Array.isArray(responseJson)) return responseJson;
  if (!responseJson || typeof responseJson !== 'object') return [];
  const obj = responseJson as Record<string, unknown>;
  for (const key of ['items', 'data', 'donations', 'results']) {
    if (Array.isArray(obj[key])) return obj[key] as unknown[];
  }
  return [];
}
