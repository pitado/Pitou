#!/usr/bin/env bash
# Roda o app Android (APK de teste) no emulador contra o servidor local de QA e grava prints e vídeo.
# Chamado por .github/workflows/android-emulator.yml, com o emulador já ligado.
set -uo pipefail
OUT=${OUT:-qa-results/android}
APK=${APK:-android/app/build/outputs/apk/debug/app-debug.apk}
PKG=br.com.pitou.app.debug
ACT=$PKG/br.com.pitou.app.MainActivity
mkdir -p "$OUT"
log() { echo "== $*"; }
shot() { sleep "${2:-0}"; adb exec-out screencap -p > "$OUT/$1.png"; log "print $1"; }

# Toca no primeiro elemento da tela cujo texto (ou descrição) contém $1.
tap_text() {
  for _ in 1 2 3 4 5 6; do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    adb shell cat /sdcard/ui.xml > /tmp/ui.xml 2>/dev/null
    xy=$(python3 - "$1" <<'PY'
import re, sys, xml.etree.ElementTree as ET
want = sys.argv[1].lower()
try: root = ET.parse('/tmp/ui.xml').getroot()
except Exception: sys.exit(0)
for n in root.iter('node'):
    label = (n.get('text') or '') + ' ' + (n.get('content-desc') or '')
    if want in label.lower():
        b = list(map(int, re.findall(r'\d+', n.get('bounds'))))
        print((b[0]+b[2])//2, (b[1]+b[3])//2); break
PY
)
    if [ -n "$xy" ]; then adb shell input tap $xy; log "tocou em '$1' ($xy)"; return 0; fi
    sleep 2
  done
  log "não achou '$1' na tela"; return 1
}
# Toca no n-ésimo campo de texto (EditText) da tela.
tap_field() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml > /tmp/ui.xml
  xy=$(python3 - "$1" <<'PY'
import re, sys, xml.etree.ElementTree as ET
i = int(sys.argv[1]); k = 0
for n in ET.parse('/tmp/ui.xml').getroot().iter('node'):
    if n.get('class') == 'android.widget.EditText':
        if k == i:
            b = list(map(int, re.findall(r'\d+', n.get('bounds')))); print((b[0]+b[2])//2, (b[1]+b[3])//2); break
        k += 1
PY
)
  [ -n "$xy" ] && adb shell input tap $xy
}
geo() { adb emu geo fix "$2" "$1" >/dev/null; }   # geo lat lng (o emulador recebe lng lat)

eval "$(node scripts/qa/android-seed.mjs | tee "$OUT/dados.txt")"
[ -n "${COURIER_TOKEN:-}" ] || { echo "Falha ao criar dados de teste"; exit 1; }

adb reverse tcp:3000 tcp:3000
adb install -r "$APK"
adb shell pm grant $PKG android.permission.ACCESS_FINE_LOCATION
adb shell pm grant $PKG android.permission.ACCESS_COARSE_LOCATION
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null || true
adb shell settings put system screen_off_timeout 600000
geo -23.4253 -51.9386

adb shell screenrecord --bit-rate 4000000 --time-limit 170 /sdcard/pitou.mp4 &
REC=$!

# 1. Abrir o app: vai para o login do painel.
adb shell am start -n $ACT
shot 1-entrar 12

# 2. Entrar no painel.
tap_text "entrar" >/dev/null || true   # aba "Entrar" (modo login)
sleep 2
tap_field 0 && adb shell input text "$OWNER_EMAIL"
tap_field 1 && adb shell input text "$OWNER_PASSWORD"
adb shell input keyevent 66   # Enter envia o formulário
shot 2-painel 12

# 3. Link do entregador (chega pelo WhatsApp e abre no app).
adb shell am start -a android.intent.action.VIEW -d "http://localhost:3000/entregador/$COURIER_TOKEN" -n $ACT
shot 3-entregador 10

# 4. Saí para entrega: o app liga o GPS próprio.
tap_text "Saí para entrega"
shot 4-em-rota 12

# 5. Aviso fixo na barra de notificações.
adb shell cmd statusbar expand-notifications
shot 5-notificacao 3
adb shell cmd statusbar collapse

# 6. Tela bloqueada, moto andando: a posição tem que continuar chegando no servidor.
adb shell input keyevent KEYCODE_HOME
adb shell input keyevent KEYCODE_SLEEP
for p in "-23.4240 -51.9375" "-23.4228 -51.9364" "-23.4215 -51.9352" "-23.4200 -51.9343" "-23.4190 -51.9336"; do
  geo $p; sleep 9
done
# O app envia a cada 8 s: espera até ~40 s a última posição chegar, ainda com a tela desligada.
for _ in 1 2 3 4 5; do
  node scripts/qa/android-courier-check.mjs "$OWNER_EMAIL" "$OWNER_PASSWORD" > "$OUT/posicao-com-tela-bloqueada.json"
  grep -q '"last_latitude":-23.419[,0-9]' "$OUT/posicao-com-tela-bloqueada.json" && break
  sleep 8
done
cat "$OUT/posicao-com-tela-bloqueada.json"
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard 2>/dev/null || adb shell input keyevent 82

# 7. Painel e cliente vendo a moto no mapa.
adb shell am start -a android.intent.action.VIEW -d "http://localhost:3000/painel" -n $ACT
shot 6-painel-mapa 12
adb shell am start -a android.intent.action.VIEW -d "http://localhost:3000/acompanhar/$TRACKING_TOKEN" -n $ACT
shot 7-cliente 12

kill -INT $REC 2>/dev/null; sleep 4
adb pull /sdcard/pitou.mp4 "$OUT/pitou-emulador.mp4" >/dev/null 2>&1 || true
adb logcat -d -s PitouGps:* chromium:* AndroidRuntime:E > "$OUT/logcat.txt" 2>/dev/null || true

# Confere: a última posição tem que ser a do fim do trajeto (enviada com a tela desligada).
python3 - "$OUT/posicao-com-tela-bloqueada.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
lat, lng = d.get('last_latitude'), d.get('last_longitude')
ok = lat is not None and abs(float(lat) - -23.4190) < 0.0006 and abs(float(lng) - -51.9336) < 0.0006
print('GPS com tela bloqueada:', 'OK' if ok else 'FALHOU', d)
sys.exit(0 if ok else 1)
PY
status=$?
# Prints também no log (em base64, reduzidos), para quem não consegue baixar o artefato.
for f in "$OUT"/*.png; do
  j="${f%.png}.jpg"; convert "$f" -resize 50% -quality 82 "$j" 2>/dev/null || cp "$f" "$j"
  echo "PITOU_IMG_BEGIN $(basename "$j")"; base64 -w0 "$j"; echo; echo "PITOU_IMG_END"
done
exit $status
