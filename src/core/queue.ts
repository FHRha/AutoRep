import { PlatformRegistry } from './registry';
import { storage } from './storage';
import type {
  ExtensionSettings,
  NormalizedDonation,
  PlatformId,
  QueueTask,
} from './types';
import { buildDonationFingerprint, generateTaskId } from '../utils/hash';
import { parseDonationForTargets } from '../utils/parser';
import { renderCommentTemplate } from '../utils/template';

export function getQueueAlarmName(platform: PlatformId): string {
  return `autorep_queue_${platform}`;
}

function randomDelayMs(minSec: number, maxSec: number): number {
  const min = Math.max(5, Math.min(minSec, maxSec));
  const max = Math.max(min, maxSec);
  return (min + Math.random() * (max - min)) * 1000;
}

export async function schedulePlatformNextRun(
  platform: PlatformId,
  delayMs: number,
): Promise<void> {
  const nextRunAt = Date.now() + delayMs;
  await storage.updateWorkerState(platform, { nextRunAt });
  await chrome.alarms.create(getQueueAlarmName(platform), { when: nextRunAt });
}

export async function enqueueDonation(
  donation: NormalizedDonation,
  bypassDedup = false,
): Promise<QueueTask[]> {
  if (!bypassDedup) {
    const fingerprint = buildDonationFingerprint(
      donation.username,
      donation.amount,
      donation.message,
    );
    const seen = await storage.checkAndMarkDonationSeen(donation.id, fingerprint);
    if (seen) {
      return [];
    }
  }

  const settings = await storage.getSettings();
  const parsed = parseDonationForTargets(donation, settings);
  if (!parsed.accepted || parsed.targets.length === 0) {
    // Log filtered-out donations as rejected ("утиль") so streamer sees them in history
    const queue = await storage.getQueue();
    const now = Date.now();
    const skippedTask: QueueTask = {
      id: generateTaskId(donation.id, 'filter', String(now)),
      donationId: donation.id,
      source: donation.source,
      platform: 'steam',
      username: donation.username,
      amount: donation.amount,
      currency: donation.currency,
      donationMessage: donation.message,
      rawUrl: donation.message || '—',
      normalizedUrl: donation.message || 'Без ссылки',
      status: 'rejected',
      reason: parsed.skipReason ?? 'Отсеяно фильтром',
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    };
    queue.push(skippedTask);
    await storage.saveQueue(queue);
    return [skippedTask];
  }

  const queue = await storage.getQueue();
  const createdTasks: QueueTask[] = [];
  const platformsToWake = new Set<PlatformId>();

  for (const target of parsed.targets) {
    const adapter = PlatformRegistry.get(target.platform);
    if (!adapter) continue;

    const now = Date.now();
    const validation = await adapter.validateTarget(target, settings);

    if (!validation.valid) {
      const rejectedTask: QueueTask = {
        id: generateTaskId(donation.id, target.platform, target.normalizedUrl),
        donationId: donation.id,
        source: donation.source,
        platform: target.platform,
        username: donation.username,
        amount: donation.amount,
        currency: donation.currency,
        donationMessage: donation.message,
        rawUrl: target.rawUrl,
        normalizedUrl: target.normalizedUrl,
        resolvedId: validation.resolvedId,
        meta: validation.meta,
        status: 'rejected',
        reason: validation.reason ?? 'Профиль недоступен для росписи',
        attempts: 0,
        createdAt: now,
        updatedAt: now,
      };
      queue.push(rejectedTask);
      createdTasks.push(rejectedTask);
      continue;
    }

    if (
      settings.filters.preventDuplicateUsers &&
      validation.resolvedId &&
      (await storage.isUserCompleted(target.platform, validation.resolvedId))
    ) {
      const dupTask: QueueTask = {
        id: generateTaskId(donation.id, target.platform, target.normalizedUrl),
        donationId: donation.id,
        source: donation.source,
        platform: target.platform,
        username: donation.username,
        amount: donation.amount,
        currency: donation.currency,
        donationMessage: donation.message,
        rawUrl: target.rawUrl,
        normalizedUrl: target.normalizedUrl,
        resolvedId: validation.resolvedId,
        status: 'rejected',
        reason: 'Повторная роспись отключена (уже расписывались ранее)',
        attempts: 0,
        createdAt: now,
        updatedAt: now,
      };
      queue.push(dupTask);
      createdTasks.push(dupTask);
      continue;
    }

    const pendingTask: QueueTask = {
      id: generateTaskId(donation.id, target.platform, target.normalizedUrl),
      donationId: donation.id,
      source: donation.source,
      platform: target.platform,
      username: donation.username,
      amount: donation.amount,
      currency: donation.currency,
      donationMessage: donation.message,
      rawUrl: target.rawUrl,
      normalizedUrl: target.normalizedUrl,
      resolvedId: validation.resolvedId,
      meta: validation.meta,
      status: 'pending',
      attempts: 0,
      createdAt: now,
      updatedAt: now,
    };
    queue.push(pendingTask);
    createdTasks.push(pendingTask);
    platformsToWake.add(target.platform);
  }

  await storage.saveQueue(queue);

  for (const platform of platformsToWake) {
    await triggerPlatformWorkerIfReady(platform, settings);
  }

  return createdTasks;
}

