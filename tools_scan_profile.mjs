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
const file = process.argv[2];
const img = decodePNG(file);
const {w,h,channels,data}=img;
const px=(x,y)=>{const i=(y*w+x)*channels;return [data[i],data[i+1],data[i+2],channels===4?data[i+3]:255];};
// print runs of near-identical color along a row
const y = parseInt(process.argv[3]||'230',10);
let runs=[]; let start=0; let prev=px(0,y);
for(let x=1;x<=w;x++){
  const cur = x<w ? px(x,y) : null;
  const same = cur && Math.abs(cur[0]-prev[0])<=6 && Math.abs(cur[1]-prev[1])<=6 && Math.abs(cur[2]-prev[2])<=6;
  if(!same){ if(x-start>10) runs.push({x0:start,x1:x-1,len:x-start,c:prev}); prev=cur; start=x; }
}
console.log(file,'row',y,'runs:');
for(const r of runs) console.log(' ',r.x0+'-'+r.x1,'len',r.len,'rgb',r.c.slice(0,3).join(','));
