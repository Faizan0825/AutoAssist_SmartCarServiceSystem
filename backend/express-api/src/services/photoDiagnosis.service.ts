import mongoose from 'mongoose';
import { ENV } from '../config/environment.js';
import { ServiceCategoryModel } from '../models/serviceCategory.model.js';
import { StoredFileModel } from '../models/storedFile.model.js';
import { HttpError } from '../utils/httpError.js';
import { callModel, Fetch } from './assistant.service.js';

export type Language = 'en' | 'ur' | 'roman';
const LANGUAGE_NAMES: Record<Language, string> = { en: 'simple English', ur: 'Urdu in Urdu script', roman: 'Roman Urdu (Urdu written in English letters)' };
const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
const DRIVING = ['YES', 'CAREFUL', 'NO'] as const;

export interface PhotoDiagnosis {
  /** What the photo shows, in a sentence. */
  seen: string;
  problems: { title: string; explanation: string; severity: (typeof SEVERITIES)[number] }[];
  safeToDrive: (typeof DRIVING)[number];
  advice: string;
  /** The repair type to book, one of the active categories, or null when the photo shows no car problem. */
  category: string | null;
}

function prompt(categories: string[], language: Language, note?: string) {
  return `You look at a photo a car owner in Pakistan took of a problem with their car (a dashboard warning light, a leak, a worn tyre, damage, smoke, an engine bay and so on).
Say what you see and what the likely causes are. Do not claim certainty: a mechanic has to confirm it.
If the photo does not show a car or a car part, say so in "seen", give no problems and set "category" to null.
Write every text in ${LANGUAGE_NAMES[language]}, short and plain, for someone who is not a mechanic.
${note ? `The owner adds: """${note.slice(0, 500)}"""\n` : ''}
Answer with JSON only, no other text, in exactly this shape:
{"seen": string, "problems": [{"title": string, "explanation": string, "severity": "LOW"|"MEDIUM"|"HIGH"}], "safeToDrive": "YES"|"CAREFUL"|"NO", "advice": string, "category": one of ${JSON.stringify(categories)} or null}
List at most three problems, the most likely first. Use "NO" for safeToDrive when driving on could be dangerous (brakes, steering, overheating, fuel or oil leaks near hot parts, red warning lights).`;
}

/** The model's answer, checked field by field: a wrong or missing field never reaches the customer. */
export function readAnswer(text: string, categories: string[]): PhotoDiagnosis {
  const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  let raw: any;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new HttpError(502, 'The photo could not be checked. Please try again.');
  }
  const str = (value: unknown, max = 600) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  return {
    seen: str(raw.seen),
    problems: (Array.isArray(raw.problems) ? raw.problems : [])
      .slice(0, 3)
      .map((p: any) => ({
        title: str(p?.title, 120),
        explanation: str(p?.explanation),
        severity: SEVERITIES.includes(p?.severity) ? p.severity : 'MEDIUM',
      }))
      .filter((p: { title: string }) => p.title),
    safeToDrive: DRIVING.includes(raw.safeToDrive) ? raw.safeToDrive : 'CAREFUL',
    advice: str(raw.advice),
    category: categories.includes(raw.category) ? raw.category : null,
  };
}

/**
 * Looks at a photo the customer uploaded and suggests what may be wrong and which repair type to book.
 * Uses the assistant's model: Gemini when its key is set, otherwise Claude. The photo never leaves the server
 * except to that model.
 */
export async function diagnosePhoto(
  ownerId: string,
  fileId: string,
  language: Language,
  note?: string,
  doFetch: Fetch = fetch
): Promise<PhotoDiagnosis> {
  if (!ENV.GEMINI_API_KEY && !ENV.ANTHROPIC_API_KEY) throw new HttpError(503, 'Photo check is not switched on yet. Please contact support.');
  const file = mongoose.isValidObjectId(fileId)
    ? await StoredFileModel.findOne({ _id: fileId, ownerId, purpose: 'REQUEST' }).select('+data')
    : null;
  if (!file) throw new HttpError(404, 'The photo could not be found. Please add it again.');
  if (!['image/jpeg', 'image/png'].includes(file.contentType)) throw new HttpError(400, 'Please choose a photo (JPG or PNG)');

  const categories = (await ServiceCategoryModel.find({ isActive: { $ne: false } }).select('key').lean()).map((c: any) => c.key as string);
  const text = prompt(categories, language, note);
  const image = file.data.toString('base64');

  if (ENV.GEMINI_API_KEY) {
    const body = await callModel('Gemini', doFetch, () => `${ENV.GEMINI_BASE_URL}/v1beta/models/${encodeURIComponent(ENV.GEMINI_MODEL)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': ENV.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ inline_data: { mime_type: file.contentType, data: image } }, { text }] }],
        generationConfig: { maxOutputTokens: 1200, temperature: 0.2, responseMimeType: 'application/json' },
      }),
    });
    const parts: any[] = body.candidates?.[0]?.content?.parts || [];
    return readAnswer(parts.filter((p) => typeof p.text === 'string' && !p.thought).map((p) => p.text).join(''), categories);
  }

  const body = await callModel('Claude', doFetch, () => `${ENV.ANTHROPIC_BASE_URL}/v1/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': ENV.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: ENV.ASSISTANT_MODEL,
      max_tokens: 4000,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: file.contentType, data: image } },
            { type: 'text', text },
          ],
        },
      ],
    }),
  });
  if (body.stop_reason === 'refusal') throw new HttpError(422, 'This photo cannot be checked. Please describe the problem in words.');
  const answer = (body.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
  return readAnswer(answer, categories);
}
