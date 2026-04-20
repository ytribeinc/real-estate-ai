import db, { save } from '../db';
import { v4 as uuidv4 } from 'uuid';

export interface ScoreFactors {
  responseTime?: number;
  messageCount?: number;
  hasPhone?: boolean;
  hasLineId?: boolean;
  budgetClarity?: boolean;
  moveDate?: string;
  viewingBooked?: boolean;
  inquirySource?: string;
  replyRate?: number;
}

export function calculateScore(factors: ScoreFactors): number {
  let score = 50;

  if (factors.responseTime !== undefined) {
    if (factors.responseTime <= 5) score += 20;
    else if (factors.responseTime <= 30) score += 10;
    else if (factors.responseTime <= 60) score += 0;
    else score -= 10;
  }

  if (factors.hasPhone) score += 10;
  if (factors.hasLineId) score += 8;
  if (factors.budgetClarity) score += 12;

  if (factors.moveDate) {
    const moveDate = new Date(factors.moveDate);
    const daysUntilMove = (moveDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
    if (daysUntilMove <= 30) score += 20;
    else if (daysUntilMove <= 60) score += 10;
    else if (daysUntilMove <= 90) score += 5;
  }

  if (factors.viewingBooked) score += 25;

  if (factors.messageCount !== undefined) {
    if (factors.messageCount >= 5) score += 10;
    else if (factors.messageCount >= 3) score += 5;
  }

  if (factors.replyRate !== undefined) {
    score += Math.floor(factors.replyRate * 15);
  }

  if (factors.inquirySource === 'direct') score += 5;
  else if (factors.inquirySource === 'referral') score += 10;

  return Math.min(100, Math.max(0, score));
}

export function getScoreLabel(score: number): { label: string; color: string; priority: string } {
  if (score >= 80) return { label: 'S - 最高優先', color: '#ef4444', priority: '人間対応必須' };
  if (score >= 65) return { label: 'A - 高優先', color: '#f97316', priority: '優先対応' };
  if (score >= 45) return { label: 'B - 通常', color: '#eab308', priority: 'AI追客' };
  return { label: 'C - 低優先', color: '#6b7280', priority: '自動フォロー' };
}

export function updateCustomerScore(customerId: string): number {
  const messages = db.data.messages.filter(m => m.customer_id === customerId);
  const customer = db.data.customers.find(c => c.id === customerId);
  const viewings = db.data.viewings.filter(v => v.customer_id === customerId);

  if (!customer) return 50;

  const factors: ScoreFactors = {
    messageCount: messages.length,
    hasPhone: !!customer.phone,
    hasLineId: !!customer.line_id,
    budgetClarity: !!(customer.budget_min && customer.budget_max),
    moveDate: customer.move_date,
    viewingBooked: viewings.length > 0,
    inquirySource: customer.source,
    replyRate: Math.min(1, messages.length / 10),
  };

  const newScore = calculateScore(factors);
  const now = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }).replace(/\//g, '-');

  customer.score = newScore;
  customer.updated_at = now;

  db.data.score_history.push({
    id: uuidv4(),
    customer_id: customerId,
    score: newScore,
    reason: 'システム自動計算',
    recorded_at: now,
  });

  save();
  return newScore;
}
