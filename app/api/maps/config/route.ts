import { runtimeEnv } from "../../../../lib/runtime-env";
import {NextResponse} from "next/server";
export const runtime="nodejs";
export async function GET(){
 return NextResponse.json({mapboxReady:!!runtimeEnv("MAPBOX_ACCESS_TOKEN")},{
   headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex"}
 });
}
