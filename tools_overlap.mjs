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
  const id = f.slice(0,2);
  const key = 'art'+id;
  const slots = SLOTS[key];
  if(!slots) { console.log('no slots for', f); continue; }
  const img = decodePNG('assets/khung_moi/'+f);
  const {w,h,channels,data}=img;
  const px=(x,y)=>{const i=(y*w+x)*channels; return [data[i],data[i+1],data[i+2],channels===4?data[i+3]:255];};
  // sample fill color: patch near left-top inside first slot (avoid text center)
  const s0=slots[0];
  const samples=[];
  for(let dy=10;dy<40;dy+=5)for(let dx=10;dx<60;dx+=5){const [r,g,b]=px(s0.x+dx,s0.y+dy); if(r>200&&g>200&&b>200) samples.push([r,g,b]);}
  samples.sort((a,b)=>(a[0]+a[1]+a[2])-(b[0]+b[1]+b[2]));
  const fill=samples[Math.floor(samples.length/2)];
  const dist=(r,g,b)=>Math.max(Math.abs(r-fill[0]),Math.abs(g-fill[1]),Math.abs(b-fill[2]));
  console.log('==',f,'fill',fill);
  slots.forEach((s,si)=>{
    // count non-fill pixels inside rect (ignoring rounded corners: inset 12)
    let non=0,tot=0;
    for(let y=s.y+10;y<s.y+s.h-10;y+=2)for(let x=s.x+10;x<s.x+s.w-10;x+=2){
      const [r,g,b]=px(x,y); tot++;
      if(dist(r,g,b)>26) non++;
    }
    console.log('  slot',si+1, 'nonfill%', (100*non/tot).toFixed(1));
  });
}
