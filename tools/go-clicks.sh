#!/usr/bin/env bash
# Офлайн-счётчик коротких ссылок fedrbodr.com/go/*, не зависит от Метрики.
# Хостинг хранит access-лог 10 дней, поэтому скрипт скачивает логи в локальный
# архив (дедупликация строк) и считает переходы по архиву.
# Запуск: tools/go-clicks.sh [шаблон-кода]   пример: tools/go-clicks.sh tlcar
set -euo pipefail
cd "$(dirname "$0")/.."
source ./deploy.config
ARCH="${GO_CLICKS_ARCHIVE:-$HOME/.local/share/fedrbodr-go-clicks}"
mkdir -p "$ARCH/raw"
PATTERN="${1:-}"
SSL_OPT=""
if [ "${FTP_SSL:-0}" = "1" ]; then SSL_OPT="--ssl-reqd --tlsv1.2 --tls-max 1.2"; fi
FILES=$(curl -s $SSL_OPT --user "$FTP_USER:$FTP_PASS" "ftp://$FTP_HOST/logs/" | awk '{print $NF}' | grep -E '^fedrbodr\.com\.access\.log(\.[0-9]+\.gz)?$')
for f in $FILES; do
  curl -s $SSL_OPT --retry 3 --retry-delay 2 --user "$FTP_USER:$FTP_PASS" "ftp://$FTP_HOST/logs/$f" -o "$ARCH/raw/$f" || { echo "не скачался $f" >&2; continue; }
  [ -s "$ARCH/raw/$f" ] || continue
  case "$f" in *.gz) gzip -dc "$ARCH/raw/$f";; *) cat "$ARCH/raw/$f";; esac
done | grep ' /go/' >> "$ARCH/go-hits.log" || true
sort -u "$ARCH/go-hits.log" -o "$ARCH/go-hits.log"
echo "Архив: $ARCH/go-hits.log ($(wc -l < "$ARCH/go-hits.log" | tr -d ' ') строк с /go/)"
echo "Код | переходы | уникальные IP   (без curl, ботов и HEAD)"
grep -E "\"GET /go/[^ ]*${PATTERN}" "$ARCH/go-hits.log" \
  | grep -viE 'curl|bot|spider|crawl|preview|python|wget' \
  | awk '{ip=$1; match($0,/GET \/go\/[^ ?\/]+/); code=substr($0,RSTART+8,RLENGTH-8); n[code]++; if(!seen[code" "ip]++) u[code]++}
         END{for(c in n) printf "%s | %d | %d\n", c, n[c], u[c]}' | sort || true
