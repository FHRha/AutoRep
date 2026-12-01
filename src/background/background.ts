import { ENDPOINTS } from '../config/endpoints';
import type { RuntimeMessage } from '../core/messaging';
import {
  enqueueDonation,
  getQueueAlarmName,
  processPlatformQueue,
  triggerPlatformWorkerIfReady,
} from '../core/queue';
import { PlatformRegistry } from '../core/registry';
import { storage } from '../core/storage';
import type { NormalizedDonation, PlatformAuthStatus } from '../core/types';
import { registerBuiltInPlatforms } from '../services';
import { pollDonateXApi, testDonateXApi } from '../services/donatex/donatex-api';

const ALARM_API_POLL = 'autorep_donatex_api_poll';
const ALARM_KEEPALIVE = 'autorep_offscreen_keepalive';
const OFFSCREEN_PATH = 'offscreen.html';

registerBuiltInPlatforms();

async function ensureOffscreenDocument(): Promise<void> {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
  });
  if (contexts.length > 0) return;

  await chrome.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: [chrome.offscreen.Reason.DOM_SCRAPING],
    justification: 'Maintain persistent SignalR WebSocket connection to DonateX alerts.',
  });
}

async function syncDonateXSources(): Promise<void> {
  const settings = await storage.getSettings();
  const { mode, widgetUrl, apiToken, pollIntervalSec } = settings.donatex;

  const useWidget = mode === 'widget' || mode === 'hybrid';
  const useApi = mode === 'api' || mode === 'hybrid';

  if (useWidget && (widgetUrl.trim() || apiToken.trim())) {
    await ensureOffscreenDocument();
    await chrome.runtime.sendMessage({
      type: 'OFFSCREEN_CONFIGURE_WIDGET',
      payload: { enabled: true, widgetUrl, apiToken },
    } satisfies RuntimeMessage);
  } else {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    });
    if (contexts.length > 0) {
      await chrome.runtime.sendMessage({
        type: 'OFFSCREEN_CONFIGURE_WIDGET',
        payload: { enabled: false, widgetUrl: '' },
      } satisfies RuntimeMessage);
    }
    await storage.updateSourceHealth({ widget: { state: 'offline' } });
  }

  if (useApi && apiToken.trim()) {
    const periodMinutes = Math.max(0.5, (pollIntervalSec || 45) / 60);
    await chrome.alarms.create(ALARM_API_POLL, { periodInMinutes: periodMinutes });
  } else {
    await chrome.alarms.clear(ALARM_API_POLL);
    await storage.updateSourceHealth({ api: { state: 'idle' } });
  }
}

async function runApiPoll(): Promise<void> {
  const settings = await storage.getSettings();
  const { mode, apiToken } = settings.donatex;
  if (mode !== 'api' && mode !== 'hybrid') return;
  if (!apiToken.trim()) return;

  const result = await pollDonateXApi(apiToken);
  if (!result.ok) {
    await storage.updateSourceHealth({
      api: { state: 'error', lastPollAt: Date.now(), error: result.error },
    });
    return;
  }

  await storage.updateSourceHealth({
    api: { state: 'ok', lastPollAt: Date.now(), error: undefined },
  });

  for (const donation of result.donations) {
    await enqueueDonation(donation);
  }
}

async function refreshAllAuthStatuses(): Promise<Record<string, PlatformAuthStatus>> {
  const statuses: Record<string, PlatformAuthStatus> = {};
  for (const adapter of PlatformRegistry.getAll()) {
    statuses[adapter.id] = await adapter.checkAuth();
  }
  await storage.saveAuthStatuses(statuses);
  return statuses;
}

// Capture active VK web session access_token from outgoing VK API requests
chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    try {
      const url = new URL(details.url);
      const tokenFromQuery = url.searchParams.get('access_token');
      if (tokenFromQuery && tokenFromQuery.length > 20) {
        void storage.saveVkAccessToken(tokenFromQuery);
        return;
      }

      const formData = details.requestBody?.formData;
      const tokenFromBody = formData?.access_token?.[0];
      if (tokenFromBody && tokenFromBody.length > 20) {
        void storage.saveVkAccessToken(tokenFromBody);
      }
    } catch {
      // Ignore malformed URLs
    }
  },
  { urls: [...ENDPOINTS.vk.tokenCaptureUrlPatterns] },
  ['requestBody'],
);

