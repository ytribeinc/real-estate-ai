import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import db, { save, Viewing } from '../db';
import { updateCustomerScore } from '../services/scoring';
import { buildAddToCalendarUrl, createCalendarEvent } from '../services/calendar';

const router = Router();

function now() {
  return new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }).replace(/\//g, '-');
}

function dateStr(d?: Date): string {
  return (d || new Date()).toISOString().slice(0, 10);
}

// ダッシュボード統計
router.get('/dashboard', (req: Request, res: Response) => {
  const { customers, messages, viewings, followups } = db.data;
  const today = dateStr();

  const totalCustomers = customers.length;
  const newToday = customers.filter(c => c.created_at.startsWith(today.replace(/-/g, '/'))).length +
    customers.filter(c => c.created_at.startsWith(today)).length;

  const statusMap = new Map<string, number>();
  for (const c of customers) {
    statusMap.set(c.status, (statusMap.get(c.status) || 0) + 1);
  }
  const statusBreakdown = Array.from(statusMap.entries()).map(([status, count]) => ({ status, count }));

  const avgScore = customers.length > 0 ? customers.reduce((s, c) => s + c.score, 0) / customers.length : 0;
  const highPriority = customers.filter(c => c.score >= 65).length;
  const pendingFollowups = followups.filter(f => f.status === 'pending').length;
  const scheduledViewings = viewings.filter(v => v.status === 'scheduled').length;
  const totalMessages = messages.length;
  const aiMessages = messages.filter(m => m.is_ai_generated === 1).length;
  const closed = customers.filter(c => c.status === 'closed').length;
  const conversionRate = totalCustomers > 0 ? ((closed / totalCustomers) * 100).toFixed(1) : '0';

  // 期限切れ内見（予定時刻を過ぎても未処理）
  const nowDate = new Date();
  const overdueViewings = viewings.filter(v => v.status === 'scheduled' && new Date(v.scheduled_at) < nowDate).length;

  // 過去7日間の反響推移
  const weeklyTrend: Array<{ date: string; count: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const dStr = dateStr(d);
    const count = customers.filter(c => c.created_at.startsWith(dStr) || c.created_at.startsWith(dStr.replace(/-/g, '/'))).length;
    weeklyTrend.push({ date: dStr, count });
  }

  const scoreDistribution = [
    { label: 'S (80-100)', min: 80, max: 100 },
    { label: 'A (65-79)', min: 65, max: 79 },
    { label: 'B (45-64)', min: 45, max: 64 },
    { label: 'C (0-44)', min: 0, max: 44 },
  ].map(range => ({
    ...range,
    count: customers.filter(c => c.score >= range.min && c.score <= range.max).length,
  }));

  const topCustomers = customers
    .filter(c => c.score >= 65)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  res.json({
    totalCustomers, newToday, statusBreakdown,
    avgScore: Math.round(avgScore), highPriority, pendingFollowups,
    scheduledViewings, totalMessages, aiMessages, conversionRate,
    aiUsageRate: totalMessages > 0 ? ((aiMessages / totalMessages) * 100).toFixed(1) : '0',
    weeklyTrend, scoreDistribution, topCustomers, overdueViewings,
  });
});

