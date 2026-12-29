#!/bin/bash
# Hỏi mật khẩu quản trị và khoá Google rồi ghi vào .env. Chữ gõ vào chỉ hiện dấu *.
#   scripts/dat-khoa.sh            hỏi tất cả
#   scripts/dat-khoa.sh mat-khau   chỉ hỏi mật khẩu quản trị
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
[ -f .env ] || cp .env.example .env
chmod 600 .env

doc_an() { # đọc một dòng vào biến gia_tri, mỗi ký tự hiện một dấu *
  local k; gia_tri=
  while IFS= read -rsn1 k && [ -n "$k" ]; do
    case $k in
      $'\x7f'|$'\b') [ -z "$gia_tri" ] || { gia_tri=${gia_tri%?}; printf '\b \b'; } ;;
      *) gia_tri+=$k; printf '*' ;;
    esac
  done
  echo
}

hoi() { # hoi <tên biến> <câu hỏi>
  local gia_tri
  while :; do
    printf '%s (Enter để giữ nguyên): ' "$2"; doc_an
    [ -n "$gia_tri" ] || return 0
    if [ "$1" = ADMIN_PASSWORD ] && [ ${#gia_tri} -lt 10 ]; then echo "Mới có ${#gia_tri} ký tự, cần ít nhất 10. Gõ lại nhé."; continue; fi
    case $gia_tri in *"'"*) echo "Không dùng dấu nháy đơn. Gõ lại nhé."; continue;; esac
    break
  done
  grep -v "^$1=" .env > .env.moi || true
  printf "%s='%s'\n" "$1" "$gia_tri" >> .env.moi
  mv .env.moi .env
  echo "Đã lưu."
}

hoi ADMIN_PASSWORD "Mật khẩu trang quản trị, ít nhất 10 ký tự"
if [ "${1:-}" != mat-khau ]; then
  hoi GOOGLE_MAPS_BROWSER_KEY "Khoá Google cho trình duyệt"
  hoi GOOGLE_MAP_ID "Map ID của Google"
  hoi GOOGLE_ROUTES_SERVER_KEY "Khoá Google cho máy chủ"
fi

DOCKER=docker; docker info > /dev/null 2>&1 || DOCKER="sudo docker"
$DOCKER compose up -d web
echo "Xong. Vào trang quản trị: $(sed -n 's/^PUBLIC_URL=//p' .env)/quan-tri"
