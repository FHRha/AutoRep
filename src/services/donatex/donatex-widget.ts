import * as signalR from '@microsoft/signalr';
import { ENDPOINTS } from '../../config/endpoints';
import type { NormalizedDonation, SocketConnectionState } from '../../core/types';
import { normalizeDonateXPayload } from './normalizer';

export function extractWidgetToken(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';

  for (const pattern of ENDPOINTS.donatex.widgetUrlPatterns) {
    const match = trimmed.match(pattern);
    if (match?.[1]) return match[1];
  }

  if (!trimmed.includes('/') && !trimmed.includes(' ')) {
    return trimmed;
  }

  return '';
}

export interface WidgetClientCallbacks {
  onDonation: (donation: NormalizedDonation) => void;
  onStateChange: (state: SocketConnectionState, error?: string) => void;
}

export class DonateXWidgetClient {
  private connection: signalR.HubConnection | null = null;
  private activeToken = '';
  private failedAuthToken = '';
  private stopped = false;

  constructor(private readonly callbacks: WidgetClientCallbacks) {}

  async start(widgetUrlOrToken: string, apiToken?: string, forceRetry = false): Promise<void> {
    // DonateX public-donations-hub requires an External API Token (Bearer)
    const token = (apiToken?.trim() || '') || extractWidgetToken(widgetUrlOrToken);
    if (!token) {
      await this.stop();
      this.callbacks.onStateChange('error', 'Укажите API-токен DonateX');
      return;
    }

    if (!forceRetry && this.failedAuthToken === token) {
      return;
    }

    if (
      this.connection &&
      this.activeToken === token &&
      this.connection.state === signalR.HubConnectionState.Connected
    ) {
      return;
    }

    await this.stop();
    this.stopped = false;
    this.activeToken = token;
    this.failedAuthToken = '';
    this.callbacks.onStateChange('connecting');

    const conn = new signalR.HubConnectionBuilder()
      .withUrl(ENDPOINTS.donatex.signalrHubUrl, {
        accessTokenFactory: () => token,
        withCredentials: false,
      })
      .withAutomaticReconnect({
        nextRetryDelayInMilliseconds: (retryContext) => {
          const base = Math.min(60_000, 1000 * Math.pow(2, retryContext.previousRetryCount));
          const jitter = Math.floor(Math.random() * 1000);
          return base + jitter;
        },
      })
      .configureLogging(signalR.LogLevel.None)
      .build();

    conn.keepAliveIntervalInMilliseconds = 15_000;
    conn.serverTimeoutInMilliseconds = 45_000;

    for (const eventName of ENDPOINTS.donatex.signalrEvents) {
      conn.on(eventName, (payload: unknown) => {
        const normalized = normalizeDonateXPayload(payload, 'obs_widget');
        if (normalized) {
          this.callbacks.onDonation(normalized);
        }
      });
    }

    conn.onreconnecting((err) => {
      if (!this.stopped) {
        this.callbacks.onStateChange('reconnecting', err?.message);
      }
    });

    conn.onreconnected(() => {
      if (!this.stopped) {
        this.callbacks.onStateChange('online');
      }
    });

    conn.onclose((err) => {
      if (!this.stopped) {
        this.callbacks.onStateChange('offline', err?.message);
      }
    });

    this.connection = conn;

    try {
      await conn.start();
      if (!this.stopped) {
        this.callbacks.onStateChange('online');
      }
    } catch (err) {
      if (!this.stopped) {
        const msg = err instanceof Error ? err.message : 'Ошибка подключения';
        const is401 = msg.includes('401') || msg.includes('403');
        if (is401) {
          this.failedAuthToken = token;
        }
        this.callbacks.onStateChange(
          'error',
          is401 ? '401: Нужен External Token (Настройки → API)' : msg,
        );
      }
    }
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.activeToken = '';
    if (this.connection) {
      const conn = this.connection;
      this.connection = null;
      try {
        await conn.stop();
      } catch {
        // Ignore stop errors
      }
    }
    this.callbacks.onStateChange('offline');
  }
}
