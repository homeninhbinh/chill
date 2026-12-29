#!/bin/bash
# Chỉ xem máy chủ trước khi cài: không thay đổi gì, không in khoá hay mật khẩu.
#   ssh máy-chủ bash -s < scripts/xem-may-chu.sh
echo "== máy"; uname -m; free -h | sed -n 2p; df -h / | tail -1
echo "== công cụ"; docker --version; docker compose version; git --version
echo "== cổng đang mở"; sudo -n ss -ltnpH | awk '{print $4, $6}' | sed -E 's/users:\(\(//; s/,fd=[0-9]+\)+//' | sort -u
echo "== docker"; sudo -n docker ps --format '{{.Names}} | {{.Image}} | {{.Ports}}'
echo "== tường lửa"; sudo -n iptables -S INPUT; sudo -n ufw status 2>/dev/null | head -5
echo "== dịch vụ web"; systemctl list-units --type=service --state=running --no-legend | awk '{print $1}' | grep -iE 'nginx|caddy|apache|traefik|cloudflared|docker|netfilter|n8n|hermes|tailscale'
