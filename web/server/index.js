// monsoon-wallet web server: API + the built React app (web/dist).
import express from 'express';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import cron from 'node-cron';
import { config, WEB_ROOT, googleEnabled } from './config.js';
import { passport } from './auth.js';
import authRoutes from './routes/auth.js';
import apiRoutes from './routes/api.js';
import { runAll } from './lib/notify.js';
import { loadGoogleHolidays } from './lib/calendar.js';
import { pythonStatus } from './lib/forecast.js';
import { seasonIndex } from './lib/season.js';

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(compression());
app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());
app.use(passport.initialize());
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api', apiRoutes);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Something went wrong. Please try again.' }); });

const dist = path.join(WEB_ROOT, 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
} else app.get('/', (req, res) => res.send('Run <code>npm run build</code> (or <code>npm run dev</code>) to build the app.'));

if (config.cronEnabled) cron.schedule('0 8 * * *', () => runAll().then((n) => console.log(`notifications: ${n} new`)), { timezone: 'Asia/Kolkata' });

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  app.listen(config.port, () => {
    console.log(`\n  ☂️  monsoon-wallet running at ${config.baseUrl}\n`);
    console.log(`  Google sign-in: ${googleEnabled() ? 'on' : 'off (add GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET to .env)'}`);
    console.log(`  LightGBM model: ${pythonStatus() ? 'on (Python found)' : 'off (using recent-weeks forecast)'}`);
    console.log(`  Email: ${config.smtp.host ? 'SMTP ' + config.smtp.host : 'Ethereal test inbox (set SMTP_* in .env to send real mail)'}`);
    console.log(`  Seasonal pattern: ${seasonIndex().source}\n`);
    loadGoogleHolidays().then(() => {});
  });
}
export default app;
