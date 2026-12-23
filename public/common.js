// Shared by all pages
export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
export const when = (ms, tz) =>
  new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(ms);
export const range = (a, b, pick) =>
  Array.from(
    { length: b - a + 1 },
    (_, i) => `<option ${a + i === pick ? 'selected' : ''}>${a + i}</option>`,
  ).join('');
export async function api(path, body, token) {
  let res;
  try {
    res = await fetch('/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: 'Bearer ' + token }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("Can't reach the server. Check your connection.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong.'), { code: res.status });
  return data;
}
// Booking fields, used by guests and by staff
export function bookingFields(info) {
  return `<label>Guest name<input name="name" maxlength="60" required autocomplete="off"></label>
  <label>Email (optional)<input name="email" type="email" maxlength="120" autocomplete="off"></label>
  <label>Room<select name="type">${info.types.map((t) => `<option value="${esc(t.name)}">${esc(t.name)}, $${t.price / 100} a night</option>`).join('')}</select></label>
  <div class="two"><label>Check-in date<input name="date" type="date" required min="${info.today}" value="${info.today}"></label><label>Nights<select name="nights">${range(1, 14, 1)}</select></label>
  <label>Adults<select name="adults">${range(1, info.rules.adults, 1)}</select></label><label>Kids<select name="kids">${range(0, info.rules.kids, 0)}</select></label></div>`;
}
export function readBooking(form) {
  const d = Object.fromEntries(new FormData(form));
  for (const k of ['nights', 'adults', 'kids']) d[k] = Number(d[k]);
  return d;
}
