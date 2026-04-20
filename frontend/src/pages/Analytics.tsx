import React, { useEffect, useState } from 'react';
import { analyticsApi } from '../api';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { TrendingUp, Target, Users, Eye } from 'lucide-react';

const SOURCE_LABELS: Record<string, string> = {
  portal: 'ポータル', direct: '直接', referral: '紹介', sns: 'SNS',
};

export default function Analytics() {
  const [convData, setConvData] = useState<any>(null);
  const [viewings, setViewings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([analyticsApi.conversion(), analyticsApi.viewings()]).then(([conv, v]) => {
      setConvData(conv);
      setViewings(v);
      setLoading(false);
    });
  }, []);

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 400 }}>
      <div style={{ color: '#94a3b8' }}>読み込み中...</div>
    </div>
  );

  const sourceData = (convData?.bySource || []).map((s: any) => ({
    ...s,
    name: SOURCE_LABELS[s.source] || s.source,
    rate: s.total > 0 ? ((s.closed / s.total) * 100).toFixed(1) : '0',
  }));

  const upcomingViewings = viewings.filter((v: any) => v.status === 'scheduled');
  const completedViewings = viewings.filter((v: any) => v.status === 'completed');

  return (
    <div style={{ padding: '24px', maxWidth: 1400, margin: '0 auto' }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: '#1e293b', marginBottom: 4 }}>分析・レポート</h1>
        <p style={{ color: '#64748b', fontSize: 14 }}>成約率改善のためのデータインサイト</p>
      </div>

      {/* サマリーカード */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 24 }}>
        {[
          { icon: Eye, label: '内見予定', value: upcomingViewings.length, color: '#8b5cf6' },
          { icon: Target, label: '内見完了', value: completedViewings.length, color: '#06b6d4' },
          { icon: Users, label: '問い合わせ元別', value: sourceData.length + '件のソース', color: '#6366f1' },
          { icon: TrendingUp, label: '最高成約率', value: sourceData.length > 0 ? `${Math.max(...sourceData.map((s: any) => parseFloat(s.rate)))}%` : '0%', color: '#10b981' },
        ].map(({ icon: Icon, label, value, color }) => (
          <div key={label} style={{ background: '#fff', borderRadius: 12, padding: '20px 24px', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ width: 48, height: 48, borderRadius: 12, background: color + '15', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon size={22} color={color} />
            </div>
            <div>
              <div style={{ fontSize: 13, color: '#64748b', marginBottom: 2 }}>{label}</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#1e293b' }}>{value}</div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>
        {/* 問い合わせ元別成約率 */}
        <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9' }}>
          <h3 style={{ fontSize: 15, fontWeight: 600, color: '#1e293b', marginBottom: 16 }}>問い合わせ元別・成約率</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={sourceData}>
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} unit="%" />
              <Tooltip formatter={(v: any) => [`${v}%`, '成約率']} />
              <Bar dataKey="rate" radius={[4, 4, 0, 0]}>
                {sourceData.map((_: any, i: number) => (
                  <Cell key={i} fill={['#6366f1', '#8b5cf6', '#06b6d4', '#10b981'][i % 4]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {sourceData.map((s: any) => (
              <div key={s.source} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '6px 10px', background: '#f8fafc', borderRadius: 6 }}>
                <span style={{ color: '#475569' }}>{s.name}</span>
                <span style={{ color: '#64748b' }}>{s.total}件中{s.closed}件成約</span>
                <span style={{ fontWeight: 600, color: '#6366f1' }}>{s.rate}%</span>
              </div>
            ))}
          </div>
        </div>

        {/* エリア別 */}
        <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9' }}>
          <h3 style={{ fontSize: 15, fontWeight: 600, color: '#1e293b', marginBottom: 16 }}>エリア別・反響数</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={(convData?.byArea || []).slice(0, 8)} layout="vertical" margin={{ left: 20 }}>
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="area" tick={{ fontSize: 11 }} width={60} />
              <Tooltip formatter={(v: any) => [`${v}件`, '反響数']} />
              <Bar dataKey="total" fill="#6366f1" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 内見スケジュール */}
      <div style={{ background: '#fff', borderRadius: 12, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9' }}>
        <h3 style={{ fontSize: 15, fontWeight: 600, color: '#1e293b', marginBottom: 16 }}>
          <Eye size={16} style={{ display: 'inline', marginRight: 6 }} />
          内見スケジュール ({upcomingViewings.length}件予定中)
        </h3>
        {upcomingViewings.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 40, color: '#94a3b8' }}>予定中の内見はありません</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
            {upcomingViewings.map((v: any) => (
              <div key={v.id} style={{ padding: 16, background: '#f0f9ff', borderRadius: 8, border: '1px solid #bae6fd' }}>
                <div style={{ fontWeight: 600, fontSize: 14, color: '#1e293b', marginBottom: 6 }}>{v.customer_name}</div>
                <div style={{ fontSize: 13, color: '#0369a1', marginBottom: 4 }}>{v.property_name}</div>
                <div style={{ fontSize: 12, color: '#64748b' }}>📅 {v.scheduled_at?.slice(0, 16)}</div>
                {v.phone && <div style={{ fontSize: 12, color: '#64748b' }}>📞 {v.phone}</div>}
                <div style={{ marginTop: 6, display: 'inline-block', fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, background: '#dbeafe', color: '#2563eb' }}>
                  スコア {v.score}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
