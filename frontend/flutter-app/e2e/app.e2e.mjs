import puppeteer from 'puppeteer-core';
import path from 'node:path';
import fs from 'node:fs';

const out = path.join(import.meta.dirname, 'screens');
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const step = (s) => console.log('OK', s);

async function phone(name) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 800, deviceScaleFactor: 1 });
  page.who = name;
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message.slice(0, 600)}`));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|tile\.openstreetmap|ERR_/.test(m.text()) && errors.push(`${name} console: ${m.text().slice(0, 400)}`));
  page.on('dialog', (d) => d.accept());
  await page.goto('http://localhost:3200/', { waitUntil: 'load' });
  return page;
}
// Smallest accessible element containing the text
const locate = (page, text, exact) => page.evaluate((t, exact) => {
  const host = document.querySelector('flt-semantics-host');
  if (!host) return null;
  let best = null;
  for (const el of host.querySelectorAll('*')) {
    const s = (el.getAttribute('aria-label') || (el.matches('input,textarea') ? '' : el.textContent) || '').trim();
    if (exact ? s !== t : !s.includes(t)) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const area = r.width * r.height;
    if (!best || area < best.area - 1) best = { area, x: r.x + r.width / 2, y: r.y + r.height / 2, top: r.top, bottom: r.bottom };
  }
  return best;
}, text, exact);
const dump = (page) => page.evaluate(() => [...document.querySelectorAll('flt-semantics-host *')]
  .filter((e) => !e.children.length || e.getAttribute('aria-label'))
  .map((e) => `${e.getAttribute('aria-label') || e.textContent}`).filter(Boolean).join(' | ').slice(0, 1800));
const shot = (page, n) => page.screenshot({ path: path.join(out, `${n}.png`) });
async function see(page, text, { exact = false, timeout = 20000 } = {}) {
  for (const end = Date.now() + timeout; Date.now() < end; await sleep(150)) {
    const b = await locate(page, text, exact);
    if (b) return b;
  }
  await shot(page, `FAIL-${page.who}`);
  throw new Error(`${page.who}: "${text}" not found. Screen: ${await dump(page)}`);
}
async function steady(page, text, exact) { // waits until the element stops moving
  let last = await locate(page, text, exact);
  for (let i = 0; i < 12; i++) {
    await sleep(250);
    const now = await locate(page, text, exact);
    if (now && last && Math.abs(now.y - last.y) < 1 && Math.abs(now.x - last.x) < 1) return now;
    last = now;
  }
  return last;
}
async function find(page, text, exact) { // scrolls if needed
  for (let i = 0; i < 16; i++) {
    const first = i ? await locate(page, text, exact) : await see(page, text, { exact, timeout: 3000 }).catch(() => null);
    const b = first && (await steady(page, text, exact));
    if (b && b.y > 70 && b.y < 700) return b;
    await page.mouse.move(8, 400);
    await page.mouse.wheel({ deltaY: b && b.y < 70 ? -250 : 250 });
    await sleep(350);
  }
  return see(page, text, { exact, timeout: 1500 });
}
async function tap(page, text, exact = true) {
  const b = await find(page, text, exact);
  await page.mouse.click(b.x, b.y);
  await sleep(500);
}
async function tapFixed(page, text, exact = true) {
  const b = await see(page, text, { exact });
  await page.mouse.click(b.x, b.y);
  await sleep(700);
}
async function tapLargest(page, text) {
  const b = await page.evaluate((t) => {
    let best = null;
    for (const el of document.querySelector('flt-semantics-host').querySelectorAll('*')) {
      const s = (el.getAttribute('aria-label') || el.textContent || '').trim();
      if (s !== t) continue;
      const r = el.getBoundingClientRect();
      if (r.width && (!best || r.width * r.height > best.a)) best = { a: r.width * r.height, x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }
    return best;
  }, text);
  if (!b) throw new Error('no ' + text);
  await page.mouse.click(b.x, b.y);
  await sleep(700);
}
async function fill(page, label, value) {
  const b = await find(page, label, false);
  await page.mouse.click(b.x, b.y);
  await sleep(250);
  await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control');
  await page.keyboard.type(value, { delay: 6 });
  await sleep(150);
}
async function tapUntil(page, text, expected, exact = false) {
  for (let i = 0; i < 4; i++) {
    await tap(page, text, exact);
    if (await see(page, expected, { timeout: 4000 }).then(() => true, () => false)) return;
  }
  throw new Error('' + page.who + ': tapping "' + text + '" did not open "' + expected + '"');
}
const gone = async (page, text, timeout = 8000) => {
  for (const end = Date.now() + timeout; Date.now() < end; await sleep(200)) if (!(await locate(page, text, false))) return;
  throw new Error(`${page.who}: "${text}" is still on the screen`);
};

const api = async (method, url, token, body) => (await (await fetch('http://localhost:5100/api/v1' + url, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) })).json()).data;
const stamp = String(Date.now()).slice(-7);

async function signIn(name, email, password) {
  const page = await phone(name);
  await see(page, 'Create account', { timeout: 90000 });
  await tap(page, 'Sign in');
  await fill(page, 'Email', email);
  await fill(page, 'Password', password);
  await tapLargest(page, 'Sign in');
  return page;
}

let failed = false;
try {
  // ---- Customer signs up
  const c = await phone('customer');
  await see(c, 'Create account', { timeout: 90000 });
  await shot(c, '01-welcome');
  await tap(c, 'Create account');
  await see(c, 'How will you use AutoAssist');
  await shot(c, '02-role');
  await tap(c, 'Continue');
  await see(c, 'Customer account');
  await fill(c, 'Full name', 'Hamid Khan');
  await fill(c, 'Email', `hamid${stamp}@example.com`);
  await fill(c, 'Mobile number', `0333 ${stamp}`);
  await fill(c, 'Password, at least 8', 'secret-pass-1');
  await fill(c, 'Repeat the password', 'secret-pass-2');
  await tap(c, 'I accept the', false);
  await tap(c, 'Create account', true).catch(() => {});
  await see(c, 'not the same'); step('sign-up checks the repeated password');
  await fill(c, 'Repeat the password', 'secret-pass-1');
  await tap(c, 'Create account');
  await see(c, 'Hello, Hamid'); await shot(c, '03-home'); step('customer signed up and sees home');

  // ---- Mechanic signs in with the demo account
  const m = await signIn('mechanic', 'mechanic@autoassist.com', 'mechanic123');
  await see(m, 'Find jobs'); step('mechanic signed in');

  // ---- Customer sends a request
  await tapFixed(c, 'New request');
  await see(c, 'What is the problem?');
  await tap(c, 'Brakes');
  await tap(c, 'Squeaking');
  await tap(c, 'Sometimes');
  await shot(c, '04-problem');
  await tap(c, 'Next');
  await see(c, 'Which car needs help?');
  await fill(c, 'Company', 'Toyota');
  await c.keyboard.press('Escape'); await sleep(300);
  await fill(c, 'Car model', 'Corolla');
  await fill(c, 'Year', '2019');
  await fill(c, 'Number plate', `LEA-${stamp.slice(-4)}`);
  await tap(c, 'Next');
  await see(c, 'Where are you, and what will you pay');
  await tap(c, 'Next'); await see(c, 'Please tell us where you are'); step('the address is required');
  await fill(c, 'Address', 'House 12, Johar Town, Lahore');
  for (let i = 0; i < 10; i++) { await tap(c, '+500', true); }
  await shot(c, '05-place');
  await tap(c, 'Next');
  await see(c, 'Check and send');
  await shot(c, '06-review');
  await tap(c, 'Find mechanics');
  await see(c, 'Waiting for offers'); await shot(c, '07-waiting'); step('request sent');

  // ---- Mechanic sees it, without the address, and accepts the price
  await tapFixed(m, 'Find jobs').catch(() => {});
  await see(m, 'Corolla', { timeout: 20000 });
  const found = await dump(m);
  if (/Johar Town/.test(found) && /0333/.test(found)) throw new Error('private details visible before booking');
  await shot(m, '08-mechanic-jobs');
  await tapUntil(m, 'Corolla', 'Your offer');
  await shot(m, '09-job-details');
  await tap(m, 'Accept Customer Price', false);
  await see(m, 'was sent'); step('mechanic accepted the price');

  // ---- Customer compares and books
  await see(c, '1 mechanic sent an offer', { timeout: 20000 });
  await shot(c, '10-offers');
  await tap(c, 'Suggest another price');
  await see(c, 'Send price');
  await fill(c, 'Your price', '4500');
  await tapFixed(c, 'Send price');
  await see(c, 'You suggested'); step('customer suggested another price');
  await shot(m, '09b-counter-offer');
  await see(m, 'Agree to Rs. 4,500');
  await tap(m, 'Agree to', false);
  await see(m, 'You agreed'); step('mechanic agreed to the customer price');
  await see(c, 'Rs. 4,500', { timeout: 20000 });
  await tap(c, 'Accept', true);
  await tapFixed(c, 'Book', true);
  await see(c, 'Start code'); await shot(c, '11-booked'); step('customer booked the mechanic');

  // ---- Mechanic works through the steps
  await see(m, 'Confirm the booking', { timeout: 20000 });
  await shot(m, '12-job');
  await tap(m, 'Confirm the booking');
  await tap(m, 'The car is at my workshop');
  await see(m, 'Ask the customer for the start code');
  const code = (await dump(c)).match(/Start code[^0-9]*(\d{4})/)?.[1] || (await dump(c)).match(/(\d{4})/)?.[1];
  if (!code) throw new Error('no start code on the customer screen: ' + await dump(c));
  await fill(m, 'Start code', code);
  await tap(m, 'Start the inspection');
  await see(m, 'Start the repair'); step('start code accepted');
  await tap(m, 'Ask for an extra cost');
  await see(m, 'Ask the customer');
  await fill(m, 'Extra labour', '500');
  await fill(m, 'Extra parts', '1000');
  await fill(m, 'Why is it needed', 'The brake disc is worn out');
  await tap(m, 'Ask the customer');
  await see(m, 'Waiting for the customer');
  await see(c, 'The mechanic asks for an extra cost', { timeout: 20000 });
  await shot(c, '13-extra');
  await tap(c, 'Approve Rs. 6,000', false);
  await see(c, 'Rs. 6,000'); step('extra cost approved by the customer');
  await tap(m, 'Start the repair');
  await tap(m, 'The repair is done');
  await fill(m, 'What was the fault', 'Front brake disc and pads were worn');
  await tapFixed(m, 'Finish the job');
  await see(m, 'Invoice'); step('repair done and invoice made');

  // ---- Payment and reviews
  await see(c, 'I paid', { timeout: 20000 });
  await tap(c, 'I paid', false);
  await see(c, 'Waiting for the mechanic to confirm your payment');
  await tap(m, 'I received', false);
  await tapFixed(m, 'Yes');
  await see(m, 'Paid'); step('cash payment confirmed');
  await shot(m, '14-paid');
  // The step timeline always lists "Paid and closed", so wait for the payment message to go first
  await gone(c, 'Waiting for the mechanic to confirm your payment', 20000);
  await see(c, 'Paid and closed');
  await tap(c, '5 stars', false);
  await tap(c, 'Send review');
  await see(c, 'Your review'); step('customer reviewed');

  // ---- Car check, repair history and spare parts
  await tapFixed(c, 'Back').catch(() => {});
  await tapFixed(c, 'Home');
  await tap(c, 'Check my car', false);
  await see(c, 'What is happening');
  await tap(c, 'Brakes squeaking');
  await tap(c, 'Check', true);
  await see(c, 'Possible causes'); await shot(c, '16-car-check'); step('car check shows possible causes');
  await tap(c, 'Find mechanics');
  await see(c, 'What is the problem?'); step('car check leads to a request');
  await tapFixed(c, 'Back');
  await tap(c, 'Repair history', false);
  await see(c, 'Front brake disc and pads were worn');
  await see(c, 'Total spent'); await shot(c, '17-history'); step('repair history shows the fault and the cost');
  await tapFixed(c, 'Back');
  const seller = await api('POST', '/auth/login', null, { email: 'customer2@autoassist.com', password: 'customer456' });
  await api('POST', '/parts', seller.token, { title: 'Corolla brake pads', description: 'Front set, still boxed', category: 'Brakes', condition: 'NEW', price: 4000, compatibleMakes: 'Toyota', compatibleModels: 'Corolla' });
  await tap(c, 'Spare parts', false);
  await see(c, 'Corolla brake pads'); await shot(c, '18-parts');
  await tap(c, 'Corolla brake pads', false);
  await tap(c, 'Ask to buy');
  await fill(c, 'Delivery address', 'House 12, Johar Town, Lahore');
  await tapFixed(c, 'Next');
  await see(c, 'was sent to the seller'); step('customer asked to buy a part');
  const [order] = await api('GET', '/parts/orders/my', seller.token);
  await api('PATCH', `/parts/orders/${order._id}/status`, seller.token, { status: 'CONFIRMED' });
  await tapFixed(c, 'Back');
  await tapFixed(c, 'Orders', false);
  await see(c, 'Accepted'); await shot(c, '19-order'); step('the seller accepted the order');
  await tapFixed(c, 'Back');

  // ---- Tour of the other screens (each one is a screenshot for the design board)
  const snap = async (page, name, fn) => {
    try { await fn(); await sleep(900); await shot(page, name); console.log('SHOT', name); }
    catch (e) { console.log('SKIP', name, String(e.message).slice(0, 140)); }
  };
  const back = (page) => tapFixed(page, 'Back').catch(() => {});
  // One message from the mechanic, so that the chat screens have something to show
  try {
    const login = await api('POST', '/auth/login', null, { email: 'mechanic@autoassist.com', password: 'mechanic123' });
    const mine = (await api('GET', '/bids/my', login.token)).find((o) => o.status === 'ACCEPTED');
    await api('POST', '/chat', login.token, { conversationId: `req_${mine.requestId._id}_${login.user.id}`, text: 'Thank you. The brakes are fixed and tested.' });
  } catch (e) { console.log('no chat message', e.message); }
  await back(c);
  await snap(c, '20-my-requests', () => tapFixed(c, 'My requests'));
  await snap(c, '21-request-finished', async () => { await tap(c, 'Past', true); await tap(c, 'Corolla', false); await see(c, 'Paid'); });
  await back(c);
  await snap(c, '22-messages', () => tapFixed(c, 'Messages'));
  await snap(c, '23-chat', async () => { await tap(c, 'Tariq', false); await see(c, 'Write a message'); });
  await back(c);
  await snap(c, '24-account', () => tapFixed(c, 'Account'));
  for (const [file, label] of [['25-profile', 'Profile'], ['26-invoices', 'My invoices'], ['27-notification-settings', 'Notification settings'], ['28-support', 'Help and support'], ['29-password', 'Password'], ['30-contact-check', 'Confirm your contact details'], ['31-terms', 'Terms']]) {
    await snap(c, file, () => tap(c, label, false));
    await back(c);
  }
  await snap(c, '32-garage', async () => { await tapFixed(c, 'Home'); await tap(c, 'My garage', false); });
  await snap(c, '33-vehicle-form', () => tap(c, 'Corolla', false));
  await back(c); await back(c); await back(c);
  await snap(c, '34-notifications', async () => { await tapFixed(c, 'Home'); await tapFixed(c, 'Notifications', false); });
  await back(c);
  await snap(c, '35-emergency', async () => { await tapFixed(c, 'Home'); await tap(c, 'Roadside emergency', false); await see(c, 'not the police'); });
  await back(c);
  await back(m); await back(m);
  await snap(m, '40-mechanic-find-jobs', () => tapFixed(m, 'Find jobs'));
  await snap(m, '41-mechanic-my-offers', () => tapFixed(m, 'My offers'));
  await snap(m, '42-mechanic-active-jobs', () => tapFixed(m, 'Active jobs'));
  await snap(m, '43-mechanic-account', () => tapFixed(m, 'Account'));
  await snap(m, '44-mechanic-earnings', () => tap(m, 'My earnings', false));
  // A mechanic who has not applied yet, and one who waits for approval
  const w = await phone('welcome');
  await see(w, 'Create account', { timeout: 60000 });
  await snap(w, '01b-sign-in', () => tap(w, 'Sign in'));
  await snap(w, '01c-forgot-password', () => tap(w, 'Forgot password?'));
  const mail = `new-mechanic${stamp}@example.com`;
  const reg = await api('POST', '/auth/register', null, { name: 'Imran Butt', email: mail, password: 'secret-pass-1', phone: `0345 ${stamp}`, role: 'MECHANIC', acceptedTerms: true });
  const x = await signIn('newmechanic', mail, 'secret-pass-1');
  await snap(x, '45-mechanic-application', () => see(x, 'Become a verified mechanic'));
  const png = fs.readFileSync(path.join(import.meta.dirname, 'photo.png'));
  const up = async (purpose) => (await (await fetch(`http://localhost:5100/api/v1/files?purpose=${purpose}`, { method: 'POST', headers: { Authorization: `Bearer ${reg.token}`, 'Content-Type': 'application/octet-stream' }, body: png })).json()).data.id;
  await api('POST', '/auth/mechanic-verification', reg.token, { cnic: `3520${stamp}123`.slice(0, 13), avatarId: await up('AVATAR'), documents: [{ kind: 'CNIC_FRONT', fileId: await up('IDENTITY') }, { kind: 'CNIC_BACK', fileId: await up('IDENTITY') }, { kind: 'CNIC_SELFIE', fileId: await up('IDENTITY') }, { kind: 'WORKSHOP_PHOTO', fileId: await up('IDENTITY') }], address: 'Gulberg III, Lahore', experienceYears: 6, serviceCategories: ['BRAKE_SERVICE'], serviceRadiusKm: 20, workMode: 'MOBILE', coordinates: [74.3, 31.5] });
  const y = await signIn('pendingmechanic', mail, 'secret-pass-1');
  await snap(y, '46-mechanic-pending', () => see(y, 'We are checking your application'));
  // ---- Urdu  await tapFixed(c, 'Home').catch(() => {});
  await tapFixed(c, 'Account');
  await tap(c, 'اردو', false);
  await see(c, 'اکاؤنٹ');
  await shot(c, '15-urdu');
  step('Urdu on screen');
} catch (e) {
  failed = true;
  console.log('FAILED', e.message);
} finally {
  console.log('browser errors:', errors.length ? [...new Set(errors)].join('\n') : 'none');
  await browser.close();
  process.exit(failed ? 1 : 0);
}
