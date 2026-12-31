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

function grayWindows(img){
  const {w,h,channels,data}=img;
  const D=2, dw=Math.ceil(w/D), dh=Math.ceil(h/D);
  // placeholder fill: light neutral gray (225..250), near-equal channels, opaque
  const gray=(x,y)=>{
    const i=(y*w+x)*channels; const r=data[i],g=data[i+1],b=data[i+2];
    const a=channels===4?data[i+3]:255;
    return a>200 && r>222 && r<251 && g>222 && g<251 && b>222 && b<251
      && Math.max(r,g,b)-Math.min(r,g,b)<9;
  };
  const lab=new Int32Array(dw*dh).fill(-1);
  const comps=[];
  for(let y=0;y<dh;y++)for(let x=0;x<dw;x++){
    const p0=y*dw+x;
    if(lab[p0]!==-1) continue;
    if(!gray(x*D,y*D)){ lab[p0]=-2; continue; }
    const id=comps.length; const stack=[p0]; lab[p0]=id;
    let minx=dw,miny=dh,maxx=0,maxy=0,cnt=0;
    while(stack.length){
      const p=stack.pop(); const px=p%dw, py=(p-px)/dw; cnt++;
      if(px<minx)minx=px; if(px>maxx)maxx=px; if(py<miny)miny=py; if(py>maxy)maxy=py;
      for(const [nx,ny] of [[px+1,py],[px-1,py],[px,py+1],[px,py-1]]){
        if(nx<0||ny<0||nx>=dw||ny>=dh) continue;
        const q=ny*dw+nx;
        if(lab[q]===-1){ if(gray(nx*D,ny*D)){lab[q]=id;stack.push(q);} else lab[q]=-2; }
      }
    }
    comps.push({x:minx*D,y:miny*D,w:(maxx-minx+1)*D,h:(maxy-miny+1)*D,cnt});
  }
  return comps.filter(c=>c.w>150&&c.h>110&&c.cnt>8000)
    .sort((a,b)=>a.y-b.y||a.x-b.x);
}

const files = process.argv[2]==='all'
  ? fs.readdirSync('assets/khung_moi').filter(f=>f.endsWith('.png')).map(f=>'assets/khung_moi/'+f)
  : process.argv.slice(2);
for(const f of files){
  const img=decodePNG(f);
  const ws=grayWindows(img);
  console.log('==',f,img.w+'x'+img.h,ws.length+' windows');
  for(const r of ws) console.log(`   {x:${r.x}, y:${r.y}, w:${r.w}, h:${r.h}}`);
}
