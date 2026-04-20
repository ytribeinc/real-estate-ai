import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import db, { save } from '../db';
import { createCalendarEvent } from '../services/calendar';
import { updateCustomerScore } from '../services/scoring';

const router = Router();

// TimeRex Webhook受信
// TimeRex設定: Webhook URL = https://your-tunnel/api/timerex/webhook
router.post('/webhook', async (req: Request, res: Response) => {
  try {
    const payload = req.body;
    console.log('📅 TimeRex Webhook受信:', JSON.stringify(payload, null, 2));

    // TimeRexのペイロード構造に合わせて抽出
    // 予約者のメールアドレスで顧客を特定
    const guestEmail = payload.guest?.email || payload.email || payload.attendee_email || '';
    const guestName  = payload.guest?.name  || payload.name  || payload.attendee_name  || '';
    const startTime  = payload.start_time   || payload.start || payload.scheduled_at   || '';
    const eventTitle = payload.event_type?.name || payload.title || '内見';

    if (!startTime) {
      console.warn('TimeRex Webhook: start_timeが取得できませんでした', payload);
      return res.json({ success: false, message: 'start_time not found' });
    }

    // 顧客をメールで検索（なければ名前で検索）
    let customer = db.data.customers.find(c => c.email && c.email === guestEmail);
    if (!customer && guestName) {
      customer = db.data.customers.find(c => c.name === guestName);
    }

    const nowStr = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }).replace(/\//g, '-');

    if (!customer) {
      // 顧客が見つからない場合は新規作成
      const id = uuidv4();
      customer = {
        id,
        name: guestName || guestEmail.split('@')[0] || '不明',
        email: guestEmail || undefined,
        source: 'timerex',
        status: 'viewing_scheduled',
        score: 60,
        booking_token: uuidv4(),
        created_at: nowStr,
        updated_at: nowStr,
      };
      db.data.customers.push(customer);
      console.log(`👤 TimeRex新規顧客作成: ${customer.name}`);
    }

    // 重複チェック（同じ顧客の同じ時間の内見がすでにあれば登録しない）
    const duplicate = db.data.viewings.find(
      v => v.customer_id === customer!.id && v.scheduled_at.slice(0, 16) === startTime.slice(0, 16)
    );
    if (duplicate) {
      console.log(`⏭ 重複スキップ: ${customer.name}様 ${startTime}`);
      return res.json({ success: true, message: 'duplicate' });
    }

    // 内見登録
    const viewingId = uuidv4();
    db.data.viewings.push({
      id: viewingId,
      customer_id: customer.id,
      property_name: eventTitle,
      scheduled_at: startTime.slice(0, 16),
      status: 'scheduled',
      auto_created: true,
      created_at: nowStr,
    });

    // 顧客ステータス更新
    if (!['viewing_done', 'negotiating', 'closed'].includes(customer.status)) {
      customer.status = 'viewing_scheduled';
      customer.updated_at = nowStr;
    }

    save();
    updateCustomerScore(customer.id);

    // Googleカレンダーに登録
    createCalendarEvent({
      property_name: eventTitle,
      scheduled_at: startTime.slice(0, 16),
      customer_name: customer.name,
      assigned_to: customer.assigned_to,
    }).then(link => {
      if (link) console.log(`📅 Googleカレンダー登録(TimeRex): ${customer!.name}様`);
    }).catch(() => {});

    console.log(`✅ TimeRex内見登録: ${customer.name}様 ${startTime.slice(0, 16)} ${eventTitle}`);
    res.json({ success: true });
  } catch (e: any) {
    console.error('TimeRex Webhookエラー:', e);
    res.status(500).json({ success: false, error: e.message });
  }
});

export default router;
