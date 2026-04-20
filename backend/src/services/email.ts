import nodemailer from 'nodemailer';
import * as imaps from 'imap-simple';
import { simpleParser } from 'mailparser';
import { v4 as uuidv4 } from 'uuid';
import db, { save, Customer, Inquiry, Message } from '../db';
import { updateCustomerScore } from './scoring';
import { generateInitialResponse, analyzeCustomerIntent, extractViewingDateFromEmail } from './ai';
import { buildAddToCalendarUrl } from './calendar';

const GMAIL_USER = process.env.GMAIL_USER!;
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD!;

// メール送信トランスポーター
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD },
});

// 接続テスト
export async function verifyEmailConnection(): Promise<boolean> {
  try {
    await transporter.verify();
    return true;
  } catch (e) {
    console.error('Gmail接続エラー:', e);
    return false;
  }
}

// メール送信
export async function sendEmail(to: string, subject: string, body: string): Promise<boolean> {
  try {
    await transporter.sendMail({
      from: `成約最大化エンジン <${GMAIL_USER}>`,
      to,
      subject,
      text: body,
      html: body.replace(/\n/g, '<br>'),
    });
    return true;
  } catch (e) {
    console.error('メール送信エラー:', e);
    return false;
  }
}

// 受信メール解析・顧客登録
export async function processIncomingEmail(parsed: any): Promise<{ customerId: string; isNew: boolean } | null> {
  const fromAddress = parsed.from?.value?.[0]?.address || '';
  const fromName = parsed.from?.value?.[0]?.name || fromAddress.split('@')[0];
  const subject = parsed.subject || '';
  const text = parsed.text || '';
  const body = text.slice(0, 2000);

  if (!fromAddress || !body) return null;

  const searchTarget = (subject + ' ' + body).toLowerCase();

  // DBからキーワードを取得
  const portalKeywords = db.data.keywords.filter(k => k.type === 'portal').map(k => k.word);
  const excludeKeywords = db.data.keywords.filter(k => k.type === 'exclude').map(k => k.word);

  // 除外キーワードチェック
  const isExcluded = excludeKeywords.some(kw => searchTarget.includes(kw.toLowerCase()));
  if (isExcluded) {
    console.log(`⏭ スキップ（除外キーワード一致）: ${subject}`);
    return null;
  }

  // ポータルキーワードチェック
  const isPortalMail = portalKeywords.some(kw => searchTarget.includes(kw.toLowerCase()));
  if (!isPortalMail) {
    console.log(`⏭ スキップ（ポータルキーワード不一致）: ${subject}`);
    return null;
  }

  console.log(`✓ ポータル反響メール検知: ${subject}`);

  // 既存顧客チェック（メールアドレスで）
  let customer = db.data.customers.find(c => c.email === fromAddress);
  let isNew = false;

  if (!customer) {
    // AI解析で顧客情報を抽出
    const analysis = await analyzeCustomerIntent(body).catch(() => null);

    const id = uuidv4();
    const now = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }).replace(/\//g, '-');

    customer = {
      id,
      name: fromName || analysis?.extractedInfo?.area || '未設定',
      email: fromAddress,
      source: isPortalMail ? 'portal' : 'direct',
      status: 'new',
      score: 50,
      area: analysis?.extractedInfo?.area,
      rooms: analysis?.extractedInfo?.rooms,
      move_date: analysis?.extractedInfo?.moveDate,
      booking_token: uuidv4(),
      created_at: now,
      updated_at: now,
    };
    db.data.customers.push(customer);
    isNew = true;
  }

  // 問い合わせ登録
  const inquiryId = uuidv4();
  const now = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }).replace(/\//g, '-');

  const inquiry: Inquiry = {
    id: inquiryId,
    customer_id: customer.id,
    property_name: subject,
    message: body,
    channel: 'email',
    status: 'pending',
    received_at: now,
  };
  db.data.inquiries.push(inquiry);

  const message: Message = {
    id: uuidv4(),
    customer_id: customer.id,
    inquiry_id: inquiryId,
    direction: 'in',
    channel: 'email',
    content: body,
    is_ai_generated: 0,
    sent_at: now,
  };
  db.data.messages.push(message);
  save();
  updateCustomerScore(customer.id);

  // 既存顧客からの返信に内見希望日時が含まれていれば自動登録
  if (!isNew && !['closed', 'lost'].includes(customer.status)) {
    const latestInquiry = db.data.inquiries
      .filter(i => i.customer_id === customer.id)
      .sort((a, b) => b.received_at.localeCompare(a.received_at))[0];

    try {
      const viewingDate = await extractViewingDateFromEmail(body, latestInquiry?.property_name);
      if (viewingDate?.found && viewingDate.datetime) {
        const propertyName = viewingDate.property || latestInquiry?.property_name || '内見';
        const calendarLink = buildAddToCalendarUrl({
          property_name: propertyName,
          scheduled_at: viewingDate.datetime,
          customer_name: customer.name,
        });
        db.data.viewings.push({
          id: uuidv4(),
          customer_id: customer.id,
          property_name: propertyName,
          scheduled_at: viewingDate.datetime,
          status: 'scheduled',
          calendar_link: calendarLink,
          auto_created: true,
          created_at: now,
        });
        if (!['viewing_done', 'negotiating', 'closed'].includes(customer.status)) {
          customer.status = 'viewing_scheduled';
          customer.updated_at = now;
        }
        save();
        console.log(`📅 内見自動登録: ${customer.name}様 ${viewingDate.datetime} ${propertyName}`);
      }
    } catch (e) {
      console.error('内見日時抽出エラー:', e);
    }
  }

  return { customerId: customer.id, isNew };
}

