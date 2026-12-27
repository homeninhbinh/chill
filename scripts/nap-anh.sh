#!/bin/bash
# Nạp ảnh các chỗ ở vào web đang chạy trên máy chủ này. Nạp lại được nhiều lần, web không phải dừng.
#   bash ~/web-phong-ninh-binh/scripts/nap-anh.sh <thư mục có các tệp .tar> [--them]
# Có --them thì giữ ảnh cũ và thêm ảnh mới vào sau.
# Mỗi tệp tar có anh.json ở gốc, xem scripts/nap-anh.js.
set -euo pipefail
TAR=$(realpath "$1")
THEM=${2:-}
[[ -z $THEM || $THEM == --them ]]
ls "$TAR"/*.tar > /dev/null
cd "$(dirname "$0")/.."
TAM=/tmp/nap-anh-$$
sudo docker compose cp "$TAR" "web:$TAM"
sudo docker compose exec -T web sh -c "
  set -e
  mkdir $TAM-mo
  for tep in $TAM/*.tar; do
    noi=$TAM-mo/\$(basename \$tep .tar)
    mkdir \$noi
    tar -xf \$tep -C \$noi
  done
  node scripts/nap-anh.js $THEM $TAM-mo/*
  rm -rf $TAM-mo
" < /dev/null
sudo docker compose exec -T -u root web rm -rf "$TAM" < /dev/null
