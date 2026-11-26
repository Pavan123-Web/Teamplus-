/**
 * Sanitizes a user-supplied channel name into a Firestore-safe document ID
 * matching the security rule regex ^[a-zA-Z0-9_-]+$ (max 64 chars).
 */
export function sanitizeChannelId(name: string, now: number = Date.now()): string {
  const sanitized = (name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  return sanitized || `channel-${now}`;
}
