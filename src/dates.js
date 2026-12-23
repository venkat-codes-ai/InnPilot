// Dates in the motel's time zone, including daylight saving time.

export const localDate = (ms, tz) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ms);
export function localTime(date, days, hour, tz) {
  // e.g. 3 PM on that date, as a UTC time
  const [y, m, d] = date.split('-').map(Number),
    want = Date.UTC(y, m - 1, d + days, hour);
  let t = want;
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
      })
        .formatToParts(t)
        .map((x) => [x.type, +x.value]),
    );
    t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  }
  return t;
}
