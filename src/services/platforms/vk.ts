import { ENDPOINTS } from '../../config/endpoints';
import { storage } from '../../core/storage';
import type {
  ExtensionSettings,
  ExtractedTarget,
  PlatformAuthStatus,
  SendResult,
  TargetPlatformAdapter,
  ValidationResult,
} from '../../core/types';

const VK_URL_REGEX =
  /(?:https?:\/\/)?(?:www\.|m\.)?(?:vk\.com|vk\.ru)\/([a-zA-Z0-9_.-]+)\/?/gi;

const VK_WALL_POST_REGEX = /^wall(-?\d+)_(\d+)$/i;

function parseWallPostSlug(slug: string): { ownerId: number; postId: number } | null {
  const m = slug.match(VK_WALL_POST_REGEX);
  if (!m) return null;
  const ownerId = Number.parseInt(m[1], 10);
  const postId = Number.parseInt(m[2], 10);
  if (!Number.isFinite(ownerId) || !Number.isFinite(postId)) return null;
  return { ownerId, postId };
}

const VK_RESERVED_PATHS = new Set([
  'feed',
  'im',
  'friends',
  'groups',
  'settings',
  'music',
  'audios',
  'video',
  'clips',
  'bookmarks',
  'apps',
  'login',
  'away.php',
]);

interface VkApiResponse<T> {
  response?: T;
  error?: {
    error_code: number;
    error_msg: string;
  };
}

