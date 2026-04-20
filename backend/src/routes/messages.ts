import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import db, { save, Message, Followup } from '../db';
import {
  generateInitialResponse,
  generateFollowUpMessage,
  generateViewingInvitation,
  analyzeCustomerIntent,
  CustomerContext,
} from '../services/ai';
import { updateCustomerScore } from '../services/scoring';

const router = Router();

function now() {
  return new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }).replace(/\//g, '-');
}

// AI初回返信文生成
router.post('/generate/initial', async (req: Request, res: Response) => {
  const { customerId, inquiryMessage, propertyName } = req.body;
  const customer = db.data.customers.find(c => c.id === customerId);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });

  const ctx: CustomerContext = {
    name: customer.name, area: customer.area,
    budget_min: customer.budget_min, budget_max: customer.budget_max,
    rooms: customer.rooms, move_date: customer.move_date,
    propertyName, inquiryMessage,
  };
  const text = await generateInitialResponse(ctx);
  res.json({ text });
});

// AI追客メッセージ生成
router.post('/generate/followup', async (req: Request, res: Response) => {
  const { customerId, followUpNumber = 1 } = req.body;
  const customer = db.data.customers.find(c => c.id === customerId);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });

  const messages = db.data.messages
    .filter(m => m.customer_id === customerId)
    .sort((a, b) => b.sent_at.localeCompare(a.sent_at))
    .slice(0, 6);

  const lastMessage = messages[0];
  const daysSince = lastMessage
    ? Math.floor((Date.now() - new Date(lastMessage.sent_at).getTime()) / (1000 * 60 * 60 * 24))
    : 1;

  const ctx: CustomerContext = {
    name: customer.name, area: customer.area,
    budget_min: customer.budget_min, budget_max: customer.budget_max,
    rooms: customer.rooms, move_date: customer.move_date,
    messageHistory: messages.map(m => ({ direction: m.direction, content: m.content })),
  };
  const text = await generateFollowUpMessage(ctx, followUpNumber, daysSince);
  res.json({ text });
});

// AI内見誘導メッセージ生成
router.post('/generate/viewing', async (req: Request, res: Response) => {
  const { customerId } = req.body;
  const customer = db.data.customers.find(c => c.id === customerId);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });

  const ctx: CustomerContext = {
    name: customer.name, area: customer.area,
    budget_min: customer.budget_min, budget_max: customer.budget_max,
    rooms: customer.rooms, move_date: customer.move_date,
  };
  const text = await generateViewingInvitation(ctx);
  res.json({ text });
});

// 問い合わせ分析
router.post('/analyze', async (req: Request, res: Response) => {
  const { inquiryMessage } = req.body;
  if (!inquiryMessage) return res.status(400).json({ error: 'inquiryMessage required' });
  const analysis = await analyzeCustomerIntent(inquiryMessage);
  res.json(analysis);
});

// メッセージ送信
router.post('/send', (req: Request, res: Response) => {
  const { customerId, content, channel = 'email', isAiGenerated = false } = req.body;
  if (!customerId || !content) return res.status(400).json({ error: 'customerId and content required' });

  const message: Message = {
    id: uuidv4(), customer_id: customerId,
    direction: 'out', channel, content,
    is_ai_generated: isAiGenerated ? 1 : 0,
    sent_at: now(),
  };
  db.data.messages.push(message);
  const customer = db.data.customers.find(c => c.id === customerId);
  if (customer) customer.updated_at = now();
  save();
  updateCustomerScore(customerId);
  res.status(201).json(message);
});

// 受信メッセージ記録
router.post('/receive', (req: Request, res: Response) => {
  const { customerId, content, channel = 'email' } = req.body;
  if (!customerId || !content) return res.status(400).json({ error: 'customerId and content required' });

  const message: Message = {
    id: uuidv4(), customer_id: customerId,
    direction: 'in', channel, content,
    is_ai_generated: 0, sent_at: now(),
  };
  db.data.messages.push(message);
  save();
  updateCustomerScore(customerId);
  res.status(201).json(message);
});

// フォローアップ作成
router.post('/followups', (req: Request, res: Response) => {
  const { customerId, scheduledAt, type, content } = req.body;
  const followup: Followup = {
    id: uuidv4(), customer_id: customerId,
    scheduled_at: scheduledAt, type: type || 'message',
    content, status: 'pending',
  };
  db.data.followups.push(followup);
  save();
  res.status(201).json(followup);
});

// フォローアップ完了
router.put('/followups/:id/complete', (req: Request, res: Response) => {
  const followup = db.data.followups.find(f => f.id === req.params.id);
  if (followup) {
    followup.status = 'completed';
    followup.completed_at = now();
    save();
  }
  res.json({ success: true });
});

export default router;
