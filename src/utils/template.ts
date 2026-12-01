import type { QueueTask } from '../core/types';
import { maskStopWords } from './stopwords';

const INVISIBLE_CHARS = ['\u200B', '\u200C', '\u200D', '\u2060'] as const;

/**
 * Picks a random template, interpolates {username}, {amount}, {date},
 * and optionally applies subtle invisible uniqueness to reduce spam-filter collisions.
 */
export function renderCommentTemplate(
  templates: string[],
  task: Pick<QueueTask, 'username' | 'amount' | 'currency'>,
  invisibleUniqueness: boolean,
  censorEnabled = true,
  customStopWords: string[] = [],
): string {
  const pool = templates.filter((t) => t.trim().length > 0);
  const chosen =
    pool.length > 0
      ? pool[Math.floor(Math.random() * pool.length)]
      : 'Спасибо за донат, {username}! +rep';

  const dateStr = new Date().toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const amountStr = `${task.amount} ${task.currency}`.trim();
  const safeUsername = maskStopWords(
    task.username || 'Аноним',
    censorEnabled,
    customStopWords,
  );

  let rendered = chosen
    .replace(/\{username\}/gi, safeUsername)
    .replace(/\{amount\}/gi, amountStr)
    .replace(/\{date\}/gi, dateStr);

  if (invisibleUniqueness) {
    rendered = applyInvisibleUniqueness(rendered);
  }

  return rendered;
}

function applyInvisibleUniqueness(text: string): string {
  const words = text.split(' ');
  if (words.length <= 1) {
    const ch = INVISIBLE_CHARS[Math.floor(Math.random() * INVISIBLE_CHARS.length)];
    return `${text}${ch}`;
  }
  const insertIdx = Math.floor(Math.random() * (words.length - 1));
  const ch = INVISIBLE_CHARS[Math.floor(Math.random() * INVISIBLE_CHARS.length)];
  words[insertIdx] = `${words[insertIdx]}${ch}`;
  return words.join(' ');
}
