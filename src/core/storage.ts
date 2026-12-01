import { DEFAULT_SETTINGS } from '../config/defaults';
import type {
  ExtensionSettings,
  PlatformAuthStatus,
  PlatformId,
  PlatformWorkerState,
  QueueTask,
  SourceHealthStatus,
  StorageSchema,
} from './types';

const DEDUP_WINDOW_MS = 60_000;
const MAX_QUEUE_HISTORY = 300;

const INITIAL_HEALTH: SourceHealthStatus = {
  widget: { state: 'offline' },
  api: { state: 'idle' },
};

function mergeSettings(stored?: Partial<ExtensionSettings>): ExtensionSettings {
  if (!stored) return structuredClone(DEFAULT_SETTINGS);
  return {
    donatex: { ...DEFAULT_SETTINGS.donatex, ...stored.donatex },
    filters: {
      ...DEFAULT_SETTINGS.filters,
      ...stored.filters,
      perPlatformMinAmount: {
        ...DEFAULT_SETTINGS.filters.perPlatformMinAmount,
        ...stored.filters?.perPlatformMinAmount,
      },
    },
    platforms: {
      ...DEFAULT_SETTINGS.platforms,
      ...stored.platforms,
    },
    templates: {
      ...DEFAULT_SETTINGS.templates,
      ...stored.templates,
    },
  };
}

export const storage = {
  async getSettings(): Promise<ExtensionSettings> {
    const res = await chrome.storage.local.get('settings');
    return mergeSettings(res.settings as Partial<ExtensionSettings> | undefined);
  },

  async saveSettings(settings: ExtensionSettings): Promise<void> {
    await chrome.storage.local.set({ settings });
  },

  async getQueue(): Promise<QueueTask[]> {
    const res = await chrome.storage.local.get('queue');
    return Array.isArray(res.queue) ? (res.queue as QueueTask[]) : [];
  },

  async saveQueue(queue: QueueTask[]): Promise<void> {
    const trimmed = queue.slice(-MAX_QUEUE_HISTORY);
    await chrome.storage.local.set({ queue: trimmed });
  },

  async getCompletedUsers(): Promise<Record<string, number>> {
    const res = await chrome.storage.local.get('completedUsers');
    return (res.completedUsers as Record<string, number>) ?? {};
  },

  async isUserCompleted(platform: PlatformId, resolvedId: string): Promise<boolean> {
    const map = await this.getCompletedUsers();
    return Boolean(map[`${platform}:${resolvedId}`]);
  },

  async markUserCompleted(platform: PlatformId, resolvedId: string): Promise<void> {
    const map = await this.getCompletedUsers();
    map[`${platform}:${resolvedId}`] = Date.now();
    await chrome.storage.local.set({ completedUsers: map });
  },

  async getWorkerStates(): Promise<Record<string, PlatformWorkerState>> {
    const res = await chrome.storage.local.get('workerStates');
    return (res.workerStates as Record<string, PlatformWorkerState>) ?? {};
  },

  async updateWorkerState(
    platform: PlatformId,
    patch: Partial<PlatformWorkerState>,
  ): Promise<Record<string, PlatformWorkerState>> {
    const states = await this.getWorkerStates();
    states[platform] = { ...states[platform], ...patch };
    await chrome.storage.local.set({ workerStates: states });
    return states;
  },

  async clearWorkerPause(platform: PlatformId): Promise<void> {
    const states = await this.getWorkerStates();
    const current = states[platform] ?? {};
    delete current.pausedUntil;
    delete current.pauseReason;
    delete current.pauseDetail;
    delete current.actionUrl;
    states[platform] = current;
    await chrome.storage.local.set({ workerStates: states });
  },

  async getSourceHealth(): Promise<SourceHealthStatus> {
    const res = await chrome.storage.local.get('sourceHealth');
    return (res.sourceHealth as SourceHealthStatus) ?? structuredClone(INITIAL_HEALTH);
  },

  async updateSourceHealth(patch: Partial<SourceHealthStatus>): Promise<void> {
    const current = await this.getSourceHealth();
    await chrome.storage.local.set({
      sourceHealth: {
        widget: { ...current.widget, ...patch.widget },
        api: { ...current.api, ...patch.api },
      },
    });
  },

  async getAuthStatuses(): Promise<Record<string, PlatformAuthStatus>> {
    const res = await chrome.storage.local.get('authStatuses');
    return (res.authStatuses as Record<string, PlatformAuthStatus>) ?? {};
  },

  async saveAuthStatuses(statuses: Record<string, PlatformAuthStatus>): Promise<void> {
    await chrome.storage.local.set({ authStatuses: statuses });
  },

  async getVkAccessToken(): Promise<StorageSchema['vkAccessToken'] | undefined> {
    const res = await chrome.storage.local.get('vkAccessToken');
    return res.vkAccessToken as StorageSchema['vkAccessToken'] | undefined;
  },

  async saveVkAccessToken(token: string): Promise<void> {
    await chrome.storage.local.set({
      vkAccessToken: { token, capturedAt: Date.now() },
    });
  },

  async getDonateXCursor(): Promise<StorageSchema['donatexCursor']> {
    const res = await chrome.storage.local.get('donatexCursor');
    return (res.donatexCursor as StorageSchema['donatexCursor']) ?? {};
  },

  async saveDonateXCursor(cursor: NonNullable<StorageSchema['donatexCursor']>): Promise<void> {
    await chrome.storage.local.set({ donatexCursor: cursor });
  },

  /**
   * Returns true if this donation (by exact ID or 60s content fingerprint) was already seen.
   */
  async checkAndMarkDonationSeen(donationId: string, fingerprint: string): Promise<boolean> {
    const now = Date.now();
    const res = await chrome.storage.local.get('recentDonationFingerprints');
    const raw = (res.recentDonationFingerprints as Record<string, number>) ?? {};

    // Prune expired fingerprints
    const cleaned: Record<string, number> = {};
    for (const [key, ts] of Object.entries(raw)) {
      if (now - ts < DEDUP_WINDOW_MS || key.startsWith('id:')) {
        cleaned[key] = ts;
      }
    }
    // Keep at most 500 ID keys
    const idKeys = Object.keys(cleaned).filter((k) => k.startsWith('id:'));
    if (idKeys.length > 500) {
      idKeys
        .sort((a, b) => cleaned[a] - cleaned[b])
        .slice(0, idKeys.length - 500)
        .forEach((k) => delete cleaned[k]);
    }

    const idKey = `id:${donationId}`;
    const fpKey = `fp:${fingerprint}`;

    if (cleaned[idKey] !== undefined) {
      return true;
    }
    if (cleaned[fpKey] !== undefined && now - cleaned[fpKey] < DEDUP_WINDOW_MS) {
      return true;
    }

    cleaned[idKey] = now;
    cleaned[fpKey] = now;
    await chrome.storage.local.set({ recentDonationFingerprints: cleaned });
    return false;
  },
};
