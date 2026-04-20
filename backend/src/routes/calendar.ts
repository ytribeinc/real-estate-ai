import { Router, Request, Response } from 'express';
import { getAuthUrl, handleCallback, isCalendarConnected, disconnectCalendar, getOAuth2Client } from '../services/calendar';
import { google } from 'googleapis';
import db from '../db';

const router = Router();

// 接続ステータス
router.get('/status', (req: Request, res: Response) => {
  res.json({ connected: isCalendarConnected() });
});

// OAuth認証URL取得
router.get('/auth-url', (req: Request, res: Response) => {
  res.json({ url: getAuthUrl() });
});

// OAuthコールバック（Googleからのリダイレクト）
router.get('/callback', async (req: Request, res: Response) => {
  const code = req.query.code as string;
  if (!code) return res.status(400).send('認証コードがありません');

  try {
    await handleCallback(code);
    // 成功 → フロントエンドを閉じてシステムに戻る
    res.send(`<!DOCTYPE html>
<html lang="ja">
<head><meta charset="UTF-8"><title>連携完了</title>
<style>body{font-family:-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f8fafc;}
.box{text-align:center;padding:40px;background:#fff;border-radius:16px;box-shadow:0 4px 20px rgba(0,0,0,0.1);}
h2{color:#10b981;margin-bottom:8px;}p{color:#64748b;}</style>
</head>
<body>
<div class="box">
  <div style="font-size:48px;margin-bottom:12px">✅</div>
  <h2>Googleカレンダー連携完了</h2>
  <p>このタブを閉じてシステムに戻ってください</p>
  <script>setTimeout(()=>window.close(),2000)</script>
</div>
</body></html>`);
  } catch (e: any) {
    console.error('OAuth callback error:', e);
    res.status(500).send(`認証エラー: ${e.message}`);
  }
});

// 連携解除
router.delete('/disconnect', (req: Request, res: Response) => {
  disconnectCalendar();
  res.json({ success: true });
});

// Googleカレンダーのイベント一覧取得（今日〜60日後）
router.get('/events', async (req: Request, res: Response) => {
  const tokens = db.data.google_calendar_tokens;
  if (!tokens?.refresh_token) return res.json([]);

  try {
    const oauth2Client = getOAuth2Client();
    oauth2Client.setCredentials({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expiry_date: tokens.expiry_date,
    });

    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });
    const now = new Date();
    const future = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);

    const response = await calendar.events.list({
      calendarId: 'primary',
      timeMin: now.toISOString(),
      timeMax: future.toISOString(),
      singleEvents: true,
      orderBy: 'startTime',
      maxResults: 100,
    });

    const events = (response.data.items || [])
      .filter(e => e.start?.dateTime) // 終日イベントを除外
      .map(e => ({
        id: e.id,
        title: e.summary || '',
        scheduled_at: e.start!.dateTime!.slice(0, 16),
        end_at: e.end?.dateTime?.slice(0, 16),
        calendar_link: e.htmlLink,
        color: e.colorId,
        source: 'google',
      }));

    res.json(events);
  } catch (e: any) {
    console.error('Googleカレンダー取得エラー:', e.message);
    res.json([]);
  }
});

export default router;