// 成約率分析
router.get('/conversion', (req: Request, res: Response) => {
  const { customers } = db.data;

  const sourceMap = new Map<string, { total: number; closed: number; scoreSum: number }>();
  for (const c of customers) {
    const key = c.source || 'unknown';
    const entry = sourceMap.get(key) || { total: 0, closed: 0, scoreSum: 0 };
    entry.total++;
    if (c.status === 'closed') entry.closed++;
    entry.scoreSum += c.score;
    sourceMap.set(key, entry);
  }
  const bySource = Array.from(sourceMap.entries()).map(([source, v]) => ({
    source, ...v, avg_score: v.total > 0 ? (v.scoreSum / v.total).toFixed(1) : 0,
  }));

  const areaMap = new Map<string, { total: number; closed: number }>();
  for (const c of customers) {
    if (!c.area) continue;
    const entry = areaMap.get(c.area) || { total: 0, closed: 0 };
    entry.total++;
    if (c.status === 'closed') entry.closed++;
    areaMap.set(c.area, entry);
  }
  const byArea = Array.from(areaMap.entries())
    .map(([area, v]) => ({ area, ...v }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);

  res.json({ bySource, byArea });
});

// 内見一覧
router.get('/viewings', (req: Request, res: Response) => {
  const result = db.data.viewings.map(v => {
    const customer = db.data.customers.find(c => c.id === v.customer_id);
    return { ...v, customer_name: customer?.name, phone: customer?.phone, score: customer?.score, assigned_to: customer?.assigned_to };
  }).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  res.json(result);
});

// メールから自動登録された新着内見（過去24時間）
router.get('/viewings/new-from-email', (req: Request, res: Response) => {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const result = db.data.viewings
    .filter(v => v.auto_created && v.created_at && new Date(v.created_at) > since)
    .map(v => {
      const customer = db.data.customers.find(c => c.id === v.customer_id);
      return { ...v, customer_name: customer?.name || '不明' };
    })
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  res.json(result);
});

// 期限切れ内見一覧（予定時刻を過ぎても未処理のもの）
router.get('/viewings/overdue', (req: Request, res: Response) => {
  const nowDate = new Date();
  const overdue = db.data.viewings
    .filter(v => v.status === 'scheduled' && new Date(v.scheduled_at) < nowDate)
    .map(v => {
      const customer = db.data.customers.find(c => c.id === v.customer_id);
      const diffMs = nowDate.getTime() - new Date(v.scheduled_at).getTime();
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      const diffDays = Math.floor(diffHours / 24);
      return {
        ...v,
        customer_name: customer?.name || '不明',
        customer_score: customer?.score,
        overdue_hours: diffHours,
        overdue_label: diffDays >= 1 ? `${diffDays}日` : `${diffHours}時間`,
      };
    })
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  res.json(overdue);
});

// 内見予約作成
router.post('/viewings', async (req: Request, res: Response) => {
  const { customerId, propertyName, scheduledAt, notes } = req.body;

  const viewing: Viewing = {
    id: uuidv4(), customer_id: customerId,
    property_name: propertyName, scheduled_at: scheduledAt,
    status: 'scheduled', notes,
  };
  db.data.viewings.push(viewing);

  const customer = db.data.customers.find(c => c.id === customerId);
  if (customer && !['viewing_done', 'negotiating', 'closed'].includes(customer.status)) {
    customer.status = 'viewing_scheduled';
    customer.updated_at = now();
  }

  save();
  updateCustomerScore(customerId);

  // お客様向け追加リンク
  const calendarLink = customer ? buildAddToCalendarUrl({
    property_name: propertyName, scheduled_at: scheduledAt,
    customer_name: customer.name, notes,
  }) : null;

  if (calendarLink) { viewing.calendar_link = calendarLink; save(); }

  // システム側Googleカレンダーに自動登録（連携済みの場合）
  if (customer) {
    createCalendarEvent({ property_name: propertyName, scheduled_at: scheduledAt, customer_name: customer.name, assigned_to: customer.assigned_to, notes })
      .then(link => { if (link) console.log(`📅 Googleカレンダー登録: ${customer.name}様`); })
      .catch(() => {});
  }

  res.status(201).json({ ...viewing, calendarLink });
});

// 内見結果登録（内見完了/交渉中/失注）
router.put('/viewings/:id/result', (req: Request, res: Response) => {
  const viewing = db.data.viewings.find(v => v.id === req.params.id);
  if (!viewing) return res.status(404).json({ error: 'Not found' });

  const { result, notes } = req.body;
  // result: 'viewing_done' | 'negotiating' | 'lost'
  if (!['viewing_done', 'negotiating', 'lost'].includes(result)) {
    return res.status(400).json({ error: 'result must be viewing_done, negotiating, or lost' });
  }

  viewing.status = 'completed';
  viewing.result = result;
  if (notes) viewing.notes = notes;

  const customer = db.data.customers.find(c => c.id === viewing.customer_id);
  if (customer) {
    customer.status = result;
    customer.updated_at = now();
  }

  save();
  updateCustomerScore(viewing.customer_id);
  res.json(viewing);
});

export default router;
