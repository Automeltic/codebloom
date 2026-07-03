export function countTokens(text: string): number {
  const words = text.trim().split(/\s+/);
  const chars = text.length;
  const tokenEstimate = Math.ceil(chars / 4);
  return Math.max(words.length, tokenEstimate);
}

export function countTokensForModel(text: string, model: string): number {
  if (model.includes('gpt-4') || model.includes('gpt-3.5')) {
    return countTokens(text);
  }

  if (model.includes('claude')) {
    const chars = text.length;
    return Math.ceil(chars / 3);
  }

  return countTokens(text);
}

export function estimateGenerationTime(tokens: number): number {
  const tokensPerSecond = 50;
  return Math.ceil(tokens / tokensPerSecond) * 1000;
}
