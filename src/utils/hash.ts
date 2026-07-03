import { createHash } from 'crypto';

export function hashDescription(description: string): string {
  return createHash('sha256').update(description.trim().toLowerCase()).digest('hex').substring(0, 16);
}

export function hashContext(context: string): string {
  return createHash('sha256').update(context).digest('hex').substring(0, 16);
}

export function generateCacheKey(description: string, language: string, context: string): string {
  const descHash = hashDescription(description);
  const ctxHash = hashContext(context);
  return `${descHash}-${language}-${ctxHash}`;
}
