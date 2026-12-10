#!/usr/bin/env bash
set -euo pipefail

# Run this script only through: wsl -u root -- unshare --net -- bash ...
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(dirname "$SCRIPT_DIR")/.local/runtime-tools"
JAVA="$ROOT/java/bin/java"
ZAP="$ROOT/zap/ZAP_2.17.1/zap-2.17.1.jar"
HAR="${1:?HAR path required}"
OUTPUT="${2:?output directory required}"
KEY="${3:?API key required}"
PORT=18099
now_ms() { echo $(( $(date +%s%N) / 1000000 )); }
started_ms=$(now_ms)
cancelled() {
  if [[ -e "$OUTPUT/cancel" ]]; then
    echo 'ZAP run cancelled' >&2
    exit 46
  fi
}

if [[ "$(readlink /proc/self/ns/net)" == "$(readlink /proc/1/ns/net)" ]]; then
  echo 'Refusing ZAP: not in a separate network namespace' >&2
  exit 40
fi
if ip -4 route show | grep -q . || ip -6 route show | grep -q .; then
  echo 'Refusing ZAP: network namespace has a route' >&2
  exit 41
fi
if ip -o link show | grep -Ev '^[0-9]+: lo:' | grep -q .; then
  echo 'Refusing ZAP: network namespace has an external interface' >&2
  exit 42
fi
ip link set lo up
mkdir -p "$OUTPUT/home"
cancelled
export HOME="$OUTPUT/home"
export JAVA_HOME="$ROOT/java"
export PATH="$JAVA_HOME/bin:/usr/bin:/bin"
export _JAVA_OPTIONS='-Djava.net.preferIPv4Stack=true'
if [[ ! -f "$ROOT/zap/ZAP_2.17.1/plugin/exim-beta-0.22.0.zap" ]]; then
  echo 'Refusing ZAP: verified Import/Export add-on missing' >&2
  exit 45
fi
"$JAVA" -Xmx512m -jar "$ZAP" -daemon -host 127.0.0.1 -port "$PORT" \
  -config "api.key=$KEY" -config api.disablekey=false \
  -config api.addrs.addr.name=127.0.0.1 \
  -config connection.timeoutInSecs=5 \
  >"$OUTPUT/zap.log" 2>&1 &
zap_pid=$!
cleanup() {
  kill -TERM "$zap_pid" 2>/dev/null || true
  wait "$zap_pid" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

base="http://127.0.0.1:$PORT"
ready=0
for _ in {1..90}; do
  cancelled
  if ! kill -0 "$zap_pid" 2>/dev/null; then
    echo 'ZAP exited before readiness' >&2
    exit 43
  fi
  if curl --noproxy '*' --max-time 1 --silent --fail \
    "$base/JSON/core/view/version/?apikey=$KEY" >"$OUTPUT/version.json"; then
    ready=1
    break
  fi
  sleep 1
done
if [[ "$ready" != 1 ]]; then
  echo 'ZAP readiness timed out' >&2
  exit 44
fi
ready_ms=$(now_ms)

curl --noproxy '*' --max-time 15 --silent --show-error --fail \
  --data-urlencode "apikey=$KEY" \
  --data-urlencode "filePath=$HAR" \
  --data-urlencode 'sendRequests=false' \
  --data-urlencode 'maxMessages=1' \
  "$base/JSON/exim/action/importHar/" >"$OUTPUT/import.json"
imported_ms=$(now_ms)
scan_done=0
for _ in {1..30}; do
  cancelled
  remaining=$(curl --noproxy '*' --max-time 2 --silent --fail \
    "$base/JSON/pscan/view/recordsToScan/?apikey=$KEY" || true)
  if [[ "$remaining" == *'"recordsToScan":"0"'* || "$remaining" == *'"recordsToScan":0'* ]]; then
    scan_done=1
    break
  fi
  sleep 1
done
if [[ "$scan_done" != 1 ]]; then
  echo 'ZAP passive analysis did not finish' >&2
  exit 47
fi
curl --noproxy '*' --max-time 5 --silent --show-error --fail \
  "$base/JSON/core/view/alerts/?apikey=$KEY&start=0&count=100" >"$OUTPUT/alerts.json"
done_ms=$(now_ms)
printf '{"startupMs":%d,"importMs":%d,"processingMs":%d,"totalMs":%d}\n' \
  "$((ready_ms-started_ms))" "$((imported_ms-ready_ms))" \
  "$((done_ms-ready_ms))" "$((done_ms-started_ms))" >"$OUTPUT/metrics.json"
echo 'ZAP passive import completed' >&2
