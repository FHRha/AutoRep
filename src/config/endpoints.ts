/**
 * Centralized configuration of all external URLs, SignalR hubs, headers,
 * and platform-specific error codes.
 * Update this file if DonateX, Steam, or VK change their API routes or headers.
 */

export const ENDPOINTS = {
  donatex: {
    /** Base REST API URL */
    apiBaseUrl: 'https://donatex.gg/api',
    /** REST endpoint for fetching recent donations (supports pagination/filtering) */
    donationsPath: '/v1/donations',
    /** Official public SignalR hub for real-time donation events */
    signalrHubUrl: 'https://donatex.gg/api/public-donations-hub',
    /** SignalR server-to-client event names to subscribe to */
    signalrEvents: ['DonationCreated', 'ReceiveDonation', 'donation', 'alert'] as const,
    /** Possible widget URL patterns for extracting widget/channel token */
    widgetUrlPatterns: [
      /donatex\.gg\/widgets?\/(?:alerts?\/)?([a-zA-Z0-9_-]+)/i,
      /[?&](?:token|key|widgetId)=([a-zA-Z0-9._-]+)/i,
    ],
    /** Default headers for DonateX REST API */
    getApiHeaders: (token: string): Record<string, string> => ({
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    }),
  },

  steam: {
    baseUrl: 'https://steamcommunity.com',
    /** Profile XML endpoint for fast existence/privacy/steamID64 check */
    profileXmlUrl: (profileUrl: string): string => {
      const clean = profileUrl.replace(/\/+$/, '');
      return `${clean}/?xml=1`;
    },
    /** Comment submission endpoint */
    commentPostUrl: (steamId64: string): string =>
      `https://steamcommunity.com/comment/Profile/post/${steamId64}/-1/`,
    /** Cookie names required for authenticated Steam requests */
    cookies: {
      sessionId: 'sessionid',
      loginSecure: 'steamLoginSecure',
    },
    /** Headers for Steam comment POST (Origin/Referer are enforced via declarativeNetRequest) */
    commentHeaders: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json, text/javascript, */*; q=0.01',
    },
    /** Substrings in Steam error responses indicating daily/rate limits */
    rateLimitPatterns: [
      'too many',
      'rate limit',
      'limit exceeded',
      'posting too frequently',
      'daily limit',
      'слишком часто',
      'лимит',
    ],
    /** Substrings in Steam error responses indicating CAPTCHA requirement */
    captchaPatterns: ['captcha', 'verify', 'human', 'капча'],
  },

  vk: {
    apiBaseUrl: 'https://api.vk.com/method',
    apiVersion: '5.199',
    /** Endpoint pattern monitored by webRequest to capture active web session access_token */
    tokenCaptureUrlPatterns: ['https://api.vk.com/method/*', 'https://api.vk.ru/method/*'],
    /** Web domains used to check active VK cookies */
    webOrigins: ['https://vk.com', 'https://vk.ru'] as const,
    /** Method URL builder */
    methodUrl: (method: string): string => `https://api.vk.com/method/${method}`,
    /** VK API error codes */
    errorCodes: {
      FLOOD_CONTROL: 9,
      CAPTCHA_NEEDED: 14,
      ACCESS_DENIED: 15,
      AUTH_FAILED: 5,
      TOO_MANY_REQUESTS: 6,
      WALL_ACCESS_DENIED: 214,
      COMMENTS_DISABLED: 212,
    },
  },
} as const;
