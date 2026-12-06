# App Android

A pasta `android/` é o app Android do Pitou (pacote `br.com.pitou.app`). Ele abre o site
(`https://pitou.com.br`) em tela cheia e acrescenta o que o navegador não faz: o envio da
localização do entregador com a tela bloqueada ou com outro app (Waze, Maps) na frente.

## Como funciona

- `MainActivity` mostra o site num WebView. Links do Pitou ficam no app; WhatsApp, telefone,
  mapas, Mercado Pago e outros sites abrem fora. Ao tocar no ícone, volta à última área usada
  (painel ou link do entregador).
- A página recebe `window.PitouAndroid` (`PitouBridge`). A tela do entregador
  (`app/entregador/[token]/CourierApp.tsx`, via `app/components/nativeApp.ts`) chama
  `startTracking(token)` em vez de usar o GPS do navegador.
- `LocationService` é um serviço em primeiro plano (tipo `location`, com notificação fixa
  "Entrega em andamento"). Usa as mesmas rotas da página: `GET /api/courier/{token}` a cada 30 s
  para achar a entrega em rota e `POST` com `action: "location"` a cada 8 s. Para sozinho
  quando não há entrega em rota, quando o link é desativado ou no botão "Parar" da notificação.
- Não pede localização "o tempo todo" (`ACCESS_BACKGROUND_LOCATION`): o serviço é ligado com o
  app aberto, o que basta para continuar com a tela bloqueada e evita a revisão mais rígida da Play.
- `/.well-known/assetlinks.json` (rota em `app/.well-known/`) lê `ANDROID_CERT_SHA256` (impressões
  SHA-256 separadas por vírgula, da Play Console › Integridade do app). Com ela configurada no
  Worker, links `pitou.com.br/painel`, `/entregador/…`, `/entrar` e `/convite/…` abrem direto no app.

## Compilar

O GitHub Actions (`.github/workflows/android.yml`) compila a cada PR que mexe em `android/`:

- artefato `pitou-apk-teste`: APK de teste (`br.com.pitou.app.debug`), instala direto no celular;
- artefato `pitou-play-store`: `.aab` assinado para a Play Store, quando existem os segredos
  `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

O `versionCode` é o número da execução do workflow; `versionName` fica em `android/app/build.gradle.kts`.

No computador (Android Studio ou SDK instalado): `cd android && ./gradlew assembleDebug`.
Para apontar para outro ambiente: `PITOU_SITE_URL=https://outro.endereco ./gradlew assembleDebug`.
