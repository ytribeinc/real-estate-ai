import { Router, Request, Response } from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { v4 as uuidv4 } from 'uuid';
import db, { save, Customer, Inquiry, Message } from '../db';
import { updateCustomerScore } from '../services/scoring';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// ポータルサイトごとのカラム名マッピング（よくある列名に対応）
const COLUMN_MAP: Record<string, string> = {
  // 氏名
  '氏名': 'name', 'お名前': 'name', '名前': 'name', 'name': 'name',
  '顧客名': 'name', 'ご氏名': 'name', '姓名': 'name',
  // メール
  'メールアドレス': 'email', 'メール': 'email', 'email': 'email',
  'mail': 'email', 'e-mail': 'email', 'メールアドレス（PC）': 'email',
  // 電話
  '電話番号': 'phone', '電話': 'phone', 'TEL': 'phone', 'tel': 'phone',
  '携帯電話': 'phone', '携帯番号': 'phone', '連絡先': 'phone',
  // エリア
  '希望エリア': 'area', 'エリア': 'area', '希望地域': 'area',
  '希望エリア・沿線': 'area', '沿線・エリア': 'area', '希望地区': 'area',
  // 予算（賃料）
  '希望家賃': 'budget', '家賃': 'budget', '賃料': 'budget',
  '希望賃料': 'budget', '月額': 'budget', '希望月額': 'budget',
  '家賃上限': 'budget_max', '家賃下限': 'budget_min',
  '賃料上限': 'budget_max', '賃料下限': 'budget_min',
  '希望予算': 'budget', '予算': 'budget',
  // 間取り
  '間取り': 'rooms', '希望間取り': 'rooms', '間取り希望': 'rooms',
  '希望間取': 'rooms',
  // 入居時期
  '入居希望時期': 'move_date', '入居時期': 'move_date',
  '引越し時期': 'move_date', '引越予定': 'move_date',
  '希望入居日': 'move_date', '入居日': 'move_date',
  // 問い合わせ内容
  '問い合わせ内容': 'inquiry', 'お問い合わせ内容': 'inquiry',
  'メッセージ': 'inquiry', '備考': 'inquiry', 'コメント': 'inquiry',
  '要望': 'inquiry', 'ご要望': 'inquiry',
  // 物件名
  '物件名': 'property_name', '問い合わせ物件': 'property_name',
  '対象物件': 'property_name', '物件': 'property_name',
  // 問い合わせ元
  '媒体': 'source', '広告媒体': 'source', '反響媒体': 'source',
  // 日付
  '問い合わせ日': 'received_at', '反響日': 'received_at',
  '受信日': 'received_at', '登録日': 'received_at',
};

function normalizeColumn(col: string): string {
  const trimmed = col.trim().replace(/\s+/g, '');
  return COLUMN_MAP[trimmed] || COLUMN_MAP[col.trim()] || '';
}

function parseBudget(val: string): number | undefined {
  if (!val) return undefined;
  // "8万円", "80,000", "8万", "80000" などに対応
  const n = val.replace(/[,，円\s]/g, '');
  const manMatch = n.match(/(\d+(?:\.\d+)?)万/);
  if (manMatch) return Math.round(parseFloat(manMatch[1]) * 10000);
  const num = parseFloat(n);
  return isNaN(num) ? undefined : num;
}

function parseSource(val: string): string {
  const v = val?.toLowerCase() || '';
  if (v.includes('suumo') || v.includes('スーモ')) return 'suumo';
  if (v.includes('homes') || v.includes('ホームズ')) return 'homes';
  if (v.includes('athome') || v.includes('アットホーム')) return 'athome';
  if (v.includes('chintai') || v.includes('チンタイ')) return 'chintai';
  if (v.includes('直接') || v.includes('direct')) return 'direct';
  if (v.includes('紹介') || v.includes('referral')) return 'referral';
  if (val) return val;
  return 'portal';
}

// CSVプレビュー（インポート前確認）
router.post('/preview', upload.single('file'), (req: Request, res: Response) => {
  if (!req.file) return res.status(400).json({ error: 'ファイルが見つかりません' });

  const encoding = req.body.encoding || 'utf8';
  let content: string;

  try {
    // Shift_JIS対応（ポータルサイトはSJISが多い）
    if (encoding === 'sjis' || encoding === 'shift_jis') {
      const decoder = new TextDecoder('shift_jis');
      content = decoder.decode(req.file.buffer);
    } else {
      content = req.file.buffer.toString('utf-8');
      // BOM除去
      if (content.charCodeAt(0) === 0xFEFF) content = content.slice(1);
    }
  } catch {
    content = req.file.buffer.toString('utf-8');
  }

  try {
    const records = parse(content, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_quotes: true,
      relax_column_count: true,
    }) as Record<string, string>[];

    if (records.length === 0) return res.status(400).json({ error: 'データが空です' });

    const originalColumns = Object.keys(records[0]);
    const mappedColumns = originalColumns.map(col => ({
      original: col,
      mapped: normalizeColumn(col),
    }));

    // プレビュー用に最大5件
    const preview = records.slice(0, 5).map(row => {
      const mapped: Record<string, string> = {};
      for (const [key, val] of Object.entries(row)) {
        const field = normalizeColumn(key);
        if (field) mapped[field] = val;
      }
      return mapped;
    });

    res.json({
      totalRows: records.length,
      columns: mappedColumns,
      preview,
      unmappedColumns: mappedColumns.filter(c => !c.mapped).map(c => c.original),
    });
  } catch (e: any) {
    res.status(400).json({ error: 'CSV解析エラー: ' + e.message });
  }
});

