// Central configuration, read from environment variables (.env in the web/ folder).
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const WEB_ROOT = path.resolve(here, '..');
export const PROJECT_ROOT = path.resolve(WEB_ROOT, '..');

const env = process.env;
export const config = {
  port: Number(env.PORT || 3000),
  baseUrl: env.BASE_URL || `http://localhost:${env.PORT || 3000}`,
  jwtSecret: env.JWT_SECRET || 'dev-only-change-me-' + 'monsoon',
  dbFile: env.DB_FILE || path.join(WEB_ROOT, 'data', 'monsoon.db'),
  google: {
    clientId: env.GOOGLE_CLIENT_ID || '',
    clientSecret: env.GOOGLE_CLIENT_SECRET || '',
    apiKey: env.GOOGLE_API_KEY || '',           // optional: public Indian holidays calendar without sign-in
  },
  smtp: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT || 587),
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.MAIL_FROM || 'monsoon-wallet <no-reply@monsoon-wallet.app>',
  },
  python: env.PYTHON || '',                     // path to python with lightgbm; auto-detected when empty
  cronEnabled: env.CRON !== 'off',
  offline: env.OFFLINE === '1',                 // skip all outside API calls (weather, Google)
};
export const googleEnabled = () => Boolean(config.google.clientId && config.google.clientSecret);
