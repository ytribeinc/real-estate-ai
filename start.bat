@echo off
echo =============================================
echo   成約最大化エンジン - 起動スクリプト
echo =============================================
echo.

echo [1/2] バックエンドを起動中...
start "成約AI-Backend" cmd /k "cd /d %~dp0backend && npx ts-node src/index.ts"

timeout /t 3 /nobreak > NUL

echo [2/2] フロントエンドを起動中...
start "成約AI-Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo =============================================
echo   起動完了！
echo   フロントエンド: http://localhost:3000
echo   バックエンド API: http://localhost:3001
echo =============================================
echo.
echo ※ Anthropic APIキーを backend\.env に設定してください
echo   ANTHROPIC_API_KEY=your_key_here
echo.
pause
