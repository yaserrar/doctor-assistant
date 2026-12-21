import { extractText, getDocumentProxy } from 'unpdf';

/** What the bot learns from a received PDF. */
export type BilanReading = {
  /** Distinct patient ids found ("P01"). Exactly one is needed to send anything. */
  patientIds: string[];
  /** Whether the document presents itself as an analysis result (bilan, résultat, analyse). */
  looksLikeLabResult: boolean;
  /** How it was read: the PDF's own text, or Gemini for a scan without text. */
  source: 'text' | 'ai' | 'none';
};

const MAX_PAGES = 20;

/** The PDF's own text (no OCR). Empty for a scanned document; never throws: an unreadable PDF has no text. */
export async function pdfText(data: Buffer): Promise<string> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(data));
    if (pdf.numPages > MAX_PAGES) return '';
    const { text } = await extractText(pdf, { mergePages: true });
    return text;
  } catch {
    return '';
  }
}

/**
 * The patient id is read only from its labelled line ("Identifiant patient fictif / P01", "Identifiant patient :
 * P01", "ID patient P01"), never from any "P01" elsewhere in the text: a wrong id would mean a wrong recipient.
 */
const PATIENT_ID = /\b(?:identifiant|id)\s+(?:du\s+)?patient(?:\s+fictif)?\s*[:/–-]?\s*([A-Z]{1,3}\d{1,6})\b/giu;
const LAB_RESULT = /\b(bilan|r[ée]sultats?|analyses?)\b/iu;

export function readBilanText(text: string): BilanReading {
  const ids = new Set<string>();
  for (const match of text.matchAll(PATIENT_ID)) if (match[1]) ids.add(match[1].toUpperCase());
  const normalized = text.trim();
  return {
    patientIds: [...ids],
    looksLikeLabResult: LAB_RESULT.test(normalized),
    source: normalized ? 'text' : 'none',
  };
}
