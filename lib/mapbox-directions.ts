type Parsed = {ok:true;route:{minutes:number;distanceKm:number;points:number[][]}} | {ok:false;code:"no_route"|"invalid_route"};
const record=(v:unknown):v is Record<string,unknown>=>typeof v==="object"&&v!==null&&!Array.isArray(v);
const metric=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
export function parseDirections(data:unknown):Parsed {
 if(!record(data)||data.code!=="Ok"||!Array.isArray(data.routes)||!data.routes.length)return {ok:false,code:"no_route"};
 const r:unknown=data.routes[0];
 if(!record(r)||!metric(r.duration)||!metric(r.distance)||!record(r.geometry)||r.geometry.type!=="LineString")return {ok:false,code:"invalid_route"};
 const p=r.geometry.coordinates;
 if(!Array.isArray(p)||p.length<2||p.length>5000||!p.every(v=>Array.isArray(v)&&v.length>=2&&typeof v[0]==="number"&&Number.isFinite(v[0])&&Math.abs(v[0])<=180&&typeof v[1]==="number"&&Number.isFinite(v[1])&&Math.abs(v[1])<=90))return {ok:false,code:"invalid_route"};
 return {ok:true,route:{minutes:Math.ceil(r.duration/60),distanceKm:Math.round(r.distance/100)/10,points:p.map(v=>[v[0],v[1]])}};
}
