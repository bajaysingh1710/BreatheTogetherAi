export function sanitizeForPrompt(text: string, maxLength = 300): string {
  return text
    .replace(/[\x00-\x08\x0B-\x1F\x7F]/g, "")
    .replace(/`{3,}/g, "")
    .replace(/<script[^>]*>.*?<\/script>/gi, "")
    .trim()
    .slice(0, maxLength);
}