async function callVkApi<T>(
  method: string,
  params: Record<string, string | number>,
  token: string,
): Promise<VkApiResponse<T>> {
  const body = new URLSearchParams({
    ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    access_token: token,
    v: ENDPOINTS.vk.apiVersion,
  });

  const res = await fetch(ENDPOINTS.vk.methodUrl(method), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  return (await res.json()) as VkApiResponse<T>;
}

async function resolveOwnerId(screenName: string, token: string): Promise<number | null> {
  const idMatch = screenName.match(/^id(\d+)$/i);
  if (idMatch) {
    return Number.parseInt(idMatch[1], 10);
  }

  const res = await callVkApi<{ type: string; object_id: number } | []>(
    'utils.resolveScreenName',
    { screen_name: screenName },
    token,
  );

  if (res.response && !Array.isArray(res.response) && res.response.object_id) {
    return res.response.type === 'group' || res.response.type === 'page'
      ? -res.response.object_id
      : res.response.object_id;
  }

  return null;
}

export const VkPlatformAdapter: TargetPlatformAdapter = {
  id: 'vk',
  displayName: 'ВКонтакте',

  matchUrls(text: string): ExtractedTarget[] {
    const results: ExtractedTarget[] = [];
    const seen = new Set<string>();
    const regex = new RegExp(VK_URL_REGEX.source, 'gi');

    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const slug = match[1];
      if (!slug || VK_RESERVED_PATHS.has(slug.toLowerCase())) continue;

      const normalizedUrl = `https://vk.com/${slug}`;
      if (!seen.has(normalizedUrl.toLowerCase())) {
        seen.add(normalizedUrl.toLowerCase());
        results.push({
          platform: 'vk',
          rawUrl: match[0],
          normalizedUrl,
        });
      }
    }

    return results;
  },

  async checkAuth(): Promise<PlatformAuthStatus> {
    const checkedAt = Date.now();
    const tokenEntry = await storage.getVkAccessToken();
    if (!tokenEntry?.token) {
      return {
        authenticated: false,
        detail: 'Откройте или обновите вкладку vk.com для перехвата веб-токена',
        checkedAt,
      };
    }

    try {
      const res = await callVkApi<Array<{ id: number; first_name: string; last_name: string }>>(
        'users.get',
        {},
        tokenEntry.token,
      );

      if (res.error || !res.response?.[0]) {
        return {
          authenticated: false,
          detail: res.error?.error_msg ?? 'Токен ВК недействителен — обновите вкладку vk.com',
          checkedAt,
        };
      }

      const u = res.response[0];
      return {
        authenticated: true,
        userId: String(u.id),
        username: `${u.first_name} ${u.last_name}`,
        checkedAt,
      };
    } catch (err) {
      return {
        authenticated: false,
        detail: err instanceof Error ? err.message : 'Ошибка проверки токена ВК',
        checkedAt,
      };
    }
  },

  async validateTarget(
    target: ExtractedTarget,
    settings: ExtensionSettings,
  ): Promise<ValidationResult> {
    const tokenEntry = await storage.getVkAccessToken();
    if (!tokenEntry?.token) {
      return { valid: false, reason: 'ВК: отсутствует токен сессии (откройте vk.com)' };
    }

    const screenName = target.normalizedUrl.split('/').pop() ?? '';
    if (!screenName) {
      return { valid: false, reason: 'ВК: некорректная ссылка' };
    }

    try {
      const vkMode = settings.platforms.vk?.vkPostMode ?? 'wall';
      const wallPost = parseWallPostSlug(screenName);

      if (wallPost) {
        if (vkMode !== 'pinned_or_latest_comment') {
          return {
            valid: false,
            resolvedId: String(wallPost.ownerId),
            reason: 'ВК: ссылки на посты поддерживаются только в режиме комментариев',
          };
        }

        const postRes = await callVkApi<{
          items?: Array<{ id: number; comments?: { can_post?: number } }>;
        }>(
          'wall.getById',
          { posts: `${wallPost.ownerId}_${wallPost.postId}` },
          tokenEntry.token,
        );

        if (postRes.error) {
          return {
            valid: false,
            resolvedId: String(wallPost.ownerId),
            reason: `ВК: ${postRes.error.error_msg}`,
          };
        }

        const post = postRes.response?.items?.[0];
        if (!post) {
          return {
            valid: false,
            resolvedId: String(wallPost.ownerId),
            reason: 'ВК: пост не найден или недоступен',
          };
        }

        if (post.comments?.can_post !== 1) {
          return {
            valid: false,
            resolvedId: String(wallPost.ownerId),
            reason: 'ВК: закрыты комментарии под постом',
          };
        }

        return {
          valid: true,
          resolvedId: String(wallPost.ownerId),
          meta: { postId: post.id },
        };
      }

      const ownerId = await resolveOwnerId(screenName, tokenEntry.token);
      if (!ownerId) {
        return { valid: false, reason: 'ВК: профиль или сообщество не найдены' };
      }

      if (vkMode === 'wall') {
        if (ownerId < 0) {
          return {
            valid: false,
            resolvedId: String(ownerId),
            reason: 'ВК: публикация на стене доступна только для профилей пользователей',
          };
        }

        const userRes = await callVkApi<
          Array<{ id: number; first_name: string; last_name: string; can_post?: number; is_closed?: boolean }>
        >('users.get', { user_ids: ownerId, fields: 'can_post' }, tokenEntry.token);

        if (userRes.error || !userRes.response?.[0]) {
          return {
            valid: false,
            resolvedId: String(ownerId),
            reason: `ВК: ${userRes.error?.error_msg ?? 'не удалось получить данные профиля'}`,
          };
        }

        const user = userRes.response[0];
        if (user.can_post !== 1) {
          return {
            valid: false,
            resolvedId: String(ownerId),
            reason: 'ВК: закрыта стена для записей',
          };
        }

        return {
          valid: true,
          resolvedId: String(ownerId),
          displayName: `${user.first_name} ${user.last_name}`,
        };
      }

      // Mode: pinned_or_latest_comment
      const wallRes = await callVkApi<{
        items: Array<{ id: number; is_pinned?: number; comments?: { can_post?: number } }>;
      }>('wall.get', { owner_id: ownerId, count: 5 }, tokenEntry.token);

      if (wallRes.error) {
        return {
          valid: false,
          resolvedId: String(ownerId),
          reason: `ВК: ${wallRes.error.error_msg}`,
        };
      }

      const posts = wallRes.response?.items ?? [];
      if (posts.length === 0) {
        return {
          valid: false,
          resolvedId: String(ownerId),
          reason: 'ВК: на стене нет постов для комментария',
        };
      }

      const targetPost = posts.find((p) => p.is_pinned === 1) ?? posts[0];
      if (targetPost.comments?.can_post !== 1) {
        return {
          valid: false,
          resolvedId: String(ownerId),
          reason: 'ВК: закрыты комментарии под постом',
        };
      }

      return {
        valid: true,
        resolvedId: String(ownerId),
        meta: { postId: targetPost.id },
      };
    } catch (err) {
      return {
        valid: false,
        reason: `ВК: ошибка проверки (${err instanceof Error ? err.message : 'сеть'})`,
      };
    }
  },

  async sendComment(
    target: ExtractedTarget,
    validation: ValidationResult,
    commentText: string,
    settings: ExtensionSettings,
  ): Promise<SendResult> {
    const tokenEntry = await storage.getVkAccessToken();
    if (!tokenEntry?.token) {
      return {
        success: false,
        errorType: 'auth',
        errorMessage: 'Отсутствует токен ВК — обновите вкладку vk.com',
        actionUrl: 'https://vk.com',
      };
    }

    const ownerId = validation.resolvedId;
    if (!ownerId) {
      return { success: false, errorType: 'unknown', errorMessage: 'Отсутствует owner_id ВК' };
    }

    const vkMode = settings.platforms.vk?.vkPostMode ?? 'wall';

    try {
      const apiRes =
        vkMode === 'pinned_or_latest_comment' && validation.meta?.postId
          ? await callVkApi<{ comment_id: number }>(
              'wall.createComment',
              {
                owner_id: ownerId,
                post_id: validation.meta.postId,
                message: commentText,
              },
              tokenEntry.token,
            )
          : await callVkApi<{ post_id: number }>(
              'wall.post',
              {
                owner_id: ownerId,
                message: commentText,
              },
              tokenEntry.token,
            );

      if (!apiRes.error) {
        return { success: true };
      }

      const { error_code: code, error_msg: msg } = apiRes.error;
      const codes = ENDPOINTS.vk.errorCodes;

      if (code === codes.CAPTCHA_NEEDED) {
        return {
          success: false,
          errorType: 'captcha',
          errorMessage: `ВК запросил капчу (#${code}): ${msg}`,
          actionUrl: target.normalizedUrl,
        };
      }

      if (code === codes.FLOOD_CONTROL || code === codes.TOO_MANY_REQUESTS) {
        return {
          success: false,
          errorType: 'rate_limit',
          errorMessage: `ВК флуд-контроль (#${code}): ${msg}`,
        };
      }

      if (code === codes.AUTH_FAILED) {
        return {
          success: false,
          errorType: 'auth',
          errorMessage: `ВК авторизация (#${code}): обновите вкладку vk.com`,
          actionUrl: 'https://vk.com',
        };
      }

      if (code === codes.WALL_ACCESS_DENIED || code === codes.COMMENTS_DISABLED || code === codes.ACCESS_DENIED) {
        return {
          success: false,
          errorType: 'access_denied',
          errorMessage: `ВК доступ запрещен (#${code}): ${msg}`,
        };
      }

      return {
        success: false,
        errorType: 'unknown',
        errorMessage: `ВК ошибка #${code}: ${msg}`,
      };
    } catch (err) {
      return {
        success: false,
        errorType: 'network',
        errorMessage: err instanceof Error ? err.message : 'Сетевая ошибка ВК',
      };
    }
  },
};
