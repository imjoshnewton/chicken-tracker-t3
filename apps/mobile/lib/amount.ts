const amountPattern = /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/;

export function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!amountPattern.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}
