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

const SLOTS = JSON.parse(fs.readFileSync('tools_slots.json','utf8'));
const files = fs.readdirSync('assets/khung_moi').filter(f=>f.endsWith('.png'));
for(const f of files){
  const key='art'+f.slice(0,2);
  const slots=SLOTS[key]; if(!slots) continue;
  const img=decodePNG('assets/khung_moi/'+f);
  const {w,h,channels,data}=img;
  const px=(x,y)=>{const i=(y*w+x)*channels; return [data[i],data[i+1],data[i+2]];};
  const s=slots[0];
  // histogram of colors inside slot, quantized to 8
  const hist={};
  for(let y=s.y+8;y<s.y+s.h-8;y+=1)for(let x=s.x+8;x<s.x+s.w-8;x+=1){
    const [r,g,b]=px(x,y);
    const k=((r>>3)<<10)|((g>>3)<<5)|(b>>3);
    hist[k]=(hist[k]||0)+1;
  }
  const tot=Object.values(hist).reduce((a,b)=>a+b,0);
  const top=Object.entries(hist).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([k,c])=>{
    const r=((k>>10)&31)*8+4,g=((k>>5)&31)*8+4,b=(k&31)*8+4;
    return `(${r},${g},${b}):${(100*c/tot).toFixed(1)}%`;
  });
  console.log('==',f, 'slot1 top colors:', top.join(' '));
}
