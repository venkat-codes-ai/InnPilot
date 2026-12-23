import { $, api, esc, when } from './common.js';
const box = $('stay'),
  link = () => location.hash.slice(1);
let last = '',
  lastChat = '';
function showChat(g) {
  $('chat').hidden = ['out', 'no'].includes(g.st);
  const s = JSON.stringify(g.chat);
  if (s === lastChat) return;
  lastChat = s;
  $('msgs').innerHTML = g.chat
    .map(
      (m) =>
        `<li><p class="mine">${esc(m.q)}</p><p class="reply"><span class="dim">${esc(m.who)}</span><br>${esc(m.a)}</p></li>`,
    )
    .join('');
}
function show({ chat, ...g }) {
  showChat({ chat, st: g.st });
  const s = JSON.stringify(g);
  if (s === last) return;
  last = s;
  const stay = `<p>${esc(g.type)}, ${g.adults} adult${g.adults > 1 ? 's' : ''}, ${g.kids} kid${g.kids === 1 ? '' : 's'}<br><span class="dim">${when(g.starts, g.tz)} to ${when(g.ends, g.tz)}</span></p>`;
  const err = '<p id="err" class="bad" role="alert"></p>';
  box.innerHTML = {
    id: () =>
      `<h2>Check your ID</h2>${stay}<p>Sample step. A real ID and selfie service connects here later.</p><form data-do="id"><label>Sample result<select name="sample"><option value="ok">Valid ID, age 34</option><option value="young">Valid ID, age 19</option><option value="face">Selfie doesn't match the ID</option></select></label>${err}<button class="main">Run ID check</button></form>`,
    help: () =>
      `<h2>We need a quick check</h2><p class="bad">${esc(g.why)}</p><p>Staff have been told and will help you. This page updates by itself.</p>`,
    sign: () =>
      `<h2>Sign the guest card</h2>${stay}<p class="dim">I agree to the guest limit, no smoking and damage charges.</p><form data-do="sign"><label>Type your full name to sign<input name="name" maxlength="60" required autocomplete="off" placeholder="${esc(g.name)}"></label>${err}<button class="main">Sign and get my key</button></form>`,
    wait: () =>
      `<h2>You're checked in</h2>${stay}<p>Your room number and code will appear here on your check-in day, when your room is clean. This page updates by itself.</p>`,
    key: () =>
      `<div><span class="dim">Your room</span><div class="big">${esc(g.room)}</div></div>${stay}<div id="qr"></div><div><p class="dim">Door PIN</p><div class="pin">${g.pin}</div></div><form data-do="checkout">${g.demo ? `<a class="btn main" href="/door#${esc(g.room)}.${g.qr}" target="_blank" rel="noopener">Try it on the door simulator</a>` : ''}${err}<button>Check out</button></form>`,
    out: () => '<h2>Stay ended</h2><p>Your code no longer works. Thanks for staying.</p>',
    no: () => '<h2>Booking cancelled</h2><p>Please contact the motel if you need help.</p>',
  }[g.st]();
  if (g.st === 'key') {
    if (window.qrcode) {
      const q = window.qrcode(0, 'M');
      q.addData(g.qr);
      q.make();
      $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    } else $('qr').textContent = "QR couldn't load. Use the PIN.";
  }
}
async function load() {
  try {
    show(await api('guest', null, link()));
  } catch (e) {
    if (!last || e.code === 404) {
      last = '';
      $('chat').hidden = true;
      box.innerHTML = `<h2>Can't open this booking</h2><p class="bad">${esc(e.message)}</p>`;
    }
  }
}
box.addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = e.target.querySelector('button');
  b.disabled = true;
  try {
    show(await api('guest/' + e.target.dataset.do, Object.fromEntries(new FormData(e.target)), link()));
  } catch (x) {
    $('err').textContent = x.message;
  } finally {
    b.disabled = false;
  }
});
$('ask').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target,
    b = f.querySelector('button');
  b.disabled = true;
  $('askerr').textContent = '';
  try {
    show(await api('guest/ask', Object.fromEntries(new FormData(f)), link()));
    f.reset();
    $('msgs').lastElementChild?.scrollIntoView({ block: 'nearest' });
  } catch (x) {
    $('askerr').textContent = x.message;
  } finally {
    b.disabled = false;
  }
});
addEventListener('hashchange', () => {
  last = '';
  load();
});
load();
setInterval(() => document.hidden || load(), 10000);
