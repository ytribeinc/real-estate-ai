import React, { useEffect, useState, useCallback } from 'react';
import { customersApi, analyticsApi, Customer } from '../api';
import ScoreBadge, { getScoreInfo } from '../components/ScoreBadge';
import { Search, Plus, Phone, Mail, MapPin, Calendar, MessageSquare, Filter, AlertTriangle } from 'lucide-react';

const STATUS_LABELS: Record<string, string> = {
  new: '新規', contacted: '連絡済', viewing_scheduled: '内見予定',
  viewing_done: '内見完了', negotiating: '交渉中', closed: '成約', lost: '失注',
};
const STATUS_COLORS: Record<string, string> = {
  new: '#6366f1', contacted: '#3b82f6', viewing_scheduled: '#8b5cf6',
  viewing_done: '#06b6d4', negotiating: '#f59e0b', closed: '#10b981', lost: '#ef4444',
};

export default function CustomerList({ onNavigate }: { onNavigate: (page: string, id?: string) => void }) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('status');
  const [loading, setLoading] = useState(true);
  const [overdueViewings, setOverdueViewings] = useState<any[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCustomer, setNewCustomer] = useState({
    name: '', assigned_to: '', email: '', phone: '', area: '', rooms: '', budget_min: '', budget_max: '',
    move_date: '', source: 'portal', inquiryMessage: '', propertyName: '',
  });
  const [addError, setAddError] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      customersApi.list({ search, status: statusFilter, sort: sortBy }),
      analyticsApi.overdueViewings(),
    ]).then(([customers, overdue]) => {
      setCustomers(customers);
      setOverdueViewings(overdue);
      setLoading(false);
    });
  }, [search, statusFilter, sortBy]);

  useEffect(() => { load(); }, [load]);

  const handleAdd = async () => {
    if (!newCustomer.name.trim()) { setAddError('氏名は必須です'); return; }
    if (!newCustomer.assigned_to.trim()) { setAddError('担当者は必須です'); return; }
    setAddError('');
    await customersApi.create({
      ...newCustomer,
      budget_min: newCustomer.budget_min ? Number(newCustomer.budget_min) : undefined,
      budget_max: newCustomer.budget_max ? Number(newCustomer.budget_max) : undefined,
    });
    setShowAddModal(false);
    setNewCustomer({ name: '', assigned_to: '', email: '', phone: '', area: '', rooms: '', budget_min: '', budget_max: '', move_date: '', source: 'portal', inquiryMessage: '', propertyName: '' });
    load();
  };

  return (
    <div style={{ padding: '24px', maxWidth: 1400, margin: '0 auto' }}>
      {/* ヘッダー */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, color: '#1e293b', marginBottom: 4 }}>顧客管理</h1>
          <p style={{ color: '#64748b', fontSize: 14 }}>{customers.length}件の顧客</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          style={{
            display: 'flex', alignItems: 'center', gap: 6, background: '#6366f1',
            color: '#fff', border: 'none', borderRadius: 8, padding: '10px 18px',
            fontSize: 14, fontWeight: 600, cursor: 'pointer',
          }}
        >
          <Plus size={16} /> 顧客追加
        </button>
      </div>

      {/* 期限切れ内見アラート */}
      {overdueViewings.length > 0 && (
        <div style={{
          background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 10,
          padding: '14px 18px', marginBottom: 20,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <AlertTriangle size={16} color="#ea580c" />
            <span style={{ fontWeight: 700, color: '#ea580c', fontSize: 14 }}>
              内見後の結果が未登録です（{overdueViewings.length}件）
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {overdueViewings.map(v => (
              <div key={v.id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                <span style={{ color: '#ea580c', fontSize: 11, fontWeight: 600, background: '#fed7aa', borderRadius: 4, padding: '2px 6px' }}>
                  {v.overdue_label}前
                </span>
                <span style={{ fontWeight: 600, color: '#1e293b' }}>{v.customer_name}様</span>
                <span style={{ color: '#64748b' }}>{v.property_name}</span>
                <span style={{ color: '#94a3b8', fontSize: 11 }}>{v.scheduled_at?.slice(0, 16)}</span>
                <button
                  onClick={() => onNavigate('customer-detail', v.customer_id)}
                  style={{ marginLeft: 'auto', padding: '3px 10px', borderRadius: 6, border: 'none', background: '#ea580c', color: '#fff', cursor: 'pointer', fontSize: 11, fontWeight: 600 }}>
                  結果を登録
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* フィルター */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="名前・エリアで検索..."
            style={{
              width: '100%', padding: '9px 12px 9px 36px', borderRadius: 8,
              border: '1px solid #e2e8f0', fontSize: 14, outline: 'none',
              background: '#fff',
            }}
          />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 14, background: '#fff', cursor: 'pointer' }}>
          <option value="">全ステータス</option>
          {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={sortBy} onChange={e => setSortBy(e.target.value)}
          style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 14, background: '#fff', cursor: 'pointer' }}>
          <option value="status">ステータス順（新規→交渉中→内見→成約）</option>
          <option value="score">スコア順</option>
          <option value="created">登録日順</option>
          <option value="updated">更新日順</option>
        </select>
      </div>

      {/* 顧客リスト */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: 60, color: '#94a3b8' }}>読み込み中...</div>
      ) : customers.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 60, color: '#94a3b8' }}>顧客が見つかりません</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {customers.map(c => {
            const info = getScoreInfo(c.score);
            return (
              <div
                key={c.id}
                onClick={() => onNavigate('customer-detail', c.id)}
                style={{
                  background: c.has_overdue_viewing ? '#fff7ed' : '#fff',
                  borderRadius: 12, padding: '16px 20px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                  border: c.has_overdue_viewing ? '1px solid #f97316' : '1px solid #f1f5f9',
                  borderLeft: c.has_overdue_viewing ? '4px solid #f97316' : undefined,
                  cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 16,
                  transition: 'box-shadow 0.15s, border-color 0.15s',
                }}
                onMouseEnter={e => {
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)';
                  if (!c.has_overdue_viewing) e.currentTarget.style.borderColor = info.ring;
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.06)';
                  e.currentTarget.style.borderColor = c.has_overdue_viewing ? '#f97316' : '#f1f5f9';
                }}
              >
                <ScoreBadge score={c.score} size="md" />

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: 16, fontWeight: 600, color: '#1e293b' }}>{c.name}</span>
                    <span style={{
                      fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20,
                      background: STATUS_COLORS[c.status] + '15',
                      color: STATUS_COLORS[c.status],
                    }}>{STATUS_LABELS[c.status] || c.status}</span>
                    {c.has_overdue_viewing && (
                      <span style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 11, fontWeight: 700, color: '#ea580c', background: '#fed7aa', borderRadius: 20, padding: '2px 8px' }}>
                        <AlertTriangle size={10} /> 内見結果未登録
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                    {c.area && <span style={{ fontSize: 13, color: '#64748b', display: 'flex', alignItems: 'center', gap: 3 }}><MapPin size={12} />{c.area}</span>}
                    {c.email && <span style={{ fontSize: 13, color: '#64748b', display: 'flex', alignItems: 'center', gap: 3 }}><Mail size={12} />{c.email}</span>}
                    {c.phone && <span style={{ fontSize: 13, color: '#64748b', display: 'flex', alignItems: 'center', gap: 3 }}><Phone size={12} />{c.phone}</span>}
                    {c.move_date && <span style={{ fontSize: 13, color: '#64748b', display: 'flex', alignItems: 'center', gap: 3 }}><Calendar size={12} />{c.move_date.slice(0, 7)}入居</span>}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 20, flexShrink: 0 }}>
                  {c.budget_min && c.budget_max && (
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>予算</div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>
                        {Math.floor(c.budget_min / 1000)}〜{Math.floor(c.budget_max / 1000)}万
                      </div>
                    </div>
                  )}
                  {c.rooms && (
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>間取り</div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b' }}>{c.rooms}</div>
                    </div>
                  )}
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>メッセージ</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#1e293b', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <MessageSquare size={12} /> {c.message_count || 0}件
                    </div>
                  </div>
                  {(c.pending_followups || 0) > 0 && (
                    <div style={{
                      background: '#fef3c7', color: '#d97706', borderRadius: 20,
                      padding: '4px 10px', fontSize: 12, fontWeight: 600,
                      display: 'flex', alignItems: 'center',
                    }}>
                      追客{c.pending_followups}件
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 顧客追加モーダル */}
      {showAddModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
        }}>
          <div style={{
            background: '#fff', borderRadius: 16, padding: 32, width: 520, maxHeight: '90vh',
            overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
          }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 20, color: '#1e293b' }}>新規顧客追加</h2>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {[
                { key: 'name', label: '氏名 *', type: 'text', span: 2 },
                { key: 'assigned_to', label: '担当者 *', type: 'text', span: 2 },
                { key: 'email', label: 'メール', type: 'email', span: 1 },
                { key: 'phone', label: '電話番号', type: 'tel', span: 1 },
                { key: 'area', label: '希望エリア', type: 'text', span: 1 },
                { key: 'rooms', label: '間取り', type: 'text', span: 1 },
                { key: 'budget_min', label: '予算下限（千円）', type: 'number', span: 1 },
                { key: 'budget_max', label: '予算上限（千円）', type: 'number', span: 1 },
                { key: 'move_date', label: '入居希望日', type: 'date', span: 1 },
                { key: 'propertyName', label: '問い合わせ物件名', type: 'text', span: 1 },
              ].map(({ key, label, type, span }) => (
                <div key={key} style={{ gridColumn: span === 2 ? '1 / -1' : undefined }}>
                  <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 4 }}>{label}</label>
                  <input
                    type={type}
                    value={(newCustomer as any)[key]}
                    onChange={e => setNewCustomer(prev => ({ ...prev, [key]: e.target.value }))}
                    style={{
                      width: '100%', padding: '8px 12px', borderRadius: 8,
                      border: '1px solid #e2e8f0', fontSize: 14, outline: 'none',
                    }}
                  />
                </div>
              ))}
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 4 }}>問い合わせメッセージ</label>
                <textarea
                  value={newCustomer.inquiryMessage}
                  onChange={e => setNewCustomer(prev => ({ ...prev, inquiryMessage: e.target.value }))}
                  rows={3}
                  style={{
                    width: '100%', padding: '8px 12px', borderRadius: 8,
                    border: '1px solid #e2e8f0', fontSize: 14, outline: 'none', resize: 'vertical',
                  }}
                />
              </div>
            </div>
            {addError && <p style={{ color: '#ef4444', fontSize: 13, marginTop: 12 }}>{addError}</p>}
            <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
              <button
                onClick={() => { setShowAddModal(false); setAddError(''); }}
                style={{ flex: 1, padding: '10px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', cursor: 'pointer', fontSize: 14 }}
              >
                キャンセル
              </button>
              <button
                onClick={handleAdd}
                style={{ flex: 1, padding: '10px', borderRadius: 8, border: 'none', background: '#6366f1', color: '#fff', cursor: 'pointer', fontSize: 14, fontWeight: 600 }}
              >
                追加する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
