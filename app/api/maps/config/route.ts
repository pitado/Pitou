import { runtimeEnv } from "../../../../lib/runtime-env";
import {NextResponse} from "next/server";
export const runtime="nodejs";
export async function GET(){
 // publicToken: token público do Mapbox (pk.) para desenhar o mapa no navegador. É feito para ficar
 // exposto; restrinja-o ao domínio pitou.com.br no painel do Mapbox.
 const publicToken=runtimeEnv("MAPBOX_PUBLIC_TOKEN")||null;
 return NextResponse.json({mapboxReady:!!runtimeEnv("MAPBOX_ACCESS_TOKEN"),publicToken},{
   headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex"}
 });
}