export async function triggerPlatformWorkerIfReady(
  platform: PlatformId,
  settings?: ExtensionSettings,
): Promise<void> {
  const cfg = settings ?? (await storage.getSettings());
  const platformCfg = cfg.platforms[platform];
  if (platformCfg && !platformCfg.enabled) return;

  const states = await storage.getWorkerStates();
  const state = states[platform];
  const now = Date.now();

  if (state?.pausedUntil && state.pausedUntil > now) {
    await chrome.alarms.create(getQueueAlarmName(platform), { when: state.pausedUntil });
    return;
  }

  const existingAlarm = await chrome.alarms.get(getQueueAlarmName(platform));
  if (!existingAlarm) {
    await schedulePlatformNextRun(platform, 500);
  }
}

export async function processPlatformQueue(platform: PlatformId): Promise<void> {
  const adapter = PlatformRegistry.get(platform);
  if (!adapter) return;

  const settings = await storage.getSettings();
  const platformCfg = settings.platforms[platform];
  if (platformCfg && !platformCfg.enabled) return;

  const states = await storage.getWorkerStates();
  const state = states[platform];
  const now = Date.now();

  if (state?.pausedUntil && state.pausedUntil > now) {
    await chrome.alarms.create(getQueueAlarmName(platform), { when: state.pausedUntil });
    return;
  }

  if (state?.pausedUntil && state.pausedUntil <= now) {
    await storage.clearWorkerPause(platform);
  }

  const queue = await storage.getQueue();
  const nextIndex = queue.findIndex((t) => t.platform === platform && t.status === 'pending');
  if (nextIndex === -1) {
    await storage.updateWorkerState(platform, {
      nextRunAt: undefined,
      processingTaskId: undefined,
    });
    return;
  }

  const task = queue[nextIndex];
  task.status = 'processing';
  task.attempts += 1;
  task.updatedAt = Date.now();
  await storage.saveQueue(queue);
  await storage.updateWorkerState(platform, { processingTaskId: task.id });

  // Re-validate right before sending in case target settings changed while queued
  const validation = await adapter.validateTarget(
    { platform, rawUrl: task.rawUrl, normalizedUrl: task.normalizedUrl },
    settings,
  );

  if (!validation.valid) {
    task.status = 'rejected';
    task.reason = validation.reason ?? 'Профиль закрыт перед отправкой';
    task.updatedAt = Date.now();
    await storage.saveQueue(queue);
    await storage.updateWorkerState(platform, { processingTaskId: undefined });
    await scheduleNextIfPending(platform, settings);
    return;
  }

  const commentText = renderCommentTemplate(
    settings.templates.items,
    task,
    settings.templates.invisibleUniqueness,
    settings.filters.maskStopWords,
    settings.filters.customStopWords,
  );

  const sendRes = await adapter.sendComment(
    { platform, rawUrl: task.rawUrl, normalizedUrl: task.normalizedUrl },
    validation,
    commentText,
    settings,
  );

  const freshQueue = await storage.getQueue();
  const idx = freshQueue.findIndex((t) => t.id === task.id);
  const targetTask = idx !== -1 ? freshQueue[idx] : task;

  if (sendRes.success) {
    targetTask.status = 'completed';
    targetTask.reason = undefined;
    targetTask.actionUrl = undefined;
    targetTask.completedAt = Date.now();
    targetTask.updatedAt = Date.now();
    if (validation.resolvedId) {
      await storage.markUserCompleted(platform, validation.resolvedId);
    }
    await storage.saveQueue(freshQueue);
    await storage.updateWorkerState(platform, { processingTaskId: undefined });
    await scheduleNextIfPending(platform, settings);
    return;
  }

  if (sendRes.errorType === 'rate_limit') {
    // Keep task pending so it resumes automatically after cooldown
    targetTask.status = 'pending';
    targetTask.reason = sendRes.errorMessage ?? 'Достигнут лимит отправки';
    targetTask.updatedAt = Date.now();
    await storage.saveQueue(freshQueue);

    const cooldownHours = platformCfg?.cooldownHours ?? 24;
    const pausedUntil = Date.now() + cooldownHours * 3600 * 1000;
    await storage.updateWorkerState(platform, {
      pausedUntil,
      pauseReason: 'rate_limit',
      pauseDetail: sendRes.errorMessage ?? `Пауза ${cooldownHours}ч из-за лимита`,
      processingTaskId: undefined,
      nextRunAt: pausedUntil,
    });
    await chrome.alarms.create(getQueueAlarmName(platform), { when: pausedUntil });
    return;
  }

  if (sendRes.errorType === 'captcha') {
    // Pause worker and keep task pending so user can solve CAPTCHA in browser and resume
    targetTask.status = 'pending';
    targetTask.reason = sendRes.errorMessage ?? 'Требуется ручное прохождение капчи';
    targetTask.actionUrl = sendRes.actionUrl;
    targetTask.updatedAt = Date.now();
    await storage.saveQueue(freshQueue);

    // Pause for 24h unless user clicks "Resume" manually
    const pausedUntil = Date.now() + 24 * 3600 * 1000;
    await storage.updateWorkerState(platform, {
      pausedUntil,
      pauseReason: 'captcha',
      pauseDetail: sendRes.errorMessage ?? 'Требуется пройти капчу вручную',
      actionUrl: sendRes.actionUrl,
      processingTaskId: undefined,
      nextRunAt: pausedUntil,
    });
    return;
  }

  targetTask.status = 'failed';
  targetTask.reason = sendRes.errorMessage ?? 'Ошибка отправки';
  targetTask.actionUrl = sendRes.actionUrl;
  targetTask.updatedAt = Date.now();
  await storage.saveQueue(freshQueue);
  await storage.updateWorkerState(platform, { processingTaskId: undefined });
  await scheduleNextIfPending(platform, settings);
}

async function scheduleNextIfPending(
  platform: PlatformId,
  settings: ExtensionSettings,
): Promise<void> {
  const queue = await storage.getQueue();
  const hasMore = queue.some((t) => t.platform === platform && t.status === 'pending');
  if (!hasMore) {
    await storage.updateWorkerState(platform, { nextRunAt: undefined });
    return;
  }

  const cfg = settings.platforms[platform];
  const delay = randomDelayMs(cfg?.minDelaySec ?? 45, cfg?.maxDelaySec ?? 120);
  await schedulePlatformNextRun(platform, delay);
}
