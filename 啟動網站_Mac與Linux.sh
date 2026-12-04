#!/usr/bin/env bash
cd "$(dirname "$0")"
if command -v node >/dev/null 2>&1; then
  if [ ! -d "node_modules" ]; then
    echo "正在安裝伺服器套件 (npm install)..."
    npm install
  fi
  echo "正在啟動澎湖活地名 VGI 系統 -> http://localhost:3000"
  (sleep 1 && (open "http://localhost:3000" 2>/dev/null || xdg-open "http://localhost:3000" 2>/dev/null)) &
  npm start
elif command -v python3 >/dev/null 2>&1; then
  echo "未偵測到 Node.js，改以 Python 啟動沙盒預覽伺服器 -> http://localhost:8080"
  (sleep 1 && (open "http://localhost:8080" 2>/dev/null || xdg-open "http://localhost:8080" 2>/dev/null)) &
  python3 -m http.server 8080 --directory public
else
  echo "直接開啟 public/index.html..."
  open "public/index.html" 2>/dev/null || xdg-open "public/index.html"
fi
