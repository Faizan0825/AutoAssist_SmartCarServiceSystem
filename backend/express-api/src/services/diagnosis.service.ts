import { IDiagnosisRule, Severity } from '../models/diagnosisRule.model.js';
import { PriorityQueue } from '../utils/priorityQueue.js';

const SEVERITY_ORDER: Record<Severity, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
const MOST_RESULTS = 5;

/** How people really type these words. The misspellings come from workshop complaint records. */
const SPELLINGS: Record<string, string> = {
  falure: 'failure', faliure: 'failure', brak: 'brake', breaks: 'brakes',
  engin: 'engine', enjin: 'engine', knok: 'knock', knoking: 'knocking', knockin: 'knocking',
  suspensn: 'suspension', suspenshun: 'suspension', noiz: 'noise',
  oill: 'oil', oilchng: 'oil change', chang: 'change',
  tire: 'tyre', tires: 'tyres', wont: 'wont', cant: 'cant', ac: 'ac', aircon: 'ac',
};
const FILLERS = new Set(['a', 'an', 'the', 'is', 'are', 'my', 'it', 'its', 'car', 'vehicle', 'from', 'of', 'on', 'at', 'to', 'and', 'or', 'when', 'while', 'some', 'very']);

const stem = (word: string) =>
  word
    .replace(/(ing|ed)$/, (end) => (word.length - end.length >= 3 ? '' : end))
    .replace(/(?<=\w{3})s$/, '')
    .replace(/(?<=\w{3})e$/, '');

/** The meaningful words of a sentence, with spelling and endings evened out. */
export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/\b(will|would|does|do|is) not\b/g, (_, verb) => (verb === 'will' || verb === 'would' ? 'wont' : 'not'))
    .split(/[^a-z0-9]+/)
    .flatMap((word) => (SPELLINGS[word] ?? word).split(' '))
    .filter((word) => word && !FILLERS.has(word))
    .map(stem);
}

/** Splits what the customer wrote into single complaints, so that words of different complaints are not combined. */
export const complaints = (texts: string[]) =>
  texts.flatMap((text) => text.split(/[.,;!?\n—]+|\b(?:and|also|but)\b/i)).map((part) => part.trim()).filter(Boolean);

/**
 * Rule-based diagnosis. Every rule is checked against every complaint (linear search); a tag matches when all of its
 * words appear in one complaint. The best rules come out of a priority queue: most complaints explained first, then
 * the most dangerous.
 */
export function matchRules<T extends Pick<IDiagnosisRule, 'symptomTags' | 'severity'>>(rules: T[], texts: string[]) {
  const said = complaints(texts).map((part) => new Set(words(part)));
  const matched: { rule: T; matches: number }[] = [];
  for (const rule of rules) {
    const tags = rule.symptomTags.map(words).filter((tag) => tag.length);
    const matches = said.filter((complaint) => tags.some((tag) => tag.every((word) => complaint.has(word)))).length;
    if (matches) matched.push({ rule, matches });
  }
  return PriorityQueue.take(
    matched,
    (a, b) => b.matches - a.matches || SEVERITY_ORDER[b.rule.severity] - SEVERITY_ORDER[a.rule.severity],
    MOST_RESULTS
  );
}

export const highestSeverity = (severities: Severity[]): Severity =>
  severities.reduce<Severity>((max, next) => (SEVERITY_ORDER[next] > SEVERITY_ORDER[max] ? next : max), 'LOW');
