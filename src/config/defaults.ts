import type { ExtensionSettings, PlatformId } from '../core/types';
import { STANDARD_STOP_WORDS } from '../utils/stopwords';

export const DEFAULT_TEMPLATES: string[] = [
  'Спасибо за донат, {username}! +rep',
  'От души за поддержку ({amount})! {date}',
  '+rep от стрима! Спасибо за донат, {username}',
];

export const DEFAULT_TRIGGERS: string[] = ['роспись'];

export const DEFAULT_PLATFORM_LIMITS: Record<
  PlatformId,
  { minDelaySec: number; maxDelaySec: number; cooldownHours: number }
> = {
  steam: {
    minDelaySec: 45,
    maxDelaySec: 120,
    cooldownHours: 24,
  },
  vk: {
    minDelaySec: 30,
    maxDelaySec: 90,
    cooldownHours: 12,
  },
};

export const DEFAULT_SETTINGS: ExtensionSettings = {
  donatex: {
    mode: 'hybrid',
    widgetUrl: '',
    apiToken: '',
    pollIntervalSec: 45,
  },
  filters: {
    minAmount: 50,
    perPlatformMinAmount: {},
    triggers: DEFAULT_TRIGGERS,
    acceptAnyDonationWithLink: false,
    preventDuplicateUsers: true,
    maskStopWords: true,
    customStopWords: STANDARD_STOP_WORDS,
  },
  platforms: {
    steam: {
      enabled: true,
      minDelaySec: DEFAULT_PLATFORM_LIMITS.steam.minDelaySec,
      maxDelaySec: DEFAULT_PLATFORM_LIMITS.steam.maxDelaySec,
      cooldownHours: DEFAULT_PLATFORM_LIMITS.steam.cooldownHours,
    },
    vk: {
      enabled: true,
      minDelaySec: DEFAULT_PLATFORM_LIMITS.vk.minDelaySec,
      maxDelaySec: DEFAULT_PLATFORM_LIMITS.vk.maxDelaySec,
      cooldownHours: DEFAULT_PLATFORM_LIMITS.vk.cooldownHours,
      vkPostMode: 'wall',
    },
  },
  templates: {
    items: DEFAULT_TEMPLATES,
    invisibleUniqueness: true,
  },
};
