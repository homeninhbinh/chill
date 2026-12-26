#!/bin/bash
# Chạy trong Cloud Shell của Oracle, khi máy chủ là máy ảo Oracle và không vào được bằng SSH.
#   scripts/oracle.sh mo     mở đường SSH tạm qua Bastion, tối đa 3 giờ
#   scripts/oracle.sh ssh    vào máy chủ, hoặc chạy lệnh ghi phía sau
#   scripts/oracle.sh web    cho mọi người vào cổng 80 và 443
#   scripts/oracle.sh dong   gỡ đường SSH tạm và trả cài đặt như cũ
# Không sửa Security List có sẵn: quy tắc mới nằm trong Network Security Group riêng.
set -euo pipefail

D=~/.duong-vao
mkdir -p "$D" && chmod 700 "$D"
C=${OCI_TENANCY:?Chỉ chạy trong Cloud Shell của Oracle}
if [ "${1:-}" != ssh ]; then
  I=${MAY_CHU:-$(oci compute instance list -c "$C" --lifecycle-state RUNNING --all | jq -r '.data[].id')}
  [ "$(wc -w <<<"$I")" = 1 ] || { echo "Cần đúng một máy đang chạy. Đặt MAY_CHU=<OCID> để chọn."; exit 1; }
  oci compute instance list-vnics --instance-id "$I" | jq '.data[] | select(."is-primary")' > "$D/vnic.json"
  VNIC=$(jq -r .id "$D/vnic.json"); SUBNET=$(jq -r '."subnet-id"' "$D/vnic.json")
  VCN=$(oci network subnet get --subnet-id "$SUBNET" | jq -r '.data."vcn-id"')
fi

nsg_id() { oci network nsg list -c "$C" --vcn-id "$VCN" --display-name "$1" --all | jq -r '.data[]? | select(."lifecycle-state"=="AVAILABLE") | .id' | head -1; }
vnic_nsgs() { oci network vnic get --vnic-id "$VNIC" | jq -c '.data."nsg-ids" // []'; }
gan_nsg() { oci network vnic update --vnic-id "$VNIC" --nsg-ids "$1" --force > /dev/null; }

# Oracle từ chối khi máy chủ còn đang nhận thay đổi trước đó, nên thử lại.
sua_agent() {
  local lan
  for lan in $(seq 12); do
    oci compute instance update --instance-id "$I" --agent-config "file://$D/agent-moi.json" --force > /dev/null 2> "$D/loi" && return
    sleep 15
  done
  cat "$D/loi"; return 1
}

# them_nsg <tên> <nguồn> <cổng>...
them_nsg() {
  local ten=$1 nguon=$2 id quy_tac; shift 2
  id=$(nsg_id "$ten")
  if [ -z "$id" ]; then
    id=$(oci network nsg create -c "$C" --vcn-id "$VCN" --display-name "$ten" --wait-for-state AVAILABLE 2>/dev/null | jq -r .data.id)
    quy_tac=$(jq -nc --arg s "$nguon" '[$ARGS.positional[] | tonumber | {direction:"INGRESS", protocol:"6", isStateless:false, source:$s, sourceType:"CIDR_BLOCK", tcpOptions:{destinationPortRange:{min:., max:.}}}]' --args "$@")
    oci network nsg rules add --nsg-id "$id" --security-rules "$quy_tac" > /dev/null
  fi
  gan_nsg "$(vnic_nsgs | jq -c --arg n "$id" '. + [$n] | unique')"
}

