import { $, api, bookingFields, esc, readBooking, when } from './common.js';
const app = $('app'),
  names = {
    id: 'Waiting for ID',
    help: 'Needs help',
    sign: 'Waiting for signature',
    wait: 'Waiting for room',
    key: 'Code active',
    out: 'Checked out',
    no: 'Cancelled',
  };
let last = '',
  timer;
const fail = (e) => {
  $('err').textContent = e?.message || '';
};
const btn = (t, d) => `<button data-act="${esc(JSON.stringify(d))}">${t}</button>`;

async function login() {
  clearInterval(timer);
  last = '';
  const { setup } = await api('staff/ready');
  $('sub').textContent = setup ? 'Create the first owner account.' : 'Please sign in.';
  app.innerHTML = `<form class="small" data-form="${setup ? 'setup' : 'login'}">${setup ? '<label>Setup key (from your settings file)<input name="key" type="password" required autocomplete="off"></label>' : ''}
    <label>Username<input name="user" required maxlength="40" autocomplete="username" autocapitalize="none"></label><label>Password${setup ? ' (12 or more characters)' : ''}<input name="password" type="password" required autocomplete="${setup ? 'new' : 'current'}-password"></label><button class="main">${setup ? 'Create owner account' : 'Sign in'}</button></form>`;
}
async function frame() {
  // fixed parts: drawn once so forms keep their text
  const [info, s] = [await api('info'), await api('staff/state')];
  app.innerHTML = `<div class="stack"><div class="row head"><p id="now"></p><div class="row"><span id="clock"></span><a class="btn" href="/door" target="_blank" rel="noopener">Door simulator</a><button data-form="logout">Sign out</button></div></div>
    <div id="help" aria-live="polite"></div><h2>Rooms</h2><div class="rooms" id="rooms"></div>
    <h2>Guests</h2><div id="link" role="status"></div><table><thead><tr><th>Guest<th>Room<th>Stay<th>Status<th>Action</tr></thead><tbody id="list"></tbody></table>
    <div class="duo"><div><h2>Activity log</h2><ul id="log" tabindex="0" aria-label="Activity log"></ul></div><div class="stack">
    <h2>Add a booking</h2><form data-form="bookings">${bookingFields(info)}<label>Booked through<input name="src" value="Travel site" maxlength="40"></label><button class="main">Add booking</button></form>
    ${
      s.me.role === 'owner'
        ? `<h2>Rules</h2><form data-form="rules"><label>Minimum age<input name="age" type="number" min="18" max="25" value="${s.rules.age}"></label><label>Maximum adults<input name="adults" type="number" min="1" max="6" value="${s.rules.adults}"></label><label>Maximum kids<input name="kids" type="number" min="0" max="6" value="${s.rules.kids}"></label><button>Save rules</button></form>
    <h2>Add staff</h2><form data-form="users"><label>Username<input name="user" maxlength="40" required autocomplete="off" autocapitalize="none"></label><label>Password (12 or more characters)<input name="password" type="password" required autocomplete="new-password"></label><button>Add staff account</button></form>`
        : ''
    }</div></div></div>`;
  $('sub').textContent = `Signed in as ${s.me.user}.`;
  draw(s);
  clearInterval(timer);
  timer = setInterval(() => document.hidden || refresh(), 10000);
}
function draw(s) {
  $('now').innerHTML = `${s.demo ? 'Test clock' : 'Motel time'}: <b>${when(s.now, s.tz)}</b>`;
  $('clock').innerHTML = s.demo
    ? `<span class="row">${btn('1 hour later', { do: 'clock', hours: 1 })}${btn('Reset clock', { do: 'clock', hours: 0 })}</span>`
    : '';
  const { now, ...rest } = s,
    key = JSON.stringify(rest);
  if (key === last) return;
  last = key;
  const asks = [];
  for (const b of s.bookings) {
    if (b.st === 'help')
      asks.push([
        `<b>${esc(b.name)}</b> needs help: ${esc(b.why)}`,
        (b.young ? '' : btn('Approve after a check', { do: 'approve', id: b.id })) +
          btn('Cancel booking', { do: 'cancel', id: b.id }),
      ]);
    if (b.over && b.st === 'key')
      asks.push([
        `<b>Room ${esc(b.room)}</b>: ${b.over} people counted, ${b.adults + b.kids} booked. Check first, counts can be wrong.`,
        btn('Mark as checked', { do: 'seen', id: b.id }),
      ]);
  }
  for (const r of s.rooms)
    if (r.tries >= 5)
      asks.push([
        `<b>Room ${esc(r.n)}</b>: keypad locked after 5 wrong tries.`,
        btn('Reset keypad', { do: 'unlock', room: r.n }),
      ]);
  $('help').innerHTML =
    asks.map((a) => `<div class="ask"><p>${a[0]}</p><div class="row">${a[1]}</div></div>`).join('') ||
    '<p class="good">No guests need help right now.</p>';
  $('rooms').innerHTML = s.rooms
    .map((r) => {
      const b = s.bookings.find((b) => b.room === r.n && b.st === 'key');
      return `<div class="room ${b ? 'used' : r.clean ? '' : 'dirty'}"><b>${esc(r.n)}</b><span class="dim">${esc(r.type)}</span>${b ? `<span>${now < b.starts ? 'Reserved' : 'Occupied'}</span><span>${esc(b.name)}</span>` : r.clean ? '<span>Ready</span>' : `<span>Needs cleaning</span>${btn('Mark clean', { do: 'clean', room: r.n })}`}</div>`;
    })
    .join('');
  $('list').innerHTML =
    s.bookings
      .map(
        (b) =>
          `<tr><td data-l="Guest"><span>${esc(b.name)}<br><span class="dim">${esc(b.src)}</span></span><td data-l="Room">${esc(b.room || 'Not yet')}<td data-l="Stay">${when(b.starts, s.tz)} to ${when(b.ends, s.tz)}<td data-l="Status">${names[b.st]}<td data-l="Action"><span class="row">${b.st === 'key' ? btn('New code', { do: 'newkey', id: b.id }) + btn('Check out', { do: 'checkout', id: b.id }) : ['out', 'no'].includes(b.st) ? 'None' : btn('Cancel', { do: 'cancel', id: b.id })}${['out', 'no'].includes(b.st) ? '' : btn('New guest link', { do: 'link', id: b.id })}</span></tr>`,
      )
      .join('') || '<tr><td data-l="">No bookings yet.</td></tr>';
  $('log').innerHTML =
    s.log
      .map((l) => `<li><span class="dim">${when(l.at, s.tz)}, ${esc(l.who)}</span><br>${esc(l.text)}</li>`)
      .join('') || '<li>Nothing yet.</li>';
}
async function refresh() {
  try {
    draw(await api('staff/state'));
  } catch (e) {
    if (e.code === 401) login().catch(fail);
    else fail(e);
  }
}
function showLink(link) {
  const url = `${location.origin}/guest#${link}`;
  $('link').innerHTML =
    `<div class="ask"><p>Guest link, shown once. Send it only to this guest.</p><div class="row"><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Open guest page</a><button id="copy">Copy link</button></div></div>`;
  $('copy').onclick = () =>
    navigator.clipboard.writeText(url).then(
      () => ($('copy').textContent = 'Copied'),
      () => fail(new Error("Couldn't copy. Open the guest page and copy its address.")),
    );
  $('link').scrollIntoView({ block: 'center' });
}
app.addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-act],button[data-form]');
  if (!b) return;
  fail();
  b.disabled = true;
  try {
    if (b.dataset.form) {
      await api('staff/logout', {});
      return await login();
    }
    const r = await api('staff/action', JSON.parse(b.dataset.act));
    if (r.link) showLink(r.link);
    await refresh();
  } catch (x) {
    fail(x);
  } finally {
    b.disabled = false;
  }
});
app.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target,
    k = f.dataset.form,
    b = f.querySelector('button');
  fail();
  b.disabled = true;
  try {
    const d = Object.fromEntries(new FormData(f));
    if (k === 'setup' || k === 'login') {
      await api('staff/' + k, d);
      return await frame();
    }
    if (k === 'rules')
      await api('staff/action', { do: 'rules', age: +d.age, adults: +d.adults, kids: +d.kids });
    else {
      const r = await api('staff/' + k, k === 'bookings' ? readBooking(f) : d);
      f.reset();
      if (r.link) showLink(r.link);
    }
    await refresh();
  } catch (x) {
    fail(x);
  } finally {
    b.disabled = false;
  }
});
frame().catch((e) => (e.code === 401 ? login().catch(fail) : fail(e)));
