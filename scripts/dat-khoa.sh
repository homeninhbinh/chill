#!/bin/bash
# Hỏi mật khẩu quản trị và khoá Google rồi ghi vào .env. Chữ gõ vào không hiện ra màn hình.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
[ -f .env ] || cp .env.example .env
chmod 600 .env

hoi() { # hoi <tên biến> <câu hỏi>
  local gia_tri
  read -rsp "$2 (Enter để giữ nguyên): " gia_tri; echo
  [ -n "$gia_tri" ] || return 0
  if [ "$1" = ADMIN_PASSWORD ] && [ ${#gia_tri} -lt 10 ]; then echo "Mật khẩu cần ít nhất 10 ký tự, chưa lưu."; return 0; fi
  case $gia_tri in *"'"*) echo "Không dùng dấu nháy đơn, chưa lưu."; return 0;; esac
  grep -v "^$1=" .env > .env.moi || true
  printf "%s='%s'\n" "$1" "$gia_tri" >> .env.moi
  mv .env.moi .env
  echo "Đã lưu $1."
}

hoi ADMIN_PASSWORD "Mật khẩu trang quản trị, ít nhất 10 ký tự"
hoi GOOGLE_MAPS_BROWSER_KEY "Khoá Google cho trình duyệt"
hoi GOOGLE_MAP_ID "Map ID của Google"
hoi GOOGLE_ROUTES_SERVER_KEY "Khoá Google cho máy chủ"

DOCKER=docker; docker info > /dev/null 2>&1 || DOCKER="sudo docker"
$DOCKER compose up -d web
echo "Xong. Vào trang quản trị: $(sed -n 's/^PUBLIC_URL=//p' .env)/quan-tri"
