/**
 * WhatsApp identifies a sender by its wa_id: the number in international format, digits only ("33612345678").
 * The doctor may write "+33 6 12 34 56 78" or "0033612345678" in the config: both become the same digits.
 * Numbers must be written in international format: "06 12 34 56 78" cannot be told apart from another country's.
 */
export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  return digits.startsWith('00') ? digits.slice(2) : digits;
}
