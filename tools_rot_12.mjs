import fs from 'fs';
import zlib from 'zlib';
function decodePNG(file){
  const buf=fs.readFileSync(file); let off=8,w=0,h=0,colorType=6; const idat=[];
  while(off<buf.length){const len=buf.readUInt32BE(off);const type=buf.toString('ascii',off+4,off+8);
    if(type==='IHDR'){w=buf.readUInt32BE(off+8);h=buf.readUInt32BE(off+12);colorType=buf[off+17];}
    else if(type==='IDAT')idat.push(buf.subarray(off+8,off+8+len));
    else if(type==='IEND')break; off+=12+len;}
  const ch=colorType===6?4:colorType===2?3:colorType===4?2:1; const raw=zlib.inflateSync(Buffer.concat(idat));
  const stride=w*ch, out=Buffer.alloc(h*stride); let p=0;
  for(let y=0;y<h;y++){const ft=raw[p++];const row=raw.subarray(p,p+stride);p+=stride;
    const prev=y>0?out.subarray((y-1)*stride,y*stride):null, cur=out.subarray(y*stride,(y+1)*stride);
    for(let i=0;i<stride;i++){const a=i>=ch?cur[i-ch]:0,b=prev?prev[i]:0,c=(prev&&i>=ch)?prev[i-ch]:0;let v=row[i];
      if(ft===1)v+=a;else if(ft===2)v+=b;else if(ft===3)v+=(a+b)>>1;
      else if(ft===4){const pa=Math.abs(b-c),pb=Math.abs(a-c),pc=Math.abs(a+b-2*c);v+=(pa<=pb&&pa<=pc)?a:(pb<=pc?b:c);} cur[i]=v&255;}}
  return {w,h,ch,data:out};
}
const img=decodePNG(process.argv[2]);
const {w,h,ch,data}=img;
// placeholder fill for frame 12: near-neutral light gray 226..232 with tiny channel diff
const isFill=(x,y)=>{const i=(y*w+x)*ch,r=data[i],g=data[i+1],b=data[i+2];
  const mx=Math.max(r,g,b),mn=Math.min(r,g,b);
  return r>222&&r<240&&mx-mn<=4;};
// connected components on a 1px grid inside region (exclude frame border areas)
const vis=new Uint8Array(w*h); const comps=[];
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=y*w+x; if(vis[p])continue; if(!isFill(x,y)){vis[p]=1;continue;}
  const stack=[p]; vis[p]=1; const pts=[]; let minx=w,miny=h,maxx=0,maxy=0;
  while(stack.length){const q=stack.pop(); const qx=q%w, qy=(q-qx)/w; pts.push([qx,qy]);
    if(qx<minx)minx=qx; if(qx>maxx)maxx=qx; if(qy<miny)miny=qy; if(qy>maxy)maxy=qy;
    const nb=[[qx+1,qy],[qx-1,qy],[qx,qy+1],[qx,qy-1]];
    for(const [nx,ny] of nb){ if(nx<0||ny<0||nx>=w||ny>=h) continue; const r2=ny*w+nx; if(!vis[r2]){vis[r2]=1; if(isFill(nx,ny)) stack.push(r2);} }
  }
  if(pts.length>4000) comps.push({pts,minx,miny,maxx,maxy});
}
comps.sort((a,b)=>a.miny-b.miny||a.minx-b.minx);
for(const c of comps){
  const n=c.pts.length; let sx=0,sy=0; for(const [x,y] of c.pts){sx+=x;sy+=y;} const cx=sx/n, cy=sy/n;
  let sxx=0,sxy=0,syy=0; for(const [x,y] of c.pts){const dx=x-cx,dy=y-cy; sxx+=dx*dx; sxy+=dx*dy; syy+=dy*dy;}
  // principal axis angle (y down). angle of major axis from +x
  const theta=0.5*Math.atan2(2*sxy, sxx-syy);
  const ux=Math.cos(theta), uy=Math.sin(theta);   // major axis dir
  const vx=-uy, vy=ux;                              // minor axis dir
  let minU=1e9,maxU=-1e9,minV=1e9,maxV=-1e9;
  for(const [x,y] of c.pts){const dx=x-cx,dy=y-cy; const u=dx*ux+dy*uy, v=dx*vx+dy*vy;
    if(u<minU)minU=u; if(u>maxU)maxU=u; if(v<minV)minV=v; if(v>maxV)maxV=v;}
  const lenU=maxU-minU, lenV=maxV-minV;
  // center in rotated frame: shift centroid to rect center
  const cu=(minU+maxU)/2, cv=(minV+maxV)/2;
  const rcx=cx+cu*ux+cv*vx, rcy=cy+cu*uy+cv*vy;
  console.log(`comp n=${n} bbox=(${c.minx},${c.miny},${c.maxx-c.minx+1}x${c.maxy-c.miny+1}) majorAngleDeg=${(theta*180/Math.PI).toFixed(2)} lenU=${lenU.toFixed(1)} lenV=${lenV.toFixed(1)} center=(${rcx.toFixed(1)},${rcy.toFixed(1)}) rectX=${(rcx-lenV/2).toFixed(1)} rectY=${(rcy-lenU/2).toFixed(1)}`);
}
