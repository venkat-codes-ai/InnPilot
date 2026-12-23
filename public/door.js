import { $, api, range, when } from './common.js';
let typed = '',
  timer;
const [room, qr] = location.hash.slice(1).split('.');
if (room && qr) {
  $('room').value = room;
  $('scan').hidden = false;
}
$('people').innerHTML = range(1, 6, 1);
$('keys').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 'Clear', 0, 'Open']
  .map((k) => `<button>${k}</button>`)
  .join('');
const pad = () => ($('pad').textContent = '•'.repeat(typed.length));
async function open(code) {
  typed = '';
  pad();
  try {
    const r = await api('door/open', { room: $('room').value.trim(), people: +$('people').value, ...code });
    $('led').className = r.open ? 'yes' : 'no';
    $('msg').textContent = r.message + (r.starts ? ` It starts ${when(r.starts, r.tz)}.` : '');
  } catch (e) {
    $('led').className = 'no';
    $('msg').textContent = e.message;
  }
  clearTimeout(timer);
  timer = setTimeout(() => ($('led').className = ''), 5000);
}
$('keys').addEventListener('click', (e) => {
  const k = e.target.closest('button')?.textContent;
  if (!k) return;
  if (k === 'Open')
    return typed.length === 6 ? open({ pin: typed }) : void ($('msg').textContent = 'Enter all 6 digits.');
  typed = k === 'Clear' ? '' : (typed + k).slice(0, 6);
  pad();
});
$('scan').addEventListener('click', () => open({ qr }));
