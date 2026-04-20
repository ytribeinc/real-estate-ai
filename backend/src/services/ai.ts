import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

export interface CustomerContext {
  name: string;
  area?: string;
  budget_min?: number;
  budget_max?: number;
  rooms?: string;
  move_date?: string;
  source?: string;
  propertyName?: string;
  inquiryMessage?: string;
  messageHistory?: Array<{ direction: string; content: string }>;
  bookingUrl?: string;
}

export async function generateInitialResponse(ctx: CustomerContext): Promise<string> {
  const hasSpecificProperty = !!(ctx.propertyName && ctx.propertyName.trim());
  const hasBookingUrl = !!(ctx.bookingUrl);

  const prompt = `あなたは不動産仲介会社の優秀な営業担当者です。
以下の顧客の問い合わせに対して、自然で温かみのある返信文を作成してください。

【顧客情報】
- お名前: ${ctx.name}様
- 希望エリア: ${ctx.area || '未記入'}
- 予算: ${ctx.budget_min ? `${ctx.budget_min}万円〜${ctx.budget_max}万円` : '未記入'}
- 間取り: ${ctx.rooms || '未記入'}
- 入居希望時期: ${ctx.move_date || '未記入'}
- 問い合わせ物件: ${ctx.propertyName || '未記入'}

【問い合わせ内容】
${ctx.inquiryMessage || ''}

【返信文の要件】
- 不動産仲介の営業担当者として自然な受け答えをする
- 顧客の問い合わせ内容に誠実に応答する（物件の特徴・空室確認等への回答を含める）
- 押し付けがましくなく、会話の流れとして自然に内見へ誘導する
- 顧客の名前を使って個別感を出す
${hasBookingUrl
  ? `- 会話の流れとして自然に内見を提案し、メール末尾に必ず以下の一文を含める（URLは変えずそのままコピー）：\n「よろしければ、こちらから内見日時をご選択いただけます：${ctx.bookingUrl}」`
  : hasSpecificProperty
  ? '- 物件が特定されているため、内見をさりげなく提案する'
  : '- まずはヒアリングを深め、関係構築を優先する'}
- 200〜350文字程度（bookingUrlがある場合はURL込みで）
- 署名は不要

返信文のみを出力してください。`;

  const message = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1024,
    messages: [{ role: 'user', content: prompt }],
  });

  return (message.content[0] as any).text;
}

export async function generateFollowUpMessage(
  ctx: CustomerContext,
  followUpNumber: number,
  daysSinceLastContact: number
): Promise<string> {
  const prompt = `あなたは不動産仲介会社の優秀な営業担当者です。
以下の顧客に対して、成約率を高める${followUpNumber}回目の追客メッセージを作成してください。

【顧客情報】
- お名前: ${ctx.name}様
- 希望エリア: ${ctx.area || '未記入'}
- 予算: ${ctx.budget_min ? `${ctx.budget_min}万円〜${ctx.budget_max}万円` : '未記入'}
- 間取り: ${ctx.rooms || '未記入'}
- 前回連絡から: ${daysSinceLastContact}日経過

【過去のやり取り（最新3件）】
${ctx.messageHistory?.slice(-3).map(m => `${m.direction === 'out' ? '営業' : '顧客'}: ${m.content}`).join('\n') || 'なし'}

【要件】
- 押し付けがましくなく自然な追客
- 新着物件情報や有益な情報を絡める
- 内見や来店への誘導
- 150〜250文字程度
- 返信しやすい質問で締める

メッセージ本文のみを出力してください。`;

  const message = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1024,
    messages: [{ role: 'user', content: prompt }],
  });

  return (message.content[0] as any).text;
}

export async function generateViewingInvitation(ctx: CustomerContext): Promise<string> {
  const prompt = `あなたは不動産仲介会社の優秀な営業担当者です。
以下の顧客に内見を促す魅力的なメッセージを作成してください。

【顧客情報】
- お名前: ${ctx.name}様
- 希望エリア: ${ctx.area || '未記入'}
- 予算: ${ctx.budget_min ? `${ctx.budget_min}万円〜${ctx.budget_max}万円` : '未記入'}
- 間取り: ${ctx.rooms || '未記入'}
- 入居希望時期: ${ctx.move_date || '未記入'}

【要件】
- 内見のメリットを具体的に伝える
- 気軽に来れる雰囲気を作る
- 日程調整をスムーズに進める誘導
- 200〜280文字程度

メッセージ本文のみを出力してください。`;

  const message = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1024,
    messages: [{ role: 'user', content: prompt }],
  });

  return (message.content[0] as any).text;
}

export async function extractViewingDateFromEmail(
  emailBody: string,
  propertyName?: string
): Promise<{ found: boolean; datetime?: string; property?: string } | null> {
  const today = new Date().toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' });

  const prompt = `今日の日付: ${today}

以下のメール本文に、内見・見学・物件確認の希望日時が含まれているか判定してください。

メール本文:
${emailBody.slice(0, 1000)}

日時が含まれている場合、相対表現（「来週水曜」「明後日」など）は今日の日付を基準に絶対日時に変換してください。

JSONのみ返してください：
日時あり: {"found": true, "datetime": "YYYY-MM-DDTHH:MM", "property": "${propertyName || ''}"}
日時なし: {"found": false}`;

  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 200,
      messages: [{ role: 'user', content: prompt }],
    });
    const text = (message.content[0] as any).text.trim();
    const json = text.match(/\{[\s\S]*\}/)?.[0];
    return json ? JSON.parse(json) : null;
  } catch {
    return null;
  }
}

export async function analyzeCustomerIntent(inquiryMessage: string): Promise<{
  urgency: 'high' | 'medium' | 'low';
  intent: string;
  suggestedAction: string;
  extractedInfo: {
    area?: string;
    budget?: string;
    rooms?: string;
    moveDate?: string;
  };
}> {
  const prompt = `以下の不動産問い合わせメッセージを分析してください。

【問い合わせ内容】
${inquiryMessage}

以下のJSONフォーマットで回答してください：
{
  "urgency": "high/medium/low",
  "intent": "顧客の主要な意図（30文字以内）",
  "suggestedAction": "推奨アクション（50文字以内）",
  "extractedInfo": {
    "area": "希望エリア（あれば）",
    "budget": "予算（あれば）",
    "rooms": "間取り（あれば）",
    "moveDate": "入居希望時期（あれば）"
  }
}

JSONのみ出力してください。`;

  const message = await client.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 512,
    messages: [{ role: 'user', content: prompt }],
  });

  const text = (message.content[0] as any).text;
  try {
    return JSON.parse(text);
  } catch {
    return {
      urgency: 'medium',
      intent: '物件への問い合わせ',
      suggestedAction: '詳細ヒアリングを行う',
      extractedInfo: {},
    };
  }
}
