import { ENV } from '../config/environment.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { UserModel } from '../models/user.model.js';
import { HttpError } from '../utils/httpError.js';

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
}
type Caller = { id: string; role: string };
type Fetch = typeof fetch;

/** Kept short on purpose: every word is paid for on every message. */
const SYSTEM = `You are AutoAssist's assistant, inside a car repair marketplace in Pakistan.
Language: detect the user's language from their last message and answer in it: English, Urdu (Urdu script), or Roman Urdu (Urdu in Latin letters). Be brief and friendly.
How the app works:
- Customer: add a request (problem, car, live GPS location or address, budget) -> nearby approved mechanics get it instantly and send offers -> customer compares offers, may counter, then books one mechanic -> mechanic travels (EN_ROUTE, ARRIVED), inspects, works (IN_PROGRESS), finishes (COMPLETED) -> customer pays cash and leaves a review. Customer can cancel before work starts. Location is only used for a request and only after permission.
- Mechanic: apply with CNIC, face photo, CNIC front/back, workshop photos, a photo holding the CNIC in front of the workshop, workshop location and services. Staff approve or reject (with a reason). Only approved mechanics see requests and send offers.
- Status words: OPEN/BIDDING = waiting for offers; ASSIGNED/CONFIRMED = booked; EN_ROUTE, ARRIVED, INSPECTION, IN_PROGRESS = job under way; COMPLETED/CLOSED = done; CANCELLED/EXPIRED = ended.
- Language can be changed with the EN/اردو switch at the top. Car checks are in the Diagnosis page; repair history in History; spare parts in Marketplace.
Rules: for anything about the user's own requests or account, call a tool; never invent statuses, prices or names. You cannot change data; explain which page to use. Never reveal other people's data, CNIC numbers, documents, passwords or keys. For car problems give safe, practical first advice and suggest a mechanic for anything risky.`;

