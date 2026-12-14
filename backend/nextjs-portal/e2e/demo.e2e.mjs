// The live demo, run in separate browser profiles (each is its own device, cookies and storage):
// customer, verified mechanic and admin, plus a new mechanic who registers and is approved.
//
// Needs: the API on :5000 with the demo data, started with
//   ANTHROPIC_API_KEY=test ANTHROPIC_BASE_URL=http://127.0.0.1:5099   (this script plays the language model there)
// and the website on :3000. Run: node e2e/demo.e2e.mjs
// puppeteer-core and Edge are the ones the mobile app's browser test already uses.
import http from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const appE2E = new URL('../../../frontend/flutter-app/e2e/', import.meta.url);
const puppeteer = createRequire(new URL('package.json', appE2E))('puppeteer-core');
const PHOTO = fileURLToPath(new URL('photo.png', appE2E));
const WEB = process.env.WEB_URL || 'http://localhost:3000';
const API = process.env.API_URL || 'http://localhost:5000/api/v1';
const EDGE = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

const errors = [];
const timings = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const step = (text) => console.log('OK', text);

// ---------- A stand-in for the language model: answers in the language it was asked in ----------
const llmCalls = [];
const languageOf = (text) =>
  /[\u0600-\u06FF]/.test(text) ? 'ur' : /\b(kya|hai|meri|mera|nahi|gari|gaari|kab|kahan|kaise)\b/i.test(text) ? 'roman' : 'en';
const llm = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const data = JSON.parse(body);
    llmCalls.push({ key: req.headers['x-api-key'], system: data.system, tools: data.tools.map((t) => t.name) });
    const last = data.messages.at(-1);
    const question = data.messages.filter((m) => typeof m.content === 'string').at(-1).content;
    const lang = languageOf(question);
    let reply;
    if (Array.isArray(last.content) && last.content[0]?.type === 'tool_result') {
      const rows = JSON.parse(last.content[0].content);
      const r = rows[0] || {};
      reply = {
        en: `Your request ${r.requestNumber} is ${r.status}.`,
        roman: `Aap ki request ${r.requestNumber} ka status ${r.status} hai.`,
        ur: `آپ کی درخواست ${r.requestNumber} کی صورتحال ${r.status} ہے۔`,
      }[lang];
    } else if (/status|request|درخواست/i.test(question)) {
      return res.end(JSON.stringify({ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'call1', name: 'get_my_requests', input: {} }] }));
    } else {
      reply = { en: 'Check the battery first.', roman: 'Pehle battery check karein.', ur: 'پہلے بیٹری چیک کریں۔' }[lang];
    }
    res.end(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: reply }] }));
  });
});
await new Promise((r) => llm.listen(5099, '127.0.0.1', r));

// ---------- Browser helpers ----------
const browser = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ['--enable-unsafe-swiftshader'] });

async function device(name, { width = 1280, height = 900, position } = {}) {
  const context = await browser.createBrowserContext();
  await context.overridePermissions(WEB, ['geolocation']);
  const page = await context.newPage();
  await page.setViewport({ width, height });
  if (position) await page.setGeolocation(position);
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message.slice(0, 400)}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource|tile\.openstreetmap|fonts\.g|ERR_|websocket|favicon/i.test(m.text())) {
      errors.push(`${name} console: ${m.text().slice(0, 300)}`);
    }
  });
  page.on('dialog', (d) => d.accept());
  return page;
}

