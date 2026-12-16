import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { newRequest, Person, register } from './helpers.js';

/** The chatbot: the language model is replaced by a stand-in, the lookups run against the real database. */
describe('assistant', () => {
  let server: { url: string; stop: () => Promise<void> };
  const realFetch = globalThis.fetch;
  const sent: any[] = [];
  let ali: Person;

  before(async () => {
    const { startServer } = await import('../src/startServer.js');
    server = await startServer(0);
    // Never call a real model from the tests, whatever .env holds
    const { ENV } = await import('../src/config/environment.js');
    ENV.GEMINI_API_KEY = '';
    ENV.ANTHROPIC_API_KEY = '';
  });
  after(async () => {
    globalThis.fetch = realFetch;
    await server?.stop();
  });

  /** First answer asks for a lookup, the second repeats what the lookup returned. */
  const fakeModel = (tool: string) => {
    globalThis.fetch = (async (url: any, init?: any) => {
      if (!String(url).startsWith('https://api.anthropic.com')) return realFetch(url, init);
      const body = JSON.parse(init.body);
      sent.push({ headers: init.headers, body });
      const last = body.messages[body.messages.length - 1];
      const json = Array.isArray(last.content) && last.content[0]?.type === 'tool_result'
        ? { stop_reason: 'end_turn', content: [{ type: 'text', text: `RESULT ${last.content[0].content}` }] }
        : { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: tool, input: {} }] };
      return new Response(JSON.stringify(json), { status: 200 });
    }) as typeof fetch;
  };

  it('is off without a key, and needs a signed-in person', async () => {
    const { ENV } = await import('../src/config/environment.js');
    ENV.ANTHROPIC_API_KEY = '';
    ali = await register(server.url, 'Ali Khan', 'CUSTOMER');
    const msg = { messages: [{ role: 'user', content: 'hello' }] };
    await ali.fails(503, 'POST', '/assistant', msg);
    await new Person(server.url).fails(401, 'POST', '/assistant', msg);
  });

  it('answers from the caller\'s own records only, with the key kept on the server', async () => {
    const { ENV } = await import('../src/config/environment.js');
    ENV.ANTHROPIC_API_KEY = 'test-key';
    const sara = await register(server.url, 'Sara Malik', 'CUSTOMER');
    await ali.ok('POST', '/requests', newRequest());
    fakeModel('get_my_requests');

    const mine = await ali.ok('POST', '/assistant', { messages: [{ role: 'user', content: 'meri request ka kia status hai?' }] });
    assert.match(mine.reply, /"status":"(OPEN|BIDDING)"/);
    assert.ok(!mine.reply.includes('0300 1234567'));
    assert.equal(sent[0].headers['x-api-key'], 'test-key');
    assert.match(sent[0].body.system, /Roman Urdu/);

    const theirs = await sara.ok('POST', '/assistant', { messages: [{ role: 'user', content: 'my requests' }] });
    assert.match(theirs.reply, /RESULT \[\]/);

    await ali.fails(400, 'POST', '/assistant', { messages: [{ role: 'assistant', content: 'x' }] });
  });

  it('works with Google Gemini when its key is set', async () => {
    const { ENV } = await import('../src/config/environment.js');
    ENV.GEMINI_API_KEY = 'gemini-test-key';
    const calls: any[] = [];
    globalThis.fetch = (async (url: any, init?: any) => {
      if (!String(url).startsWith('https://generativelanguage.googleapis.com')) return realFetch(url, init);
      const body = JSON.parse(init.body);
      calls.push({ url: String(url), headers: init.headers, body });
      const last = body.contents[body.contents.length - 1];
      const answer = last.parts[0].functionResponse
        ? { parts: [{ text: `RESULT ${JSON.stringify(last.parts[0].functionResponse.response.result)}` }] }
        : { parts: [{ functionCall: { name: 'get_my_requests', args: {} } }] };
      return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', ...answer } }] }), { status: 200 });
    }) as typeof fetch;
    try {
      const reply = await ali.ok('POST', '/assistant', { messages: [{ role: 'user', content: 'meri request kahan hai?' }] });
      assert.match(reply.reply, /"status":"(OPEN|BIDDING)"/);
      assert.match(calls[0].url, /models\/gemini-flash-lite-latest:generateContent$/);
      assert.equal(calls[0].headers['x-goog-api-key'], 'gemini-test-key');
      assert.match(calls[0].body.systemInstruction.parts[0].text, /Roman Urdu/);
      assert.equal(JSON.stringify(calls[0].body.tools).includes('additionalProperties'), false);
    } finally {
      ENV.GEMINI_API_KEY = '';
    }
  });

  it('tries again when the model is busy, then uses the second model', async () => {
    const { ENV } = await import('../src/config/environment.js');
    const { RETRY_DELAYS_MS } = await import('../src/services/assistant.service.js');
    const delays = [...RETRY_DELAYS_MS];
    RETRY_DELAYS_MS.fill(0);
    ENV.GEMINI_API_KEY = 'gemini-test-key';
    const calls: any[] = [];
    globalThis.fetch = (async (url: any, init?: any) => {
      if (!String(url).startsWith('https://generativelanguage.googleapis.com')) return realFetch(url, init);
      calls.push({ url: String(url), body: JSON.parse(init.body) });
      if (!String(url).includes('/gemini-flash-latest:')) return new Response('{"error":{"status":"UNAVAILABLE"}}', { status: 503 });
      return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Hello' }] } }] }), { status: 200 });
    }) as typeof fetch;
    try {
      // A long earlier answer is allowed, and an answer at the start of the kept history is left out
      const history = [
        ...Array.from({ length: 5 }, (_, i) => [{ role: 'user', content: `q${i}` }, { role: 'assistant', content: 'a'.repeat(2500) }]).flat(),
        { role: 'user', content: 'hello' },
      ];
      const reply = await ali.ok('POST', '/assistant', { messages: history });
      assert.equal(reply.reply, 'Hello');
      assert.equal(calls.length, 3);
      assert.equal(calls[2].body.contents[0].role, 'user');
      await ali.fails(400, 'POST', '/assistant', { messages: [{ role: 'user', content: 'x'.repeat(1501) }] });
    } finally {
      ENV.GEMINI_API_KEY = '';
      RETRY_DELAYS_MS.splice(0, delays.length, ...delays);
    }
  });

  it('only lets mechanics ask about their verification', async () => {
    const mechanic = await register(server.url, 'Tariq Mahmood', 'MECHANIC');
    fakeModel('get_my_verification');
    const own = await mechanic.ok('POST', '/assistant', { messages: [{ role: 'user', content: 'am I approved?' }] });
    assert.match(own.reply, /UNSUBMITTED/);
    const other = await ali.ok('POST', '/assistant', { messages: [{ role: 'user', content: 'am I approved?' }] });
    assert.match(other.reply, /Only mechanics/);
  });
});
