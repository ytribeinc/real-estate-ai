import { LowSync, JSONFileSync } from 'lowdb';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

export interface Customer {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  line_id?: string;
  source: string;
  status: string;
  score: number;
  budget_min?: number;
  budget_max?: number;
  area?: string;
  rooms?: string;
  move_date?: string;
  notes?: string;
  booking_token?: string;
  assigned_to?: string;
  created_at: string;
  updated_at: string;
}

export interface Inquiry {
  id: string;
  customer_id: string;
  property_name?: string;
  message: string;
  channel: string;
  status: string;
  received_at: string;
}

export interface Message {
  id: string;
  customer_id: string;
  inquiry_id?: string;
  direction: 'in' | 'out';
  channel: string;
  content: string;
  is_ai_generated: number;
  sent_at: string;
}

export interface Followup {
  id: string;
  customer_id: string;
  scheduled_at: string;
  type: string;
  content?: string;
  status: string;
  completed_at?: string;
}

export interface Viewing {
  id: string;
  customer_id: string;
  property_name: string;
  scheduled_at: string;
  status: string;
  result?: string;
  notes?: string;
  calendar_link?: string;
  auto_created?: boolean;
  created_at?: string;
}

export interface ScoreHistory {
  id: string;
  customer_id: string;
  score: number;
  reason?: string;
  recorded_at: string;
}

export interface Keyword {
  id: string;
  word: string;
  type: 'portal' | 'exclude';
  created_at: string;
}

export interface CompanyInfo {
  name: string;
  address: string;
  phone: string;
  url: string;
  calendly_url?: string;
}

export interface GoogleCalendarTokens {
  access_token: string;
  refresh_token: string;
  expiry_date: number;
}

export interface DbSchema {
  customers: Customer[];
  inquiries: Inquiry[];
  messages: Message[];
  followups: Followup[];
  viewings: Viewing[];
  score_history: ScoreHistory[];
  keywords: Keyword[];
  processed_mail_ids: string[];
  company_info: CompanyInfo;
  google_calendar_tokens?: GoogleCalendarTokens;
}

import { PORTAL_KEYWORDS, EXCLUDE_KEYWORDS } from './config/portalKeywords';

function buildDefaultKeywords(): Keyword[] {
  const now = new Date().toISOString();
  return [
    ...PORTAL_KEYWORDS.map((word, i) => ({ id: `portal_${i}`, word, type: 'portal' as const, created_at: now })),
    ...EXCLUDE_KEYWORDS.map((word, i) => ({ id: `exclude_${i}`, word, type: 'exclude' as const, created_at: now })),
  ];
}

const defaultData: DbSchema = {
  customers: [], inquiries: [], messages: [],
  followups: [], viewings: [], score_history: [],
  keywords: buildDefaultKeywords(),
  processed_mail_ids: [],
  company_info: { name: '', address: '', phone: '', url: '' },
};

const adapter = new JSONFileSync<DbSchema>(path.join(dataDir, 'db.json'));
const _db = new LowSync<DbSchema>(adapter);
_db.read();
if (!_db.data) _db.data = defaultData;
// キーワードが未初期化の場合に補完
if (!_db.data.keywords) _db.data.keywords = buildDefaultKeywords();
if (!_db.data.processed_mail_ids) _db.data.processed_mail_ids = [];
if (!_db.data.company_info) _db.data.company_info = { name: '', address: '', phone: '', url: '' };
// 既存顧客にbooking_tokenがなければ補完
for (const c of _db.data.customers) {
  if (!c.booking_token) c.booking_token = uuidv4();
}
_db.write();

// Typed wrapper with guaranteed non-null data
const db = {
  get data(): DbSchema { return _db.data as DbSchema; },
  set data(val: DbSchema) { _db.data = val; },
  write() { _db.write(); },
};

export function save() { _db.write(); }

export default db;
