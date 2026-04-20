import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import db, { save } from '../db';
import { buildAddToCalendarUrl, createCalendarEvent } from '../services/calendar';
import { sendEmail } from '../services/email';

const router = Router();

const DAY_NAMES = ['日', '月', '火', '水', '木', '金', '土'];
const WEEKDAY_HOURS = [10, 11, 13, 14, 15, 16, 17];
const SATURDAY_HOURS = [10, 11, 13, 14, 15];

function pad(n: number) { return String(n).padStart(2, '0'); }

function getJSTNow(): Date {
  return new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Tokyo' }));
}

function formatSlot(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

function getAvailableSlotsByDay(customerId: string): Array<{ date: string; label: string; dayLabel: string; slots: string[] }> {
  const now = getJSTNow();
  const bookedSlots = new Set(
    db.data.viewings
      .filter(v => v.status === 'scheduled' && v.customer_id !== customerId)
      .map(v => v.scheduled_at.slice(0, 16))
  );

  const days: Array<{ date: string; label: string; dayLabel: string; slots: string[] }> = [];

  for (let d = 1; d <= 14; d++) {
    const date = new Date(now);
    date.setDate(date.getDate() + d);
    const dow = date.getDay();
    if (dow === 0) continue; // 日曜はスキップ

    const hours = dow === 6 ? SATURDAY_HOURS : WEEKDAY_HOURS;
    const dateStr = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const slots: string[] = [];

    for (const h of hours) {
      const slotDate = new Date(date);
      slotDate.setHours(h, 0, 0, 0);
      const slot = formatSlot(slotDate);
      if (!bookedSlots.has(slot)) slots.push(slot);
    }

    if (slots.length > 0) {
      days.push({
        date: dateStr,
        label: `${date.getMonth() + 1}/${date.getDate()}`,
        dayLabel: DAY_NAMES[dow],
        slots,
      });
    }
  }

  return days;
}

function slotToDisplay(slot: string): string {
  return slot.slice(11, 16); // "14:00"
}

// 予約ページ（HTML）
router.get('/:token', (req: Request, res: Response) => {
  const customer = db.data.customers.find(c => c.booking_token === req.params.token);
  if (!customer) return res.status(404).send('<h2>リンクが無効です</h2>');

  const inquiry = db.data.inquiries
    .filter(i => i.customer_id === customer.id)
    .sort((a, b) => b.received_at.localeCompare(a.received_at))[0];

  const propertyName = inquiry?.property_name || '';
  const days = getAvailableSlotsByDay(customer.id);

  const slotsHtml = days.map(day => `
    <div class="day-block">
      <div class="day-header">
        <span class="date">${day.label}</span>
        <span class="dow ${day.dayLabel === '土' ? 'sat' : ''}">${day.dayLabel}</span>
      </div>
      <div class="slots">
        ${day.slots.map(slot => `
          <button class="slot-btn" onclick="selectSlot('${slot}', '${day.label}(${day.dayLabel})', '${slotToDisplay(slot)}')">
            ${slotToDisplay(slot)}
          </button>
        `).join('')}
      </div>
    </div>
  `).join('');

  const html = `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>内見日時のご選択</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Hiragino Sans', sans-serif; background: #f8fafc; color: #1e293b; }
    .container { max-width: 600px; margin: 0 auto; padding: 24px 16px; }
    .header { background: linear-gradient(135deg, #6366f1, #8b5cf6); color: #fff; border-radius: 16px; padding: 24px; margin-bottom: 24px; text-align: center; }
    .header h1 { font-size: 20px; font-weight: 700; margin-bottom: 6px; }
    .header p { font-size: 14px; opacity: 0.85; }
    .property-badge { background: rgba(255,255,255,0.2); border-radius: 8px; padding: 8px 14px; margin-top: 12px; font-size: 13px; display: inline-block; }
    .section-title { font-size: 15px; font-weight: 600; color: #1e293b; margin-bottom: 16px; }
    .calendar { display: flex; flex-direction: column; gap: 12px; }
    .day-block { background: #fff; border-radius: 12px; padding: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.06); border: 1px solid #f1f5f9; }
    .day-header { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
    .date { font-size: 16px; font-weight: 700; color: #1e293b; }
    .dow { font-size: 13px; font-weight: 600; color: #6366f1; background: #ede9fe; border-radius: 6px; padding: 2px 8px; }
    .dow.sat { color: #2563eb; background: #dbeafe; }
    .slots { display: flex; flex-wrap: wrap; gap: 8px; }
    .slot-btn { padding: 8px 16px; border-radius: 8px; border: 2px solid #e2e8f0; background: #fff; font-size: 14px; font-weight: 600; cursor: pointer; color: #1e293b; transition: all 0.15s; }
    .slot-btn:hover { border-color: #6366f1; color: #6366f1; background: #ede9fe; }
    /* 確認モーダル */
    .overlay { display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 100; align-items: center; justify-content: center; }
    .overlay.show { display: flex; }
    .modal { background: #fff; border-radius: 16px; padding: 28px; width: calc(100% - 32px); max-width: 420px; }
    .modal h2 { font-size: 18px; font-weight: 700; margin-bottom: 6px; }
    .modal .selected-info { background: #ede9fe; border-radius: 10px; padding: 14px; margin: 16px 0; font-size: 15px; font-weight: 600; color: #6366f1; text-align: center; }
    .modal-btns { display: flex; gap: 10px; margin-top: 8px; }
    .btn-cancel { flex: 1; padding: 11px; border-radius: 8px; border: 1px solid #e2e8f0; background: #fff; font-size: 14px; cursor: pointer; }
    .btn-confirm { flex: 2; padding: 11px; border-radius: 8px; border: none; background: #6366f1; color: #fff; font-size: 14px; font-weight: 700; cursor: pointer; }
    .btn-confirm:disabled { background: #c7d2fe; cursor: not-allowed; }
    .success-page { text-align: center; padding: 40px 20px; }
    .success-icon { font-size: 64px; margin-bottom: 16px; }
    .success-page h2 { font-size: 22px; font-weight: 700; margin-bottom: 8px; }
    .success-page p { color: #64748b; font-size: 14px; margin-bottom: 20px; }
    .cal-btn { display: inline-flex; align-items: center; gap: 8px; padding: 12px 24px; border-radius: 10px; background: #4285f4; color: #fff; font-size: 14px; font-weight: 700; text-decoration: none; }
  </style>
</head>
<body>
<div class="container" id="main">
  <div class="header">
    <h1>📅 内見日時のご選択</h1>
    <p>${customer.name}様、ご希望の日時をお選びください</p>
    ${propertyName ? `<div class="property-badge">🏠 ${propertyName}</div>` : ''}
  </div>
  <p class="section-title">ご都合の良い日時を選んでください（今後2週間）</p>
  <div class="calendar">
    ${slotsHtml}
  </div>
</div>

<div class="overlay" id="overlay">
  <div class="modal">
    <h2>内見予約の確認</h2>
    <p style="font-size:13px;color:#64748b">以下の日時でよろしいですか？</p>
    <div class="selected-info" id="selectedInfo">—</div>
    <p style="font-size:12px;color:#94a3b8;margin-bottom:4px">ご予約確定後、確認メールをお送りします</p>
    <div class="modal-btns">
      <button class="btn-cancel" onclick="closeModal()">戻る</button>
      <button class="btn-confirm" id="confirmBtn" onclick="confirmBooking()">予約を確定する</button>
    </div>
  </div>
</div>

<script>
  let selectedSlot = null;

  function selectSlot(slot, dateLabel, timeLabel) {
    selectedSlot = slot;
    document.getElementById('selectedInfo').textContent = dateLabel + ' ' + timeLabel + '〜';
    document.getElementById('overlay').classList.add('show');
  }

  function closeModal() {
    document.getElementById('overlay').classList.remove('show');
    selectedSlot = null;
  }

  async function confirmBooking() {
    if (!selectedSlot) return;
    const btn = document.getElementById('confirmBtn');
    btn.disabled = true;
    btn.textContent = '処理中...';

    const res = await fetch(location.pathname, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slot: selectedSlot })
    });
    const data = await res.json();

    if (data.success) {
      document.getElementById('main').innerHTML = \`
        <div class="success-page">
          <div class="success-icon">✅</div>
          <h2>内見のご予約ありがとうございます！</h2>
          <p>ご予約日時：\${data.displayDate}<br>物件：\${data.propertyName || ''}<br><br>確認メールをお送りしましたのでご確認ください。</p>
          \${data.calendarLink ? \`<a href="\${data.calendarLink}" target="_blank" class="cal-btn">📅 Googleカレンダーに追加</a>\` : ''}
        </div>
      \`;
      document.getElementById('overlay').classList.remove('show');
    } else {
      btn.disabled = false;
      btn.textContent = '予約を確定する';
      alert('予約に失敗しました。もう一度お試しください。');
    }
  }
</script>
</body>
</html>`;

  res.send(html);
});

// 予約確定（POST）
router.post('/:token', async (req: Request, res: Response) => {
  const customer = db.data.customers.find(c => c.booking_token === req.params.token);
  if (!customer) return res.status(404).json({ success: false, error: 'Invalid token' });

  const { slot } = req.body as { slot: string };
  if (!slot) return res.status(400).json({ success: false, error: 'slot required' });

  const inquiry = db.data.inquiries
    .filter(i => i.customer_id === customer.id)
    .sort((a, b) => b.received_at.localeCompare(a.received_at))[0];
  const propertyName = inquiry?.property_name || '物件';

  // 内見登録
  const calendarLink = buildAddToCalendarUrl({
    property_name: propertyName,
    scheduled_at: slot,
    customer_name: customer.name,
  });

  const nowStr = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }).replace(/\//g, '-');
  db.data.viewings.push({
    id: uuidv4(),
    customer_id: customer.id,
    property_name: propertyName,
    scheduled_at: slot,
    status: 'scheduled',
    calendar_link: calendarLink,
    auto_created: true,
    created_at: nowStr,
  });

  if (!['viewing_done', 'negotiating', 'closed'].includes(customer.status)) {
    customer.status = 'viewing_scheduled';
    customer.updated_at = nowStr;
  }
  save();

  // システム側Googleカレンダーに自動登録（連携済みの場合）
  createCalendarEvent({ property_name: propertyName, scheduled_at: slot, customer_name: customer.name, assigned_to: customer.assigned_to })
    .then(link => { if (link) console.log(`📅 Googleカレンダー登録(予約): ${customer.name}様`); })
    .catch(() => {});

  // 日時表示
  const slotDate = new Date(slot);
  const displayDate = slotDate.toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }) +
    ' ' + slot.slice(11, 16) + '〜';

  // 確認メール送信
  if (customer.email) {
    const confirmBody = `${customer.name}様

この度は内見のご予約をいただきありがとうございます。

━━━━━━━━━━━━━━━━━━━━
【ご予約内容】
物件：${propertyName}
日時：${displayDate}
━━━━━━━━━━━━━━━━━━━━

当日は担当者がご案内いたします。
ご不明な点がございましたら、お気軽にご返信ください。

${calendarLink ? `Googleカレンダーへの追加はこちら：\n${calendarLink}` : ''}

どうぞよろしくお願いいたします。`;

    await sendEmail(customer.email, `【内見予約確定】${propertyName} ${displayDate}`, confirmBody)
      .catch(e => console.error('確認メール送信エラー:', e));
  }

  console.log(`📅 内見予約確定: ${customer.name}様 ${displayDate}`);
  res.json({ success: true, displayDate, propertyName, calendarLink });
});

export default router;
