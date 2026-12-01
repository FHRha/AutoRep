import type { NormalizedDonation, PlatformId, SocketConnectionState } from './types';

export type RuntimeMessage =
  | { type: 'DONATION_RECEIVED'; payload: NormalizedDonation }
  | {
      type: 'WIDGET_STATUS_CHANGED';
      payload: { state: SocketConnectionState; error?: string };
    }
  | {
      type: 'OFFSCREEN_CONFIGURE_WIDGET';
      payload: { enabled: boolean; widgetUrl: string; apiToken?: string };
    }
  | { type: 'TEST_WIDGET_CONNECTION'; payload: { widgetUrl: string; apiToken?: string } }
  | { type: 'TEST_API_CONNECTION'; payload: { apiToken: string } }
  | { type: 'SIMULATE_DONATION'; payload: { username: string; amount: number; message: string } }
  | { type: 'REFRESH_AUTH_STATUSES' }
  | { type: 'RETRY_TASK'; payload: { taskId: string } }
  | { type: 'DELETE_TASK'; payload: { taskId: string } }
  | { type: 'CLEAR_QUEUE'; payload?: { status?: string } }
  | { type: 'RESET_PLATFORM_PAUSE'; payload: { platform: PlatformId } }
  | { type: 'SETTINGS_UPDATED' };

export async function sendRuntimeMessage<T = unknown>(message: RuntimeMessage): Promise<T> {
  return chrome.runtime.sendMessage(message) as Promise<T>;
}