const text = (page) => page.evaluate(() => document.body.innerText);
async function see(page, wanted, timeout = 15000) {
  try {
    await page.waitForFunction((t) => document.body.innerText.includes(t), { timeout }, wanted);
  } catch {
    throw new Error(`"${wanted}" not shown. Page: ${(await text(page)).slice(0, 1500)}`);
  }
}
/** Clicks the smallest visible element of this kind whose text contains (or equals) the words. */
async function click(page, selector, words, exact = false) {
  const done = await page.evaluate(
    (selector, words, exact) => {
      const all = [...document.querySelectorAll(selector)].filter((e) => {
        const t = (e.innerText || e.getAttribute('aria-label') || '').trim();
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && !e.disabled && (exact ? t === words : t.includes(words));
      });
      all.sort((a, b) => a.innerText.length - b.innerText.length);
      all[0]?.click();
      return !!all[0];
    },
    selector,
    words,
    exact
  );
  if (!done) {
    await page.screenshot({ path: fileURLToPath(new URL(`./failure-${Date.now()}.png`, import.meta.url)) }).catch(() => {});
    const buttons = await page.$$eval(selector, (all) => all.map((e) => `${e.innerText.trim().slice(0, 40)}${e.disabled ? '(disabled)' : ''}`));
    throw new Error(`No ${selector} "${words}" on ${page.url()}; found: ${JSON.stringify(buttons).slice(0, 1500)}`);
  }
}
async function fill(page, selector, value) {
  await page.waitForSelector(selector, { visible: true });
  await page.$eval(selector, (e) => {
    e.focus();
    e.select?.();
  });
  await page.keyboard.press('Backspace');
  await page.type(selector, String(value));
}
async function signIn(page, email, password, path = '/signin') {
  await page.goto(WEB + path, { waitUntil: 'networkidle2' });
  await fill(page, 'input[type=email]', email);
  await fill(page, 'input[type=password]', password);
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}), click(page, 'button', 'Sign in', true)]);
  await page.waitForFunction(() => !location.pathname.includes('signin') && !location.pathname.endsWith('/login'), { timeout: 20000 });
}
const token = (page) => page.evaluate(() => localStorage.getItem('autoassist_token'));
async function api(method, path, bearer, body) {
  const response = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(bearer && { Authorization: `Bearer ${bearer}` }) },
    body: body && JSON.stringify(body),
  });
  const json = await response.json();
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${json.message}`);
  return json.data;
}

const LAHORE = { latitude: 31.5102, longitude: 74.3487 };
try {
  // ---- 1. Three separate devices sign in
  const customer = await device('customer', { width: 420, height: 900, position: LAHORE });
  const mechanic = await device('mechanic');
  const admin = await device('admin');
  await Promise.all([
    signIn(customer, 'customer@autoassist.com', 'customer123'),
    signIn(mechanic, 'mechanic@autoassist.com', 'mechanic123'),
    signIn(admin, 'admin@autoassist.com', 'admin123', '/admin/login'),
  ]);
  step('customer, mechanic and admin signed in on three separate browser profiles');
  await mechanic.goto(WEB + '/dashboard/mechanic', { waitUntil: 'networkidle2' });
  if ((await text(mechanic)).includes('You are offline')) await click(mechanic, 'button', 'Go online');
  await admin.goto(WEB + '/admin/requests', { waitUntil: 'networkidle2' });

  // ---- 2. The customer sends a request with the live GPS position
  const marker = `Demo-${Date.now().toString(36)}`;
  await customer.goto(WEB + '/dashboard/user?request=new', { waitUntil: 'networkidle2' });
  await see(customer, 'Which car needs help?');
  if ((await text(customer)).includes('Corolla Altis')) await click(customer, 'form button', 'Corolla Altis');
  await click(customer, 'button[type=submit]', 'Next');
  await see(customer, 'What is the problem?');
  await click(customer, 'form button', 'Brakes');
  await click(customer, 'form button', 'Squeaking', true);
  await customer.type('textarea', `${marker} brakes squeak at low speed`);
  await click(customer, 'form button', 'Yes', true);
  await click(customer, 'button[type=submit]', 'Next');
  await see(customer, 'Where are you');
  if (!(await customer.$eval('input[placeholder="Street, area and city"]', (e) => e.value))) {
    await fill(customer, 'input[placeholder="Street, area and city"]', 'House 12, Gulberg III, Lahore');
  }
  await click(customer, 'form button', 'Add my GPS location');
  await see(customer, 'GPS location added');
  if (!(await customer.$eval('input[type=tel]', (e) => e.value))) await fill(customer, 'input[type=tel]', '03004128890');
  await fill(customer, 'input[aria-label="Your offer in rupees"]', 3000);
  const sentAt = Date.now();
  await click(customer, 'button[type=submit]', 'Find mechanics');
  await see(customer, 'Your request was sent to', 20000);
  const mine = await api('GET', '/requests?limit=20', await token(customer));
  const requestId = (mine.requests || mine).find((r) => r.description?.includes(marker))?._id;
  if (!requestId) throw new Error('the new request is not in the customer list');
  const request = await api('GET', `/requests/${requestId}`, await token(customer));
  if (request.location?.coordinates?.[1]?.toFixed(3) !== LAHORE.latitude.toFixed(3)) throw new Error('GPS position not stored');
  step(`customer sent ${request.requestNumber} with the live GPS position`);

  // ---- 3. The mechanic and the admin see it without reloading
  await see(mechanic, marker, 10000);
  timings.mechanicSawRequest = Date.now() - sentAt;
  step(`mechanic received it live in ${timings.mechanicSawRequest} ms`);
  await see(admin, request.requestNumber, 10000);
  timings.adminSawRequest = Date.now() - sentAt;
  step(`admin saw it live in ${timings.adminSawRequest} ms`);

  // ---- 4. The mechanic accepts the customer's price; the customer is told at once and books
  await click(mechanic, 'button', marker);
  await see(mechanic, 'Accept Rs.');
  const acceptedAt = Date.now();
  await click(mechanic, 'button', 'Accept Rs.');
  await see(mechanic, 'The customer will now choose a mechanic');
  await customer.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.innerText.trim() === 'Accept'), { timeout: 10000 });
  timings.customerSawAcceptance = Date.now() - acceptedAt;
  step(`customer saw the acceptance live in ${timings.customerSawAcceptance} ms`);
  await click(customer, 'button', 'Accept', true);
  await see(customer, 'Mechanic booked', 10000);
  step('customer booked the mechanic');

  // A second booking of the same request is refused
  const bids = await api('GET', `/bids/request/${requestId}`, await token(customer));
  const second = await fetch(`${API}/bids/accept`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token(customer)}` },
    body: JSON.stringify({ bidId: (bids.bids || bids)[0]._id }),
  });
  if (second.ok) throw new Error('the same request was booked twice');
  step(`booking the same request again is refused (${second.status})`);

  await admin.goto(WEB + `/admin/requests/${requestId}`, { waitUntil: 'networkidle2' });
  await see(admin, 'Mechanic booked');
  step('admin sees the booking');

  // ---- 5. The mechanic works through the job; all three screens follow
  const mechanicToken = await token(mechanic);
  const { startCode } = await api('GET', `/requests/${requestId}`, await token(customer));
  await api('PATCH', `/requests/${requestId}/status`, mechanicToken, { status: 'CONFIRMED' });
  await api('PATCH', `/requests/${requestId}/status`, mechanicToken, { status: 'ARRIVED' });
  await api('PATCH', `/requests/${requestId}/status`, mechanicToken, { status: 'INSPECTION', startCode });
  await api('PATCH', `/requests/${requestId}/status`, mechanicToken, { status: 'IN_PROGRESS' });
  await Promise.all([see(customer, 'Repair in progress', 10000), see(admin, 'Repair in progress', 10000)]);
  step('customer and admin saw "Repair in progress" live');
  const completedAt = Date.now();
  await api('PATCH', `/requests/${requestId}/status`, mechanicToken, { status: 'COMPLETED', confirmedFault: 'Front brake pads worn' });
  await Promise.all([see(customer, 'Repair done', 10000), see(admin, 'Repair done', 10000)]);
  timings.allSawCompletion = Date.now() - completedAt;
  await mechanic.goto(WEB + '/dashboard/mechanic/overview', { waitUntil: 'networkidle2' });
  const own = await api('GET', `/requests/${requestId}`, mechanicToken);
  if (own.status !== 'COMPLETED') throw new Error('mechanic does not see the completed job');
  step(`all three portals show the completed job (customer and admin within ${timings.allSawCompletion} ms)`);

  // ---- 6. The assistant: English, Urdu and Roman Urdu, with the real request status
  await customer.goto(WEB + '/dashboard/user', { waitUntil: 'networkidle2' });
  await click(customer, 'button', 'Open the assistant');
  const ask = async (question, expected) => {
    await customer.type('section[aria-label="AutoAssist assistant"] input', question);
    await click(customer, 'section[aria-label="AutoAssist assistant"] button[type=submit]', '');
    await see(customer, expected, 15000);
  };
  await ask('What is the status of my request?', `Your request ${request.requestNumber} is COMPLETED.`);
  await ask('meri request ka status kya hai?', `Aap ki request ${request.requestNumber} ka status COMPLETED hai.`);
  await ask('میری درخواست کی صورتحال کیا ہے؟', `آپ کی درخواست ${request.requestNumber} کی صورتحال COMPLETED ہے۔`);
  await ask('meri gari start nahi ho rahi', 'Pehle battery check karein.');
  if (llmCalls.some((c) => c.key !== 'test')) throw new Error('the key did not come from the server');
  if (!llmCalls.every((c) => /Roman Urdu/.test(c.system))) throw new Error('the system prompt is missing');
  step(`assistant answered in English, Urdu and Roman Urdu from real data (${llmCalls.length} model calls, key only on the server)`);

  // ---- 7. Language switch: Urdu right to left on every portal, kept after a reload
  for (const [name, page, wanted] of [['customer', customer, 'درخواست'], ['admin', admin, 'درخواست'], ['mechanic', mechanic, 'کام']]) {
    await click(page, 'button', 'اردو', true);
    await page.waitForFunction(() => document.documentElement.dir === 'rtl', { timeout: 5000 });
    await see(page, wanted);
    await page.reload({ waitUntil: 'networkidle2' });
    await page.waitForFunction(() => document.documentElement.dir === 'rtl', { timeout: 5000 });
    await see(page, wanted);
    await click(page, 'button', 'EN', true);
    await page.waitForFunction(() => document.documentElement.dir === 'ltr', { timeout: 5000 });
    step(`${name}: Urdu right to left, kept after reload, back to English`);
  }

  // ---- 8. A new mechanic registers, applies with all documents, and the admin approves live
  const newcomer = await device('new mechanic', { position: { latitude: 31.48, longitude: 74.3 } });
  const stamp = Date.now().toString().slice(-7);
  const email = `newmech${stamp}@example.com`;
  await api('POST', '/auth/register', null, {
    name: `Imran Test ${stamp}`, email, password: 'Mechanic-pass-123', phone: `0301${stamp}`, role: 'MECHANIC', acceptedTerms: true,
  });
  await signIn(newcomer, email, 'Mechanic-pass-123');
  await admin.goto(WEB + '/admin/mechanics', { waitUntil: 'networkidle2' });
  await newcomer.goto(WEB + '/dashboard/mechanic/verification', { waitUntil: 'networkidle2' });
  await see(newcomer, 'Become a verified mechanic');
  // Sending without photos is refused before anything leaves the browser
  await fill(newcomer, 'input[placeholder="35202-1234567-1"]', `35202${stamp}1`.slice(0, 13));
  await fill(newcomer, 'input[type=number][max="70"]', 6);
  await fill(newcomer, 'input[minlength="5"]', 'Plot 3, Township, Lahore');
  await newcomer.select('select', 'WORKSHOP');
  const workshopField = await newcomer.evaluateHandle(() =>
    [...document.querySelectorAll('label')].find((l) => l.innerText.startsWith('Workshop name'))?.querySelector('input')
  );
  await workshopField.evaluate((e) => (e.value = ''));
  await workshopField.type(`Imran Autos ${stamp}`);
  await click(newcomer, 'button', 'Use my position');
  await newcomer.waitForSelector('.leaflet-container', { timeout: 10000 });
  await click(newcomer, 'button', 'Brakes', true);
  await click(newcomer, 'button', 'Send for approval');
  await see(newcomer, 'Please add a photo of your face.');
  const inputs = await newcomer.$$('input[type=file]');
  for (const index of [0, 1, 2, 3, 4]) {
    await inputs[index].uploadFile(PHOTO);
    await newcomer.waitForFunction(() => !document.body.innerText.includes('Uploading…'), { timeout: 20000 });
  }
  await click(newcomer, 'button', 'Send for approval');
  await newcomer.waitForFunction(() => location.pathname === '/dashboard/mechanic', { timeout: 20000 });
  step('new mechanic applied with CNIC, photo, CNIC front/back, CNIC selfie, workshop photo and map position');
  await see(admin, `Imran Test ${stamp}`, 10000);
  step('the application appeared in the admin portal live');

  const me = await api('GET', '/auth/profile', await token(newcomer));
  const kinds = me.documents.map((d) => d.kind).sort().join(',');
  if (kinds !== 'CNIC_BACK,CNIC_FRONT,CNIC_SELFIE,WORKSHOP_PHOTO') throw new Error(`documents: ${kinds}`);
  // Identity documents stay private: the customer cannot open them, nor see the CNIC on the public profile
  const blocked = await fetch(`${API}/files/${me.documents[0].fileId}`, { headers: { Authorization: `Bearer ${await token(customer)}` } });
  if (blocked.status !== 404) throw new Error('a customer could open a CNIC photo');
  const publicProfile = await api('GET', `/auth/mechanics/${me._id || me.id}`, await token(customer)).catch((e) => ({ error: e.message }));
  if (JSON.stringify(publicProfile).includes(me.cnic)) throw new Error('the CNIC is visible on the public profile');
  step('CNIC and documents are hidden from customers');

  await admin.goto(WEB + `/admin/people/${me._id || me.id}`, { waitUntil: 'networkidle2' });
  await see(admin, 'Photo holding the CNIC at the workshop');
  await click(admin, 'button', 'Approve', true);
  await admin.waitForSelector('dialog[open]');
  await click(admin, 'dialog[open] button', 'Approve', true);
  await admin.waitForFunction(() => !document.querySelector('dialog[open]'), { timeout: 10000 });
  const approved = await api('GET', '/auth/profile', await token(newcomer));
  if (approved.verificationStatus !== 'VERIFIED') throw new Error('not approved');
  await see(newcomer, 'approved', 10000).catch(async () => {
    // The page may show the jobs list instead of a message
    await newcomer.reload({ waitUntil: 'networkidle2' });
  });
  step('admin approved the new mechanic; the mechanic can now receive requests');
} catch (error) {
  console.error('FAILED', error.message);
  process.exitCode = 1;
} finally {
  console.log('Timings (ms):', JSON.stringify(timings));
  if (errors.length) {
    console.log('Browser errors:');
    for (const e of errors) console.log(' -', e);
  }
  await browser.close();
  llm.close();
}
