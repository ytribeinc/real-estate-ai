import React, { useState, useEffect } from 'react';
import Dashboard from './pages/Dashboard';
import CustomerList from './pages/CustomerList';
import CustomerDetail from './pages/CustomerDetail';
import Analytics from './pages/Analytics';
import CsvImport from './pages/CsvImport';
import EmailSettings from './pages/EmailSettings';
import CalendarView from './pages/CalendarView';
import { LayoutDashboard, Users, BarChart2, Zap, Building2, Upload, Mail, Settings, Calendar } from 'lucide-react';
import axios from 'axios';

type Page = 'dashboard' | 'customers' | 'customer-detail' | 'analytics' | 'csv-import' | 'email-settings' | 'calendar';

export default function App() {
  const [page, setPage] = useState<Page>('dashboard');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [emailStatus, setEmailStatus] = useState<{ connected: boolean; account: string } | null>(null);

  useEffect(() => {
    axios.get('/api/email/verify').then(r => setEmailStatus(r.data)).catch(() => {});
  }, []);

  const navigate = (p: string, id?: string) => {
    setPage(p as Page);
    if (id) setSelectedCustomerId(id);
  };

  const navItems = [
    { key: 'dashboard', label: 'ダッシュボード', icon: LayoutDashboard },
    { key: 'customers', label: '顧客管理', icon: Users },
    { key: 'calendar', label: '内見カレンダー', icon: Calendar },
    { key: 'csv-import', label: 'CSVインポート', icon: Upload },
    { key: 'analytics', label: '分析', icon: BarChart2 },
    { key: 'email-settings', label: 'メール設定', icon: Settings },
  ];

  const isActive = (key: string) =>
    page === key || (key === 'customers' && page === 'customer-detail');

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f8fafc' }}>
      {/* サイドバー */}
      <div style={{
        width: 220, background: '#1e293b', color: '#fff',
        display: 'flex', flexDirection: 'column', flexShrink: 0,
        position: 'sticky', top: 0, height: '100vh',
      }}>
        {/* ロゴ */}
        <div style={{ padding: '20px 20px 16px', borderBottom: '1px solid #334155' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Building2 size={20} color="#fff" />
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.2 }}>成約最大化</div>
              <div style={{ fontSize: 10, color: '#94a3b8', lineHeight: 1.2 }}>エンジン</div>
            </div>
          </div>
        </div>

        {/* AI状態 */}
        <div style={{ padding: '12px 16px', margin: '12px 12px 4px', borderRadius: 8, background: '#334155' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: '#10b981', animation: 'pulse 2s infinite' }} />
            <span style={{ fontSize: 11, fontWeight: 600, color: '#10b981' }}>AI稼働中</span>
          </div>
          <div style={{ fontSize: 10, color: '#94a3b8' }}>Claude Sonnet 4.6</div>
        </div>

        {/* メール状態 */}
        <div style={{ padding: '10px 16px', margin: '0 12px 4px', borderRadius: 8, background: '#334155' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
            <Mail size={11} color={emailStatus?.connected ? '#10b981' : '#f59e0b'} />
            <span style={{ fontSize: 11, fontWeight: 600, color: emailStatus?.connected ? '#10b981' : '#f59e0b' }}>
              {emailStatus?.connected ? 'メール監視中' : 'メール未接続'}
            </span>
          </div>
          <div style={{ fontSize: 10, color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {emailStatus?.account || '確認中...'}
          </div>
        </div>

        {/* ナビゲーション */}
        <nav style={{ flex: 1, padding: '8px 12px' }}>
          {navItems.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => navigate(key)}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                padding: '10px 12px', borderRadius: 8, border: 'none', cursor: 'pointer',
                background: isActive(key) ? '#6366f1' : 'transparent',
                color: isActive(key) ? '#fff' : '#94a3b8',
                fontSize: 14, fontWeight: isActive(key) ? 600 : 400,
                marginBottom: 4, textAlign: 'left',
                transition: 'background 0.15s, color 0.15s',
              }}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </nav>

        {/* フッター */}
        <div style={{ padding: '12px 16px', borderTop: '1px solid #334155', fontSize: 11, color: '#475569' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <Zap size={12} color="#6366f1" />
            <span style={{ color: '#94a3b8' }}>Powered by Claude AI</span>
          </div>
          <div style={{ color: '#475569' }}>不動産AI成約支援システム</div>
        </div>
      </div>

      {/* メインコンテンツ */}
      <main style={{ flex: 1, overflowY: 'auto', minWidth: 0 }}>
        {page === 'dashboard' && <Dashboard onNavigate={navigate} />}
        {page === 'customers' && <CustomerList onNavigate={navigate} />}
        {page === 'customer-detail' && selectedCustomerId && (
          <CustomerDetail customerId={selectedCustomerId} onBack={() => navigate('customers')} />
        )}
        {page === 'analytics' && <Analytics />}
        {page === 'csv-import' && <CsvImport onNavigate={navigate} />}
        {page === 'calendar' && <CalendarView onNavigate={navigate} />}
        {page === 'email-settings' && <EmailSettings />}
      </main>

      <style>{`
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
      `}</style>
    </div>
  );
}
