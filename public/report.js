// Report section of the staff dashboard: summary numbers, a bar chart and the same data as a table.
import { esc } from './common.js';

const money = (cents) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(
    cents / 100,
  );
const day = (date, options) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(new Date(date + 'T00:00:00Z'));
const long = (d) => day(d, { weekday: 'short', month: 'short', day: 'numeric' });

export function reportHtml({ today, total, nights }) {
  const tonight = nights.find((n) => n.date === today),
    sum = (list, key) => list.reduce((s, n) => s + n[key], 0),
    past = nights.filter((n) => n.date < today),
    next = nights.filter((n) => n.date >= today);
  const tile = (label, value, extra) =>
    `<div class="tile"><span class="dim">${label}</span><b>${value}</b><span class="dim">${extra}</span></div>`;
  const W = 700,
    H = 220,
    left = 28,
    base = 176,
    top = 14,
    slot = (W - left) / nights.length,
    width = 24;
  const y = (v) => base - (v / total) * (base - top);
  const ticks = [...new Set([0, Math.round(total / 2), total])];
  const bars = nights
    .map((n, i) => {
      const x = left + i * slot + (slot - width) / 2,
        h = base - y(n.rooms),
        r = Math.min(4, h),
        tip = `${long(n.date)}: ${n.rooms} of ${total} rooms, ${money(n.income)}`;
      return `<g class="bar" tabindex="0" role="img" aria-label="${esc(tip)}" data-tip="${esc(tip)}"><rect class="hit" x="${left + i * slot}" y="${top}" width="${slot}" height="${base - top}"/>${
        h
          ? `<path d="M${x} ${base}V${base - h + r}Q${x} ${base - h} ${x + r} ${base - h}H${x + width - r}Q${x + width} ${base - h} ${x + width} ${base - h + r}V${base}Z"/>`
          : ''
      }<text x="${x + width / 2}" y="${base + 18}">${day(n.date, { day: 'numeric' })}</text>${n.date === today ? `<text class="now" x="${x + width / 2}" y="${base + 36}">Tonight</text>` : ''}</g>`;
    })
    .join('');
  return `<div class="tiles">${tile('Tonight', `${Math.round((tonight.rooms / total) * 100)}%`, `${tonight.rooms} of ${total} rooms booked`)}${tile('Last 7 nights', money(sum(past, 'income')), `${sum(past, 'rooms')} room nights`)}${tile('Next 7 nights', money(sum(next, 'income')), `${sum(next, 'rooms')} room nights so far`)}</div>
  <h3>Rooms booked each night</h3><p class="dim" id="tip" role="status">${long(nights[0].date)} to ${long(nights.at(-1).date)}. Point to a bar for details.</p>
  <div class="chart"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Rooms booked each night">${ticks.map((t) => `<line x1="${left}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text class="tick" x="${left - 8}" y="${y(t) + 4}">${t}</text>`).join('')}${bars}</svg></div>
  <details><summary>Show as a table</summary><div class="chart"><table class="plain-table"><thead><tr><th>Night<th>Rooms booked<th>Booking income</tr></thead><tbody>${nights.map((n) => `<tr><td>${long(n.date)}${n.date === today ? ' (tonight)' : ''}<td>${n.rooms} of ${total}<td>${money(n.income)}</tr>`).join('')}</tbody></table></div></details>
  <p class="dim">Income is the booked room price before tax. Cancelled bookings are not counted.</p>`;
}
export function reportTips(box) {
  const show = (e) => {
    const bar = e.target.closest('.bar');
    if (bar) box.querySelector('#tip').textContent = bar.dataset.tip;
  };
  box.addEventListener('pointerover', show);
  box.addEventListener('focusin', show);
}
