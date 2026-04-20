import { google } from 'googleapis';
import db, { save } from '../db';

// Google Calendar colorId 1-11 に担当者名をハッシュで割り当て
function agentColorId(name?: string): string {
  if (!name) return '8'; // デフォルト: ブルーベリー
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) & 0x7fffffff;
  return String((h % 11) + 1);
}

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID!;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET!;
const REDIRECT_URI = `http://localhost:3001/api/calendar/callback`;

export function getOAuth2Client() {
  return new google.auth.OAuth2(CLIENT_ID, CLIENT_SECRET, REDIRECT_URI);
}

export function getAuthUrl(): string {
  const oauth2Client = getOAuth2Client();
  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: ['https://www.googleapis.com/auth/calendar'],
  });
}

export async function handleCallback(code: string): Promise<void> {
  const oauth2Client = getOAuth2Client();
  const { tokens } = await oauth2Client.getToken(code);
  db.data.google_calendar_tokens = {
    access_token: tokens.access_token!,
    refresh_token: tokens.refresh_token!,
    expiry_date: tokens.expiry_date!,
  };
  save();
}

export function isCalendarConnected(): boolean {
  return !!(db.data.google_calendar_tokens?.refresh_token);
}

export function disconnectCalendar(): void {
  db.data.google_calendar_tokens = undefined;
  save();
}

export async function createCalendarEvent(params: {
  property_name: string;
  scheduled_at: string;
  customer_name: string;
  assigned_to?: string;
  notes?: string;
}): Promise<string | null> {
  const tokens = db.data.google_calendar_tokens;
  if (!tokens?.refresh_token) return null;

  try {
    const oauth2Client = getOAuth2Client();
    oauth2Client.setCredentials({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expiry_date: tokens.expiry_date,
    });

    // トークンが更新されたら保存
    oauth2Client.on('tokens', (newTokens) => {
      if (newTokens.access_token) {
        db.data.google_calendar_tokens = {
          access_token: newTokens.access_token,
          refresh_token: newTokens.refresh_token || tokens.refresh_token,
          expiry_date: newTokens.expiry_date || tokens.expiry_date,
        };
        save();
      }
    });

    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

    const start = new Date(params.scheduled_at);
    const end = new Date(start.getTime() + 60 * 60 * 1000);

    const event = await calendar.events.insert({
      calendarId: 'primary',
      requestBody: {
        summary: `🏠 内見: ${params.customer_name}様 - ${params.property_name}${params.assigned_to ? ` [担当: ${params.assigned_to}]` : ''}`,
        description: `${params.assigned_to ? `担当者: ${params.assigned_to}\n` : ''}${params.notes || ''}`,
        start: { dateTime: start.toISOString(), timeZone: 'Asia/Tokyo' },
        end: { dateTime: end.toISOString(), timeZone: 'Asia/Tokyo' },
        colorId: agentColorId(params.assigned_to),
      },
    });

    return event.data.htmlLink || null;
  } catch (e: any) {
    console.error('Googleカレンダー登録エラー:', e.message);
    return null;
  }
}

/**
 * Googleカレンダーをポーリングして新規イベントをDBの内見に自動登録
 */
export async function syncCalendarToDb(): Promise<number> {
  const tokens = db.data.google_calendar_tokens;
  if (!tokens?.refresh_token) return 0;

  try {
    const oauth2Client = getOAuth2Client();
    oauth2Client.setCredentials({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expiry_date: tokens.expiry_date,
    });
    oauth2Client.on('tokens', (newTokens) => {
      if (newTokens.access_token) {
        db.data.google_calendar_tokens = {
          access_token: newTokens.access_token,
          refresh_token: newTokens.refresh_token || tokens.refresh_token,
          expiry_date: newTokens.expiry_date || tokens.expiry_date,
        };
        save();
      }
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

    const events = response.data.items || [];
    let added = 0;

    for (const event of events) {
      if (!event.start?.dateTime || !event.id) continue;

      const scheduledAt = event.start.dateTime.slice(0, 16);

      // すでにDBに同じgcal_event_idで登録済みならスキップ
      const alreadyExists = db.data.viewings.some(
        v => (v as any).gcal_event_id === event.id
      );
      if (alreadyExists) continue;

      // 内見イベントっぽいタイトルかチェック（🏠 or 内見 を含む）
      const title = event.summary || '';
      const isViewing = /🏠|内見|内覧|見学/.test(title);
      if (!isViewing) continue;

      // タイトルから顧客名・物件名を抽出
      // 形式: 🏠 内見: 顧客名様 - 物件名 [担当: xxx]
      const matchCustomer = title.match(/内見[:：]\s*(.+?)様/);
      const matchProperty = title.match(/様\s*[-－]\s*(.+?)(?:\s*\[|$)/);
      const customerName = matchCustomer?.[1]?.trim() || '';
      const propertyName = matchProperty?.[1]?.trim() || title;

      const nowStr = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }).replace(/\//g, '-');

      // 顧客をDBで検索
      const customer = db.data.customers.find(c => c.name === customerName);

      const viewingEntry: any = {
        id: event.id,
        customer_id: customer?.id || null,
        property_name: propertyName,
        scheduled_at: scheduledAt,
        status: 'scheduled',
        auto_created: true,
        created_at: nowStr,
        gcal_event_id: event.id,
      };

      db.data.viewings.push(viewingEntry);

      if (customer && !['viewing_done', 'negotiating', 'closed'].includes(customer.status)) {
        customer.status = 'viewing_scheduled';
        customer.updated_at = nowStr;
      }

      added++;
      console.log(`📅 Googleカレンダーから内見自動登録: ${customerName || title} ${scheduledAt}`);
    }

    if (added > 0) save();
    return added;
  } catch (e: any) {
    console.error('カレンダー同期エラー:', e.message);
    return 0;
  }
}

let calendarSyncInterval: ReturnType<typeof setInterval> | null = null;

export function startCalendarSync(intervalMs = 5 * 60 * 1000) {
  if (calendarSyncInterval) return;
  console.log('📅 Googleカレンダー自動同期開始（5分ごと）');
  // 起動直後に1回実行
  syncCalendarToDb().catch(() => {});
  calendarSyncInterval = setInterval(() => {
    syncCalendarToDb().catch(() => {});
  }, intervalMs);
}

/**
 * お客様向け「カレンダーに追加」リンク（OAuth不要）
 */
export function buildAddToCalendarUrl(params: {
  property_name: string;
  scheduled_at: string;
  customer_name: string;
  notes?: string;
}): string {
  const start = new Date(params.scheduled_at);
  const end = new Date(start.getTime() + 60 * 60 * 1000);

  const fmt = (d: Date) =>
    d.getFullYear().toString() +
    String(d.getMonth() + 1).padStart(2, '0') +
    String(d.getDate()).padStart(2, '0') + 'T' +
    String(d.getHours()).padStart(2, '0') +
    String(d.getMinutes()).padStart(2, '0') + '00';

  const text = encodeURIComponent(`🏠 内見: ${params.customer_name}様 - ${params.property_name}`);
  const dates = `${fmt(start)}/${fmt(end)}`;
  const details = encodeURIComponent(params.notes || '');

  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${dates}&details=${details}`;
}
