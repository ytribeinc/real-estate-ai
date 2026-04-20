import React from 'react';
import { Calendar, CheckCircle } from 'lucide-react';

export default function CalendarSettings() {
  return (
    <div style={{ padding: '24px', maxWidth: 700, margin: '0 auto' }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: '#1e293b', marginBottom: 4 }}>Googleカレンダー連携</h1>
        <p style={{ color: '#64748b', fontSize: 14 }}>内見予約をGoogleカレンダーに追加できます</p>
      </div>

      <div style={{
        background: '#dcfce7', border: '1px solid #86efac', borderRadius: 12,
        padding: 20, marginBottom: 20, display: 'flex', alignItems: 'flex-start', gap: 12,
      }}>
        <CheckCircle size={20} color="#16a34a" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <div style={{ fontWeight: 700, color: '#15803d', fontSize: 15, marginBottom: 4 }}>設定不要で利用可能です</div>
          <div style={{ color: '#166534', fontSize: 13, lineHeight: 1.7 }}>
            内見予約を登録すると「Googleカレンダーに追加」ボタンが表示されます。<br />
            クリックするとブラウザでGoogleカレンダーが開き、イベントを保存するだけで完了です。<br />
            OAuthやGoogle Cloud Consoleの設定は一切不要です。
          </div>
        </div>
      </div>

      <div style={{ background: '#fff', borderRadius: 12, padding: 24, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9' }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, color: '#1e293b', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Calendar size={18} color="#6366f1" /> 使い方
        </h2>
        <ol style={{ paddingLeft: 20, color: '#475569', fontSize: 14, lineHeight: 2.5, margin: 0 }}>
          <li>顧客詳細ページ →「内見」タブを開く</li>
          <li>「+ 内見予約を追加」で物件名・日時を入力して登録</li>
          <li>表示された「<strong>Googleカレンダーに追加</strong>」ボタンをクリック</li>
          <li>ブラウザでGoogleカレンダーが開くので「保存」をクリック</li>
        </ol>
      </div>
    </div>
  );
}
