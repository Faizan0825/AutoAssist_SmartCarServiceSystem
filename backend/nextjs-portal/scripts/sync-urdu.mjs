// Copies the app's Urdu texts (frontend/flutter-app/lib/core/urdu.dart) to src/i18n/ur-app.json,
// so that the website and the app use the same words. Run: node scripts/sync-urdu.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, '../../../frontend/flutter-app/lib/core/urdu.dart'), 'utf8');

const literal = String.raw`'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"`;
const entry = new RegExp(`^\\s*(${literal})\\s*:\\s*(${literal}),?\\s*$`, 'gm');
const unquote = (text) => text.slice(1, -1).replace(/\\(.)/g, '$1');

const texts = {};
for (const [, key, value] of source.matchAll(entry)) texts[unquote(key)] = unquote(value);
writeFileSync(join(here, '../src/i18n/ur-app.json'), `${JSON.stringify(texts, null, 1)}\n`);
console.log(`${Object.keys(texts).length} texts`);
