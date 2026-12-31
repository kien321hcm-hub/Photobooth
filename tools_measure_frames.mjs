import fs from 'fs';
import zlib from 'zlib';

function decodePNG(file) {
  const buf = fs.readFileSync(file);
  let off = 8; let w=0,h=0,bitDepth=8,colorType=6; const idat=[];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off+4, off+8);
    if (type==='IHDR') { w=buf.readUInt32BE(off+8); h=buf.readUInt32BE(off+12); bitDepth=buf[off+16]; colorType=buf[off+17]; }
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

function analyze(file){
  const img = decodePNG(file);
  const {w,h,channels,data}=img;
  const alphaAt=(x,y)=>channels===4?data[(y*w+x)*4+3]:255;
  const px=(x,y)=>{const i=(y*w+x)*channels;return [data[i],data[i+1],data[i+2],channels===4?data[i+3]:255];};
  // bbox of opaque
  let minX=w,minY=h,maxX=0,maxY=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(alphaAt(x,y)>10){ if(x<minX)minX=x; if(x>maxX)maxX=x; if(y<minY)minY=y; if(y>maxY)maxY=y; }
  }
  console.log(file, 'size', w+'x'+h, 'ch'+channels, 'opaque bbox', minX,minY,maxX,maxY);
  // find photo windows: rows where center-strip pixels are gray-ish (r≈g≈b) and light
  const isGray=(r,g,b)=>Math.abs(r-g)<12&&Math.abs(g-b)<12&&r>200&&r<248;
  // scan columns at strip center to find window x-range using row through middle of first window area
  // Instead: full scan, mark gray pixels, then find row bands with many gray pixels
  const rowScore=new Array(h).fill(0);
  for(let y=0;y<h;y++){let c=0;for(let x=minX;x<=maxX;x++){const[r,g,b]=px(x,y); if(isGray(r,g,b))c++;} rowScore[y]=c;}
  const thr=(maxX-minX)*0.35;
  const bands=[]; let s=-1;
  for(let y=minY;y<=maxY;y++){
    if(rowScore[y]>thr){ if(s<0)s=y; }
    else if(s>=0){ if(y-s>20) bands.push([s,y-1]); s=-1; }
  }
  if(s>=0) bands.push([s,maxY]);
  console.log(' gray row bands:', JSON.stringify(bands));
  for(const [y0,y1] of bands){
    const ym=Math.round((y0+y1)/2);
    let x0=-1,x1=-1;
    for(let x=minX;x<=maxX;x++){const[r,g,b]=px(x,ym); if(isGray(r,g,b)){if(x0<0)x0=x; x1=x;}}
    console.log('  band y',y0+'-'+y1,'x',x0+'-'+x1);
  }
}
const args = process.argv.slice(2);
if(args[0]==='all'){
  for(const f of fs.readdirSync('assets/khung_moi')) if(f.endsWith('.png')) analyze('assets/khung_moi/'+f);
} else analyze(args[0]);
