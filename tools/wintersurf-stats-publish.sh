#!/usr/bin/env bash
# Выгружает метрики Тундросёрфа из Яндекс.Метрики и заливает data.json на хостинг:
# его читает страница https://fedrbodr.com/wintersurf/stats/.
# Запуск: tools/wintersurf-stats-publish.sh   (по расписанию — launchd-агент com.fedrbodr.wintersurf-stats)
set -euo pipefail

# launchd запускает с урезанным PATH: python3 и curl из Homebrew иначе не найдутся
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CFG="$DIR/deploy.config"
[ -f "$CFG" ] || { echo "✗ Нет $CFG — FTP-доступ берётся оттуда"; exit 1; }
# shellcheck disable=SC1090
source "$CFG"

OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT
python3 "$DIR/tools/wintersurf-stats.py" "$OUT" 30 >/dev/null
python3 -c "import json,sys; d=json.load(open(sys.argv[1])); assert d['summary'] and len(d['daily']) == 30" "$OUT/data.json"

SSL_OPT=""
if [ "${FTP_SSL:-0}" = "1" ]; then SSL_OPT="--ssl-reqd --tlsv1.2 --tls-max 1.2"; fi
# Как в deploy.sh: заливаем во временный файл и переименовываем только после успешной передачи
curl -sS $SSL_OPT --ftp-create-dirs --retry 3 --retry-all-errors --max-time 120 \
  -T "$OUT/data.json" "ftp://${FTP_HOST}/${FTP_DIR%/}/wintersurf/stats/data.json.uploading" \
  -Q "-RNFR data.json.uploading" -Q "-RNTO data.json" \
  --user "${FTP_USER}:${FTP_PASS}"
echo "✓ $(date '+%Y-%m-%d %H:%M') data.json залит"
