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

// --- frame 12 rotation: min-area bounding box over rotation search ---
const img = decodePNG('assets/khung_moi/12_xep_lop_polaroid_layer_4cut.png');
const {w,h,channels,data}=img;
const D=2, dw=Math.ceil(w/D), dh=Math.ceil(h/D);
const gray=(x,y)=>{
  const i=(y*w+x)*channels; const r=data[i],g=data[i+1],b=data[i+2];
  const a=channels===4?data[i+3]:255;
  return a>200 && r>215 && r<245 && g>215 && g<245 && b>215 && b<245 && Math.max(r,g,b)-Math.min(r,g,b)<9;
};
const lab=new Int32Array(dw*dh).fill(-1);
const comps=[];
for(let y=0;y<dh;y++)for(let x=0;x<dw;x++){
  const p0=y*dw+x; if(lab[p0]!==-1) continue;
  if(!gray(x*D,y*D)){lab[p0]=-2;continue;}
  const id=comps.length; const stack=[p0]; lab[p0]=id; const pts=[];
  while(stack.length){
    const p=stack.pop(); const px=p%dw, py=(p-px)/dw; pts.push([px*D,py*D]);
    for(const [nx,ny] of [[px+1,py],[px-1,py],[px,py+1],[px,py-1]]){
      if(nx<0||ny<0||nx>=dw||ny>=dh) continue;
      const q=ny*dw+nx;
      if(lab[q]===-1){ if(gray(nx*D,ny*D)){lab[q]=id;stack.push(q);} else lab[q]=-2; }
    }
  }
  comps.push(pts);
}
for(const pts of comps){
  if(pts.length<5000) continue;
  // min-area rect search
  let best=null;
  for(let deg=-20; deg<=20; deg+=0.25){
    const t=deg*Math.PI/180, c=Math.cos(t), s=Math.sin(t);
    let minx=1e9,maxx=-1e9,miny=1e9,maxy=-1e9;
    for(const [x,y] of pts){ const rx=x*c+y*s, ry=-x*s+y*c; if(rx<minx)minx=rx; if(rx>maxx)maxx=rx; if(ry<miny)miny=ry; if(ry>maxy)maxy=ry; }
    const area=(maxx-minx)*(maxy-miny);
    if(!best||area<best.area) best={deg,area,minx,maxx,miny,maxy};
  }
  // corners in original coords
  const t=best.deg*Math.PI/180, c=Math.cos(t), s=Math.sin(t);
  const cx=(best.minx+best.maxx)/2, cy=(best.miny+best.maxy)/2;
  const ox=cx*c-cy*s, oy=cx*s+cy*c;
  const rw=best.maxx-best.minx, rh=best.maxy-best.miny;
  console.log('polaroid: center', Math.round(ox), Math.round(oy), 'angle', best.deg, 'rect', Math.round(rw)+'x'+Math.round(rh));
}

// --- corner radius estimate for straight frames ---
const SLOTS = JSON.parse(fs.readFileSync('tools_slots.json','utf8'));
for(const f of fs.readdirSync('assets/khung_moi').filter(f=>f.endsWith('.png'))){
  const key='art'+f.slice(0,2);
  if(key==='art12') continue;
  const slots=SLOTS[key]; if(!slots) continue;
  const im=decodePNG('assets/khung_moi/'+f);
  const {w:W,h:H,channels:CH,data:DA}=im;
  const px=(x,y)=>{const i=(y*W+x)*CH; return [DA[i],DA[i+1],DA[i+2]];};
  const s=slots[0];
  // sample fill at center-ish
  const [fr,fg,fb]=px(s.x+Math.round(s.w*0.25), s.y+Math.round(s.h*0.5));
  const isFill=(x,y)=>{const [r,g,b]=px(x,y); return Math.abs(r-fr)<14&&Math.abs(g-fg)<14&&Math.abs(b-fb)<14;};
  // at top row s.y+1, find first fill x; radius = firstFillX - s.x
  let firstTop=-1; for(let x=s.x;x<s.x+s.w;x++){ if(isFill(x,s.y+1)){firstTop=x;break;} }
  let firstLeft=-1; for(let y=s.y;y<s.y+s.h;y++){ if(isFill(s.x+1,y)){firstLeft=y;break;} }
  // bottom-left corner
  let firstBot=-1; for(let x=s.x;x<s.x+s.w;x++){ if(isFill(x,s.y+s.h-2)){firstBot=x;break;} }
  console.log(f, 'slot1 topInset', firstTop-s.x, 'leftInset', firstLeft-s.y, 'botInset', firstBot-s.x);
}