// CSV本インポート
router.post('/csv', upload.single('file'), (req: Request, res: Response) => {
  if (!req.file) return res.status(400).json({ error: 'ファイルが見つかりません' });

  const encoding = req.body.encoding || 'utf8';
  const defaultSource = req.body.source || 'portal';
  let content: string;

  try {
    if (encoding === 'sjis' || encoding === 'shift_jis') {
      const decoder = new TextDecoder('shift_jis');
      content = decoder.decode(req.file.buffer);
    } else {
      content = req.file.buffer.toString('utf-8');
      if (content.charCodeAt(0) === 0xFEFF) content = content.slice(1);
    }
  } catch {
    content = req.file.buffer.toString('utf-8');
  }

  let records: Record<string, string>[];
  try {
    records = parse(content, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_quotes: true,
      relax_column_count: true,
    }) as Record<string, string>[];
  } catch (e: any) {
    return res.status(400).json({ error: 'CSV解析エラー: ' + e.message });
  }

  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (let i = 0; i < records.length; i++) {
    const row = records[i];
    const mapped: Record<string, string> = {};

    for (const [key, val] of Object.entries(row)) {
      const field = normalizeColumn(key);
      if (field) mapped[field] = val?.toString().trim() || '';
    }

    // 氏名は必須
    const name = mapped['name'];
    if (!name) {
      skipped++;
      continue;
    }

    // 重複チェック（メールまたは電話番号）
    const existingByEmail = mapped['email']
      ? db.data.customers.find(c => c.email === mapped['email'])
      : null;
    const existingByPhone = mapped['phone']
      ? db.data.customers.find(c => c.phone === mapped['phone'])
      : null;

    if (existingByEmail || existingByPhone) {
      skipped++;
      continue;
    }

    try {
      const id = uuidv4();
      const now = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }).replace(/\//g, '-');

      // 予算パース
      let budget_min: number | undefined;
      let budget_max: number | undefined;
      if (mapped['budget']) {
        const b = parseBudget(mapped['budget']);
        if (b) { budget_min = b; budget_max = Math.round(b * 1.2); }
      }
      if (mapped['budget_min']) budget_min = parseBudget(mapped['budget_min']);
      if (mapped['budget_max']) budget_max = parseBudget(mapped['budget_max']);

      const createdAt = mapped['received_at']
        ? new Date(mapped['received_at']).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }).replace(/\//g, '-')
        : now;

      const customer: Customer = {
        id, name,
        email: mapped['email'] || undefined,
        phone: mapped['phone'] || undefined,
        source: parseSource(mapped['source'] || defaultSource),
        status: 'new',
        score: 50,
        budget_min, budget_max,
        area: mapped['area'] || undefined,
        rooms: mapped['rooms'] || undefined,
        move_date: mapped['move_date'] || undefined,
        notes: undefined,
        created_at: createdAt,
        updated_at: createdAt,
      };
      db.data.customers.push(customer);

      // 問い合わせメッセージ
      const inquiryText = mapped['inquiry'];
      if (inquiryText) {
        const inquiryId = uuidv4();
        const inquiry: Inquiry = {
          id: inquiryId, customer_id: id,
          property_name: mapped['property_name'] || '',
          message: inquiryText,
          channel: 'portal', status: 'pending',
          received_at: createdAt,
        };
        db.data.inquiries.push(inquiry);

        const message: Message = {
          id: uuidv4(), customer_id: id, inquiry_id: inquiryId,
          direction: 'in', channel: 'portal',
          content: inquiryText, is_ai_generated: 0,
          sent_at: createdAt,
        };
        db.data.messages.push(message);
      }

      imported++;
    } catch (e: any) {
      errors.push(`行${i + 2}: ${e.message}`);
    }
  }

  save();

  // スコア再計算
  for (const c of db.data.customers.slice(-imported)) {
    updateCustomerScore(c.id);
  }

  res.json({
    success: true,
    imported,
    skipped,
    errors: errors.slice(0, 10),
    message: `${imported}件を取り込みました（${skipped}件はスキップ）`,
  });
});

// サンプルCSVダウンロード
router.get('/sample-csv', (req: Request, res: Response) => {
  const csv = `氏名,メールアドレス,電話番号,希望エリア,希望家賃,間取り,入居希望時期,問い合わせ内容,物件名,媒体
田中 太郎,tanaka@example.com,090-1234-5678,渋谷区,80000,1LDK,2026-06-01,駅近の物件を探しています。,シャーメゾン渋谷,SUUMO
鈴木 花子,suzuki@example.com,080-9876-5432,新宿区,70000,1K,2026-05-01,ペット可物件を希望します。,,,HOME'S
佐藤 健,,090-1111-2222,港区,120000,2LDK,2026-07-01,家族で入居予定です。,,アットホーム`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="sample_inquiry.csv"');
  res.send('\uFEFF' + csv); // BOM付きでExcelでも開ける
});

export default router;
