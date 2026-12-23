import { reportHtml, reportTips } from './report.js';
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
  const { setup, demo } = await api('staff/ready');
  $('sub').textContent = setup ? 'Create the first owner account.' : 'Please sign in.';
  app.innerHTML = `<form class="small" data-form="${setup ? 'setup' : 'login'}">${setup ? '<label>Setup key (from your settings file)<input name="key" type="password" required autocomplete="off"></label>' : ''}
    <label>Username<input name="user" required maxlength="40" autocomplete="username" autocapitalize="none"></label><label>Password${setup ? ' (12 or more characters)' : ''}<input name="password" type="password" required autocomplete="${setup ? 'new' : 'current'}-password"></label><button class="main">${setup ? 'Create owner account' : 'Sign in'}</button></form>${demo ? '<div class="small stack demo"><h2>Just looking?</h2><p>Open the dashboard with sample guests. Everyone shares this demo, so use made-up details only. It resets every day.</p><button data-form="demo">Explore the demo</button></div>' : ''}`;
}
async function frame() {
  // fixed parts: drawn once so forms keep their text
  const [info, s] = [await api('info'), await api('staff/state')];
  app.innerHTML = `<div class="stack"><div class="row head"><p id="now"></p><div class="row"><span id="clock"></span><a class="btn" href="/door" target="_blank" rel="noopener">Door simulator</a><button data-form="logout">Sign out</button></div></div>
    <div id="help" aria-live="polite"></div><div id="asks" aria-live="polite"></div><h2>Rooms</h2><div class="rooms" id="rooms"></div>
    <h2>Guests</h2><div id="link" role="status"></div><table><thead><tr><th>Guest<th>Room<th>Stay<th>Status<th>Action</tr></thead><tbody id="list"></tbody></table>
    <div class="duo"><div><h2>Activity log</h2><ul id="log" tabindex="0" aria-label="Activity log"></ul></div><div class="stack">
    <h2>Add a booking</h2><form data-form="bookings">${bookingFields(info)}<label>Booked through<input name="src" value="Travel site" maxlength="40"></label><button class="main">Add booking</button></form>
</div></div>
    <details id="report"><summary>Reports</summary><div class="stack" id="numbers"></div></details>
    <details><summary>Settings</summary><div class="cards">${
      s.me.role === 'owner'
        ? `<section class="stack"><h2>Rules</h2><form data-form="rules"><label>Minimum age<input name="age" type="number" min="18" max="25" value="${s.rules.age}"></label><label>Maximum adults<input name="adults" type="number" min="1" max="6" value="${s.rules.adults}"></label><label>Maximum kids<input name="kids" type="number" min="0" max="6" value="${s.rules.kids}"></label><label>Days to keep guest details after a stay<input name="keep" type="number" min="1" max="730" value="${s.rules.keep}"></label><button>Save rules</button></form></section>
    <section class="stack"><h2>Assistant answers</h2><p class="dim">${s.ai ? 'AI is on. It answers only from this list.' : 'AI is off. Guests get the saved answer that matches their words.'}</p><form data-form="fact"><label>Topic<input name="topic" maxlength="40" required placeholder="Pool"></label><label>Words guests may use<input name="words" maxlength="200" required placeholder="pool swim swimming"></label><label>Answer<input name="text" maxlength="300" required placeholder="The pool is open from 9 AM to 8 PM."></label><button>Save answer</button></form><ul class="plain" id="facts"></ul></section>
    <section class="stack"><h2>Staff accounts</h2><form data-form="users"><label>Username<input name="user" maxlength="40" required autocomplete="off" autocapitalize="none"></label><label>Password (12 or more characters)<input name="password" type="password" required autocomplete="new-password"></label><button>Add staff account</button></form><ul class="plain" id="team"></ul></section>`
        : ''
    }${s.me.role === 'demo' ? '<p>The owner can change rules, assistant answers and staff accounts here. The demo account can only look at the rest of the dashboard and use it.</p>' : `<section class="stack"><h2>Change my password</h2><form data-form="password"><label>Current password<input name="old" type="password" required autocomplete="current-password"></label><label>New password (12 or more characters)<input name="password" type="password" required autocomplete="new-password"></label><button>Change password</button><p id="done" class="good" role="status"></p></form></section>`}</div></details></div>`;
  $('report').addEventListener('toggle', () => loadReport().catch(fail));
  reportTips($('numbers'));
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
  drawQuestions(s.questions, s.tz);
  if (s.facts) {
    $('facts').innerHTML = s.facts
      .map(
        (f) =>
          `<li><p><b>${esc(f.topic)}</b><br>${esc(f.text)}</p>${btn('Delete', { do: 'nofact', topic: f.topic })}</li>`,
      )
      .join('');
    $('team').innerHTML = s.team
      .map(
        (p) =>
          `<li><p>${esc(p.user)} <span class="dim">${esc(p.role)}</span></p>${p.role === 'owner' ? '' : btn('Remove', { do: 'nostaff', staff: p.id })}</li>`,
      )
      .join('');
  }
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
// Adds and removes single questions, so a half-typed reply is never lost.
function drawQuestions(list, tz) {
  const old = new Map([...$('asks').children].map((el) => [+el.dataset.q, el]));
  for (const q of list) {
    if (old.delete(q.id)) continue;
    const el = document.createElement('form');
    el.className = 'ask';
    el.dataset.form = 'answer';
    el.dataset.q = q.id;
    el.innerHTML = `<p>${q.urgent ? '<b class="bad">URGENT</b> ' : ''}<b>${esc(q.name)}</b>${q.room ? `, room ${esc(q.room)}` : ''} <span class="dim">${when(q.at, tz)}</span><br>${esc(q.q)}</p><div class="row"><input name="text" maxlength="500" required autocomplete="off" aria-label="Reply to ${esc(q.name)}" placeholder="Type a reply"><button>Send reply</button></div>`;
    if (q.urgent) $('asks').prepend(el);
    else $('asks').append(el);
  }
  for (const el of old.values()) el.remove();
}
async function loadReport() {
  if ($('report').open) $('numbers').innerHTML = reportHtml(await api('staff/report'));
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
    if (b.dataset.form === 'demo') {
      await api('staff/demo', {});
      return await frame();
    }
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
      await api('staff/action', {
        do: 'rules',
        age: +d.age,
        adults: +d.adults,
        kids: +d.kids,
        keep: +d.keep,
      });
    else if (k === 'answer') await api('staff/action', { do: 'answer', q: +f.dataset.q, text: d.text });
    else if (k === 'fact') {
      await api('staff/action', { do: 'fact', ...d });
      f.reset();
    } else {
      const r = await api('staff/' + k, k === 'bookings' ? readBooking(f) : d);
      f.reset();
      if (r.link) showLink(r.link);
      if (k === 'password') $('done').textContent = 'Password changed. Other devices were signed out.';
    }
    await refresh();
  } catch (x) {
    fail(x);
  } finally {
    b.disabled = false;
  }
});
frame().catch((e) => (e.code === 401 ? login().catch(fail) : fail(e)));
