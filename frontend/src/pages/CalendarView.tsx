import React, { useEffect, useState } from 'react';
import { analyticsApi, calendarApi } from '../api';
import { ChevronLeft, ChevronRight, Clock, Home, User, CheckCircle, AlertTriangle } from 'lucide-react';

const STATUS_LABELS: Record<string, string> = {
  scheduled: '予定', completed: '完了',
};
const DOW = ['日', '月', '火', '水', '木', '金', '土'];

const AGENT_PALETTE = [
  '#6366f1', '#10b981', '#f59e0b', '#ef4444', '#3b82f6',
  '#8b5cf6', '#06b6d4', '#84cc16', '#f97316', '#ec4899', '#14b8a6',
];

function agentColor(name?: string): string {
  if (!name) return '#6366f1';
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) & 0x7fffffff;
  return AGENT_PALETTE[h % AGENT_PALETTE.length];
}

function pad(n: number) { return String(n).padStart(2, '0'); }
function dateKey(y: number, m: number, d: number) {
  return `${y}-${pad(m + 1)}-${pad(d)}`;
}

export default function CalendarView({ onNavigate }: { onNavigate: (page: string, id?: string) => void }) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [viewings, setViewings] = useState<any[]>([]);
  const [gcalEvents, setGcalEvents] = useState<any[]>([]);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    analyticsApi.viewings().then(setViewings).catch(() => {});
    calendarApi.events().then(setGcalEvents).catch(() => {});
  }, []);

  const prevMonth = () => { if (month === 0) { setYear(y => y - 1); setMonth(11); } else setMonth(m => m - 1); };
  const nextMonth = () => { if (month === 11) { setYear(y => y + 1); setMonth(0); } else setMonth(m => m + 1); };

  // 月の日数・開始曜日
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<number | null> = [
    ...Array(firstDow).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  // 6行になるよう末尾を埋める
  while (cells.length % 7 !== 0) cells.push(null);

  // DBの内見IDセット（Googleカレンダーとの重複排除用）
  const dbViewingTimes = new Set(viewings.map(v => v.scheduled_at?.slice(0, 16)));

  // GoogleカレンダーのイベントをDB内見と同じ形式に変換（重複除外）
  const gcalViewings = gcalEvents
    .filter(e => !dbViewingTimes.has(e.scheduled_at?.slice(0, 16)))
    .map(e => ({
      id: e.id,
      customer_id: null,
      customer_name: e.title.replace(/^🏠\s*内見[:：]?\s*/u, '').split(' - ')[0] || e.title,
      property_name: e.title.split(' - ')[1]?.replace(/\s*\[担当.*\]$/, '') || e.title,
      scheduled_at: e.scheduled_at,
      status: 'scheduled',
      calendar_link: e.calendar_link,
      source: 'google',
    }));

  // 日付→内見マップ（DB内見 + Googleカレンダー）
  const allViewings = [...viewings, ...gcalViewings];
  const viewingsByDate: Record<string, any[]> = {};
  for (const v of allViewings) {
    const key = v.scheduled_at?.slice(0, 10);
    if (key) {
      if (!viewingsByDate[key]) viewingsByDate[key] = [];
      viewingsByDate[key].push(v);
    }
  }

  const todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate());
  const selectedViewings = selected ? (viewingsByDate[selected] || []) : [];

  return (
    <div style={{ padding: '24px', maxWidth: 1100, margin: '0 auto' }}>
      {/* ヘッダー */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, color: '#1e293b', marginBottom: 4 }}>内見カレンダー</h1>
          <p style={{ color: '#64748b', fontSize: 14 }}>予約状況を一覧で確認できます</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#64748b', marginRight: 12 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: '#10b981', display: 'inline-block' }} />完了
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: '#f97316', display: 'inline-block' }} />要確認
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#94a3b8' }}>
              ※担当者ごとに色分け
            </span>
          </div>
          <button onClick={prevMonth} style={{ padding: '8px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
            <ChevronLeft size={16} />
          </button>
          <span style={{ fontSize: 18, fontWeight: 700, color: '#1e293b', minWidth: 120, textAlign: 'center' }}>
            {year}年{month + 1}月
          </span>
          <button onClick={nextMonth} style={{ padding: '8px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: selected ? '1fr 320px' : '1fr', gap: 20 }}>
        {/* カレンダー本体 */}
        <div style={{ background: '#fff', borderRadius: 16, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9' }}>
          {/* 曜日ヘッダー */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', background: '#f8fafc', borderBottom: '1px solid #f1f5f9' }}>
            {DOW.map((d, i) => (
              <div key={d} style={{
                padding: '10px 0', textAlign: 'center', fontSize: 12, fontWeight: 700,
                color: i === 0 ? '#ef4444' : i === 6 ? '#3b82f6' : '#64748b',
              }}>{d}</div>
            ))}
          </div>

          {/* 日付グリッド */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}>
            {cells.map((day, i) => {
              if (!day) return (
                <div key={`empty-${i}`} style={{ minHeight: 90, background: '#fafafa', borderRight: '1px solid #f1f5f9', borderBottom: '1px solid #f1f5f9' }} />
              );

              const key = dateKey(year, month, day);
              const dayViewings = viewingsByDate[key] || [];
              const isToday = key === todayKey;
              const isSelected = key === selected;
              const dow = (firstDow + day - 1) % 7;
              const isPast = new Date(key) < new Date(todayKey);

              return (
                <div
                  key={key}
                  onClick={() => setSelected(isSelected ? null : key)}
                  style={{
                    minHeight: 90, padding: '8px 6px',
                    borderRight: '1px solid #f1f5f9', borderBottom: '1px solid #f1f5f9',
                    background: isSelected ? '#ede9fe' : isToday ? '#faf5ff' : '#fff',
                    cursor: 'pointer',
                    transition: 'background 0.1s',
                  }}
                  onMouseEnter={e => { if (!isSelected) e.currentTarget.style.background = '#f8fafc'; }}
                  onMouseLeave={e => { if (!isSelected) e.currentTarget.style.background = isToday ? '#faf5ff' : '#fff'; }}
                >
                  <div style={{
                    width: 26, height: 26, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    marginBottom: 4, fontSize: 13, fontWeight: isToday ? 700 : 400,
                    background: isToday ? '#6366f1' : 'transparent',
                    color: isToday ? '#fff' : dow === 0 ? '#ef4444' : dow === 6 ? '#3b82f6' : '#1e293b',
                  }}>
                    {day}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {dayViewings.slice(0, 3).map((v: any) => {
                      const isOverdue = v.status === 'scheduled' && isPast;
                      const bg = v.status === 'completed' ? '#10b981' : isOverdue ? '#f97316' : agentColor(v.assigned_to);
                      return (
                        <div key={v.id} style={{
                          fontSize: 10, padding: '2px 5px', borderRadius: 4,
                          background: bg + '20', color: bg, fontWeight: 600,
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          borderLeft: `3px solid ${bg}`,
                        }}>
                          {v.scheduled_at?.slice(11, 16)} {v.customer_name}
                        </div>
                      );
                    })}
                    {dayViewings.length > 3 && (
                      <div style={{ fontSize: 10, color: '#94a3b8', paddingLeft: 4 }}>+{dayViewings.length - 3}件</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 選択日の詳細パネル */}
        {selected && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ background: '#fff', borderRadius: 12, padding: 16, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9' }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#1e293b', marginBottom: 12 }}>
                {selected.slice(5).replace('-', '/')}の予約
                <span style={{ fontSize: 13, fontWeight: 400, color: '#64748b', marginLeft: 8 }}>({selectedViewings.length}件)</span>
              </div>

              {selectedViewings.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '24px 0', color: '#94a3b8', fontSize: 13 }}>予約はありません</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {selectedViewings
                    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
                    .map((v: any) => {
                      const isPast = new Date(selected) < new Date(todayKey);
                      const isOverdue = v.status === 'scheduled' && isPast;
                      return (
                        <div key={v.id} style={{
                          padding: 14, borderRadius: 10,
                          background: isOverdue ? '#fff7ed' : '#f8fafc',
                          border: isOverdue ? '1px solid #fed7aa' : `1px solid ${agentColor(v.assigned_to)}40`,
                          borderLeft: `4px solid ${isOverdue ? '#f97316' : v.status === 'completed' ? '#10b981' : agentColor(v.assigned_to)}`,
                        }}>
                          {isOverdue && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#ea580c', fontWeight: 700, marginBottom: 6 }}>
                              <AlertTriangle size={12} /> 結果未登録
                            </div>
                          )}
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                            <Clock size={13} color={agentColor(v.assigned_to)} />
                            <span style={{ fontSize: 15, fontWeight: 700, color: '#1e293b' }}>
                              {v.scheduled_at?.slice(11, 16)}
                            </span>
                            <span style={{
                              marginLeft: 'auto', fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20,
                              background: v.status === 'completed' ? '#dcfce7' : isOverdue ? '#fed7aa' : agentColor(v.assigned_to) + '20',
                              color: v.status === 'completed' ? '#16a34a' : isOverdue ? '#ea580c' : agentColor(v.assigned_to),
                            }}>
                              {v.status === 'completed' ? '完了' : isOverdue ? '要確認' : '予定'}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, color: '#475569', marginBottom: 4 }}>
                            <User size={12} /> {v.customer_name}様
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#64748b', marginBottom: v.assigned_to ? 4 : 0 }}>
                            <Home size={12} /> {v.property_name}
                          </div>
                          {v.assigned_to && (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: agentColor(v.assigned_to) + '20', color: agentColor(v.assigned_to) }}>
                              担当: {v.assigned_to}
                            </div>
                          )}
                          {v.customer_id ? (
                            <button
                              onClick={() => onNavigate('customer-detail', v.customer_id)}
                              style={{ marginTop: 10, width: '100%', padding: '7px', borderRadius: 8, border: 'none', background: '#6366f1', color: '#fff', cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                              顧客詳細を開く
                            </button>
                          ) : v.calendar_link ? (
                            <a href={v.calendar_link} target="_blank" rel="noreferrer"
                              style={{ marginTop: 10, display: 'block', width: '100%', padding: '7px', borderRadius: 8, border: '1px solid #4285f4', background: '#fff', color: '#4285f4', cursor: 'pointer', fontSize: 12, fontWeight: 600, textAlign: 'center', textDecoration: 'none', boxSizing: 'border-box' }}>
                              Googleカレンダーで開く
                            </a>
                          ) : null}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
