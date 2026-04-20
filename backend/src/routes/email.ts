import { Router, Request, Response } from 'express';
import {
  verifyEmailConnection,
  fetchUnreadEmails,
  sendEmail,
  startEmailPolling,
  stopEmailPolling,
} from '../services/email';
import db, { save } from '../db';
import { v4 as uuidv4 } from 'uuid';
import { updateCustomerScore } from '../services/scoring';

const router = Router();

// 接続テスト
router.get('/verify', async (req: Request, res: Response) => {
  const ok = await verifyEmailConnection();
  res.json({
    connected: ok,
    account: process.env.GMAIL_USER,
    message: ok ? 'Gmail接続成功' : 'Gmail接続失敗（設定を確認してください）',
  });
});

// 手動メール取得
router.post('/fetch', async (req: Request, res: Response) => {
  try {
    const count = await fetchUnreadEmails();
    res.json({ success: true, processed: count, message: `${count}件処理しました` });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// 自動ポーリング開始
router.post('/polling/start', (req: Request, res: Response) => {
  const interval = req.body.intervalMinutes ? req.body.intervalMinutes * 60 * 1000 : undefined;
  startEmailPolling(interval);
  res.json({ success: true, message: 'メール監視を開始しました' });
});

// 自動ポーリング停止
router.post('/polling/stop', (req: Request, res: Response) => {
  stopEmailPolling();
  res.json({ success: true, message: 'メール監視を停止しました' });
});

// メール手動送信
router.post('/send', async (req: Request, res: Response) => {
  const { customerId, content, subject } = req.body;
  if (!customerId || !content) return res.status(400).json({ error: 'customerId and content required' });

  const customer = db.data.customers.find(c => c.id === customerId);
  if (!customer?.email) return res.status(400).json({ error: '顧客のメールアドレスが未登録です' });

  const sent = await sendEmail(
    customer.email,
    subject || 'お問い合わせありがとうございます',
    content
  );

  if (!sent) return res.status(500).json({ error: 'メール送信に失敗しました' });

  const now = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }).replace(/\//g, '-');
  const message = {
    id: uuidv4(),
    customer_id: customerId,
    direction: 'out' as const,
    channel: 'email',
    content,
    is_ai_generated: 0,
    sent_at: now,
  };
  db.data.messages.push(message);
  save();
  updateCustomerScore(customerId);

  res.json({ success: true, message });
});

// メール設定情報
router.get('/settings', (req: Request, res: Response) => {
  res.json({
    account: process.env.GMAIL_USER || '未設定',
    configured: !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
  });
});

// キーワード一覧
router.get('/keywords', (req: Request, res: Response) => {
  res.json(db.data.keywords);
});

// キーワード追加
router.post('/keywords', (req: Request, res: Response) => {
  const { word, type } = req.body;
  if (!word || !type) return res.status(400).json({ error: 'word and type required' });
  if (!['portal', 'exclude'].includes(type)) return res.status(400).json({ error: 'type must be portal or exclude' });

  const trimmed = word.trim();
  if (!trimmed) return res.status(400).json({ error: 'word is empty' });

  const exists = db.data.keywords.some(k => k.word.toLowerCase() === trimmed.toLowerCase() && k.type === type);
  if (exists) return res.status(409).json({ error: '同じキーワードがすでに存在します' });

  const keyword = {
    id: uuidv4(),
    word: trimmed,
    type: type as 'portal' | 'exclude',
    created_at: new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }).replace(/\//g, '-'),
  };
  db.data.keywords.push(keyword);
  save();
  res.status(201).json(keyword);
});

// キーワード削除
router.delete('/keywords/:id', (req: Request, res: Response) => {
  const idx = db.data.keywords.findIndex(k => k.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  db.data.keywords.splice(idx, 1);
  save();
  res.json({ success: true });
});

// 会社情報取得
router.get('/company', (req: Request, res: Response) => {
  res.json(db.data.company_info);
});

// 会社情報保存
router.put('/company', (req: Request, res: Response) => {
  const { name, address, phone, url, calendly_url } = req.body;
  db.data.company_info = { name: name || '', address: address || '', phone: phone || '', url: url || '', calendly_url: calendly_url || '' };
  save();
  res.json({ success: true, company_info: db.data.company_info });
});

export default router;
