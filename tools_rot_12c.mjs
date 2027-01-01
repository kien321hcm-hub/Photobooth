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
const isFill=(x,y)=>{const i=(y*w+x)*ch,r=data[i],g=data[i+1],b=data[i+2];const mx=Math.max(r,g,b),mn=Math.min(r,g,b);
  return r>222&&r<240&&mx-mn<=4;};
const lab=new Int32Array(w*h).fill(-1); const comps=[];
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x; if(lab[p]!==-1)continue;
  if(!isFill(x,y)){lab[p]=-2;continue;}
  const id=comps.length; const st=[p]; lab[p]=id; const pts=[]; let minx=w,miny=h,maxx=0,maxy=0;
  while(st.length){const q=st.pop(); const qx=q%w, qy=(q-qx)/w; pts.push([qx,qy]);
    if(qx<minx)minx=qx; if(qx>maxx)maxx=qx; if(qy<miny)miny=qy; if(qy>maxy)maxy=qy;
    for(const [nx,ny] of [[qx+1,qy],[qx-1,qy],[qx,qy+1],[qx,qy-1]]){ if(nx<0||ny<0||nx>=w||ny>=h)continue; const r2=ny*w+nx;
      if(lab[r2]===-1){ if(isFill(nx,ny)){lab[r2]=id; st.push(r2);} else lab[r2]=-2; } } }
  if(pts.length>4000) comps.push({id,pts,minx,miny,maxx,maxy}); }
comps.sort((a,b)=>a.miny-b.miny||a.minx-b.minx);
for(const c of comps){
  // sample points for speed
  const pts = c.pts.filter((_,i)=>i%3===0);
  let best=null;
  for(let deg=-12; deg<=12.001; deg+=0.25){
    const th=deg*Math.PI/180, cs=Math.cos(th), sn=Math.sin(th);
    // canvas rotation by th: u =  x*cs + y*sn ; v = -x*sn + y*cs  (rotate points by -th)
    let minU=1e18,maxU=-1e18,minV=1e18,maxV=-1e18;
    for(const [x,y] of pts){ const u=x*cs+y*sn, v=-x*sn+y*cs;
      if(u<minU)minU=u; if(u>maxU)maxU=u; if(v<minV)minV=v; if(v>maxV)maxV=v; }
    const area=(maxU-minU)*(maxV-minV);
    if(!best||area<best.area) best={deg,minU,maxU,minV,maxV,area};
  }
  const th=best.deg*Math.PI/180, cs=Math.cos(th), sn=Math.sin(th);
  const cu=(best.minU+best.maxU)/2, cv=(best.minV+best.maxV)/2;
  // back-rotate center: [x;y]=R(th)*[u;v] -> x=u*cs - v*sn ; y=u*sn + v*cs
  const cx=cu*cs-cv*sn, cy=cu*sn+cv*cs;
  const Wd=best.maxU-best.minU+1, Hd=best.maxV-best.minV+1;
  console.log(`bbox=(${c.minx},${c.miny},${c.maxx-c.minx+1}x${c.maxy-c.miny+1}) bestRot=${best.deg.toFixed(2)} rectSize=${Wd.toFixed(1)}x${Hd.toFixed(1)} center=(${cx.toFixed(1)},${cy.toFixed(1)}) slot={x:${(cx-Wd/2).toFixed(1)},y:${(cy-Hd/2).toFixed(1)},w:${Wd.toFixed(0)},h:${Hd.toFixed(0)},rot:${best.deg.toFixed(1)}}`);
}