// 受信メール取得（IMAP）
export async function fetchUnreadEmails(): Promise<number> {
  const config = {
    imap: {
      user: GMAIL_USER,
      password: GMAIL_APP_PASSWORD,
      host: 'imap.gmail.com',
      port: 993,
      tls: true,
      tlsOptions: { rejectUnauthorized: false },
      authTimeout: 10000,
    },
  };

  let processed = 0;

  try {
    const connection = await imaps.connect(config);

    // INBOX → [Gmail]/All Mail の順で検索（カテゴリ振り分け対策）
    const boxes = ['INBOX', '[Gmail]/All Mail'];
    let messages: any[] = [];

    for (const box of boxes) {
      try {
        await connection.openBox(box);
        // 未読 OR 過去24時間以内（既読になっていても拾い直す）
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const criteria = [['OR', ['UNSEEN'], ['SINCE', since]]];
        const fetchOptions = { bodies: ['HEADER', 'TEXT', ''], markSeen: false };
        const found = await connection.search(criteria, fetchOptions);
        console.log(`📂 ${box}: ${found.length}件`);
        if (found.length > 0) { messages = found; break; }
      } catch (_e) { continue; }
    }

    for (const msg of messages) {
      try {
        const all = msg.parts.find((p: any) => p.which === '');
        if (!all) continue;

        const parsed = await simpleParser(all.body);

        // 自分自身・no-reply・自動送信アドレスは無視
        const fromAddr = parsed.from?.value?.[0]?.address || '';
        if (fromAddr === GMAIL_USER) continue;
        if (/no-?reply|noreply|donotreply|mailer-daemon|postmaster/i.test(fromAddr)) continue;

        // 重複処理防止（Message-IDをDBに記録）
        const messageId = parsed.messageId || '';
        if (messageId && db.data.processed_mail_ids.includes(messageId)) {
          console.log(`⏭ スキップ（処理済み）: ${parsed.subject}`);
          continue;
        }
        if (messageId) {
          db.data.processed_mail_ids.push(messageId);
          // 古いIDは1000件超えたら削除
          if (db.data.processed_mail_ids.length > 1000) {
            db.data.processed_mail_ids.splice(0, 100);
          }
          save();
        }

        // Reply-To があれば返信先に使う（ポータルの中継アドレス対応）
        const replyTo = parsed.replyTo?.value?.[0]?.address || fromAddr;

        const result = await processIncomingEmail(parsed);
        if (!result) continue;

        const customer = db.data.customers.find(c => c.id === result.customerId);
        const inquiry = db.data.inquiries.filter(i => i.customer_id === result.customerId).slice(-1)[0];
        if (!customer || !inquiry) continue;

        const sendTo = replyTo || customer.email;
        if (!sendTo) { console.warn('⚠️ 返信先アドレス不明'); continue; }

        console.log(`🤖 AI返信文生成中: ${customer.name}様`);
        const replyText = await generateInitialResponse({
          name: customer.name,
          area: customer.area,
          budget_min: customer.budget_min,
          budget_max: customer.budget_max,
          rooms: customer.rooms,
          move_date: customer.move_date,
          inquiryMessage: inquiry.message,
          propertyName: inquiry.property_name,
          bookingUrl: /内見|見学|内覧|物件を見|見てみたい|見に行|案内/.test(inquiry.message)
            ? (db.data.company_info?.calendly_url || undefined)
            : undefined,
        }).catch((e: any) => { console.error('AI生成エラー:', e.message); return null; });

        if (!replyText) continue;

        // 会社署名を末尾に付加
        const company = db.data.company_info;
        const hasSignature = company.name || company.address || company.phone || company.url;
        const signature = hasSignature
          ? `\n\n---\n${[company.name, company.address, company.phone, company.url].filter(Boolean).join('\n')}`
          : '';
        const finalReplyText = replyText + signature;

        const sent = await sendEmail(
          sendTo,
          `Re: ${inquiry.property_name || 'お問い合わせありがとうございます'}`,
          finalReplyText
        );
        console.log(sent ? `✅ 返信送信完了 → ${sendTo}` : `❌ 返信送信失敗 → ${sendTo}`);

        if (sent) {
          const now = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }).replace(/\//g, '-');
          db.data.messages.push({
            id: uuidv4(),
            customer_id: customer.id,
            direction: 'out',
            channel: 'email',
            content: finalReplyText,
            is_ai_generated: 1,
            sent_at: now,
          });
          save();
          updateCustomerScore(customer.id);
          processed++;
        }
      } catch (e) {
        console.error('メール処理エラー:', e);
      }
    }

    connection.end();
  } catch (e) {
    console.error('IMAP接続エラー:', e);
    throw e;
  }

  return processed;
}

// 定期ポーリング（5分ごと）
let pollingInterval: ReturnType<typeof setInterval> | null = null;

export function startEmailPolling(intervalMs = 5 * 60 * 1000) {
  if (pollingInterval) return;

  console.log(`📧 メール監視開始（${intervalMs / 60000}分ごと）: ${GMAIL_USER}`);

  pollingInterval = setInterval(async () => {
    try {
      const count = await fetchUnreadEmails();
      if (count > 0) console.log(`✓ ${count}件の新着メールを処理しました`);
    } catch (e) {
      console.error('メールポーリングエラー:', e);
    }
  }, intervalMs);
}

export function stopEmailPolling() {
  if (pollingInterval) {
    clearInterval(pollingInterval);
    pollingInterval = null;
    console.log('メール監視を停止しました');
  }
}
