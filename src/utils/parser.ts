import { PlatformRegistry } from '../core/registry';
import type { ExtensionSettings, ExtractedTarget, NormalizedDonation } from '../core/types';

export interface ParsedDonationResult {
  accepted: boolean;
  skipReason?: string;
  targets: ExtractedTarget[];
}

/**
 * Filters an incoming donation against trigger/amount rules and extracts
 * ONLY the first valid target URL to prevent multi-link spam abuse.
 */
export function parseDonationForTargets(
  donation: NormalizedDonation,
  settings: ExtensionSettings,
): ParsedDonationResult {
  const text = donation.message ?? '';
  const lowerText = text.toLowerCase();

  // 1. Collect candidate targets with their position in the message
  const candidates: Array<{ target: ExtractedTarget; index: number }> = [];
  for (const adapter of PlatformRegistry.getAll()) {
    const platformCfg = settings.platforms[adapter.id];
    if (platformCfg && !platformCfg.enabled) continue;

    const matched = adapter.matchUrls(text);
    for (const target of matched) {
      const platformMin =
        settings.filters.perPlatformMinAmount[adapter.id] ?? settings.filters.minAmount;
      if (donation.amount >= platformMin) {
        const idx = text.indexOf(target.rawUrl);
        candidates.push({ target, index: idx === -1 ? Number.MAX_SAFE_INTEGER : idx });
      }
    }
  }

  if (candidates.length === 0) {
    return {
      accepted: false,
      skipReason: 'Нет подходящих ссылок или сумма меньше порога',
      targets: [],
    };
  }

  // 2. Check keyword triggers unless "accept any donation with link" is enabled
  if (!settings.filters.acceptAnyDonationWithLink) {
    const triggers = settings.filters.triggers
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    if (triggers.length > 0) {
      const hasTrigger = triggers.some((kw) => lowerText.includes(kw));
      if (!hasTrigger) {
        return {
          accepted: false,
          skipReason: 'Отсутствует ключевое слово-триггер',
          targets: [],
        };
      }
    }
  }

  // 3. Anti-spam: only process the very first link in the message
  candidates.sort((a, b) => a.index - b.index);
  return { accepted: true, targets: [candidates[0].target] };
}
