import dotenv from 'dotenv';
dotenv.config();

const env = process.env;
const list = (value?: string) => (value || '').split(',').map((v) => v.trim()).filter(Boolean);

export const ENV = {
  NODE_ENV: env.NODE_ENV || 'development',
  PORT: Number(env.PORT) || 5000,
  JWT_SECRET: env.JWT_SECRET || 'development_only_secret',
  AUDIT_SECRET: env.AUDIT_SECRET || env.JWT_SECRET || 'development_only_secret',
  MONGODB_URI: env.MONGODB_URI || 'mongodb://localhost:27017/autoassist_db',
  ALLOWED_ORIGINS: env.ALLOWED_ORIGINS ? list(env.ALLOWED_ORIGINS) : ['http://localhost:3000'],
  /** How many proxies (load balancer, nginx) stand in front of the API; needed for correct rate limits. */
  TRUST_PROXY: Number(env.TRUST_PROXY) || 0,
  TEST_LIMIT_FACTOR: Number(env.TEST_LIMIT_FACTOR) || 1,

  // Integrations: each one is switched on by its own credentials
  GOOGLE_CLIENT_IDS: list(env.GOOGLE_CLIENT_IDS),
  SMTP_URL: env.SMTP_URL || '',
  MAIL_FROM: env.MAIL_FROM || 'AutoAssist <no-reply@localhost>',
  TWILIO_ACCOUNT_SID: env.TWILIO_ACCOUNT_SID || '',
  TWILIO_AUTH_TOKEN: env.TWILIO_AUTH_TOKEN || '',
  TWILIO_FROM: env.TWILIO_FROM || '',
  FIREBASE_SERVICE_ACCOUNT: env.FIREBASE_SERVICE_ACCOUNT || '',
  /** Chatbot: the key stays on the server. Off until it is set. */
  ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY || '',
  ASSISTANT_MODEL: env.ASSISTANT_MODEL || 'claude-haiku-5-5',
  /** Google Gemini instead of Claude: used whenever this key is set. */
  GEMINI_API_KEY: env.GEMINI_API_KEY || '',
  GEMINI_MODEL: env.GEMINI_MODEL || 'gemini-flash-lite-latest',
  /** Tried when the first model stays busy. Empty switches this off. */
  GEMINI_FALLBACK_MODEL: env.GEMINI_FALLBACK_MODEL ?? 'gemini-flash-latest',
  GEMINI_BASE_URL: (env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/+$/, ''),
  ANTHROPIC_BASE_URL: (env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, ''),
  /** Finds the address of a point on the map. Empty switches it off. */
  NOMINATIM_URL: env.NOMINATIM_URL ?? (env.NODE_ENV === 'test' ? '' : 'https://nominatim.openstreetmap.org/reverse'),
  /** OpenStreetMap search servers for workshops, spare-parts shops and emergency places on the app maps, tried in turn. Empty switches it off. */
  OVERPASS_URLS: list(
    env.OVERPASS_URL ??
      (env.NODE_ENV === 'test'
        ? ''
        : 'https://overpass-api.de/api/interpreter,https://overpass.private.coffee/api/interpreter,https://overpass.kumi.systems/api/interpreter,https://maps.mail.ru/osm/tools/overpass/api/interpreter')
  ),
};

const WEAK_SECRETS = ['development_only_secret', 'fallback_secret_key_autoassist', 'super_secret_jwt_key_autoassist_2026'];

/** A production server must not start with development settings. */
export function assertProductionConfig(): void {
  if (ENV.NODE_ENV !== 'production') return;
  const problems: string[] = [];
  if (WEAK_SECRETS.includes(ENV.JWT_SECRET) || ENV.JWT_SECRET.length < 32) {
    problems.push('JWT_SECRET must be a random value of at least 32 characters');
  }
  if (!env.MONGODB_URI) problems.push('MONGODB_URI is missing');
  if (!env.ALLOWED_ORIGINS) problems.push('ALLOWED_ORIGINS is missing');
  if (problems.length) throw new Error(`Configuration problems: ${problems.join('; ')}`);
}
