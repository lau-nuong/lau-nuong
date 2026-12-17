export function toLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getWeekBounds(anchorDateStr: string): { start: string; end: string; days: string[] } {
  const base = new Date(`${anchorDateStr}T00:00:00`);
  const dayOfWeek = base.getDay(); // 0 = CN, 1 = T2...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(base);
  monday.setDate(base.getDate() + diffToMonday);

  const days: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    days.push(toLocalIsoDate(d));
  }

  return {
    start: days[0],
    end: days[6],
    days,
  };
}

export function shiftAnchorWeek(anchorDateStr: string, deltaWeeks: number): string {
  const base = new Date(`${anchorDateStr}T00:00:00`);
  base.setDate(base.getDate() + deltaWeeks * 7);
  return toLocalIsoDate(base);
}

export function formatShortTime(timeStr: string | null | undefined): string {
  if (!timeStr) return '--:--';
  return timeStr.slice(0, 5);
}

export function formatWeekdayDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return new Intl.DateTimeFormat('vi-VN', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  }).format(d);
}

export function toDateTimeLocalInput(isoString: string | null | undefined): string {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
