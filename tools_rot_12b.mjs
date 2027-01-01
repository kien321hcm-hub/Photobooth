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
// components again (simple, store label + bbox)
const lab=new Int32Array(w*h).fill(-1); const comps=[];
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x; if(lab[p]!==-1)continue;
  if(!isFill(x,y)){lab[p]=-2;continue;}
  const id=comps.length; const st=[p]; lab[p]=id; let n=0,minx=w,miny=h,maxx=0,maxy=0;
  while(st.length){const q=st.pop(); const qx=q%w, qy=(q-qx)/w; n++;
    if(qx<minx)minx=qx; if(qx>maxx)maxx=qx; if(qy<miny)miny=qy; if(qy>maxy)maxy=qy;
    for(const [nx,ny] of [[qx+1,qy],[qx-1,qy],[qx,qy+1],[qx,qy-1]]){ if(nx<0||ny<0||nx>=w||ny>=h)continue; const r2=ny*w+nx;
      if(lab[r2]===-1){ if(isFill(nx,ny)){lab[r2]=id; st.push(r2);} else lab[r2]=-2; } } }
  if(n>4000) comps.push({id,n,minx,miny,maxx,maxy}); }
comps.sort((a,b)=>a.miny-b.miny||a.minx-b.minx);
for(const c of comps){
  console.log(`\n== comp bbox=(${c.minx},${c.miny},${c.maxx-c.minx+1}x${c.maxy-c.miny+1}) n=${c.n}`);
  const rows=[]; const H=c.maxy-c.miny+1;
  for(let y=c.miny;y<=c.maxy;y++){ let a=-1,b=-1; for(let x=c.minx;x<=c.maxx;x++){ if(lab[y*w+x]===c.id){ if(a<0)a=x; b=x; } } rows.push([y,a,b]); }
  // print row spans at 0%,25%,50%,75%,100% of height
  for(const f of [0,0.1,0.25,0.5,0.75,0.9,0.99]){ const i=Math.round(f*(H-1)); const r=rows[i]; console.log(`  y=${r[0]} x=[${r[1]},${r[2]}] span=${r[2]-r[1]+1}`); }
  // fit left edge slope over middle 60% rows
  const mid=rows.slice(Math.round(H*0.2), Math.round(H*0.8)).filter(r=>r[1]>=0);
  const meanY=mid.reduce((s,r)=>s+r[0],0)/mid.length, meanX=mid.reduce((s,r)=>s+r[1],0)/mid.length;
  let num=0,den=0; for(const r of mid){num+=(r[0]-meanY)*(r[1]-meanX); den+=(r[0]-meanY)**2;}
  const slope=num/den; // dx/dy of left edge
  const midR=rows.slice(Math.round(H*0.2), Math.round(H*0.8)).filter(r=>r[2]>=0);
  const meanY2=midR.reduce((s,r)=>s+r[0],0)/midR.length, meanX2=midR.reduce((s,r)=>s+r[2],0)/midR.length;
  let num2=0,den2=0; for(const r of midR){num2+=(r[0]-meanY2)*(r[2]-meanX2); den2+=(r[0]-meanY2)**2;}
  const slopeR=num2/den2;
  console.log(`  left-edge dx/dy=${slope.toFixed(4)} (angle from vertical ${(Math.atan(slope)*180/Math.PI).toFixed(2)}deg), right-edge dx/dy=${slopeR.toFixed(4)} (${(Math.atan(slopeR)*180/Math.PI).toFixed(2)}deg)`);
  // top/bottom edge slopes: for columns in middle, min y and max y
  const cols=[]; for(let x=c.minx;x<=c.maxx;x++){ let a=-1,b=-1; for(let y=c.miny;y<=c.maxy;y++){ if(lab[y*w+x]===c.id){ if(a<0)a=y; b=y; } } cols.push([x,a,b]); }
  const midC=cols.slice(Math.round((c.maxx-c.minx)*0.2), Math.round((c.maxx-c.minx)*0.8)).filter(r=>r[1]>=0);
  const mcX=midC.reduce((s,r)=>s+r[0],0)/midC.length, mcY=midC.reduce((s,r)=>s+r[1],0)/midC.length;
  let n3=0,d3=0; for(const r of midC){n3+=(r[0]-mcX)*(r[1]-mcY); d3+=(r[0]-mcX)**2;}
  console.log(`  top-edge dy/dx=${(n3/d3).toFixed(4)} (angle ${(Math.atan(n3/d3)*180/Math.PI).toFixed(2)}deg)`);
}
