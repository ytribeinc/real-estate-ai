# 成約最大化エンジン

不動産仲介業者向け AI 成約率最大化システム

## セットアップ

### 1. APIキー設定
`backend/.env` を編集：
```
ANTHROPIC_API_KEY=sk-ant-...
```

### 2. 起動
`start.bat` をダブルクリック、または：

```bash
# バックエンド
cd backend && npx ts-node src/index.ts

# フロントエンド（別ターミナル）
cd frontend && npm run dev
```

### 3. アクセス
- アプリ: http://localhost:3000
- API:    http://localhost:3001

### 4. サンプルデータ投入（初回のみ）
```bash
cd backend && npx ts-node src/seed.ts
```

## 機能

| 機能 | 説明 |
|------|------|
| ダッシュボード | KPI一覧、反響推移、スコア分布 |
| 顧客管理 | 全顧客一覧、スコア順ソート、検索・フィルター |
| 顧客詳細 | メッセージ履歴、AI返信生成、内見・追客管理 |
| AI返信生成 | 初回返信・追客・内見誘導の3種類 |
| スコアリング | 成約確率の自動スコア計算（S/A/B/C） |
| 分析 | 問い合わせ元別成約率、エリア別反響数、内見スケジュール |
