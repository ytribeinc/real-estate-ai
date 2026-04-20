import React, { useEffect, useState } from 'react';
import { analyticsApi, DashboardData, Customer } from '../api';

import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell } from 'recharts';
import { TrendingUp, Users, Calendar, MessageSquare, AlertTriangle, Target, Zap, Clock } from 'lucide-react';
import ScoreBadge, { getScoreInfo } from '../components/ScoreBadge';

const STATUS_LABELS: Record<string, string> = {
  new: '新規', contacted: '連絡済', viewing_scheduled: '内見予定',
  viewing_done: '内見完了', negotiating: '交渉中', closed: '成約', lost: '失注',
};
const STATUS_COLORS: Record<string, string> = {
  new: '#6366f1', contacted: '#3b82f6', viewing_scheduled: '#8b5cf6',
  viewing_done: '#06b6d4', negotiating: '#f59e0b', closed: '#10b981', lost: '#ef4444',
};
const SCORE_COLORS = ['#ef4444', '#f97316', '#eab308', '#6b7280'];

function StatCard({ icon: Icon, label, value, sub, color = '#6366f1' }: {
  icon: any; label: string; value: string | number; sub?: string; color?: string;
}) {
  return (
    <div style={{
      background: '#fff', borderRadius: 12, padding: '20px 24px',
      boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9',
      display: 'flex', alignItems: 'center', gap: 16,
    }}>
      <div style={{
        width: 48, height: 48, borderRadius: 12, background: color + '15',
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      }}>
        <Icon size={22} color={color} />
      </div>
      <div>
        <div style={{ fontSize: 13, color: '#64748b', marginBottom: 2 }}>{label}</div>
        <div style={{ fontSize: 26, fontWeight: 700, color: '#1e293b', lineHeight: 1 }}>{value}</div>
        {sub && <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
}

export default function Dashboard({ onNavigate }: { onNavigate: (page: string, id?: string) => void }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [newViewings, setNewViewings] = useState<any[]>([]);

  useEffect(() => {
    analyticsApi.dashboard().then(d => { setData(d); setLoading(false); });
    analyticsApi.newFromEmail().then(setNewViewings).catch(() => {});
  }, []);

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 400 }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 32, marginBottom: 8 }}>⚡</div>
        <div style={{ color: '#64748b' }}>読み込み中...</div>
      </div>
    </div>
  );

  if (!data) return null;

  return (
    <div style={{ padding: '24px', maxWidth: 1400, margin: '0 auto' }}>
      {/* ヘッダー */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: '#1e293b', marginBottom: 4 }}>
          成約最大化ダッシュボード
        </h1>
        <p style={{ color: '#64748b', fontSize: 14 }}>リアルタイムで成約確率を最大化する</p>
      </div>

      {/* メールから自動登録された内見通知 */}
      {newViewings.length > 0 && (
        <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 10, padding: '14px 18px', marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Calendar size={16} color="#16a34a" />
            <span style={{ fontWeight: 700, color: '#16a34a', fontSize: 14 }}>
              内見がメールから自動登録されました（{newViewings.length}件）
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {newViewings.map(v => (
              <div key={v.id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                <span style={{ fontWeight: 600, color: '#1e293b' }}>{v.customer_name}様</span>
                <span style={{ color: '#64748b' }}>{v.property_name}</span>
                <span style={{ color: '#64748b' }}>{v.scheduled_at?.slice(0, 16).replace('T', ' ')}</span>
                {v.calendar_link && (
                  <a href={v.calendar_link} target="_blank" rel="noopener noreferrer"
                    style={{ marginLeft: 4, padding: '3px 10px', borderRadius: 6, background: '#4285f4', color: '#fff', fontSize: 11, fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Calendar size={11} /> カレンダーに追加
                  </a>
                )}
                <button onClick={() => onNavigate('customer-detail', v.customer_id)}
                  style={{ marginLeft: 'auto', padding: '3px 10px', borderRadius: 6, border: 'none', background: '#dcfce7', color: '#16a34a', cursor: 'pointer', fontSize: 11, fontWeight: 600 }}>
                  顧客詳細を見る
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* KPIカード */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 24 }}>
        <StatCard icon={Users} label="総顧客数" value={data.totalCustomers} sub={`本日 +${data.newToday}件`} color="#6366f1" />
        <StatCard icon={AlertTriangle} label="高優先顧客 (S+A)" value={data.highPriority} sub="人間対応が必要" color="#ef4444" />
        <StatCard icon={Target} label="成約率" value={`${data.conversionRate}%`} sub="目標: 30%" color="#10b981" />
        <StatCard icon={Calendar} label="内見予定" value={data.scheduledViewings} sub="今後のスケジュール" color="#8b5cf6" />
        <StatCard icon={Clock} label="追客待ち" value={data.pendingFollowups} sub="要対応フォローアップ" color="#f59e0b" />
        <StatCard icon={Zap} label="AI活用率" value={`${data.aiUsageRate}%`} sub={`総${data.totalMessages}件中`} color="#06b6d4" />
      </div>

      {/* チャートエリア */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 24 }}>
        {/* 反響推移 */}
        <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9' }}>
          <h3 style={{ fontSize: 15, fontWeight: 600, color: '#1e293b', marginBottom: 16 }}>
            <TrendingUp size={16} style={{ display: 'inline', marginRight: 6 }} />
            過去7日間の反響推移
          </h3>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={data.weeklyTrend}>
              <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={d => d.slice(5)} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: any) => [`${v}件`, '反響数']} labelFormatter={l => l} />
              <Line type="monotone" dataKey="count" stroke="#6366f1" strokeWidth={2} dot={{ fill: '#6366f1', r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* ステータス内訳 */}
        <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9' }}>
          <h3 style={{ fontSize: 15, fontWeight: 600, color: '#1e293b', marginBottom: 16 }}>ステータス別内訳</h3>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={data.statusBreakdown} layout="vertical" margin={{ left: 20 }}>
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="status" tick={{ fontSize: 11 }} tickFormatter={s => STATUS_LABELS[s] || s} width={60} />
              <Tooltip formatter={(v: any) => [`${v}件`, '件数']} labelFormatter={s => STATUS_LABELS[s] || s} />
              <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                {data.statusBreakdown.map((entry, i) => (
                  <Cell key={i} fill={STATUS_COLORS[entry.status] || '#94a3b8'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* スコア分布 + 高優先顧客 */}
      <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 20 }}>
        {/* スコア分布 */}
        <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9' }}>
          <h3 style={{ fontSize: 15, fontWeight: 600, color: '#1e293b', marginBottom: 16 }}>スコア分布</h3>
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie data={data.scoreDistribution} dataKey="count" nameKey="label" cx="50%" cy="50%" outerRadius={70} label={({ label, count }) => count > 0 ? `${label}: ${count}` : ''} labelLine={false}>
                {data.scoreDistribution.map((_, i) => <Cell key={i} fill={SCORE_COLORS[i]} />)}
              </Pie>
              <Tooltip formatter={(v: any) => [`${v}件`, '顧客数']} />
            </PieChart>
          </ResponsiveContainer>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
            {data.scoreDistribution.map((d, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: SCORE_COLORS[i] }} />
                  <span style={{ color: '#475569' }}>{d.label}</span>
                </div>
                <span style={{ fontWeight: 600, color: SCORE_COLORS[i] }}>{d.count}件</span>
              </div>
            ))}
          </div>
        </div>

        {/* 高優先顧客 */}
        <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <h3 style={{ fontSize: 15, fontWeight: 600, color: '#1e293b' }}>
              <AlertTriangle size={16} style={{ display: 'inline', marginRight: 6, color: '#ef4444' }} />
              要対応・高優先顧客
            </h3>
            <button
              onClick={() => onNavigate('customers')}
              style={{ fontSize: 13, color: '#6366f1', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 500 }}
            >
              全件表示 →
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {data.topCustomers.length === 0 ? (
              <div style={{ color: '#94a3b8', textAlign: 'center', padding: 20 }}>高優先顧客はいません</div>
            ) : data.topCustomers.map((c: Customer) => {
              const info = getScoreInfo(c.score);
              return (
                <div
                  key={c.id}
                  onClick={() => onNavigate('customer-detail', c.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px',
                    borderRadius: 8, background: '#f8fafc', cursor: 'pointer',
                    border: `1px solid ${info.ring}`,
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = info.bg)}
                  onMouseLeave={e => (e.currentTarget.style.background = '#f8fafc')}
                >
                  <ScoreBadge score={c.score} size="sm" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, color: '#1e293b', fontSize: 14 }}>{c.name}</div>
                    <div style={{ fontSize: 12, color: '#64748b' }}>
                      {c.area} {c.move_date && `• ${c.move_date.slice(0, 7)}入居`}
                    </div>
                  </div>
                  <div style={{
                    fontSize: 11, fontWeight: 600, color: info.color,
                    background: info.bg, padding: '2px 8px', borderRadius: 20,
                  }}>
                    {info.text}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
