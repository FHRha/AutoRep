import type { RuntimeMessage } from '../core/messaging';
import { DonateXWidgetClient } from '../services/donatex/donatex-widget';

const client = new DonateXWidgetClient({
  onDonation: (donation) => {
    void chrome.runtime.sendMessage({
      type: 'DONATION_RECEIVED',
      payload: donation,
    } satisfies RuntimeMessage);
  },
  onStateChange: (state, error) => {
    void chrome.runtime.sendMessage({
      type: 'WIDGET_STATUS_CHANGED',
      payload: { state, error },
    } satisfies RuntimeMessage);
  },
});

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  if (message.type === 'OFFSCREEN_CONFIGURE_WIDGET') {
    const { enabled, widgetUrl, apiToken } = message.payload;
    if (enabled && (widgetUrl.trim() || apiToken?.trim())) {
      void client.start(widgetUrl, apiToken).then(() => sendResponse({ ok: true }));
    } else {
      void client.stop().then(() => sendResponse({ ok: true }));
    }
    return true;
  }

  if (message.type === 'TEST_WIDGET_CONNECTION') {
    const { widgetUrl, apiToken } = message.payload;
    void client.start(widgetUrl, apiToken, true).then(() => sendResponse({ ok: true }));
    return true;
  }

  return false;
});
