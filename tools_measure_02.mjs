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

// frame 02: sample placeholder fill color around window centers and detect fill mask by color distance
const img = decodePNG('assets/khung_moi/02_chiikawa_hong_pastel.png');
const {w,h,channels,data}=img;
const px=(x,y)=>{const i=(y*w+x)*channels; return [data[i],data[i+1],data[i+2],channels===4?data[i+3]:255];};
console.log('samples:');
for(const [x,y] of [[300,200],[378,250],[378,500],[378,760],[378,1030],[280,180]]) console.log(' ',x,y,px(x,y));

// Try detector: fill is pinkish light: r>g,b; r 235-255, g/b 215-240? sample tells
const c = px(300,200);
const isFill=(x,y)=>{
  const [r,g,b,a]=px(x,y);
  if(a<200) return false;
  // near sample color with tolerance, also allow lighter/darker shading
  const dr=Math.abs(r-c[0]), dg=Math.abs(g-c[1]), db=Math.abs(b-c[2]);
  return dr<14 && dg<14 && db<14;
};
// test a row profile at y=260
let runs=[]; let s=-1;
for(let x=0;x<w;x++){ if(isFill(x,260)){ if(s<0)s=x; } else if(s>=0){ if(x-s>40) runs.push([s,x-1]); s=-1; } }
console.log('row260 runs', runs);
// column profile at x=300
runs=[]; s=-1;
for(let y=0;y<h;y++){ if(isFill(300,y)){ if(s<0)s=y; } else if(s>=0){ if(y-s>40) runs.push([s,y-1]); s=-1; } }
console.log('col300 runs', runs);
