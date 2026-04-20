import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Plus, Trash2, Mail, Shield, RefreshCw, CheckCircle, AlertCircle, Building2, Save, Calendar, Link, Unlink } from 'lucide-react';

interface Keyword {
  id: string;
  word: string;
  type: 'portal' | 'exclude';
  created_at: string;
}

interface CompanyInfo {
  name: string;
  address: string;
  phone: string;
  url: string;
  calendly_url?: string;
}

export default function EmailSettings() {
  const [keywords, setKeywords] = useState<Keyword[]>([]);
  const [loading, setLoading] = useState(true);
  const [newWord, setNewWord] = useState('');
  const [newType, setNewType] = useState<'portal' | 'exclude'>('portal');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [emailStatus, setEmailStatus] = useState<{ connected: boolean; account: string } | null>(null);
  const [fetching, setFetching] = useState(false);
  const [fetchResult, setFetchResult] = useState('');
  const [company, setCompany] = useState<CompanyInfo>({ name: '', address: '', phone: '', url: '', calendly_url: '' });
  const [companySaving, setCompanySaving] = useState(false);
  const [companySaved, setCompanySaved] = useState(false);
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [calendarConnecting, setCalendarConnecting] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      axios.get('/api/email/keywords'),
      axios.get('/api/email/verify'),
      axios.get('/api/email/company'),
      axios.get('/api/calendar/status'),
    ]).then(([kw, status, co, cal]) => {
      setKeywords(kw.data);
      setEmailStatus(status.data);
      setCompany(co.data);
      setCalendarConnected(cal.data.connected);
      setLoading(false);
    });
  };

  useEffect(() => { load(); }, []);

  const handleAdd = async () => {
    if (!newWord.trim()) return;
    setAdding(true);
    setError('');
    try {
      await axios.post('/api/email/keywords', { word: newWord.trim(), type: newType });
      setNewWord('');
      load();
    } catch (e: any) {
      setError(e.response?.data?.error || '追加に失敗しました');
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (id: string) => {
    await axios.delete(`/api/email/keywords/${id}`);
    load();
  };

  const handleCalendarConnect = async () => {
    setCalendarConnecting(true);
    try {
      const res = await axios.get('/api/calendar/auth-url');
      const popup = window.open(res.data.url, 'google-calendar-auth', 'width=500,height=600');
      // ポップアップが閉じたら状態を再取得
      const timer = setInterval(() => {
        if (popup?.closed) {
          clearInterval(timer);
          axios.get('/api/calendar/status').then(r => setCalendarConnected(r.data.connected));
          setCalendarConnecting(false);
        }
      }, 500);
    } catch {
      setCalendarConnecting(false);
    }
  };

  const handleCalendarDisconnect = async () => {
    await axios.delete('/api/calendar/disconnect');
    setCalendarConnected(false);
  };

  const handleSaveCompany = async () => {
    setCompanySaving(true);
    try {
      await axios.put('/api/email/company', company);
      setCompanySaved(true);
      setTimeout(() => setCompanySaved(false), 2000);
    } finally {
      setCompanySaving(false);
    }
  };

  const handleFetchNow = async () => {
    setFetching(true);
    setFetchResult('');
    try {
      const res = await axios.post('/api/email/fetch');
      setFetchResult(`✓ ${res.data.message}`);
    } catch (e: any) {
      setFetchResult(`エラー: ${e.response?.data?.error || '失敗しました'}`);
    } finally {
      setFetching(false);
    }
  };

  const portalKeywords = keywords.filter(k => k.type === 'portal');
  const excludeKeywords = keywords.filter(k => k.type === 'exclude');

  return (
    <div style={{ padding: '24px', maxWidth: 900, margin: '0 auto' }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: '#1e293b', marginBottom: 4 }}>メール設定</h1>
        <p style={{ color: '#64748b', fontSize: 14 }}>反響メールの自動判定キーワードを管理します</p>
      </div>

      {/* 接続ステータス */}
      <div style={{
        background: '#fff', borderRadius: 12, padding: 20, marginBottom: 20,
        boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 44, height: 44, borderRadius: 10,
            background: emailStatus?.connected ? '#f0fdf4' : '#fef2f2',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Mail size={20} color={emailStatus?.connected ? '#10b981' : '#ef4444'} />
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#1e293b' }}>
              {emailStatus?.account || '未設定'}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
              {emailStatus?.connected
                ? <><CheckCircle size={13} color="#10b981" /><span style={{ color: '#10b981' }}>接続中・1分ごと自動監視</span></>
                : <><AlertCircle size={13} color="#ef4444" /><span style={{ color: '#ef4444' }}>未接続</span></>
              }
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {fetchResult && (
            <span style={{ fontSize: 13, color: fetchResult.startsWith('✓') ? '#10b981' : '#ef4444' }}>
              {fetchResult}
            </span>
          )}
          <button
            onClick={handleFetchNow} disabled={fetching || !emailStatus?.connected}
            style={{
              padding: '8px 16px', borderRadius: 8, border: '1px solid #e2e8f0',
              background: '#fff', cursor: fetching ? 'not-allowed' : 'pointer',
              fontSize: 13, fontWeight: 600, color: '#475569',
              display: 'flex', alignItems: 'center', gap: 6,
              opacity: !emailStatus?.connected ? 0.5 : 1,
            }}
          >
            <RefreshCw size={14} style={{ animation: fetching ? 'spin 1s linear infinite' : 'none' }} />
            今すぐ取得
          </button>
        </div>
      </div>

      {/* 会社署名設定 */}
      <div style={{
        background: '#fff', borderRadius: 12, padding: 20, marginBottom: 20,
        boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Building2 size={16} color="#6366f1" />
            <h3 style={{ fontSize: 15, fontWeight: 600, color: '#1e293b', margin: 0 }}>会社署名</h3>
          </div>
          <p style={{ fontSize: 12, color: '#94a3b8', margin: 0 }}>自動返信メールの末尾に追加されます</p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
          <div>
            <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 4 }}>会社名</label>
            <input
              value={company.name}
              onChange={e => setCompany(c => ({ ...c, name: e.target.value }))}
              placeholder="例: 株式会社〇〇不動産"
              style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 14, outline: 'none', boxSizing: 'border-box' }}
            />
          </div>
          <div>
            <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 4 }}>電話番号</label>
            <input
              value={company.phone}
              onChange={e => setCompany(c => ({ ...c, phone: e.target.value }))}
              placeholder="例: 03-1234-5678"
              style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 14, outline: 'none', boxSizing: 'border-box' }}
            />
          </div>
          <div>
            <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 4 }}>所在地</label>
            <input
              value={company.address}
              onChange={e => setCompany(c => ({ ...c, address: e.target.value }))}
              placeholder="例: 東京都渋谷区〇〇1-2-3"
              style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 14, outline: 'none', boxSizing: 'border-box' }}
            />
          </div>
          <div>
            <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 4 }}>会社HP</label>
            <input
              value={company.url}
              onChange={e => setCompany(c => ({ ...c, url: e.target.value }))}
              placeholder="例: https://example.com"
              style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 14, outline: 'none', boxSizing: 'border-box' }}
            />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 4 }}>
              Calendly 予約URL <span style={{ color: '#6366f1', fontWeight: 600 }}>（内見キーワード検知時に自動挿入）</span>
            </label>
            <input
              value={company.calendly_url || ''}
              onChange={e => setCompany(c => ({ ...c, calendly_url: e.target.value }))}
              placeholder="例: https://calendly.com/yourname/内見予約"
              style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #c7d2fe', fontSize: 14, outline: 'none', boxSizing: 'border-box' }}
            />
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={handleSaveCompany} disabled={companySaving}
            style={{
              padding: '8px 18px', borderRadius: 8, border: 'none',
              background: companySaved ? '#10b981' : '#6366f1', color: '#fff',
              cursor: 'pointer', fontSize: 13, fontWeight: 600,
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            {companySaved ? <CheckCircle size={14} /> : <Save size={14} />}
            {companySaved ? '保存しました' : '保存する'}
          </button>
          {(company.name || company.address || company.phone || company.url) && (
            <div style={{ flex: 1, background: '#f8fafc', borderRadius: 8, padding: '8px 12px', fontSize: 12, color: '#475569', border: '1px solid #e2e8f0', fontFamily: 'monospace', lineHeight: 1.6 }}>
              <span style={{ color: '#94a3b8' }}>プレビュー: </span>
              {[company.name, company.address, company.phone, company.url].filter(Boolean).join(' / ')}
            </div>
          )}
        </div>
      </div>

      {/* Googleカレンダー連携 */}
      <div style={{
        background: '#fff', borderRadius: 12, padding: 20, marginBottom: 20,
        boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 44, height: 44, borderRadius: 10,
            background: calendarConnected ? '#f0fdf4' : '#f8fafc',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Calendar size={20} color={calendarConnected ? '#10b981' : '#94a3b8'} />
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#1e293b' }}>Googleカレンダー連携</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, marginTop: 2 }}>
              {calendarConnected
                ? <><CheckCircle size={13} color="#10b981" /><span style={{ color: '#10b981' }}>連携中 — 内見登録時に自動でカレンダーに追加されます</span></>
                : <span style={{ color: '#94a3b8' }}>未連携 — 連携するとシステムから自動でカレンダーに登録します</span>
              }
            </div>
          </div>
        </div>
        {calendarConnected ? (
          <button
            onClick={handleCalendarDisconnect}
            style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #fca5a5', background: '#fff', color: '#ef4444', cursor: 'pointer', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <Unlink size={14} /> 連携解除
          </button>
        ) : (
          <button
            onClick={handleCalendarConnect} disabled={calendarConnecting}
            style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#4285f4', color: '#fff', cursor: calendarConnecting ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, opacity: calendarConnecting ? 0.7 : 1 }}
          >
            <Link size={14} /> {calendarConnecting ? '認証中...' : 'Googleで連携する'}
          </button>
        )}
      </div>

      {/* キーワード追加フォーム */}
      <div style={{
        background: '#fff', borderRadius: 12, padding: 20, marginBottom: 20,
        boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9',
      }}>
        <h3 style={{ fontSize: 15, fontWeight: 600, color: '#1e293b', marginBottom: 14 }}>キーワードを追加</h3>
        <div style={{ display: 'flex', gap: 10 }}>
          <input
            value={newWord} onChange={e => { setNewWord(e.target.value); setError(''); }}
            onKeyDown={e => e.key === 'Enter' && handleAdd()}
            placeholder="例: いい部屋ネット、賃貸バンク..."
            style={{
              flex: 1, padding: '9px 12px', borderRadius: 8,
              border: `1px solid ${error ? '#fca5a5' : '#e2e8f0'}`, fontSize: 14, outline: 'none',
            }}
          />
          <select
            value={newType} onChange={e => setNewType(e.target.value as 'portal' | 'exclude')}
            style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 14, background: '#fff', cursor: 'pointer' }}
          >
            <option value="portal">処理対象（反響）</option>
            <option value="exclude">除外（スパム等）</option>
          </select>
          <button
            onClick={handleAdd} disabled={adding || !newWord.trim()}
            style={{
              padding: '9px 18px', borderRadius: 8, border: 'none',
              background: newWord.trim() ? '#6366f1' : '#e2e8f0',
              color: newWord.trim() ? '#fff' : '#94a3b8',
              cursor: newWord.trim() ? 'pointer' : 'not-allowed',
              fontSize: 14, fontWeight: 600,
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            <Plus size={16} /> 追加
          </button>
        </div>
        {error && <p style={{ fontSize: 13, color: '#ef4444', marginTop: 6 }}>{error}</p>}
        <p style={{ fontSize: 12, color: '#94a3b8', marginTop: 8 }}>
          ※ 件名・本文のどちらかに含まれていれば一致します（大文字小文字不問）
        </p>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>読み込み中...</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
          {/* 処理対象キーワード */}
          <div style={{ background: '#fff', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9' }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#6366f1' }} />
              <span style={{ fontSize: 14, fontWeight: 600, color: '#1e293b' }}>処理対象キーワード</span>
              <span style={{ fontSize: 12, color: '#94a3b8', marginLeft: 'auto' }}>{portalKeywords.length}件</span>
            </div>
            <div style={{ padding: '8px 0', maxHeight: 420, overflowY: 'auto' }}>
              {portalKeywords.length === 0 ? (
                <div style={{ padding: '20px 16px', color: '#94a3b8', fontSize: 13, textAlign: 'center' }}>
                  キーワードがありません
                </div>
              ) : portalKeywords.map(k => (
                <div key={k.id} style={{
                  display: 'flex', alignItems: 'center', padding: '8px 16px',
                  borderBottom: '1px solid #f8fafc',
                  transition: 'background 0.1s',
                }}
                  onMouseEnter={e => (e.currentTarget.style.background = '#f8fafc')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                  <span style={{ flex: 1, fontSize: 14, color: '#1e293b' }}>{k.word}</span>
                  <button
                    onClick={() => handleDelete(k.id)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#cbd5e1', padding: 4, borderRadius: 4, display: 'flex' }}
                    onMouseEnter={e => (e.currentTarget.style.color = '#ef4444')}
                    onMouseLeave={e => (e.currentTarget.style.color = '#cbd5e1')}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 除外キーワード */}
          <div style={{ background: '#fff', borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9' }}>
            <div style={{ padding: '14px 16px', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Shield size={14} color="#f59e0b" />
              <span style={{ fontSize: 14, fontWeight: 600, color: '#1e293b' }}>除外キーワード</span>
              <span style={{ fontSize: 12, color: '#94a3b8', marginLeft: 'auto' }}>{excludeKeywords.length}件</span>
            </div>
            <div style={{ padding: '8px 0', maxHeight: 420, overflowY: 'auto' }}>
              {excludeKeywords.length === 0 ? (
                <div style={{ padding: '20px 16px', color: '#94a3b8', fontSize: 13, textAlign: 'center' }}>
                  除外キーワードがありません
                </div>
              ) : excludeKeywords.map(k => (
                <div key={k.id} style={{
                  display: 'flex', alignItems: 'center', padding: '8px 16px',
                  borderBottom: '1px solid #f8fafc',
                  transition: 'background 0.1s',
                }}
                  onMouseEnter={e => (e.currentTarget.style.background = '#f8fafc')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                  <span style={{ flex: 1, fontSize: 14, color: '#475569' }}>{k.word}</span>
                  <button
                    onClick={() => handleDelete(k.id)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#cbd5e1', padding: 4, borderRadius: 4, display: 'flex' }}
                    onMouseEnter={e => (e.currentTarget.style.color = '#ef4444')}
                    onMouseLeave={e => (e.currentTarget.style.color = '#cbd5e1')}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
