import db, { save, Customer, Inquiry, Message, Viewing, Followup } from './db';
import { v4 as uuidv4 } from 'uuid';
import { updateCustomerScore } from './services/scoring';

const statuses = ['new', 'contacted', 'viewing_scheduled', 'viewing_done', 'negotiating', 'closed', 'lost'];
const sources = ['portal', 'portal', 'portal', 'direct', 'referral', 'sns'];
const areas = ['渋谷区', '新宿区', '港区', '目黒区', '世田谷区', '品川区', '江東区', '墨田区', '文京区', '豊島区'];
const rooms = ['1K', '1LDK', '2LDK', '3LDK', '1R', '2K'];
const names = [
  '田中 太郎', '鈴木 花子', '佐藤 健', '高橋 美咲', '伊藤 翔', '渡辺 さくら',
  '山本 大輔', '中村 彩', '小林 拓也', '加藤 優子', '吉田 悠', '山田 麻衣',
  '松本 雄介', '井上 理恵', '木村 勇気', '林 奈々', '清水 竜也', '山口 真由',
  '斎藤 浩二', '松田 恵美',
];

console.log('Seeding database...');

// Clear existing data
db.data.customers = [];
db.data.inquiries = [];
db.data.messages = [];
db.data.followups = [];
db.data.viewings = [];
db.data.score_history = [];

function localDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const s = String(d.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${dd} ${h}:${min}:${s}`;
}

names.forEach((name, i) => {
  const id = uuidv4();
  const budgetMin = [5, 6, 7, 8, 10, 12][i % 6] * 10 * 1000;
  const budgetMax = budgetMin + [2, 3, 5][i % 3] * 10 * 1000;
  const status = statuses[i % statuses.length];
  const daysAgo = Math.floor(Math.random() * 30);
  const createdDate = new Date(Date.now() - daysAgo * 86400000);
  const createdAt = localDateStr(createdDate);

  const moveDateDays = 30 + Math.floor(Math.random() * 90);
  const moveDate = new Date(Date.now() + moveDateDays * 86400000).toISOString().slice(0, 10);

  const customer: Customer = {
    id, name,
    email: `user${i + 1}@example.com`,
    phone: i % 3 !== 0 ? `090-${String(1000 + i).padStart(4, '0')}-${String(2000 + i).padStart(4, '0')}` : undefined,
    line_id: i % 4 !== 0 ? `line_${id.slice(0, 8)}` : undefined,
    source: sources[i % sources.length],
    status, score: 50,
    budget_min: budgetMin, budget_max: budgetMax,
    area: areas[i % areas.length], rooms: rooms[i % rooms.length],
    move_date: moveDate,
    created_at: createdAt, updated_at: createdAt,
  };
  db.data.customers.push(customer);

  // 問い合わせ
  const inquiryMessages = [
    `${areas[i % areas.length]}で${rooms[i % rooms.length]}を探しています。予算は月${budgetMin / 1000}〜${budgetMax / 1000}千円です。`,
    `こちらの物件について詳しく教えていただけますか？`,
    `${moveDate}頃に引越し予定です。空き状況を教えてください。`,
    `ペット可の物件を希望しています。何かありますか？`,
    `駅から徒歩10分以内の物件を探しています。`,
  ];
  const inquiryMsg = inquiryMessages[i % inquiryMessages.length];
  const inquiryId = uuidv4();

  db.data.inquiries.push({
    id: inquiryId, customer_id: id,
    message: inquiryMsg, channel: 'email', status: 'responded',
    received_at: createdAt,
  });
  db.data.messages.push({
    id: uuidv4(), customer_id: id, inquiry_id: inquiryId,
    direction: 'in', channel: 'email', content: inquiryMsg,
    is_ai_generated: 0, sent_at: createdAt,
  });

  // 返信
  if (i % 3 !== 0) {
    const replyDate = new Date(createdDate.getTime() + 15 * 60000);
    db.data.messages.push({
      id: uuidv4(), customer_id: id,
      direction: 'out', channel: 'email',
      content: `${name.split(' ')[0]}様、この度はお問い合わせいただきありがとうございます。ご希望のエリア・条件に合う物件をご案内できます。ぜひ一度お話しさせてください。`,
      is_ai_generated: 1, sent_at: localDateStr(replyDate),
    });
  }

  // 内見
  if (['viewing_scheduled', 'viewing_done', 'negotiating', 'closed'].includes(status)) {
    const viewingDate = new Date(Date.now() + (i % 2 === 0 ? 3 : -7) * 86400000);
    db.data.viewings.push({
      id: uuidv4(), customer_id: id,
      property_name: `${areas[i % areas.length]}・${rooms[i % rooms.length]}・${budgetMin / 1000}千円`,
      scheduled_at: localDateStr(viewingDate),
      status: ['viewing_done', 'negotiating', 'closed'].includes(status) ? 'completed' : 'scheduled',
    });
  }

  // フォローアップ
  if (['new', 'contacted'].includes(status)) {
    const followupDate = new Date(Date.now() + (2 + i % 5) * 86400000);
    db.data.followups.push({
      id: uuidv4(), customer_id: id,
      scheduled_at: localDateStr(followupDate),
      type: 'message',
      content: `${name.split(' ')[0]}様への追客メッセージ`,
      status: 'pending',
    });
  }
});

save();

// スコア計算
for (const c of db.data.customers) {
  updateCustomerScore(c.id);
}

console.log(`✓ ${names.length}件の顧客データを投入しました`);
