import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Person, register } from './helpers.js';

/** The photo check: the model is replaced by a stand-in; the file rules and the answer checks run for real. */
describe('photo diagnosis', () => {
  let server: { url: string; stop: () => Promise<void> };
  const realFetch = globalThis.fetch;
  let ENV: any;

  before(async () => {
    const { startServer } = await import('../src/startServer.js');
    server = await startServer(0);
    ENV = (await import('../src/config/environment.js')).ENV;
    ENV.GEMINI_API_KEY = '';
    ENV.ANTHROPIC_API_KEY = '';
  });
  after(async () => {
    globalThis.fetch = realFetch;
    await server?.stop();
  });

  /** Answers every model call with [answer] and remembers what was sent. */
  const fakeModel = (host: string, answer: (body: any) => any) => {
    const sent: any[] = [];
    globalThis.fetch = (async (url: any, init?: any) => {
      if (!String(url).startsWith(host)) return realFetch(url, init);
      const body = JSON.parse(init.body);
      sent.push({ url: String(url), headers: init.headers, body });
      return new Response(JSON.stringify(answer(body)), { status: 200 });
    }) as typeof fetch;
    return sent;
  };

  it('is off without a key and only reads the caller\'s own photo', async () => {
    const ali = await register(server.url, 'Ali Photo', 'CUSTOMER');
    const sara = await register(server.url, 'Sara Photo', 'CUSTOMER');
    const photo = (await ali.upload('REQUEST')).data.id;
    await ali.fails(503, 'POST', '/assistant/photo', { fileId: photo });

    ENV.ANTHROPIC_API_KEY = 'test-key';
    fakeModel('https://api.anthropic.com', () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{}' }] }));
    await sara.fails(404, 'POST', '/assistant/photo', { fileId: photo });
    const avatar = (await ali.upload('AVATAR')).data.id;
    await ali.fails(404, 'POST', '/assistant/photo', { fileId: avatar });
    await new Person(server.url).fails(401, 'POST', '/assistant/photo', { fileId: photo });
  });

  it('sends the photo to Claude and checks every field of the answer', async () => {
    ENV.GEMINI_API_KEY = '';
    ENV.ANTHROPIC_API_KEY = 'test-key';
    const ali = await register(server.url, 'Ali Claude Photo', 'CUSTOMER');
    const photo = (await ali.upload('REQUEST')).data.id;
    const answer = {
      seen: 'A red oil warning light on the dashboard',
      problems: [
        { title: 'Low engine oil', explanation: 'The oil level or pressure is low.', severity: 'HIGH' },
        { title: 'Bad sensor', explanation: 'The oil pressure switch may be faulty.', severity: 'SURPRISING' },
      ],
      safeToDrive: 'NO',
      advice: 'Stop the engine and check the oil.',
      category: 'ROUTINE_MAINTENANCE',
    };
    const sent = fakeModel('https://api.anthropic.com', () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: `Here you go: ${JSON.stringify(answer)}` }] }));

    const result = await ali.ok('POST', '/assistant/photo', { fileId: photo, language: 'roman', note: 'light came on today' });
    assert.equal(result.safeToDrive, 'NO');
    assert.equal(result.category, 'ROUTINE_MAINTENANCE');
    assert.equal(result.problems[0].severity, 'HIGH');
    assert.equal(result.problems[1].severity, 'MEDIUM', 'an unknown severity becomes MEDIUM');

    const content = sent[0].body.messages[0].content;
    assert.equal(content[0].type, 'image');
    assert.equal(content[0].source.media_type, 'image/jpeg');
    assert.ok(content[0].source.data.length > 10);
    assert.match(content[1].text, /Roman Urdu/);
    assert.match(content[1].text, /light came on today/);
    assert.equal(sent[0].headers['x-api-key'], 'test-key');

    // A repair type that does not exist is dropped; an unreadable answer is an error, not a guess
    fakeModel('https://api.anthropic.com', () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ ...answer, category: 'TELEPORT' }) }] }));
    assert.equal((await ali.ok('POST', '/assistant/photo', { fileId: photo })).category, null);
    fakeModel('https://api.anthropic.com', () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'not json' }] }));
    await ali.fails(502, 'POST', '/assistant/photo', { fileId: photo });
  });

  it('uses Gemini when its key is set', async () => {
    ENV.GEMINI_API_KEY = 'gemini-test-key';
    const ali = await register(server.url, 'Ali Gemini Photo', 'CUSTOMER');
    const photo = (await ali.upload('REQUEST')).data.id;
    const sent = fakeModel('https://generativelanguage.googleapis.com', () => ({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ seen: 'Worn tyre', problems: [{ title: 'Bald tyre', explanation: 'x', severity: 'HIGH' }], safeToDrive: 'CAREFUL', advice: 'Change it', category: 'WHEEL_ALIGNMENT' }) }] } }],
    }));
    const result = await ali.ok('POST', '/assistant/photo', { fileId: photo, language: 'ur' });
    assert.equal(result.category, 'WHEEL_ALIGNMENT');
    assert.equal(sent[0].body.contents[0].parts[0].inline_data.mime_type, 'image/jpeg');
    assert.match(sent[0].body.contents[0].parts[1].text, /Urdu script/);
    ENV.GEMINI_API_KEY = '';
  });
});
