import { runtimeEnv } from "../../../lib/runtime-env";

// Digital Asset Links: prova ao Android que o app br.com.pitou.app é do pitou.com.br, para que
// links do painel e do entregador abram direto no app. As impressões digitais (SHA-256) vêm da
// Play Console (Configuração › Integridade do app) e ficam na variável ANDROID_CERT_SHA256,
// separadas por vírgula, para não precisar de deploy quando a chave mudar.
export const dynamic = "force-dynamic";

const fingerprint = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;

export function GET() {
  const certs = (runtimeEnv("ANDROID_CERT_SHA256") || "")
    .split(",").map(s => s.trim().toUpperCase()).filter(s => fingerprint.test(s));
  const body = certs.length ? [{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: "br.com.pitou.app", sha256_cert_fingerprints: certs },
  }] : [];
  return Response.json(body, { headers: { "Cache-Control": "public, max-age=3600" } });
}
