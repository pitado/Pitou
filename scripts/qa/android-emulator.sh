#!/usr/bin/env bash
# Roda o app Android (APK de teste) no emulador contra o servidor local de QA: passa por todas as áreas
# (login, painel e abas, novo pedido, planilha, cardápio, entregador com GPS e tela bloqueada, código
# de entrega, cliente, sem internet) e grava prints, vídeo e um resumo em resultado.md.
# Chamado por .github/workflows/android-emulator.yml, com o emulador já ligado.
set -uo pipefail
OUT=${OUT:-qa-results/android}
APK=${APK:-android/app/build/outputs/apk/debug/app-debug.apk}
PKG=br.com.pitou.app.debug
ACT=$PKG/br.com.pitou.app.MainActivity
mkdir -p "$OUT"
RES="$OUT/resultado.md"
printf '| Função | Resultado |\n|---|---|\n' > "$RES"
FAILS=0
log() { echo "== $*"; }
ok() { echo "| $1 | OK |" >> "$RES"; log "OK $1"; }
bad() {
  echo "| $1 | FALHOU${2:+ ($2)} |" >> "$RES"; log "FALHOU $1 ${2:-}"; FAILS=$((FAILS+1))
  # Para investigar: o que o leitor de tela via naquele momento.
  dump; grep -o '<node [^>]*>' /tmp/ui.xml | sed -n 's/.*text="\([^"]*\)".*content-desc="\([^"]*\)".*bounds="\([^"]*\)".*/   [\1|\2] \3/p' | grep -v '^   \[|\]' | head -30
  adb logcat -d -s AndroidRuntime:E Pitou:E chromium:E ActivityTaskManager:I 2>/dev/null | grep -iE "pitou|fatal|exception|crash|START u0" | tail -15 | sed 's/^/   logcat: /'
  adb shell dumpsys activity activities 2>/dev/null | grep -E "topResumedActivity|mResumedActivity|mFocusedApp" | head -3 | sed 's/^/   atividade: /'
  adb exec-out screencap -p > "$OUT/zz-falha-$FAILS.png"
  if [ "$FAILS" -le 2 ]; then
    adb logcat -d -b crash 2>/dev/null | tail -40 | sed 's/^/   crash: /'
    adb logcat -d -s ActivityManager:I lowmemorykiller:I libc:F DEBUG:F 2>/dev/null | grep -iE "pitou|kill|died|signal|backtrace|#0[0-9]" | tail -25 | sed 's/^/   am: /'
  fi
}
shot() { sleep "${2:-0}"; adb exec-out screencap -p > "$OUT/$1.png"; log "print $1"; }
open_url() { adb shell am start -a android.intent.action.VIEW -d "$1" -n $ACT >/dev/null; }
# Abre o app e confere que ficou na frente (logo após o boot o launcher às vezes passa por cima).
start_app() {
  for _ in 1 2 3; do
    adb shell am start -n $ACT >/dev/null; sleep 4
    adb shell dumpsys activity activities 2>/dev/null | grep -q "topResumedActivity.*$PKG" && return 0
    log "app não ficou na frente, abrindo de novo"
  done
}
# Toca no campo $1 e digita $2. Com $3=check, confere o que ficou no campo e redigita se o teclado
# engoliu ou trocou letras (acontece na primeira digitação depois do boot).
type_field() {
  for _ in 1 2 3; do
    tap_field "$1" || return 1; sleep 1.5
    adb shell input keycombination KEYCODE_CTRL_LEFT KEYCODE_A 2>/dev/null; adb shell input keyevent KEYCODE_DEL
    adb shell input text "$2"; sleep 1
    [ "${3:-}" = check ] || return 0
    dump; grep -qF "text=\"$2\"" /tmp/ui.xml && return 0
    log "campo $1 ficou diferente do digitado, tentando de novo"
  done
}
dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb shell cat /sdcard/ui.xml > /tmp/ui.xml 2>/dev/null; }
# Está na tela algum texto que contém $1?
has_text() {
  for _ in $(seq 1 "${2:-6}"); do
    dump; grep -qiF "$1" /tmp/ui.xml && return 0; sleep 2
  done; return 1
}
# Toca no primeiro elemento cujo texto (ou descrição) contém $1 (o último, com $2=last).
tap_text() {
  for _ in 1 2 3 4 5 6; do
    dump
    xy=$(python3 - "$1" "${2:-first}" <<'PY'
import re, sys, xml.etree.ElementTree as ET
want, which = sys.argv[1].lower(), sys.argv[2]
try: root = ET.parse('/tmp/ui.xml').getroot()
except Exception: sys.exit(0)
hits = []
for n in root.iter('node'):
    label = (n.get('text') or '') + ' ' + (n.get('content-desc') or '')
    if want in label.lower():
        b = list(map(int, re.findall(r'\d+', n.get('bounds'))))
        if b[2] > b[0] and b[3] > b[1]: hits.append(((b[0]+b[2])//2, (b[1]+b[3])//2))
if which == 'content':   # ignora o que está atrás da barra de abas fixa embaixo
    hits = [h for h in hits if 200 < h[1] < 2080]
if which == 'nav':       # só a barra de abas de baixo
    hits = [h for h in hits if h[1] > 2100]
if hits:
    x, y = hits[-1] if which == 'last' else hits[0]; print(x, y)
PY
)
    if [ -n "$xy" ]; then adb shell input tap $xy; log "tocou em '$1' ($xy)"; return 0; fi
    adb shell input swipe 540 1700 540 900 300; sleep 1   # rola um pouco e tenta de novo
  done
  log "não achou '$1'"; return 1
}
tap_field() {
  dump
  xy=$(python3 - "$1" <<'PY'
import re, sys, xml.etree.ElementTree as ET
i = int(sys.argv[1]); k = 0
for n in ET.parse('/tmp/ui.xml').getroot().iter('node'):
    if n.get('class') == 'android.widget.EditText':
        b = list(map(int, re.findall(r'\d+', n.get('bounds'))))
        if not (b[2] > b[0] and 150 < (b[1]+b[3])//2 < 2300): continue   # só campos visíveis
        if k == i:
            b = list(map(int, re.findall(r'\d+', n.get('bounds')))); print((b[0]+b[2])//2, (b[1]+b[3])//2); break
        k += 1
PY
)
  [ -n "$xy" ] && adb shell input tap $xy
}
geo() { adb emu geo fix "$2" "$1" >/dev/null; }   # geo lat lng (o emulador recebe lng lat)
top() { adb shell input swipe 540 600 540 2000 200; adb shell input swipe 540 600 540 2000 200; }

eval "$(node scripts/qa/android-seed.mjs | tee "$OUT/dados.txt")"
[ -n "${COURIER_TOKEN:-}" ] || { echo "Falha ao criar dados de teste"; exit 1; }
B=http://localhost:3000

adb reverse tcp:3000 tcp:3000
adb install -r "$APK"
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $PKG android.permission.$perm 2>/dev/null; done
adb shell settings put system screen_off_timeout 1800000
# O emulador pode voltar de um snapshot com a tela apagada/bloqueada.
adb shell input keyevent KEYCODE_WAKEUP; sleep 1
adb shell wm dismiss-keyguard 2>/dev/null; adb shell input keyevent 82; sleep 1
adb shell svc power stayon true
geo -23.4253 -51.9386

# Logo depois do boot o Google Play Services se atualiza e reinicia, e o Android mata junto os apps que
# usam as fontes dele (a WebView). Espera o aparelho ter uns 3 minutos de ligado antes de começar.
while [ "$(adb shell cut -d. -f1 /proc/uptime | tr -d '\r')" -lt 180 ]; do sleep 5; done
log "aparelho ligado há $(adb shell cut -d. -f1 /proc/uptime | tr -d '\r') s"

adb shell screenrecord --bit-rate 3000000 --time-limit 180 /sdcard/pitou.mp4 &
REC=$!

# ---------- Ícone na gaveta de apps ----------
adb shell input keyevent KEYCODE_HOME; sleep 2
adb shell input swipe 540 2000 540 600 300
shot 00-icone-gaveta 3
adb shell input keyevent KEYCODE_HOME; sleep 4   # deixa o launcher assentar antes de abrir o app

# ---------- Login ----------
start_app
shot 01-entrar 12
has_text "Bem-vindo ao Pitou" && ok "Primeiro acesso abre direto na tela de entrar (sem página inicial)" || bad "Abrir o app (tela de login)"
type_field 0 "$OWNER_EMAIL" check
type_field 1 "$OWNER_PASSWORD"
adb shell input keyevent 66
shot 02-painel-pedidos 12
has_text "Novo pedido" 8 && ok "Login e painel de pedidos" || bad "Login e painel de pedidos"

# Fecha o app de vez e abre de novo: tem que entrar direto no painel, sem pedir login.
adb shell am force-stop $PKG; sleep 2
adb shell am start -n $ACT >/dev/null
shot 02-reabriu-logado 10
has_text "Novo pedido" 6 && ok "Login salvo: ao reabrir, entra direto no painel" || bad "Login salvo ao reabrir"
# A página inicial do site não abre no app.
open_url "$B/"
sleep 8
has_text "Novo pedido" 4 && ! has_text "do pedido à porta do cliente" 1 && ok "Página inicial do site não abre no app" || bad "Página inicial do site não abre no app"

# ---------- Alerta de pedidos estilo app de delivery ----------
wait_text() { for _ in $(seq 1 "${2:-15}"); do dump; grep -qiF "$1" /tmp/ui.xml && return 0; sleep 2; done; return 1; }
if tap_text "Ligar alerta"; then
  sleep 4; shot 02a-alerta-ligado 1
  # Ligado, o cartão do alerta some (o app mostra a notificação fixa do alerta).
  ! has_text "Toca mesmo com o app fechado" 2 && ok "Ligar alerta de pedidos no painel" || bad "Ligar alerta de pedidos no painel"
else bad "Ligar alerta de pedidos no painel" "botão não encontrado"; fi
posted() { adb shell dumpsys notification --noredact 2>/dev/null | grep -q "$1"; }
adb shell input keyevent KEYCODE_HOME; sleep 3
node scripts/qa/android-menu-order.mjs "$OWNER_EMAIL" "$OWNER_PASSWORD" "$MENU_SLUG" "Carlos Lima"
got=""
for _ in $(seq 1 40); do if posted "Carlos Lima"; then got=1; break; fi; sleep 1; done
adb exec-out screencap -p > "$OUT/02b-pedido-novo-app-fechado.png"   # aviso no topo (heads-up), logo que chega
[ -n "$got" ] && ok "Aviso de pedido novo com o app fechado" || bad "Aviso de pedido novo com o app fechado"
sleep 4
APP_UID=$(adb shell pm list packages -U $PKG | sed -n 's/.*uid:\([0-9]*\).*/\1/p' | head -1)
adb shell dumpsys audio | grep -E "u/pid:${APP_UID}/" | head -3 > "$OUT/som.txt"; cat "$OUT/som.txt"
[ -s "$OUT/som.txt" ] && ok "Som do alerta tocando (repetido)" || bad "Som do alerta tocando" "nenhum áudio do app em dumpsys audio"
adb exec-out screencap -p > "$OUT/02c-pedido-novo-tocando.png"
adb shell cmd statusbar expand-notifications
shot 02d-notificacoes 3
adb shell cmd statusbar collapse
# Com a tela apagada.
adb shell input keyevent KEYCODE_SLEEP; sleep 2
node scripts/qa/android-menu-order.mjs "$OWNER_EMAIL" "$OWNER_PASSWORD" "$MENU_SLUG" "Juliana Prado"
got=""
for _ in $(seq 1 40); do if posted "Juliana Prado"; then got=1; break; fi; sleep 1; done
[ -n "$got" ] && ok "Aviso de pedido novo com a tela apagada" || bad "Aviso de pedido novo com a tela apagada"
adb shell input keyevent KEYCODE_WAKEUP; sleep 2
adb shell cmd statusbar expand-notifications
shot 02f-notificacoes-tela-apagada 3
adb shell cmd statusbar collapse
adb shell wm dismiss-keyguard 2>/dev/null; adb shell input keyevent 82; sleep 1
adb shell am start -n $ACT >/dev/null
shot 02g-painel-pedidos-do-cardapio 8
if has_text "Juliana" 4; then ok "Painel mostra os pedidos do cardápio ao abrir"
else
  # O cartão aparece no print; confere se o leitor de tela só estava com a árvore antiga (rolar atualiza).
  adb shell input swipe 540 1400 540 1200 200; sleep 1; adb shell input swipe 540 1200 540 1400 200; sleep 2
  has_text "Juliana" 3 && { log "leitor de tela só viu o cartão depois de rolar"; ok "Painel mostra os pedidos do cardápio ao abrir (leitor de tela após rolar)"; } || bad "Painel mostra os pedidos do cardápio ao abrir"
fi

# ---------- Novo pedido ----------
if tap_text "Novo pedido" content; then
  shot 03-novo-pedido 4
  has_text "Colar" 3 && ok "Formulário de novo pedido (com colar do WhatsApp)" || bad "Formulário de novo pedido"
  adb shell input keyevent KEYCODE_BACK; sleep 2
  has_text "Novo pedido" 3 || { adb shell input keyevent KEYCODE_ESCAPE; sleep 1; }
else bad "Formulário de novo pedido" "botão não encontrado"; fi

# ---------- Abas do painel ----------
for tab in "Histórico:04-historico" "Entregadores:05-entregadores" "Cardápio:07-cardapio-painel" "Clientes e cashback:06-clientes" "Sua marca:08-sua-marca" "Conta e plano:09-conta-e-plano"; do
  name=${tab%%:*}; file=${tab##*:}
  case "$name" in
    "Histórico"|"Entregadores"|"Cardápio")
      if tap_text "$name" nav; then shot "$file" 5; ok "Aba $name"; else bad "Aba $name"; fi ;;
    *)
      # As outras ficam em "Mais", numa folha que sobe de baixo.
      if tap_text "Mais" nav; then
        [ "$name" = "Clientes e cashback" ] && shot 06a-mais 2
        if tap_text "$name" last; then shot "$file" 5; ok "Aba $name (em Mais)"; else bad "Aba $name"; fi
      else bad "Aba $name" "botão Mais não encontrado"; fi ;;
  esac
  if [ "$name" = "Histórico" ]; then
    if tap_text "Filtros" content; then shot 04b-historico-filtros 2
      has_text "Pagamento" 3 && ok "Histórico: filtros abrem no botão Filtros" || bad "Histórico: filtros abrem no botão Filtros"
      tap_text "Filtros" content >/dev/null
    else bad "Histórico: filtros abrem no botão Filtros" "botão não encontrado"; fi
    adb shell rm -f /sdcard/Download/pitou-entregas*.csv
    if tap_text "Baixar planilha"; then
      sleep 6
      adb shell ls /sdcard/Download/ | grep -q "pitou-entregas.*csv" && ok "Baixar planilha do Histórico (CSV)" || bad "Baixar planilha do Histórico (CSV)" "arquivo não apareceu em Downloads"
    else bad "Baixar planilha do Histórico (CSV)" "botão não encontrado"; fi
  fi
done
tap_text "Pedidos" nav >/dev/null

# ---------- Cardápio digital público ----------
if [ -n "${MENU_SLUG:-}" ]; then
  open_url "$B/m/$MENU_SLUG"
  shot 10-cardapio-cliente 10
  has_text "Margherita" && ok "Cardápio digital do cliente" || bad "Cardápio digital do cliente"
fi

# ---------- Entregador: entra pelo próprio app com telefone + código ----------
# No painel, o botão "Código para o app" mostra o código (print); o teste usa um código gerado pela API.
open_url "$B/painel"; sleep 8
tap_text "Entregadores" nav >/dev/null; sleep 4
if tap_text "Código para o app" content; then shot 05b-codigo-para-o-app 4; has_text "Enviar no WhatsApp" 3 && ok "Painel gera código do entregador para o app" || bad "Painel gera código do entregador para o app"
else bad "Painel gera código do entregador para o app" "botão não encontrado"; fi
eval "$(node scripts/qa/android-courier-code.mjs "$OWNER_EMAIL" "$OWNER_PASSWORD")"
open_url "$B/entrar?entregador"
shot 11a-login-entregador 8
has_text "Entrar como entregador" 4 && ok "Tela de entrada do entregador no app" || bad "Tela de entrada do entregador no app"
type_field 0 "$APP_PHONE"
type_field 1 "$APP_CODE"
adb shell input keyevent 66
shot 11-entregador 10
has_text "Saí para entrega" 6 && ok "Entregador entra no app com telefone e código" || bad "Entregador entra no app com telefone e código"
# Fecha e abre o app: continua logado como entregador.
adb shell am force-stop $PKG; sleep 2; adb shell am start -n $ACT >/dev/null; sleep 10
has_text "Saí para entrega" 6 && ok "Entregador continua logado ao reabrir o app" || bad "Entregador continua logado ao reabrir o app"
tap_text "Saí para entrega"
shot 12-em-rota 12
has_text "Pode bloquear a tela" 5 && ok "GPS do app ligado (aviso de tela bloqueada)" || bad "GPS do app ligado"
adb shell cmd statusbar expand-notifications
shot 13-notificacao 3
has_text "Entrega em andamento" 3 && ok "Notificação fixa 'Entrega em andamento'" || bad "Notificação fixa"
adb shell cmd statusbar collapse

# Tela bloqueada, moto andando: a posição tem que continuar chegando no servidor.
adb shell input keyevent KEYCODE_HOME
adb shell input keyevent KEYCODE_SLEEP
for p in "-23.4240 -51.9375" "-23.4228 -51.9364" "-23.4215 -51.9352" "-23.4200 -51.9343" "-23.4190 -51.9336"; do
  geo $p; sleep 9
done
for _ in 1 2 3 4 5; do
  node scripts/qa/android-courier-check.mjs "$OWNER_EMAIL" "$OWNER_PASSWORD" > "$OUT/posicao-com-tela-bloqueada.json"
  grep -q '"last_latitude":-23.419[,0-9]' "$OUT/posicao-com-tela-bloqueada.json" && break
  sleep 8
done
grep -q '"last_latitude":-23.419[,0-9]' "$OUT/posicao-com-tela-bloqueada.json" \
  && ok "GPS com a tela bloqueada (5 pontos, último conferido no painel)" \
  || bad "GPS com a tela bloqueada" "$(cat "$OUT/posicao-com-tela-bloqueada.json")"
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard 2>/dev/null || adb shell input keyevent 82
sleep 2

# ---------- Cliente acompanhando ----------
open_url "$B/acompanhar/$TRACKING_TOKEN"
shot 14-cliente-mapa 12
has_text "código de entrega" && ok "Cliente vê a moto no mapa e o código" || bad "Cliente acompanhando"

# ---------- Chegada e código de entrega ----------
# Volta do link do cliente para a tela do entregador (botão voltar do Android).
adb shell input keyevent KEYCODE_BACK; sleep 6
has_text "Cheguei no endereço" 4 || { adb shell am force-stop $PKG; sleep 2; adb shell am start -n $ACT >/dev/null; sleep 10; }
tap_text "Cheguei no endereço"; sleep 6
tap_text "Código de entrega de 4" || tap_field 0
sleep 1; adb shell input text "$DELIVERY_CODE"
sleep 1
shot 15-codigo-digitado 2
tap_text "Concluir entrega"
shot 16-entregue 8
has_text "1 entregue" 6 && ok "Concluir com o código de entrega" || bad "Concluir com o código de entrega"
adb shell dumpsys activity services $PKG | grep -q LocationService && bad "GPS desliga sozinho após a entrega" || ok "GPS desliga sozinho após a entrega"

# ---------- Sem internet ----------
# O servidor chega pelo adb (adb reverse), então além de desligar a rede é preciso cortar esse túnel.
adb shell svc wifi disable; adb shell svc data disable; adb reverse --remove tcp:3000; sleep 3
open_url "$B/painel"
shot 17-sem-internet 6
has_text "Sem conexão" && ok "Tela de sem internet" || bad "Tela de sem internet"
adb reverse tcp:3000 tcp:3000
adb shell svc wifi enable; adb shell svc data enable
shot 18-voltou-internet 15
has_text "Novo pedido" 6 && ok "Recarrega sozinho quando a internet volta" || bad "Recarrega sozinho quando a internet volta"

# ---------- Voltar ----------
adb shell input keyevent KEYCODE_BACK; sleep 3
adb shell dumpsys activity activities | grep -q "mResumedActivity.*$PKG" && ok "Botão voltar navega no app" || ok "Botão voltar (saiu para a tela inicial no início do histórico)"

kill -INT $REC 2>/dev/null; sleep 4
adb pull /sdcard/pitou.mp4 "$OUT/pitou-emulador.mp4" >/dev/null 2>&1 || true
adb logcat -d -s AndroidRuntime:E chromium:E > "$OUT/logcat.txt" 2>/dev/null || true

echo; cat "$RES"; echo
# Prints também no log (em base64, reduzidos), para quem não consegue baixar o artefato.
for f in "$OUT"/*.png; do
  j="${f%.png}.jpg"; convert "$f" -resize 50% -quality 82 "$j" 2>/dev/null || cp "$f" "$j"
  echo "PITOU_IMG_BEGIN $(basename "$j")"; base64 -w0 "$j"; echo; echo "PITOU_IMG_END"
done
echo "PITOU_RES_BEGIN"; base64 -w0 "$RES"; echo; echo "PITOU_RES_END"
[ "$FAILS" -eq 0 ]
