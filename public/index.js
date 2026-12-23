import { $, api, bookingFields, readBooking, esc } from './common.js';
const form = $('book');
let info;
try {
  info = await api('info');
  form.innerHTML = `${info.demo ? '<p class="bad">Demo only. Use made-up details. No real payment is taken.</p>' : ''}${bookingFields(info)}
    <p class="dim">The main guest must be ${info.rules.age} or older.</p><div class="total"><span>Total before tax</span><span id="total"></span></div><p id="err" class="bad" role="alert"></p><button class="main">Pay with sample card</button>`;
  $('tour').hidden = !info.demo;
  const total = () =>
    ($('total').textContent =
      '$' + (info.types.find((t) => t.name === form.type.value).price / 100) * form.nights.value);
  form.addEventListener('change', total);
  total();
} catch (e) {
  form.innerHTML = `<p class="bad">${esc(e.message)}</p>`;
}
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = form.querySelector('.main');
  b.disabled = true;
  $('err').textContent = '';
  // The private part comes after #, so it is not written to server logs.
  try {
    const { link } = await api('bookings', readBooking(form));
    location.href = '/guest#' + link;
  } catch (x) {
    $('err').textContent = x.message;
    b.disabled = false;
  }
});
