import React, { useEffect, useState } from 'react';
import { customersApi, messagesApi, analyticsApi, Customer, Message } from '../api';

import ScoreBadge, { getScoreInfo } from '../components/ScoreBadge';
import {
  ArrowLeft, Zap, Send, Calendar, Phone, Mail, MapPin,
  MessageSquare, RefreshCw, CheckCircle, Eye, Edit3, Save, AlertTriangle, ExternalLink, User
} from 'lucide-react';

const STATUS_LABELS: Record<string, string> = {
  new: '新規', contacted: '連絡済', viewing_scheduled: '内見予定',
  viewing_done: '内見完了', negotiating: '交渉中', closed: '成約', lost: '失注',
};

export default function CustomerDetail({ customerId, onBack }: { customerId: string; onBack: () => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [aiText, setAiText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [sendText, setSendText] = useState('');
  const [activeTab, setActiveTab] = useState<'messages' | 'info' | 'viewings' | 'followups'>('messages');
  const [editing, setEditing] = useState(false);
  const [editData, setEditData] = useState<Partial<Customer>>({});
  const [editError, setEditError] = useState('');
  const [viewingForm, setViewingForm] = useState({ propertyName: '', scheduledAt: '', notes: '' });
  const [showViewingForm, setShowViewingForm] = useState(false);
  const [followupForm, setFollowupForm] = useState({ scheduledAt: '', content: '' });
  const [showFollowupForm, setShowFollowupForm] = useState(false);

  const load = () => {
    setLoading(true);
    customersApi.get(customerId).then(d => {
      setData(d);
      setEditData(d.customer);
      setLoading(false);
    });
  };

  useEffect(() => { load(); }, [customerId]);

  const handleGenerateInitial = async () => {
    if (!data) return;
    setAiLoading(true);
    const inquiry = data.inquiries?.[0];
    const result = await messagesApi.generateInitial(
      customerId, inquiry?.message || '', inquiry?.property_name
    );
    setAiText(result.text);
    setSendText(result.text);
    setAiLoading(false);
  };

  const handleGenerateFollowup = async () => {
    setAiLoading(true);
    const result = await messagesApi.generateFollowup(customerId, (data.messages?.length || 0) + 1);
    setAiText(result.text);
    setSendText(result.text);
    setAiLoading(false);
  };

  const handleGenerateViewing = async () => {
    setAiLoading(true);
    const result = await messagesApi.generateViewing(customerId);
    setAiText(result.text);
    setSendText(result.text);
    setAiLoading(false);
  };

  const handleSend = async () => {
    if (!sendText.trim()) return;
    await messagesApi.send(customerId, sendText, 'email', !!aiText);
    setSendText('');
    setAiText('');
    load();
  };

  const handleSave = async () => {
    if (!(editData as any).assigned_to?.trim()) { setEditError('担当者は必須です'); return; }
    setEditError('');
    await customersApi.update(customerId, editData);
    setEditing(false);
    load();
  };

  const handleAddViewing = async () => {
    if (!viewingForm.propertyName || !viewingForm.scheduledAt) return;
    const result = await analyticsApi.createViewing({ customerId, ...viewingForm });
    // 登録と同時にGoogleカレンダーを自動で開く
    if (result.calendarLink) {
      window.open(result.calendarLink, '_blank');
    }
    setShowViewingForm(false);
    setViewingForm({ propertyName: '', scheduledAt: '', notes: '' });
    load();
  };

  const handleAddFollowup = async () => {
    if (!followupForm.scheduledAt) return;
    await messagesApi.createFollowup({ customerId, ...followupForm });
    setShowFollowupForm(false);
    setFollowupForm({ scheduledAt: '', content: '' });
    load();
  };

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 400 }}>
      <div style={{ color: '#94a3b8' }}>読み込み中...</div>
    </div>
  );

  const { customer, messages, viewings, followups } = data;
  const info = getScoreInfo(customer.score);

  return (
    <div style={{ padding: '24px', maxWidth: 1200, margin: '0 auto' }}>
      {/* ヘッダー */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, color: '#64748b', fontSize: 14 }}>
          <ArrowLeft size={16} /> 一覧に戻る
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '340px 1fr', gap: 20 }}>
        {/* 左カラム：顧客情報 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* 基本情報カード */}
          <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: `2px solid ${info.ring}` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <ScoreBadge score={customer.score} size="lg" />
              <div>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#1e293b' }}>{customer.name}</div>
                <span style={{
                  fontSize: 12, fontWeight: 600, padding: '3px 10px', borderRadius: 20,
                  background: '#6366f115', color: '#6366f1',
                }}>
                  {STATUS_LABELS[customer.status] || customer.status}
                </span>
              </div>
            </div>

            {editing ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[
                  { key: 'assigned_to', label: '担当者', type: 'text' },
                  { key: 'status', label: 'ステータス', type: 'select' },
                  { key: 'area', label: '希望エリア', type: 'text' },
                  { key: 'rooms', label: '間取り', type: 'text' },
                  { key: 'budget_min', label: '予算下限（千円）', type: 'number' },
                  { key: 'budget_max', label: '予算上限（千円）', type: 'number' },
                  { key: 'move_date', label: '入居希望日', type: 'date' },
                  { key: 'phone', label: '電話番号', type: 'tel' },
                  { key: 'email', label: 'メール', type: 'email' },
                  { key: 'notes', label: 'メモ', type: 'text' },
                ].map(({ key, label, type }) => (
                  <div key={key}>
                    <label style={{ fontSize: 11, color: '#64748b', display: 'block', marginBottom: 2 }}>{label}</label>
                    {type === 'select' ? (
                      <select value={(editData as any)[key] || ''} onChange={e => setEditData(p => ({ ...p, [key]: e.target.value }))}
                        style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 13 }}>
                        {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    ) : (
                      <input type={type} value={(editData as any)[key] || ''} onChange={e => setEditData(p => ({ ...p, [key]: e.target.value }))}
                        style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 13 }} />
                    )}
                  </div>
                ))}
                {editError && <p style={{ fontSize: 12, color: '#ef4444', margin: '4px 0 0' }}>{editError}</p>}
                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <button onClick={() => { setEditing(false); setEditError(''); }} style={{ flex: 1, padding: '7px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#fff', cursor: 'pointer', fontSize: 13 }}>キャンセル</button>
                  <button onClick={handleSave} style={{ flex: 1, padding: '7px', borderRadius: 6, border: 'none', background: '#6366f1', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                    <Save size={14} /> 保存
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {customer.assigned_to && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: '#6366f1', background: '#ede9fe', borderRadius: 6, padding: '5px 10px' }}>
                      <User size={13} />担当: {customer.assigned_to}
                    </div>
                  )}
                  {customer.email && <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#475569' }}><Mail size={13} />{customer.email}</div>}
                  {customer.phone && <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#475569' }}><Phone size={13} />{customer.phone}</div>}
                  {customer.area && <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#475569' }}><MapPin size={13} />{customer.area}</div>}
                  {customer.rooms && <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#475569' }}>間取り: {customer.rooms}</div>}
                  {customer.budget_min && <div style={{ fontSize: 13, color: '#475569' }}>予算: {Math.floor(customer.budget_min / 1000)}〜{Math.floor(customer.budget_max / 1000)}万円</div>}
                  {customer.move_date && <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#475569' }}><Calendar size={13} />{customer.move_date} 入居希望</div>}
                  {customer.notes && <div style={{ fontSize: 13, color: '#475569', background: '#f8fafc', borderRadius: 6, padding: 8 }}>{customer.notes}</div>}
                </div>
                <button onClick={() => setEditing(true)}
                  style={{ marginTop: 12, width: '100%', padding: '8px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', cursor: 'pointer', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, color: '#64748b' }}>
                  <Edit3 size={14} /> 編集
                </button>
              </>
            )}
          </div>

          {/* AI返信生成 */}
          <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9' }}>
            <h3 style={{ fontSize: 14, fontWeight: 600, color: '#1e293b', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Zap size={16} color="#6366f1" /> AI返信文生成
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { label: '初回返信', action: handleGenerateInitial, color: '#6366f1' },
                { label: '追客メッセージ', action: handleGenerateFollowup, color: '#8b5cf6' },
                { label: '内見誘導', action: handleGenerateViewing, color: '#06b6d4' },
              ].map(({ label, action, color }) => (
                <button
                  key={label} onClick={action} disabled={aiLoading}
                  style={{
                    padding: '9px 12px', borderRadius: 8, border: `1px solid ${color}30`,
                    background: color + '08', color, cursor: 'pointer', fontSize: 13, fontWeight: 600,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    opacity: aiLoading ? 0.6 : 1,
                  }}
                >
                  {aiLoading ? <RefreshCw size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Zap size={14} />}
                  {label}を生成
                </button>
              ))}
            </div>
            {aiText && (
              <div style={{ marginTop: 12, padding: 12, background: '#f0f9ff', borderRadius: 8, border: '1px solid #bae6fd', fontSize: 13, color: '#0369a1', lineHeight: 1.6 }}>
                <div style={{ fontSize: 11, color: '#0ea5e9', marginBottom: 4, fontWeight: 600 }}>⚡ AI生成済み</div>
                {aiText}
              </div>
            )}
          </div>
        </div>

        {/* 右カラム */}
        <div style={{ background: '#fff', borderRadius: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9', overflow: 'hidden' }}>
          {/* タブ */}
          <div style={{ display: 'flex', borderBottom: '1px solid #f1f5f9' }}>
            {([
              { key: 'messages', label: `メッセージ (${messages?.length || 0})`, icon: MessageSquare },
              { key: 'viewings', label: `内見 (${viewings?.length || 0})`, icon: Eye },
              { key: 'followups', label: `追客 (${followups?.length || 0})`, icon: Calendar },
              { key: 'info', label: '詳細情報', icon: Edit3 },
            ] as const).map(({ key, label, icon: Icon }) => (
              <button key={key} onClick={() => setActiveTab(key)}
                style={{
                  padding: '14px 20px', border: 'none', background: 'none', cursor: 'pointer',
                  fontSize: 13, fontWeight: activeTab === key ? 600 : 400,
                  color: activeTab === key ? '#6366f1' : '#64748b',
                  borderBottom: activeTab === key ? '2px solid #6366f1' : '2px solid transparent',
                  display: 'flex', alignItems: 'center', gap: 6,
                }}>
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>

          <div style={{ padding: 20 }}>
            {/* メッセージタブ */}
            {activeTab === 'messages' && (
              <div>
                <div style={{ maxHeight: 400, overflowY: 'auto', marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {(messages || []).length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>メッセージはまだありません</div>
                  ) : (messages || []).map((m: Message) => (
                    <div key={m.id} style={{
                      display: 'flex', justifyContent: m.direction === 'out' ? 'flex-end' : 'flex-start',
                    }}>
                      <div style={{
                        maxWidth: '75%', padding: '10px 14px', borderRadius: 12,
                        background: m.direction === 'out' ? '#6366f1' : '#f1f5f9',
                        color: m.direction === 'out' ? '#fff' : '#1e293b',
                        fontSize: 13, lineHeight: 1.6,
                      }}>
                        {m.is_ai_generated === 1 && (
                          <div style={{ fontSize: 10, marginBottom: 4, opacity: 0.8 }}>⚡ AI生成</div>
                        )}
                        {m.content}
                        <div style={{ fontSize: 10, marginTop: 4, opacity: 0.7, textAlign: 'right' }}>
                          {m.sent_at?.slice(11, 16)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* 内見カレンダーリンク挿入ボタン */}
                {(viewings || []).filter((v: any) => v.status === 'scheduled' && new Date(v.scheduled_at) >= new Date()).map((v: any) => (
                  <div key={v.id} style={{ marginBottom: 8 }}>
                    <button
                      onClick={() => setSendText(prev =>
                        prev + (prev ? '\n\n' : '') +
                        `【内見のご案内】\n${v.property_name}\n日時：${v.scheduled_at?.slice(0, 16).replace('T', ' ')}\n\n下記リンクからGoogleカレンダーにご登録いただけます：\n${v.calendar_link || ''}`
                      )}
                      style={{
                        width: '100%', padding: '8px 12px', borderRadius: 8,
                        border: '1px solid #6366f130', background: '#6366f108',
                        color: '#6366f1', cursor: 'pointer', fontSize: 12, fontWeight: 600,
                        display: 'flex', alignItems: 'center', gap: 6,
                      }}
                    >
                      <Calendar size={13} /> 📅 カレンダーリンクを挿入（{v.property_name} / {v.scheduled_at?.slice(0, 16).replace('T', ' ')}）
                    </button>
                  </div>
                ))}

                <div style={{ display: 'flex', gap: 8 }}>
                  <textarea
                    value={sendText} onChange={e => setSendText(e.target.value)}
                    placeholder="メッセージを入力..."
                    rows={3}
                    style={{
                      flex: 1, padding: '10px 12px', borderRadius: 8,
                      border: '1px solid #e2e8f0', fontSize: 14, outline: 'none', resize: 'none',
                    }}
                  />
                  <button
                    onClick={handleSend} disabled={!sendText.trim()}
                    style={{
                      padding: '0 16px', borderRadius: 8, border: 'none',
                      background: sendText.trim() ? '#6366f1' : '#e2e8f0',
                      color: sendText.trim() ? '#fff' : '#94a3b8',
                      cursor: sendText.trim() ? 'pointer' : 'not-allowed',
                      display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600,
                    }}
                  >
                    <Send size={16} /> 送信
                  </button>
                </div>
              </div>
            )}

            {/* 内見タブ */}
            {activeTab === 'viewings' && (
              <div>
                <button onClick={() => setShowViewingForm(!showViewingForm)}
                  style={{ marginBottom: 16, padding: '8px 16px', borderRadius: 8, border: '1px solid #6366f130', background: '#6366f108', color: '#6366f1', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
                  + 内見予約を追加
                </button>
                {showViewingForm && (
                  <div style={{ background: '#f8fafc', borderRadius: 8, padding: 16, marginBottom: 16 }}>
                    {[
                      { key: 'propertyName', label: '物件名 *', type: 'text' },
                      { key: 'scheduledAt', label: '予約日時 *', type: 'datetime-local' },
                      { key: 'notes', label: 'メモ', type: 'text' },
                    ].map(({ key, label, type }) => (
                      <div key={key} style={{ marginBottom: 8 }}>
                        <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 2 }}>{label}</label>
                        <input type={type} value={(viewingForm as any)[key]} onChange={e => setViewingForm(p => ({ ...p, [key]: e.target.value }))}
                          style={{ width: '100%', padding: '7px 10px', borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 13 }} />
                      </div>
                    ))}
                    <button onClick={handleAddViewing} style={{ padding: '8px 16px', borderRadius: 6, border: 'none', background: '#6366f1', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>追加</button>
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {(viewings || []).length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>内見予定はありません</div>
                  ) : (viewings || []).map((v: any) => {
                    const isOverdue = v.status === 'scheduled' && new Date(v.scheduled_at) < new Date();
                    return (
                      <div key={v.id} style={{
                        padding: 14, borderRadius: 8,
                        background: isOverdue ? '#fff7ed' : '#f8fafc',
                        border: isOverdue ? '2px solid #f97316' : '1px solid #e2e8f0',
                      }}>
                        {isOverdue && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8, color: '#ea580c', fontSize: 12, fontWeight: 700 }}>
                            <AlertTriangle size={14} /> 内見後の結果が未登録です
                          </div>
                        )}
                        <div style={{ fontWeight: 600, fontSize: 14, color: '#1e293b', marginBottom: 4 }}>{v.property_name}</div>
                        <div style={{ fontSize: 13, color: '#64748b', marginBottom: 8 }}>📅 {v.scheduled_at?.slice(0, 16)}</div>
                        {v.status === 'completed' ? (
                          <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 20, background: '#dcfce7', color: '#16a34a', fontWeight: 600 }}>
                            完了
                          </span>
                        ) : isOverdue ? (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 11, color: '#94a3b8', alignSelf: 'center', marginRight: 4 }}>結果を選択：</span>
                            {[
                              { result: 'viewing_done' as const, label: '内見完了', bg: '#06b6d4', color: '#fff' },
                              { result: 'negotiating' as const, label: '交渉中に進む', bg: '#f59e0b', color: '#fff' },
                              { result: 'lost' as const, label: '失注', bg: '#ef444415', color: '#ef4444' },
                            ].map(({ result, label, bg, color }) => (
                              <button key={result}
                                onClick={async () => { await analyticsApi.setViewingResult(v.id, result); load(); }}
                                style={{ padding: '5px 12px', borderRadius: 6, border: 'none', background: bg, color, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                                {label}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 20, background: '#dbeafe', color: '#2563eb', fontWeight: 600 }}>
                            予定
                          </span>
                        )}
                        {v.calendar_link && v.status !== 'completed' && (
                          <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <a href={v.calendar_link} target="_blank" rel="noopener noreferrer"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#fff', background: '#4285f4', borderRadius: 6, padding: '5px 12px', textDecoration: 'none', fontWeight: 600 }}>
                              <Calendar size={12} /> 自分のカレンダーに追加
                            </a>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 追客タブ */}
            {activeTab === 'followups' && (
              <div>
                <button onClick={() => setShowFollowupForm(!showFollowupForm)}
                  style={{ marginBottom: 16, padding: '8px 16px', borderRadius: 8, border: '1px solid #f59e0b30', background: '#f59e0b08', color: '#d97706', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
                  + 追客を追加
                </button>
                {showFollowupForm && (
                  <div style={{ background: '#f8fafc', borderRadius: 8, padding: 16, marginBottom: 16 }}>
                    <div style={{ marginBottom: 8 }}>
                      <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 2 }}>予定日時 *</label>
                      <input type="datetime-local" value={followupForm.scheduledAt} onChange={e => setFollowupForm(p => ({ ...p, scheduledAt: e.target.value }))}
                        style={{ width: '100%', padding: '7px 10px', borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 13 }} />
                    </div>
                    <div style={{ marginBottom: 8 }}>
                      <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 2 }}>内容</label>
                      <input type="text" value={followupForm.content} onChange={e => setFollowupForm(p => ({ ...p, content: e.target.value }))}
                        style={{ width: '100%', padding: '7px 10px', borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 13 }} />
                    </div>
                    <button onClick={handleAddFollowup} style={{ padding: '8px 16px', borderRadius: 6, border: 'none', background: '#f59e0b', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>追加</button>
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {(followups || []).length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>追客予定はありません</div>
                  ) : (followups || []).map((f: any) => (
                    <div key={f.id} style={{ padding: 14, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, color: '#475569' }}>{f.content}</div>
                        <div style={{ fontSize: 12, color: '#94a3b8' }}>📅 {f.scheduled_at?.slice(0, 16)}</div>
                      </div>
                      {f.status === 'pending' && (
                        <button onClick={async () => { await messagesApi.completeFollowup(f.id); load(); }}
                          style={{ padding: '6px 12px', borderRadius: 6, border: 'none', background: '#dcfce7', color: '#16a34a', cursor: 'pointer', fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                          <CheckCircle size={13} /> 完了
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 詳細情報タブ */}
            {activeTab === 'info' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                {[
                  { label: '登録日', value: customer.created_at?.slice(0, 10) },
                  { label: '最終更新', value: customer.updated_at?.slice(0, 10) },
                  { label: '問い合わせ元', value: customer.source },
                  { label: 'LINE ID', value: customer.line_id || '未登録' },
                  { label: 'メッセージ数', value: `${messages?.length || 0}件` },
                  { label: '内見回数', value: `${viewings?.length || 0}回` },
                ].map(({ label, value }) => (
                  <div key={label} style={{ padding: 16, background: '#f8fafc', borderRadius: 8 }}>
                    <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 4 }}>{label}</div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: '#1e293b' }}>{value}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
