export interface ReceiptExtraction {
  merchant: string | null;
  amountCents: number | null;
  currency: string | null;
  paidOn: string | null;
  confidence: number;
  text: string;
}

function normalizeText(text: string) {
  return text.replace(/\r/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function parseCurrency(text: string): string | null {
  const match = text.match(/\b(USD|EUR|GBP|CAD|AUD|JPY)\b/i);
  if (match) return match[1].toUpperCase();
  if (text.includes("$")) return "USD";
  if (text.includes("€")) return "EUR";
  if (text.includes("£")) return "GBP";
  if (text.includes("¥")) return "JPY";
  return null;
}

function parseAmount(text: string): number | null {
  const lines = text.split(/\n+/).map(line => line.trim()).filter(Boolean);
  const amountPattern = /(?:[$€£¥]\s*)?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})|\d+(?:\.\d{1,2})?)/g;
  const candidates: Array<{ value: number; score: number }> = [];
  for (const [index, line] of lines.entries()) {
    const lower = line.toLowerCase();
    if (!/(total|amount|grand|balance|due|paid)/.test(lower)) continue;
    for (const match of line.matchAll(amountPattern)) {
      const value = Number(match[1].replace(/,/g, ""));
      if (Number.isFinite(value)) candidates.push({ value, score: lines.length - index + (/total|grand total|amount due/.test(lower) ? 20 : 5) });
    }
  }
  if (!candidates.length) {
    const all = [...text.matchAll(amountPattern)].map(match => Number(match[1].replace(/,/g, ""))).filter(Number.isFinite);
    if (!all.length) return null;
    return Math.round(all[all.length - 1] * 100);
  }
  candidates.sort((a, b) => b.score - a.score);
  return Math.round(candidates[0].value * 100);
}

function parseDate(text: string): string | null {
  const iso = text.match(/\b(20\d{2})[-/.](0[1-9]|1[0-2])[-/.](0[1-9]|[12]\d|3[01])\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const us = text.match(/\b(0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])[-/.](20\d{2})\b/);
  if (us) return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  const named = text.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(20\d{2})\b/i);
  if (named) {
    const month = ["January","February","March","April","May","June","July","August","September","October","November","December"].findIndex(value => value.toLowerCase() === named[1].toLowerCase()) + 1;
    return `${named[3]}-${String(month).padStart(2, "0")}-${named[2].padStart(2, "0")}`;
  }
  return null;
}

function parseMerchant(text: string): string | null {
  const lines = text.split(/\n+/).map(line => line.trim()).filter(Boolean);
  const first = lines.find(line =>
    line.length >= 2 && line.length <= 80 &&
    !/^(receipt|invoice|tax invoice|order|date|total|subtotal|payment|thank)/i.test(line)
  );
  return first ? first.slice(0, 80) : null;
}

export async function extractReceiptText(mimeType: string, bytes: Buffer): Promise<ReceiptExtraction> {
  let text = "";
  if (mimeType === "application/pdf") {
    try {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: bytes });
      const parsed = await parser.getText();
      await parser.destroy();
      text = parsed.text ?? "";
    } catch {
      text = "";
    }
  } else {
    const { recognize } = await import("tesseract.js");
    const result = await recognize(bytes, "eng");
    text = result.data.text ?? "";
  }
  text = normalizeText(text);
  const merchant = parseMerchant(text);
  const amountCents = parseAmount(text);
  const currency = parseCurrency(text);
  const paidOn = parseDate(text);
  const found = [merchant, amountCents !== null, currency, paidOn].filter(Boolean).length;
  return { merchant, amountCents, currency, paidOn, confidence: Math.round(found / 4 * 100), text };
}
