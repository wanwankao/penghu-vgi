@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel%==0 (
  if not exist "node_modules" (
    echo 正在安裝伺服器套件 ^(npm install^)...
    call npm install
  )
  echo 正在啟動澎湖活地名 VGI 系統 -^> http://localhost:3000
  start "" "http://localhost:3000"
  call npm start
  pause
  exit /b
)
where python >nul 2>nul
if %errorlevel%==0 (
  echo 未偵測到 Node.js，改以 Python 啟動沙盒預覽伺服器 -^> http://localhost:8080
  start "" "http://localhost:8080"
  python -m http.server 8080 --directory public
  pause
  exit /b
)
echo 直接在瀏覽器開啟沙盒版 public\index.html ...
start "" "public\index.html"