const TOOLS = [
  {
    name: 'get_my_requests',
    description: "The caller's most recent service requests with status. Use for 'where is my request', 'my jobs', etc.",
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_request_status',
    description: 'Details of one of the caller\'s own requests by its number, for example "AA-1042".',
    input_schema: {
      type: 'object',
      properties: { requestNumber: { type: 'string' } },
      required: ['requestNumber'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_my_verification',
    description: "A mechanic's own approval status and the reason if it was rejected.",
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

const brief = (r: any) => ({
  requestNumber: r.requestNumber,
  service: r.serviceCategory,
  status: r.status,
  car: r.carModelName,
  budget: r.offeredBudget,
  agreedPrice: r.agreedPrice,
  createdAt: r.createdAt,
  mechanic: r.assignedMechanicId?.name,
  workshop: r.assignedMechanicId?.workshopName,
  customer: undefined as string | undefined,
});

/** Runs a tool with the caller's own permissions: it can only ever see the caller's own records. */
export async function runTool(caller: Caller, name: string, input: any): Promise<unknown> {
  const mine = caller.role === 'MECHANIC' ? { assignedMechanicId: caller.id } : { customerId: caller.id };
  if (name === 'get_my_requests') {
    if (caller.role === 'ADMIN') return { note: 'Admins use the admin portal for live requests.' };
    const rows = await ServiceRequestModel.find(mine)
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('assignedMechanicId', 'name workshopName')
      .populate('customerId', 'name')
      .lean();
    return rows.map((r: any) => ({ ...brief(r), customer: caller.role === 'MECHANIC' ? r.customerId?.name : undefined }));
  }
  if (name === 'get_request_status') {
    if (caller.role === 'ADMIN') return { note: 'Admins use the admin portal for live requests.' };
    const number = String(input?.requestNumber || '').trim().toUpperCase();
    const row: any = await ServiceRequestModel.findOne({ ...mine, requestNumber: number })
      .populate('assignedMechanicId', 'name workshopName')
      .lean();
    if (!row) return { error: 'No request with this number belongs to this account.' };
    return { ...brief(row), history: (row.statusHistory || []).slice(-6).map((s: any) => ({ status: s.status, at: s.at ?? s.createdAt })) };
  }
  if (name === 'get_my_verification') {
    if (caller.role !== 'MECHANIC') return { error: 'Only mechanics have a verification.' };
    const u: any = await UserModel.findById(caller.id).select('verificationStatus verificationNote').lean();
    return { status: u?.verificationStatus, reason: u?.verificationNote };
  }
  return { error: 'Unknown tool' };
}

export async function askAssistant(
  caller: Caller,
  history: AssistantMessage[],
  page?: string,
  doFetch: Fetch = fetch
): Promise<string> {
  const system = `${SYSTEM}\nThe user is a ${caller.role.toLowerCase()}${page ? ` currently on page ${page.slice(0, 80)}` : ''}.`;
  // Gemini when its key is set, otherwise Claude
  if (ENV.GEMINI_API_KEY) return askGemini(caller, history, system, doFetch);
  if (!ENV.ANTHROPIC_API_KEY) {
    throw new HttpError(503, 'The assistant is not switched on yet. Please contact support.');
  }
  const messages: any[] = history.slice(-10).map((m) => ({ role: m.role, content: m.content }));

  for (let round = 0; round < 4; round++) {
    const response = await doFetch(`${ENV.ANTHROPIC_BASE_URL}/v1/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': ENV.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({ model: ENV.ASSISTANT_MODEL, max_tokens: 500, system, tools: TOOLS, messages }),
      signal: AbortSignal.timeout(25_000),
    }).catch(() => null);
    if (!response?.ok) throw new HttpError(502, 'The assistant could not answer right now. Please try again.');
    const body: any = await response.json();
    const text = (body.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n').trim();
    const calls = (body.content || []).filter((b: any) => b.type === 'tool_use');
    if (body.stop_reason !== 'tool_use' || !calls.length) return text || '…';

    messages.push({ role: 'assistant', content: body.content });
    const results = [];
    for (const call of calls) {
      const output = await runTool(caller, call.name, call.input).catch(() => ({ error: 'Lookup failed' }));
      results.push({ type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(output) });
    }
    messages.push({ role: 'user', content: results });
  }
  return '…';
}

/** Gemini's function declarations take no "additionalProperties"; tools without inputs take no parameters. */
const GEMINI_TOOLS = [
  {
    functionDeclarations: TOOLS.map(({ name, description, input_schema }) => ({
      name,
      description,
      ...(Object.keys(input_schema.properties).length && {
        parameters: { type: 'object', properties: input_schema.properties, required: (input_schema as any).required },
      }),
    })),
  },
];

async function askGemini(caller: Caller, history: AssistantMessage[], system: string, doFetch: Fetch): Promise<string> {
  const contents: any[] = history.slice(-10).map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  const url = `${ENV.GEMINI_BASE_URL}/v1beta/models/${encodeURIComponent(ENV.GEMINI_MODEL)}:generateContent`;

  for (let round = 0; round < 4; round++) {
    const response = await doFetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': ENV.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        tools: GEMINI_TOOLS,
        generationConfig: { maxOutputTokens: 800, temperature: 0.3 },
      }),
      signal: AbortSignal.timeout(30_000),
    }).catch(() => null);
    if (!response?.ok) throw new HttpError(502, 'The assistant could not answer right now. Please try again.');
    const body: any = await response.json();
    const content = body.candidates?.[0]?.content;
    const parts: any[] = content?.parts || [];
    const calls = parts.filter((p) => p.functionCall);
    const text = parts.filter((p) => typeof p.text === 'string' && !p.thought).map((p) => p.text).join('\n').trim();
    if (!calls.length) return text || '…';

    contents.push({ role: 'model', parts });
    const answers = [];
    for (const { functionCall } of calls) {
      const output = await runTool(caller, functionCall.name, functionCall.args).catch(() => ({ error: 'Lookup failed' }));
      answers.push({ functionResponse: { name: functionCall.name, response: { result: output } } });
    }
    contents.push({ role: 'user', parts: answers });
  }
  return '…';
}
