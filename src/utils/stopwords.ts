/**
 * Streamer-safe stop-word masking utility.
 * Words are masked in UI and outgoing {username} templates to protect streamers on broadcast.
 */

export const STANDARD_STOP_WORDS: string[] = [
  'ниггер',
  'нигер',
  'негр',
  'пидор',
  'пидорас',
  'пидр',
  'куколд',
  'инцел',
  'даун',
  'хохол',
  'русня',
  'жид',
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function maskStopWords(
  text: string,
  enabled = true,
  stopWords: string[] = STANDARD_STOP_WORDS,
): string {
  if (!enabled || !text) return text;

  const list = (stopWords.length > 0 ? stopWords : STANDARD_STOP_WORDS)
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length >= 2);

  if (list.length === 0) return text;

  const uniqueSorted = Array.from(new Set(list)).sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(${uniqueSorted.map(escapeRegExp).join('|')})`, 'giu');

  return text.replace(pattern, (match) => {
    if (match.length <= 2) return '*'.repeat(match.length);
    return `${match[0]}${'*'.repeat(match.length - 1)}`;
  });
}
