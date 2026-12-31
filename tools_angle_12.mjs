import fs from 'fs';
import zlib from 'zlib';

function decodePNG(file) {
  const buf = fs.readFileSync(file);
  let off = 8; let w=0,h=0,colorType=6; const idat=[];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off+4, off+8);
    if (type==='IHDR') { w=buf.readUInt32BE(off+8); h=buf.readUInt32BE(off+12); colorType=buf[off+17]; }
    else if (type==='IDAT') idat.push(buf.subarray(off+8, off+8+len));
    else if (type==='IEND') break;
    off += 12+len;
  }
  const channels = colorType===6?4:colorType===2?3:colorType===4?2:1;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w*channels;
  const out = Buffer.alloc(h*stride);
  let p=0;
  for (let y=0;y<h;y++){
    const ft=raw[p++]; const row=raw.subarray(p,p+stride); p+=stride;
    const prev=y>0?out.subarray((y-1)*stride,y*stride):null;
    const cur=out.subarray(y*stride,(y+1)*stride);
    for (let i=0;i<stride;i++){
      const a = i>=channels?cur[i-channels]:0;
      const b = prev?prev[i]:0;
      const c = (prev&&i>=channels)?prev[i-channels]:0;
      let v=row[i];
      if(ft===1)v+=a; else if(ft===2)v+=b; else if(ft===3)v+=(a+b)>>1;
      else if(ft===4){const pa=Math.abs(b-c),pb=Math.abs(a-c),pc=Math.abs(a+b-2*c); v+= (pa<=pb&&pa<=pc)?a:(pb<=pc?b:c);}
      cur[i]=v&255;
    }
  }
  return {w,h,channels,data:out};
}

const img = decodePNG('assets/khung_moi/12_xep_lop_polaroid_layer_4cut.png');
const {w,h,channels,data}=img;
const D=2, dw=Math.ceil(w/D), dh=Math.ceil(h/D);
const gray=(x,y)=>{
  const i=(y*w+x)*channels; const r=data[i],g=data[i+1],b=data[i+2];
  const a=channels===4?data[i+3]:255;
  return a>200 && r>222 && r<251 && g>222 && g<251 && b>222 && b<251 && Math.max(r,g,b)-Math.min(r,g,b)<9;
};
const lab=new Int32Array(dw*dh).fill(-1);
const comps=[];
for(let y=0;y<dh;y++)for(let x=0;x<dw;x++){
  const p0=y*dw+x; if(lab[p0]!==-1) continue;
  if(!gray(x*D,y*D)){lab[p0]=-2;continue;}
  const id=comps.length; const stack=[p0]; lab[p0]=id;
  const pts=[];
  while(stack.length){
    const p=stack.pop(); const px=p%dw, py=(p-px)/dw;
    pts.push([px*D,py*D]);
    for(const [nx,ny] of [[px+1,py],[px-1,py],[px,py+1],[px,py-1]]){
      if(nx<0||ny<0||nx>=dw||ny>=dh) continue;
      const q=ny*dw+nx;
      if(lab[q]===-1){ if(gray(nx*D,ny*D)){lab[q]=id;stack.push(q);} else lab[q]=-2; }
    }
  }
  comps.push(pts);
}
for(const pts of comps){
  if(pts.length<3000) continue;
  let sx=0,sy=0; for(const [x,y] of pts){sx+=x;sy+=y;}
  const cx=sx/pts.length, cy=sy/pts.length;
  let sxx=0,syy=0,sxy=0;
  for(const [x,y] of pts){const dx=x-cx,dy=y-cy; sxx+=dx*dx; syy+=dy*dy; sxy+=dx*dy;}
  const angle = 0.5*Math.atan2(2*sxy, sxx-syy)*180/Math.PI;
  let minx=1e9,miny=1e9,maxx=0,maxy=0;
  for(const [x,y] of pts){if(x<minx)minx=x;if(x>maxx)maxx=x;if(y<miny)miny=y;if(y>maxy)maxy=y;}
  console.log('comp n='+pts.length, 'center', Math.round(cx), Math.round(cy), 'angle', angle.toFixed(1), 'bbox', minx,miny,maxx-minx,maxy-miny);
}
