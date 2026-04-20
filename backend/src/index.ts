import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

import customersRouter from './routes/customers';
import messagesRouter from './routes/messages';
import analyticsRouter from './routes/analytics';
import importRouter from './routes/import';
import emailRouter from './routes/email';
import calendarRouter from './routes/calendar';
import bookingRouter from './routes/booking';
import timerexRouter from './routes/timerex';
import { verifyEmailConnection, startEmailPolling } from './services/email';
import { startCalendarSync, isCalendarConnected } from './services/calendar';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

app.use('/api/customers', customersRouter);
app.use('/api/messages', messagesRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/import', importRouter);
app.use('/api/email', emailRouter);
app.use('/api/calendar', calendarRouter);
app.use('/booking', bookingRouter);
app.use('/api/timerex', timerexRouter);

app.get('/api/health', (_, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

app.get('/', (_, res) => {
  res.send(`<!DOCTYPE html>
<html lang="ja">
<head><meta charset="UTF-8"><title>成約最大化エンジン API</title>
<style>
  body { font-family: -apple-system, sans-serif; max-width: 600px; margin: 60px auto; padding: 0 20px; color: #1e293b; }
  h1 { font-size: 24px; margin-bottom: 8px; }
  .badge { display: inline-block; background: #dcfce7; color: #16a34a; padding: 3px 10px; border-radius: 20px; font-size: 13px; font-weight: 600; margin-bottom: 24px; }
  .info { background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 8px; padding: 16px; margin-bottom: 20px; }
  a { color: #6366f1; font-weight: 600; text-decoration: none; }
  a:hover { text-decoration: underline; }
  code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 13px; }
  ul { padding-left: 20px; line-height: 2; }
</style>
</head>
<body>
  <h1>成約最大化エンジン</h1>
  <span class="badge">✓ API稼働中</span>
  <div class="info">
    <strong>アプリはこちら：</strong><br>
    <a href="http://localhost:3000" target="_blank">http://localhost:3000</a>
  </div>
  <p style="color:#64748b; margin-bottom:12px">このポート (3001) はバックエンドAPIです。</p>
  <strong>主なエンドポイント：</strong>
  <ul>
    <li><code>GET /api/health</code> — ヘルスチェック</li>
    <li><code>GET /api/customers</code> — 顧客一覧</li>
    <li><code>GET /api/analytics/dashboard</code> — ダッシュボード統計</li>
    <li><code>POST /api/messages/generate/initial</code> — AI初回返信生成</li>
  </ul>
</body>
</html>`);
});

app.listen(PORT, async () => {
  console.log(`成約最大化エンジン API サーバー起動: http://localhost:${PORT}`);

  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD !== 'ここにアプリパスワードを入力') {
    const ok = await verifyEmailConnection();
    if (ok) {
      console.log(`📧 Gmail接続成功: ${process.env.GMAIL_USER}`);
      startEmailPolling(1 * 60 * 1000); // 1分ごと
    } else {
      console.warn('⚠️  Gmail接続失敗 - メール自動対応は無効です');
    }
  }

  if (isCalendarConnected()) {
    startCalendarSync(5 * 60 * 1000); // 5分ごと
  }
});

