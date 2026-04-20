import React, { useState, useRef } from 'react';
import axios from 'axios';
import { Upload, Download, CheckCircle, AlertCircle, FileText, ChevronRight, RefreshCw } from 'lucide-react';

const PORTAL_OPTIONS = [
  { value: 'suumo', label: 'SUUMO' },
  { value: 'homes', label: "HOME'S" },
  { value: 'athome', label: 'アットホーム' },
  { value: 'chintai', label: 'CHINTAI' },
  { value: 'portal', label: 'その他ポータル' },
];

const ENCODING_OPTIONS = [
  { value: 'utf8', label: 'UTF-8（標準）' },
  { value: 'sjis', label: 'Shift_JIS（Excel保存など）' },
];

const FIELD_LABELS: Record<string, string> = {
  name: '氏名', email: 'メール', phone: '電話番号',
  area: '希望エリア', budget: '予算', budget_min: '予算下限',
  budget_max: '予算上限', rooms: '間取り', move_date: '入居時期',
  inquiry: '問い合わせ内容', property_name: '物件名',
  source: '媒体', received_at: '受信日',
};

type Step = 'upload' | 'preview' | 'result';

export default function CsvImport({ onNavigate }: { onNavigate: (page: string) => void }) {
  const [step, setStep] = useState<Step>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [encoding, setEncoding] = useState('utf8');
  const [source, setSource] = useState('portal');
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = (f: File) => {
    setFile(f);
    setError('');
    // Shift_JIS自動推定（ファイル名やサイズから簡易判定）
    if (f.name.includes('sjis') || f.name.includes('shift')) setEncoding('sjis');
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f?.name.endsWith('.csv')) handleFile(f);
    else setError('CSVファイルを選択してください');
  };

  const handlePreview = async () => {
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('encoding', encoding);
      const res = await axios.post('/api/import/preview', formData);
      setPreview(res.data);
      setStep('preview');
    } catch (e: any) {
      setError(e.response?.data?.error || 'プレビューの取得に失敗しました');
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async () => {
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('encoding', encoding);
      formData.append('source', source);
      const res = await axios.post('/api/import/csv', formData);
      setResult(res.data);
      setStep('result');
    } catch (e: any) {
      setError(e.response?.data?.error || 'インポートに失敗しました');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setStep('upload');
    setFile(null);
    setPreview(null);
    setResult(null);
    setError('');
  };

  return (
    <div style={{ padding: '24px', maxWidth: 900, margin: '0 auto' }}>
      {/* ヘッダー */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: '#1e293b', marginBottom: 4 }}>
          CSVインポート
        </h1>
        <p style={{ color: '#64748b', fontSize: 14 }}>
          ポータルサイトからダウンロードした反響CSVを取り込めます
        </p>
      </div>

      {/* ステップ表示 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 28 }}>
        {(['upload', 'preview', 'result'] as const).map((s, i) => (
          <React.Fragment key={s}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6,
              fontSize: 13, fontWeight: step === s ? 700 : 400,
              color: step === s ? '#6366f1' : i < ['upload', 'preview', 'result'].indexOf(step) ? '#10b981' : '#94a3b8',
            }}>
              <div style={{
                width: 24, height: 24, borderRadius: '50%', fontSize: 12, fontWeight: 700,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: step === s ? '#6366f1' : i < ['upload', 'preview', 'result'].indexOf(step) ? '#10b981' : '#e2e8f0',
                color: step === s || i < ['upload', 'preview', 'result'].indexOf(step) ? '#fff' : '#94a3b8',
              }}>
                {i < ['upload', 'preview', 'result'].indexOf(step) ? '✓' : i + 1}
              </div>
              {s === 'upload' ? 'ファイル選択' : s === 'preview' ? 'プレビュー確認' : '完了'}
            </div>
            {i < 2 && <ChevronRight size={16} color="#cbd5e1" />}
          </React.Fragment>
        ))}
      </div>

      {/* STEP 1: アップロード */}
      {step === 'upload' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 20 }}>
          <div>
            {/* ドラッグ&ドロップゾーン */}
            <div
              onDragOver={e => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileRef.current?.click()}
              style={{
                border: `2px dashed ${dragging ? '#6366f1' : file ? '#10b981' : '#cbd5e1'}`,
                borderRadius: 12, padding: '40px 24px', textAlign: 'center', cursor: 'pointer',
                background: dragging ? '#f0f9ff' : file ? '#f0fdf4' : '#fafafa',
                transition: 'all 0.15s', marginBottom: 16,
              }}
            >
              <input ref={fileRef} type="file" accept=".csv" style={{ display: 'none' }}
                onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
              {file ? (
                <>
                  <FileText size={40} color="#10b981" style={{ marginBottom: 8 }} />
                  <div style={{ fontSize: 16, fontWeight: 600, color: '#065f46', marginBottom: 4 }}>{file.name}</div>
                  <div style={{ fontSize: 13, color: '#6b7280' }}>
                    {(file.size / 1024).toFixed(1)} KB
                  </div>
                </>
              ) : (
                <>
                  <Upload size={40} color="#94a3b8" style={{ marginBottom: 8 }} />
                  <div style={{ fontSize: 16, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                    CSVファイルをドラッグ&ドロップ
                  </div>
                  <div style={{ fontSize: 13, color: '#94a3b8' }}>またはクリックして選択</div>
                </>
              )}
            </div>

            {/* オプション */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
              <div>
                <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 4 }}>
                  ポータルサイト（媒体）
                </label>
                <select value={source} onChange={e => setSource(e.target.value)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 14, background: '#fff' }}>
                  {PORTAL_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 4 }}>
                  文字コード
                </label>
                <select value={encoding} onChange={e => setEncoding(e.target.value)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 14, background: '#fff' }}>
                  {ENCODING_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
            </div>

            {error && (
              <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 13, color: '#dc2626', display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertCircle size={16} /> {error}
              </div>
            )}

            <button
              onClick={handlePreview} disabled={!file || loading}
              style={{
                width: '100%', padding: '12px', borderRadius: 8, border: 'none',
                background: file && !loading ? '#6366f1' : '#e2e8f0',
                color: file && !loading ? '#fff' : '#94a3b8',
                cursor: file && !loading ? 'pointer' : 'not-allowed',
                fontSize: 15, fontWeight: 600,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              }}
            >
              {loading ? <><RefreshCw size={16} style={{ animation: 'spin 1s linear infinite' }} /> 解析中...</> : 'プレビューを確認'}
            </button>
          </div>

          {/* ヒントパネル */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 12, padding: 16 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#0369a1', marginBottom: 8 }}>
                対応ポータルサイト
              </div>
              <div style={{ fontSize: 13, color: '#0c4a6e', lineHeight: 1.8 }}>
                ✓ SUUMO<br />
                ✓ HOME'S<br />
                ✓ アットホーム<br />
                ✓ CHINTAI<br />
                ✓ その他（カスタム列名対応）
              </div>
            </div>

            <div style={{ background: '#fefce8', border: '1px solid #fde047', borderRadius: 12, padding: 16 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#92400e', marginBottom: 8 }}>
                CSVの取得方法
              </div>
              <div style={{ fontSize: 12, color: '#78350f', lineHeight: 1.8 }}>
                各ポータルの管理画面<br />
                →「反響一覧」<br />
                →「CSVダウンロード」
              </div>
            </div>

            <button
              onClick={() => window.open('/api/import/sample-csv', '_blank')}
              style={{
                padding: '10px 12px', borderRadius: 8, border: '1px solid #e2e8f0',
                background: '#fff', cursor: 'pointer', fontSize: 13,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, color: '#475569',
              }}
            >
              <Download size={14} /> サンプルCSVをダウンロード
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: プレビュー */}
      {step === 'preview' && preview && (
        <div>
          {/* サマリー */}
          <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
            {[
              { label: '取り込み予定', value: `${preview.totalRows}件`, color: '#6366f1' },
              { label: '認識できた列', value: `${preview.columns.filter((c: any) => c.mapped).length}/${preview.columns.length}`, color: '#10b981' },
              { label: '未認識の列', value: preview.unmappedColumns.length > 0 ? `${preview.unmappedColumns.length}件` : 'なし', color: preview.unmappedColumns.length > 0 ? '#f59e0b' : '#94a3b8' },
            ].map(({ label, value, color }) => (
              <div key={label} style={{ flex: 1, background: '#fff', border: `1px solid ${color}30`, borderRadius: 10, padding: '14px 16px' }}>
                <div style={{ fontSize: 12, color: '#64748b', marginBottom: 4 }}>{label}</div>
                <div style={{ fontSize: 20, fontWeight: 700, color }}>{value}</div>
              </div>
            ))}
          </div>

          {/* 列マッピング */}
          <div style={{ background: '#fff', borderRadius: 12, padding: 16, marginBottom: 16, border: '1px solid #f1f5f9' }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#1e293b', marginBottom: 12 }}>列の認識状況</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {preview.columns.map((col: any) => (
                <div key={col.original} style={{
                  padding: '5px 12px', borderRadius: 20, fontSize: 12, fontWeight: 500,
                  background: col.mapped ? '#f0fdf4' : '#f8fafc',
                  border: `1px solid ${col.mapped ? '#86efac' : '#e2e8f0'}`,
                  color: col.mapped ? '#065f46' : '#94a3b8',
                  display: 'flex', alignItems: 'center', gap: 4,
                }}>
                  {col.mapped ? '✓' : '—'}
                  {col.original}
                  {col.mapped && <span style={{ opacity: 0.7 }}>→ {FIELD_LABELS[col.mapped] || col.mapped}</span>}
                </div>
              ))}
            </div>
          </div>

          {/* プレビューテーブル */}
          <div style={{ background: '#fff', borderRadius: 12, overflow: 'hidden', border: '1px solid #f1f5f9', marginBottom: 20 }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9', fontSize: 14, fontWeight: 600, color: '#1e293b' }}>
              データプレビュー（最初の5件）
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: '#f8fafc' }}>
                    {['氏名', 'メール', '電話', 'エリア', '予算', '間取り', '入居時期', '問い合わせ'].map(h => (
                      <th key={h} style={{ padding: '8px 12px', textAlign: 'left', color: '#64748b', fontWeight: 600, whiteSpace: 'nowrap' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.preview.map((row: any, i: number) => (
                    <tr key={i} style={{ borderTop: '1px solid #f1f5f9' }}>
                      {[
                        row.name || '—', row.email || '—', row.phone || '—',
                        row.area || '—', row.budget || (row.budget_max ? `〜${row.budget_max}` : '—'),
                        row.rooms || '—', row.move_date || '—',
                        (row.inquiry || '—').slice(0, 30) + ((row.inquiry?.length > 30) ? '...' : ''),
                      ].map((val, j) => (
                        <td key={j} style={{ padding: '8px 12px', color: '#475569' }}>{val}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {error && (
            <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 13, color: '#dc2626', display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertCircle size={16} /> {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: 12 }}>
            <button onClick={reset}
              style={{ padding: '11px 24px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', cursor: 'pointer', fontSize: 14 }}>
              ← 戻る
            </button>
            <button onClick={handleImport} disabled={loading}
              style={{
                flex: 1, padding: '11px', borderRadius: 8, border: 'none',
                background: loading ? '#e2e8f0' : '#6366f1',
                color: loading ? '#94a3b8' : '#fff', cursor: loading ? 'not-allowed' : 'pointer',
                fontSize: 15, fontWeight: 600,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              }}>
              {loading
                ? <><RefreshCw size={16} style={{ animation: 'spin 1s linear infinite' }} /> インポート中...</>
                : `${preview.totalRows}件をインポートする`
              }
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: 完了 */}
      {step === 'result' && result && (
        <div style={{ textAlign: 'center', padding: '40px 20px' }}>
          <CheckCircle size={64} color="#10b981" style={{ marginBottom: 16 }} />
          <h2 style={{ fontSize: 22, fontWeight: 700, color: '#1e293b', marginBottom: 8 }}>
            インポート完了！
          </h2>
          <p style={{ fontSize: 16, color: '#64748b', marginBottom: 28 }}>{result.message}</p>

          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginBottom: 28 }}>
            {[
              { label: '取り込み成功', value: result.imported, color: '#10b981', bg: '#f0fdf4' },
              { label: 'スキップ（重複）', value: result.skipped, color: '#f59e0b', bg: '#fefce8' },
              { label: 'エラー', value: result.errors?.length || 0, color: '#ef4444', bg: '#fef2f2' },
            ].map(({ label, value, color, bg }) => (
              <div key={label} style={{ padding: '16px 24px', borderRadius: 12, background: bg, border: `1px solid ${color}30`, minWidth: 120 }}>
                <div style={{ fontSize: 28, fontWeight: 700, color, marginBottom: 4 }}>{value}</div>
                <div style={{ fontSize: 13, color: '#64748b' }}>{label}</div>
              </div>
            ))}
          </div>

          {result.errors?.length > 0 && (
            <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 8, padding: 12, marginBottom: 20, fontSize: 12, color: '#dc2626', textAlign: 'left', maxWidth: 500, margin: '0 auto 20px' }}>
              {result.errors.map((e: string, i: number) => <div key={i}>{e}</div>)}
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button onClick={reset}
              style={{ padding: '11px 24px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#fff', cursor: 'pointer', fontSize: 14 }}>
              続けてインポート
            </button>
            <button onClick={() => onNavigate('customers')}
              style={{ padding: '11px 24px', borderRadius: 8, border: 'none', background: '#6366f1', color: '#fff', cursor: 'pointer', fontSize: 14, fontWeight: 600 }}>
              顧客一覧を見る →
            </button>
          </div>
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
