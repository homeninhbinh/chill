#!/bin/bash
# Cài hoặc cập nhật web trên máy chủ Ubuntu còn trống cổng 80 và 443.
# Chạy lại được nhiều lần. Có dữ liệu cũ thì sao lưu trước. Không đụng dịch vụ khác.
#   ssh máy-chủ bash -s < scripts/cai-vps.sh          bản trên nhánh main
#   ssh máy-chủ bash -s <nhánh> < scripts/cai-vps.sh  bản trên nhánh khác
set -euo pipefail
NHANH=${1:-main}
D=~/web-phong-ninh-binh

if ! command -v docker > /dev/null; then
  if sudo ss -ltnH | awk '{print $4}' | grep -qE ':(80|443)$'; then echo "Cổng 80 hoặc 443 đang có dịch vụ khác dùng. Dừng lại."; exit 1; fi
  echo "Cài Docker"
  sudo sh -c 'umask 077; iptables-save > /root/iptables-truoc-docker.txt'
  # NEEDRESTART_MODE=l: chỉ liệt kê, không khởi động lại dịch vụ đang chạy.
  sudo env DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=l sh -c 'apt-get update -q > /dev/null && apt-get install -yq --no-install-recommends --no-upgrade docker.io docker-compose-v2 docker-buildx > /tmp/cai-docker.log 2>&1' \
    || { tail -5 /tmp/cai-docker.log; exit 1; }
fi

[ -d "$D" ] || git clone -q https://github.com/homeninhbinh/chill "$D"
cd "$D"
git fetch -q origin "$NHANH"
git checkout -q --detach FETCH_HEAD
[ -f .env ] || (umask 077; cp .env.example .env)

if [ -n "$(sudo docker compose ps -q web)" ]; then
  echo "Sao lưu dữ liệu"
  sudo docker compose exec -T web node scripts/backup.js < /dev/null
fi
sudo docker compose --profile https up -d --build --quiet-pull 2>&1 | tail -4
sleep 4
sudo docker compose --profile https ps --format '{{.Service}} | {{.Status}}'
curl -fsS http://127.0.0.1:3000/khoe && echo
echo "Đang chạy bản $(git log -1 --format='%h %s')"
