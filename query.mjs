export const PERIODS = [
  [480, 580, '1–2'], [595, 695, '3–4'], [810, 910, '5–6'],
  [925, 1025, '7–8'], [1080, 1175, '9–10'], [1185, 1280, '11–12'],
];
export const SEMESTER = { start: '2026-09-07', end: '2027-01-24', weeks: 20 };
const DAY_MS = 86_400_000;
const timetableOverride = new Map([
  ['2026-09-20', '2026-10-06'],
  ['2026-10-10', '2026-10-07'],
]);
const holidays = [
  ['2026-09-25', '2026-09-27'],
  ['2026-10-01', '2026-10-07'],
  ['2027-01-01', '2027-01-01'],
];
const localClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function shanghaiNow(now = new Date()) {
  const parts = Object.fromEntries(localClock.formatToParts(now).map(p => [p.type, p.value]));
  return { date: parts.year + '-' + parts.month + '-' + parts.day, time: parts.hour + ':' + parts.minute };
}

export function timeLabel(minutes) {
  return [Math.floor(minutes / 60), minutes % 60].map(x => String(x).padStart(2, '0')).join(':');
}

export function minutesAt(time) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

export function teachingDay(date) {
  if (!date || date < SEMESTER.start || date > SEMESTER.end) return { kind: 'outside' };
  if (holidays.some(([start, end]) => date >= start && date <= end)) return { kind: 'holiday' };
  const source = timetableOverride.get(date) || date;
  const start = Date.parse(SEMESTER.start + 'T00:00:00Z');
  const elapsed = (Date.parse(source + 'T00:00:00Z') - start) / DAY_MS;
  if (!Number.isInteger(elapsed) || elapsed < 0 || elapsed >= SEMESTER.weeks * 7) return { kind: 'outside' };
  return { kind: 'teaching', week: Math.floor(elapsed / 7) + 1, day: elapsed % 7, substituted: source !== date };
}

export function resultsFor(rooms, day, start, minimum, building, name) {
  if (day.kind !== 'teaching' || !Number.isFinite(start) || start < PERIODS[0][0] || start >= PERIODS.at(-1)[1]) return [];
  const bits = 1 << (day.week - 1);
  const cutoff = PERIODS.at(-1)[1];
  const result = [];
  for (const room of rooms) {
    if ((building && room.building !== building) || (name && !room.id.toUpperCase().includes(name))) continue;
    const occupied = PERIODS.map((_, i) => Boolean(room.schedule[day.day * 6 + i] & bits));
    if (PERIODS.some(([begin, end], i) => occupied[i] && start >= begin && start < end)) continue;
    const next = PERIODS.find(([begin], i) => occupied[i] && begin > start)?.[0] ?? null;
    const duration = (next ?? cutoff) - start;
    if (duration >= minimum) result.push({ ...room, duration, next, occupied });
  }
  return result.sort((a, b) => b.duration - a.duration || a.id.localeCompare(b.id, 'zh-CN', { numeric: true }));
}
