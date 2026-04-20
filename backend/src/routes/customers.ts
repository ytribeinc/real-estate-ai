import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import db, { save, Customer } from '../db';
import { updateCustomerScore, getScoreLabel } from '../services/scoring';

const router = Router();

function now() {
  return new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }).replace(/\//g, '-');
}

// 顧客一覧
router.get('/', (req: Request, res: Response) => {
  const { status, search, sort = 'score' } = req.query as Record<string, string>;

  const nowDate = new Date();
  let customers = db.data.customers.map(c => {
    const messageCount = db.data.messages.filter(m => m.customer_id === c.id).length;
    const viewingCount = db.data.viewings.filter(v => v.customer_id === c.id).length;
    const pendingFollowups = db.data.followups.filter(f => f.customer_id === c.id && f.status === 'pending').length;
    const hasOverdueViewing = db.data.viewings.some(
      v => v.customer_id === c.id && v.status === 'scheduled' && new Date(v.scheduled_at) < nowDate
    );
    return { ...c, message_count: messageCount, viewing_count: viewingCount, pending_followups: pendingFollowups, has_overdue_viewing: hasOverdueViewing };
  });

  if (status) customers = customers.filter(c => c.status === status);
  if (search) {
    const q = search.toLowerCase();
    customers = customers.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.email?.toLowerCase().includes(q) ||
      c.area?.toLowerCase().includes(q)
    );
  }

  const STATUS_PRIORITY: Record<string, number> = {
    new: 0, contacted: 1, negotiating: 2,
    viewing_scheduled: 3, viewing_done: 4, closed: 5, lost: 6,
  };

  if (sort === 'score') customers.sort((a, b) => b.score - a.score);
  else if (sort === 'status') customers.sort((a, b) => {
    const pa = STATUS_PRIORITY[a.status] ?? 9;
    const pb = STATUS_PRIORITY[b.status] ?? 9;
    return pa !== pb ? pa - pb : b.score - a.score; // 同ステータスはスコア順
  });
  else if (sort === 'created') customers.sort((a, b) => b.created_at.localeCompare(a.created_at));
  else if (sort === 'updated') customers.sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  res.json(customers);
});

// 顧客詳細
router.get('/:id', (req: Request, res: Response) => {
  const customer = db.data.customers.find(c => c.id === req.params.id);
  if (!customer) return res.status(404).json({ error: 'Not found' });

  const messages = db.data.messages
    .filter(m => m.customer_id === req.params.id)
    .sort((a, b) => a.sent_at.localeCompare(b.sent_at));
  const viewings = db.data.viewings
    .filter(v => v.customer_id === req.params.id)
    .sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at));
  const followups = db.data.followups
    .filter(f => f.customer_id === req.params.id)
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const inquiries = db.data.inquiries
    .filter(i => i.customer_id === req.params.id)
    .sort((a, b) => b.received_at.localeCompare(a.received_at));
  const scoreHistory = db.data.score_history
    .filter(s => s.customer_id === req.params.id)
    .sort((a, b) => b.recorded_at.localeCompare(a.recorded_at))
    .slice(0, 10);

  res.json({ customer, messages, viewings, followups, inquiries, scoreHistory });
});

// 顧客作成
router.post('/', (req: Request, res: Response) => {
  const {
    name, email, phone, line_id, source, budget_min, budget_max,
    area, rooms, move_date, notes, inquiryMessage, propertyName
  } = req.body;

  if (!name) return res.status(400).json({ error: 'name is required' });
  if (!req.body.assigned_to?.trim()) return res.status(400).json({ error: 'assigned_to is required' });

  const id = uuidv4();
  const timestamp = now();

  const customer: Customer = {
    id, name, email, phone, line_id,
    source: source || 'portal',
    status: 'new',
    score: 50,
    budget_min: budget_min ? Number(budget_min) : undefined,
    budget_max: budget_max ? Number(budget_max) : undefined,
    area, rooms, move_date, notes,
    assigned_to: req.body.assigned_to,
    booking_token: uuidv4(),
    created_at: timestamp,
    updated_at: timestamp,
  };

  db.data.customers.push(customer);

  if (inquiryMessage) {
    const inquiryId = uuidv4();
    db.data.inquiries.push({
      id: inquiryId, customer_id: id,
      property_name: propertyName || '',
      message: inquiryMessage,
      channel: 'email', status: 'pending',
      received_at: timestamp,
    });
    db.data.messages.push({
      id: uuidv4(), customer_id: id, inquiry_id: inquiryId,
      direction: 'in', channel: 'email',
      content: inquiryMessage, is_ai_generated: 0,
      sent_at: timestamp,
    });
  }

  save();
  const score = updateCustomerScore(id);
  const updated = db.data.customers.find(c => c.id === id);
  res.status(201).json({ ...updated, scoreLabel: getScoreLabel(score) });
});

// 顧客更新
router.put('/:id', (req: Request, res: Response) => {
  const customer = db.data.customers.find(c => c.id === req.params.id);
  if (!customer) return res.status(404).json({ error: 'Not found' });

  const fields = ['name', 'email', 'phone', 'line_id', 'status', 'budget_min', 'budget_max', 'area', 'rooms', 'move_date', 'notes', 'assigned_to'];
  for (const key of fields) {
    if (req.body[key] !== undefined) (customer as any)[key] = req.body[key];
  }
  customer.updated_at = now();
  save();

  const score = updateCustomerScore(req.params.id);
  res.json({ ...customer, scoreLabel: getScoreLabel(score) });
});

// スコア再計算
router.post('/:id/recalculate-score', (req: Request, res: Response) => {
  const score = updateCustomerScore(req.params.id);
  res.json({ score, scoreLabel: getScoreLabel(score) });
});

export default router;
