/** Display helpers shared by the back-office pages. Pure: safe on the server and in the browser. */

/** WhatsApp IDs are digits only: 212612345678 → "+212 6 12 34 56 78", 33612345678 → "+33 6 12 34 56 78". */
export function formatPhone(waId: string): string {
  if (!/^\d+$/.test(waId)) return waId;
  const groups = (rest: string) => rest.replace(/^(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5');
  if (waId.startsWith('212') && waId.length === 12) return `+212 ${groups(waId.slice(3))}`;
  if (waId.startsWith('33') && waId.length === 11) return `+33 ${groups(waId.slice(2))}`;
  if (waId.startsWith('1') && waId.length === 11) return `+1 ${waId.slice(1, 4)} ${waId.slice(4, 7)} ${waId.slice(7)}`;
  return `+${waId}`;
}

/** 44128 → "43 Ko" */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

export function dateFormatters(timeZone: string) {
  const time = new Intl.DateTimeFormat('fr-FR', { timeZone, hour: '2-digit', minute: '2-digit' });
  const day = new Intl.DateTimeFormat('fr-FR', { timeZone, day: 'numeric', month: 'short' });
  const full = new Intl.DateTimeFormat('fr-FR', { timeZone, weekday: 'long', day: 'numeric', month: 'long' });
  const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });

  return {
    /** "14:32" today, "hier 14:32", "19 déc. 14:32" before */
    when(date: Date, now = new Date()) {
      const today = dayKey.format(now);
      const yesterday = dayKey.format(new Date(now.getTime() - 86_400_000));
      const key = dayKey.format(date);
      if (key === today) return time.format(date);
      if (key === yesterday) return `hier ${time.format(date)}`;
      return `${day.format(date)} ${time.format(date)}`;
    },
    time: (date: Date) => time.format(date),
    /** "Lundi 21 décembre" */
    today: (date: Date) => {
      const label = full.format(date);
      return label.charAt(0).toUpperCase() + label.slice(1);
    },
  };
}
