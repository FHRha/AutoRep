export type DonationSourceId = 'obs_widget' | 'api' | 'manual';

export type DonateXMode = 'widget' | 'api' | 'hybrid';

export type PlatformId = 'steam' | 'vk' | (string & {});

export type TaskStatus = 'pending' | 'processing' | 'completed' | 'rejected' | 'failed';

export type VkPostMode = 'wall' | 'pinned_or_latest_comment';

export interface NormalizedDonation {
  id: string;
  username: string;
  amount: number;
  currency: string;
  message: string;
  timestamp: number;
  source: DonationSourceId;
}

export interface ExtractedTarget {
  platform: PlatformId;
  rawUrl: string;
  normalizedUrl: string;
}

export interface ValidationResult {
  valid: boolean;
  /** Canonical platform user identifier (e.g., steamID64 or numeric VK owner_id) */
  resolvedId?: string;
  displayName?: string;
  /** Extra target metadata needed during send (e.g. post_id for VK comments) */
  meta?: Record<string, string | number>;
  reason?: string;
}

export interface SendResult {
  success: boolean;
  errorType?: 'rate_limit' | 'captcha' | 'auth' | 'access_denied' | 'network' | 'unknown';
  errorMessage?: string;
  /** Optional URL where the user can manually resolve a CAPTCHA or verify session */
  actionUrl?: string;
}

export interface PlatformAuthStatus {
  authenticated: boolean;
  username?: string;
  userId?: string;
  detail?: string;
  checkedAt: number;
}

export interface TargetPlatformAdapter {
  readonly id: PlatformId;
  readonly displayName: string;
  /** Extract all matching target URLs from a donation message */
  matchUrls(text: string): ExtractedTarget[];
  /** Check whether the browser has an active authenticated session */
  checkAuth(): Promise<PlatformAuthStatus>;
  /** Validate that the target profile/wall/comments are open and resolve canonical ID */
  validateTarget(target: ExtractedTarget, settings: ExtensionSettings): Promise<ValidationResult>;
  /** Send the rendered comment to the validated target */
  sendComment(
    target: ExtractedTarget,
    validation: ValidationResult,
    commentText: string,
    settings: ExtensionSettings,
  ): Promise<SendResult>;
}

export type SocketConnectionState = 'offline' | 'connecting' | 'online' | 'reconnecting' | 'error';

export interface SourceHealthStatus {
  widget: {
    state: SocketConnectionState;
    lastEventAt?: number;
    error?: string;
  };
  api: {
    state: 'idle' | 'ok' | 'error';
    lastPollAt?: number;
    error?: string;
  };
}

export interface PlatformWorkerState {
  pausedUntil?: number;
  pauseReason?: 'rate_limit' | 'captcha' | 'auth' | 'manual';
  pauseDetail?: string;
  actionUrl?: string;
  nextRunAt?: number;
  processingTaskId?: string;
}

export interface QueueTask {
  id: string;
  donationId: string;
  source: DonationSourceId;
  platform: PlatformId;
  username: string;
  amount: number;
  currency: string;
  donationMessage: string;
  rawUrl: string;
  normalizedUrl: string;
  resolvedId?: string;
  meta?: Record<string, string | number>;
  status: TaskStatus;
  reason?: string;
  actionUrl?: string;
  attempts: number;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
}

export interface PlatformSettings {
  enabled: boolean;
  minDelaySec: number;
  maxDelaySec: number;
  cooldownHours: number;
  vkPostMode?: VkPostMode;
}

export interface ExtensionSettings {
  donatex: {
    mode: DonateXMode;
    widgetUrl: string;
    apiToken: string;
    pollIntervalSec: number;
  };
  filters: {
    minAmount: number;
    perPlatformMinAmount: Partial<Record<PlatformId, number>>;
    triggers: string[];
    acceptAnyDonationWithLink: boolean;
    preventDuplicateUsers: boolean;
    maskStopWords: boolean;
    customStopWords: string[];
  };
  platforms: Record<string, PlatformSettings>;
  templates: {
    items: string[];
    invisibleUniqueness: boolean;
  };
}

export interface StorageSchema {
  settings: ExtensionSettings;
  queue: QueueTask[];
  completedUsers: Record<string, number>; // key: `${platform}:${resolvedId}` -> timestamp
  workerStates: Record<string, PlatformWorkerState>;
  sourceHealth: SourceHealthStatus;
  authStatuses: Record<string, PlatformAuthStatus>;
  vkAccessToken?: {
    token: string;
    capturedAt: number;
  };
  donatexCursor?: {
    lastProcessedId?: string;
    lastProcessedTimestamp?: number;
  };
  recentDonationFingerprints: Record<string, number>; // key -> timestamp for 60s dedup
}
