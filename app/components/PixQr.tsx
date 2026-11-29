"use client";

import { useEffect, useState } from "react";
import type { PixMatrix } from "../../lib/pix-qr";

type Rendered = { payload:string; matrix:PixMatrix; path:string };

export default function PixQr({ code, original }: { code:string|null; original:string|null }) {
  const [rendered,setRendered]=useState<Rendered|null>(null);
  const [plain,setPlain]=useState(false);
  useEffect(()=>{
    let alive=true;
    setRendered(null); setPlain(false);
    if(code) void import("../../lib/pix-qr").then(({makePixMatrix,matrixPath})=>{
      const matrix=makePixMatrix(code);
      if(alive && matrix) setRendered({payload:code,matrix,path:matrixPath(matrix)});
    }).catch(()=>{});
    return ()=>{alive=false;};
  },[code]);
  const generated=rendered?.payload===code?rendered:null;
  const showGenerated=generated && (!plain || !original);
  if(!showGenerated && !original) return null;
  return <div className="pt-pix-qr">
    <div className="pt-pix-qr-frame">
      {showGenerated ? <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${generated.matrix.size+8} ${generated.matrix.size+8}`} role="img" aria-label="QR Code Pix" shapeRendering="crispEdges">
        <rect width="100%" height="100%" fill="#fff"/>
        <path d={generated.path} fill="#080A10"/>
      </svg> : <img width={256} height={256} src={"data:image/png;base64,"+original} alt="QR Code Pix original do Mercado Pago"/>}
    </div>
    {generated?.matrix.branded && original && <button type="button" className="pt-btn pt-btn-light pt-btn-sm" onClick={()=>setPlain(v=>!v)}>{plain?"Ver QR Code Pitou":"Usar QR Code original"}</button>}
  </div>;
}
