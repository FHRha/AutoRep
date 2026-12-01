/**
 * Deterministic FNV-1a 32-bit hash for generating stable IDs and dedup fingerprints.
 */
export function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function buildDonationFingerprint(username: string, amount: number, message: string): string {
  const normalized = `${username.trim().toLowerCase()}|${amount}|${message.trim().toLowerCase()}`;
  return `fp_${fnv1aHash(normalized)}`;
}

export function generateTaskId(donationId: string, platform: string, normalizedUrl: string): string {
  return `task_${fnv1aHash(`${donationId}:${platform}:${normalizedUrl}`)}_${Date.now().toString(36)}`;
}
