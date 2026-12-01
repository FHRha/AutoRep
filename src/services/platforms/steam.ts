import { ENDPOINTS } from '../../config/endpoints';
import type {
  ExtensionSettings,
  ExtractedTarget,
  PlatformAuthStatus,
  SendResult,
  TargetPlatformAdapter,
  ValidationResult,
} from '../../core/types';

const STEAM_URL_REGEX =
  /(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\/(id|profiles)\/([a-zA-Z0-9_-]+)\/?/gi;

function extractXmlTag(xml: string, tag: string): string | undefined {
  const match = xml.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, 'i'));
  return match?.[1]?.trim();
}

async function getSteamCookies(): Promise<{ sessionId?: string; loginSecure?: string }> {
  const [sessionCookie, loginCookie] = await Promise.all([
    chrome.cookies.get({ url: ENDPOINTS.steam.baseUrl, name: ENDPOINTS.steam.cookies.sessionId }),
    chrome.cookies.get({ url: ENDPOINTS.steam.baseUrl, name: ENDPOINTS.steam.cookies.loginSecure }),
  ]);

  return {
    sessionId: sessionCookie?.value,
    loginSecure: loginCookie?.value,
  };
}

export const SteamPlatformAdapter: TargetPlatformAdapter = {
  id: 'steam',
  displayName: 'Steam',

  matchUrls(text: string): ExtractedTarget[] {
    const results: ExtractedTarget[] = [];
    const seen = new Set<string>();
    const regex = new RegExp(STEAM_URL_REGEX.source, 'gi');

    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const kind = match[1].toLowerCase();
      const slug = match[2];
      const normalizedUrl = `${ENDPOINTS.steam.baseUrl}/${kind}/${slug}`;
      if (!seen.has(normalizedUrl.toLowerCase())) {
        seen.add(normalizedUrl.toLowerCase());
        results.push({
          platform: 'steam',
          rawUrl: match[0],
          normalizedUrl,
        });
      }
    }

    return results;
  },

  async checkAuth(): Promise<PlatformAuthStatus> {
    const checkedAt = Date.now();
    try {
      const { sessionId, loginSecure } = await getSteamCookies();
      if (!sessionId || !loginSecure) {
        return {
          authenticated: false,
          detail: 'Не найдены cookies Steam (войдите в steamcommunity.com)',
          checkedAt,
        };
      }

      const steamIdFromCookie = decodeURIComponent(loginSecure).split('||')[0];
      return {
        authenticated: true,
        userId: /^\d{17}$/.test(steamIdFromCookie) ? steamIdFromCookie : undefined,
        username: /^\d{17}$/.test(steamIdFromCookie) ? `ID ${steamIdFromCookie}` : 'Авторизован',
        checkedAt,
      };
    } catch (err) {
      return {
        authenticated: false,
        detail: err instanceof Error ? err.message : 'Ошибка проверки сессии Steam',
        checkedAt,
      };
    }
  },

  async validateTarget(
    target: ExtractedTarget,
    _settings: ExtensionSettings,
  ): Promise<ValidationResult> {
    try {
      const xmlRes = await fetch(ENDPOINTS.steam.profileXmlUrl(target.normalizedUrl), {
        credentials: 'include',
      });

      if (!xmlRes.ok) {
        return { valid: false, reason: `Steam: профиль недоступен (HTTP ${xmlRes.status})` };
      }

      const xmlText = await xmlRes.text();
      const errorMsg = extractXmlTag(xmlText, 'error');
      if (errorMsg) {
        return { valid: false, reason: `Steam: ${errorMsg}` };
      }

      const steamId64 = extractXmlTag(xmlText, 'steamID64');
      if (!steamId64 || !/^\d{17}$/.test(steamId64)) {
        return { valid: false, reason: 'Steam: не удалось определить steamID64' };
      }

      const privacyState = extractXmlTag(xmlText, 'privacyState')?.toLowerCase();
      if (privacyState && privacyState !== 'public') {
        return { valid: false, resolvedId: steamId64, reason: 'Steam: профиль скрыт настройками приватности' };
      }

      const htmlRes = await fetch(target.normalizedUrl, { credentials: 'include' });
      if (!htmlRes.ok) {
        return { valid: false, resolvedId: steamId64, reason: `Steam: ошибка загрузки страницы (${htmlRes.status})` };
      }

      const html = await htmlRes.text();
      if (!html.includes('commentthread_textarea')) {
        return { valid: false, resolvedId: steamId64, reason: 'Steam: закрыты комментарии в профиле' };
      }

      const personaName = extractXmlTag(xmlText, 'steamID');
      return {
        valid: true,
        resolvedId: steamId64,
        displayName: personaName,
      };
    } catch (err) {
      return {
        valid: false,
        reason: `Steam: ошибка проверки (${err instanceof Error ? err.message : 'сеть'})`,
      };
    }
  },

  async sendComment(
    target: ExtractedTarget,
    validation: ValidationResult,
    commentText: string,
  ): Promise<SendResult> {
    const steamId64 = validation.resolvedId;
    if (!steamId64) {
      return { success: false, errorType: 'unknown', errorMessage: 'Отсутствует steamID64' };
    }

    const { sessionId, loginSecure } = await getSteamCookies();
    if (!sessionId || !loginSecure) {
      return {
        success: false,
        errorType: 'auth',
        errorMessage: 'Сессия Steam истекла — войдите в steamcommunity.com',
        actionUrl: ENDPOINTS.steam.baseUrl,
      };
    }

    try {
      const body = new URLSearchParams({
        comment: commentText,
        count: '6',
        sessionid: sessionId,
      });

      const response = await fetch(ENDPOINTS.steam.commentPostUrl(steamId64), {
        method: 'POST',
        credentials: 'include',
        headers: ENDPOINTS.steam.commentHeaders,
        body: body.toString(),
      });

      if (response.status === 429) {
        return {
          success: false,
          errorType: 'rate_limit',
          errorMessage: 'Steam HTTP 429: превышен лимит комментариев',
        };
      }

      if (response.status === 401 || response.status === 403) {
        return {
          success: false,
          errorType: 'auth',
          errorMessage: `Steam HTTP ${response.status}: требуется авторизация`,
          actionUrl: ENDPOINTS.steam.baseUrl,
        };
      }

      const data = (await response.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
      } | null;

      if (data?.success) {
        return { success: true };
      }

      const errorText = (data?.error ?? `HTTP ${response.status}`).trim();
      const lower = errorText.toLowerCase();

      if (ENDPOINTS.steam.captchaPatterns.some((p) => lower.includes(p))) {
        return {
          success: false,
          errorType: 'captcha',
          errorMessage: `Steam запросил капчу: ${errorText}`,
          actionUrl: target.normalizedUrl,
        };
      }

      if (ENDPOINTS.steam.rateLimitPatterns.some((p) => lower.includes(p))) {
        return {
          success: false,
          errorType: 'rate_limit',
          errorMessage: `Steam лимит: ${errorText}`,
        };
      }

      return {
        success: false,
        errorType: 'unknown',
        errorMessage: `Steam: ${errorText}`,
      };
    } catch (err) {
      return {
        success: false,
        errorType: 'network',
        errorMessage: err instanceof Error ? err.message : 'Сетевая ошибка Steam',
      };
    }
  },
};