async function bootstrap(): Promise<void> {
  registerBuiltInPlatforms();
  await chrome.alarms.create(ALARM_KEEPALIVE, { periodInMinutes: 1 });
  await syncDonateXSources();
  await refreshAllAuthStatuses();

  // Resume any pending queues after browser restart
  const settings = await storage.getSettings();
  for (const adapter of PlatformRegistry.getAll()) {
    await triggerPlatformWorkerIfReady(adapter.id, settings);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void bootstrap();
});

chrome.runtime.onStartup.addListener(() => {
  void bootstrap();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_API_POLL) {
    void runApiPoll();
    return;
  }

  if (alarm.name === ALARM_KEEPALIVE) {
    void syncDonateXSources();
    return;
  }

  for (const adapter of PlatformRegistry.getAll()) {
    if (alarm.name === getQueueAlarmName(adapter.id)) {
      void processPlatformQueue(adapter.id);
      return;
    }
  }
});

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  switch (message.type) {
    case 'DONATION_RECEIVED': {
      void storage
        .updateSourceHealth({
          widget: { state: 'online', lastEventAt: Date.now(), error: undefined },
        })
        .then(() => enqueueDonation(message.payload))
        .then(() => sendResponse({ ok: true }));
      return true;
    }

    case 'WIDGET_STATUS_CHANGED': {
      void storage
        .updateSourceHealth({
          widget: {
            state: message.payload.state,
            error: message.payload.error,
          },
        })
        .then(() => sendResponse({ ok: true }));
      return true;
    }

    case 'SETTINGS_UPDATED': {
      void syncDonateXSources()
        .then(() => runApiPoll())
        .then(() => sendResponse({ ok: true }));
      return true;
    }

    case 'TEST_WIDGET_CONNECTION': {
      void ensureOffscreenDocument()
        .then(() =>
          chrome.runtime.sendMessage({
            type: 'TEST_WIDGET_CONNECTION',
            payload: message.payload,
          } satisfies RuntimeMessage),
        )
        .then(() => sendResponse({ ok: true }));
      return true;
    }

    case 'TEST_API_CONNECTION': {
      void testDonateXApi(message.payload.apiToken).then((res) => sendResponse(res));
      return true;
    }

    case 'SIMULATE_DONATION': {
      const simulated: NormalizedDonation = {
        id: `sim_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        username: message.payload.username || 'TestDonor',
        amount: message.payload.amount || 100,
        currency: 'RUB',
        message: message.payload.message,
        timestamp: Date.now(),
        source: 'manual',
      };
      void enqueueDonation(simulated, true).then((tasks) =>
        sendResponse({ ok: true, tasksCount: tasks.length }),
      );
      return true;
    }

    case 'REFRESH_AUTH_STATUSES': {
      void refreshAllAuthStatuses().then((statuses) => sendResponse(statuses));
      return true;
    }

    case 'RETRY_TASK': {
      void (async () => {
        const queue = await storage.getQueue();
        const task = queue.find((t) => t.id === message.payload.taskId);
        if (task) {
          task.status = 'pending';
          task.reason = undefined;
          task.actionUrl = undefined;
          task.updatedAt = Date.now();
          await storage.saveQueue(queue);
          await triggerPlatformWorkerIfReady(task.platform);
        }
        sendResponse({ ok: true });
      })();
      return true;
    }

    case 'DELETE_TASK': {
      void (async () => {
        const queue = await storage.getQueue();
        await storage.saveQueue(queue.filter((t) => t.id !== message.payload.taskId));
        sendResponse({ ok: true });
      })();
      return true;
    }

    case 'CLEAR_QUEUE': {
      void (async () => {
        const statusFilter = message.payload?.status;
        if (!statusFilter) {
          await storage.saveQueue([]);
        } else {
          const queue = await storage.getQueue();
          await storage.saveQueue(queue.filter((t) => t.status !== statusFilter));
        }
        sendResponse({ ok: true });
      })();
      return true;
    }

    case 'RESET_PLATFORM_PAUSE': {
      void (async () => {
        await storage.clearWorkerPause(message.payload.platform);
        await triggerPlatformWorkerIfReady(message.payload.platform);
        sendResponse({ ok: true });
      })();
      return true;
    }

    default:
      return false;
  }
});