case "${1:-}" in
mo)
  [ -f "$D/key" ] || ssh-keygen -q -t rsa -b 3072 -N '' -C duong-vao-tam -f "$D/key"
  [ -f "$D/agent.json" ] || oci compute instance get --instance-id "$I" | jq '.data."agent-config"' > "$D/agent.json"
  echo "1/4 Bật Bastion trên máy chủ"
  jq '{pluginsConfig: ([."plugins-config"[]? | select(.name!="Bastion") | {name, desiredState: ."desired-state"}] + [{name:"Bastion", desiredState:"ENABLED"}])}' "$D/agent.json" > "$D/agent-moi.json"
  sua_agent
  echo "2/4 Tạo Bastion"
  # Cloud Shell tới Bastion bằng địa chỉ trong mạng Oracle, nên cho cả địa chỉ đó lẫn địa chỉ công khai.
  IP=$({ curl -fsS https://checkip.amazonaws.com; grep -B1 '/32 host LOCAL' /proc/net/fib_trie | grep -oE '10(\.[0-9]+){3}'; } | sort -u | jq -Rnc '[inputs | . + "/32"]')
  B=$(oci bastion bastion list -c "$C" --all | jq -r '.data[]? | select(.name=="chillTam" and ."lifecycle-state"=="ACTIVE") | .id' | head -1)
  if [ -z "$B" ]; then
    oci bastion bastion create --bastion-type Standard -c "$C" --target-subnet-id "$SUBNET" --name chillTam \
      --client-cidr-list "$IP" --max-session-ttl 10800 --wait-for-state SUCCEEDED > /dev/null 2>&1
    B=$(oci bastion bastion list -c "$C" --all | jq -r '.data[] | select(.name=="chillTam" and ."lifecycle-state"=="ACTIVE") | .id')
  else
    oci bastion bastion update --bastion-id "$B" --client-cidr-list "$IP" --force --wait-for-state SUCCEEDED > /dev/null 2>&1
  fi
  echo "3/4 Cho riêng Bastion vào cổng 22"
  them_nsg chill-tam "$(oci bastion bastion get --bastion-id "$B" | jq -r '.data."private-endpoint-ip-address"')/32" 22
  echo "4/4 Đợi máy chủ sẵn sàng, thường 10 phút, tối đa 30 phút"
  for _ in $(seq 120); do
    s=$(oci instance-agent plugin list -c "$C" --instanceagent-id "$I" --name Bastion 2>/dev/null | jq -r '.data[0].status // empty')
    [ "$s" = RUNNING ] && break; sleep 15
  done
  [ "$s" = RUNNING ] || { echo "Bastion trên máy chủ chưa chạy: ${s:-không rõ}"; exit 1; }
  oci bastion session create-managed-ssh --bastion-id "$B" --target-resource-id "$I" --target-os-username ubuntu \
    --ssh-public-key-file "$D/key.pub" --key-type PUB --session-ttl 10800 --wait-for-state SUCCEEDED > /dev/null 2>&1
  S=$(oci bastion session list --bastion-id "$B" --session-lifecycle-state ACTIVE --sort-by timeCreated --sort-order DESC --all | jq -r '.data[0].id')
  cat > "$D/ssh" <<EOF
Host *
  IdentityFile $D/key
  IdentitiesOnly yes
  UserKnownHostsFile $D/known_hosts
  StrictHostKeyChecking accept-new
Host may
  HostName $(jq -r '."private-ip"' "$D/vnic.json")
  User ubuntu
  ProxyCommand ssh -F $D/ssh -W %h:%p $S@host.bastion.$(cut -d. -f4 <<<"$B").oci.oraclecloud.com
EOF
  # Phiên Bastion báo sẵn sàng sớm hơn lúc khoá tạm có hiệu lực, nên thử vào cho tới khi được.
  for lan in $(seq 20); do
    ssh -n -F "$D/ssh" -o ConnectTimeout=15 may true 2> "$D/loi" && break
    [ "$lan" = 20 ] && { cat "$D/loi"; exit 1; }
    sleep 10
  done
  echo "Xong. Vào máy chủ: scripts/oracle.sh ssh" ;;
ssh)
  shift; exec ssh -F "$D/ssh" may "$@" ;;
web)
  them_nsg chill-web 0.0.0.0/0 80 443
  echo "Đã mở cổng 80 và 443." ;;
dong)
  for B in $(oci bastion bastion list -c "$C" --all | jq -r '.data[]? | select(.name=="chillTam" and ."lifecycle-state"=="ACTIVE") | .id'); do
    for S in $(oci bastion session list --bastion-id "$B" --session-lifecycle-state ACTIVE --all | jq -r '.data[]?.id'); do
      oci bastion session delete --session-id "$S" --force --wait-for-state SUCCEEDED > /dev/null 2>&1
    done
    oci bastion bastion delete --bastion-id "$B" --force --wait-for-state SUCCEEDED > /dev/null 2>&1
  done
  N=$(nsg_id chill-tam)
  if [ -n "$N" ]; then
    gan_nsg "$(vnic_nsgs | jq -c --arg n "$N" '. - [$n]')"
    oci network nsg delete --nsg-id "$N" --force
  fi
  if [ -f "$D/agent.json" ]; then
    jq '{pluginsConfig: ([."plugins-config"[]? | {name, desiredState: ."desired-state"}] | if any(.[]; .name=="Bastion") then . else . + [{name:"Bastion", desiredState:"DISABLED"}] end)}' "$D/agent.json" > "$D/agent-moi.json"
    sua_agent
  fi
  rm -rf "$D"
  echo "Đã gỡ đường vào tạm." ;;
*)
  sed -n '2,8p' "$0"; exit 1 ;;
esac
