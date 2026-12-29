(function(){
'use strict';
/* ================= UTILS ================= */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const pad2=n=>String(n+1).padStart(2,'0'), pad3=n=>String(n+1).padStart(3,'0');
const uid=()=> 'p'+Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-3);
const tick=()=>new Promise(r=>setTimeout(r,0));
const fmtBytes=b=> b<1024?b+' B' : b<1048576?(b/1024).toFixed(1)+' KB' : (b/1048576).toFixed(2)+' MB';
const isMobile=()=>innerWidth<761;
const ICONS={
upload:'<path d="M12 16V4"/><path d="m6 9 6-6 6 6"/><path d="M4 20h16"/>',
download:'<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M5 20h14"/>',
plus:'<path d="M12 5v14M5 12h14"/>', x:'<path d="M6 6l12 12M18 6 6 18"/>', check:'<path d="m4 12.5 5 5L20 7"/>',
hash:'<path d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18"/>', alignL:'<path d="M4 6h16M4 12h10M4 18h14"/>', alignC:'<path d="M4 6h16M7 12h10M5 18h14"/>', alignR:'<path d="M4 6h16M10 12h10M6 18h14"/>',
trash:'<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6.5 7 7.5 20h9L17.5 7"/><path d="M10 11v5M14 11v5"/>',
grip:'<g fill="currentColor" stroke="none"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></g>',
crop:'<path d="M6.13 1 6 16a2 2 0 0 0 2 2h15"/><path d="M1 6.13 16 6a2 2 0 0 1 2 2v15"/>',
sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
contrast:'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" stroke="none"/>',
moon:'<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11Z"/>',
type:'<path d="M5 7V4h14v3"/><path d="M12 4v16"/><path d="M9 20h6"/>',
eraser:'<path d="m6.5 21-3.7-3.7a2 2 0 0 1 0-2.8L13.9 3.4a2 2 0 0 1 2.8 0l4 4a2 2 0 0 1 0 2.8L11.5 21Z"/><path d="M6 11.5 12.5 18"/><path d="M6.5 21H21"/>',
replace:'<path d="m17 3 4 4-4 4"/><path d="M21 7H8a4 4 0 0 0-4 4"/><path d="m7 21-4-4 4-4"/><path d="M3 17h13a4 4 0 0 0 4-4"/>',
chevL:'<path d="m14 6-6 6 6 6"/>', chevR:'<path d="m10 6 6 6-6 6"/>',
arrowL:'<path d="M20 12H4"/><path d="m10 6-6 6 6 6"/>', arrowR:'<path d="M4 12h16"/><path d="m14 6 6 6-6 6"/>',
arrowU:'<path d="M12 20V4"/><path d="m6 10 6-6 6 6"/>', arrowD:'<path d="M12 4v16"/><path d="m6 14 6 6 6-6"/>',
grid:'<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',
list:'<path d="M8.5 6h12M8.5 12h12M8.5 18h12"/><g fill="currentColor" stroke="none"><circle cx="4" cy="6" r="1.4"/><circle cx="4" cy="12" r="1.4"/><circle cx="4" cy="18" r="1.4"/></g>',
dots:'<g fill="currentColor" stroke="none"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></g>',
archive:'<rect x="2.5" y="3.5" width="19" height="5" rx="1"/><path d="M4.5 8.5V19a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V8.5"/><path d="M10 12.5h4"/>',
file:'<path d="M14 2.5H7A1.5 1.5 0 0 0 5.5 4v16A1.5 1.5 0 0 0 7 21.5h10a1.5 1.5 0 0 0 1.5-1.5V7Z"/><path d="M14 2.5V7h4.5"/>',
image:'<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m20.5 15.5-4.5-4.5L7 20"/>',
pages:'<rect x="9" y="9" width="12.5" height="12.5" rx="2"/><path d="M5.5 15h-1a2 2 0 0 1-2-2V4.5a2 2 0 0 1 2-2H13a2 2 0 0 1 2 2v1"/>',
pencil:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7.5 18.5 3 20l1.5-4.5Z"/>',
shield:'<path d="M12 22s7.5-3.5 7.5-9.5V5.5L12 2.5l-7.5 3v7C4.5 18.5 12 22 12 22Z"/><path d="m9 11.5 2 2 4-4"/>',
alert:'<path d="M12 3 1.8 20.2h20.4Z"/><path d="M12 9.5V14"/><path d="M12 17.5h.01"/>',
camera:'<rect x="2.5" y="7" width="19" height="13" rx="2"/><path d="M8.5 7 10 4.5h4L15.5 7"/><circle cx="12" cy="13" r="3.5"/>',
blank:'<rect x="4.5" y="2.5" width="15" height="19" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
sparkle:'<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/>',
sharp:'<path d="M12 3 3.5 19h17Z"/>',
rotL:'<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
rotR:'<path d="M21 12a9 9 0 1 1-9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>'};
const ic=(n,cls='')=>`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ================= STATE ================= */
const state={ pages:[], selection:new Set(), view: isMobile()?'list':'grid', editingId:null, tool:'' };
const sources=new Map(); let srcSeq=0, pdfSeq=0;
const hist={stack:[],i:-1};
const brush={px:26,opacity:1,color:'#ffffff'};
const textDefaults={font:'Helvetica',size:30,bold:false,italic:false,underline:false,color:'#171b26',grad:null,align:'left',opacity:1,spacing:0};
let selectedTextId=null, lastExport=null, replaceTargetId=null, fontsReady=false;

const FONTS=[
 {name:'Arial',css:'Arial, Helvetica, sans-serif'},{name:'Helvetica',css:'Helvetica, Arial, sans-serif'},
 {name:'Times New Roman',css:'"Times New Roman", Times, serif'},{name:'Georgia',css:'Georgia, serif'},
 {name:'Verdana',css:'Verdana, sans-serif'},{name:'Courier New',css:'"Courier New", Courier, monospace'},
 {name:'Roboto',css:'Roboto, sans-serif'},{name:'Open Sans',css:'"Open Sans", sans-serif'},
 {name:'Montserrat',css:'Montserrat, sans-serif'}];
const fontCss=n=>(FONTS.find(f=>f.name===n)||FONTS[1]).css;
const FONT_PRELOAD=FONTS.filter(f=>!['Arial','Helvetica','Times New Roman','Georgia','Verdana','Courier New'].includes(f.name))
  .flatMap(f=>[`400 32px "${f.name}"`,`700 32px "${f.name}"`,`italic 400 32px "${f.name}"`]);

function regSrc(src){ const id='s'+(++srcSeq); src.id=id; sources.set(id,src); return id; }
const getSrc=id=>sources.get(id);
function makePage(srcId,w,h,meta){ return {id:uid(),srcId,w,h,ptype:meta.ptype,fileName:meta.fileName,tag:meta.tag,
  crop:null,bright:0,contrast:0,sharp:0,dark:0,hue:0,filter:'none',texts:[],erasures:[],v:0,rot:0}; }
const currentPage=()=>state.pages.find(p=>p.id===state.editingId)||null;
const idxOf=id=>state.pages.findIndex(p=>p.id===id);
const cropOf=p=>p.crop||{x:0,y:0,w:1,h:1};
const nextPageZ=p=>Math.max(0,...p.texts.map(t=>t.z||0),...p.erasures.map(s=>s.z||0))+1;

/* ================= HISTORY ================= */
function serializePages(){ return JSON.stringify(state.pages.map(p=>({id:p.id,srcId:p.srcId,w:p.w,h:p.h,ptype:p.ptype,
  fileName:p.fileName,tag:p.tag,crop:p.crop,preWarp:p.preWarp||null,bright:p.bright,contrast:p.contrast,sharp:p.sharp||0,dark:p.dark,hue:p.hue,filter:p.filter||'none',texts:p.texts,erasures:p.erasures,rot:p.rot}))); }
function pushHistory(){ const snap=serializePages(); if(hist.stack[hist.i]===snap) return;
  const maxHist=state.pages.length>80?25:80;
  hist.stack=hist.stack.slice(0,hist.i+1); hist.stack.push(snap); while(hist.stack.length>maxHist) hist.stack.shift();
  hist.i=hist.stack.length-1; }
function restore(snap){ state.pages=JSON.parse(snap).map(o=>Object.assign(o,{v:0}));
  [...state.selection].forEach(id=>{ if(!state.pages.some(p=>p.id===id)) state.selection.delete(id); });
  selectedTextId=null;
  if(state.editingId && !state.pages.some(p=>p.id===state.editingId)) closeEditor(true);
  renderWorkspace(); if(state.editingId){ refreshEditor(); renderRail(); } }
function undo(){ if(hist.i>0){ hist.i--; restore(hist.stack[hist.i]); } }
function redo(){ if(hist.i<hist.stack.length-1){ hist.i++; restore(hist.stack[hist.i]); } }

/* ================= RENDER CORE ================= */
const baseCache=new Map();
async function getBase(src,width,opts={}){
  const bucket=clamp(Math.round(width/64)*64,160,4096), key=src.id+'|'+bucket;
  if(!opts.noCache&&baseCache.has(key)) return baseCache.get(key);
  let cv;
  if(src.kind==='pdf'){
    const page=await src.doc.getPage(src.pageNum);
    const vp1=page.getViewport({scale:1}), s=bucket/vp1.width, vp=page.getViewport({scale:s});
    cv=document.createElement('canvas'); cv.width=Math.round(vp.width); cv.height=Math.round(vp.height);
    await page.render({canvasContext:cv.getContext('2d'),viewport:vp}).promise;
    if(opts.noCache) page.cleanup?.();
  } else if(src.kind==='image'){
    const s=bucket/src.w; cv=document.createElement('canvas');
    cv.width=Math.round(src.w*s); cv.height=Math.round(src.h*s);
    const ctx=cv.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,cv.width,cv.height);
    ctx.drawImage(src.img,0,0,cv.width,cv.height);
  } else { cv=document.createElement('canvas'); cv.width=src.w; cv.height=src.h;
    const ctx=cv.getContext('2d'); ctx.fillStyle=src.color||'#fff'; ctx.fillRect(0,0,cv.width,cv.height); }
  if(!opts.noCache){
    baseCache.set(key,cv);
    if(baseCache.size>14) baseCache.delete(baseCache.keys().next().value);
  }
  return cv;
}
function pixelAdjust(ctx,w,h,b,c){
  const d=ctx.getImageData(0,0,w,h), px=d.data, cf=(100+c)/100, ba=b*1.2;
  for(let i=0;i<px.length;i+=4){ for(let k=0;k<3;k++){ let v=px[i+k]+ba; v=(v-128)*cf+128; px[i+k]=v<0?0:v>255?255:v; } }
  ctx.putImageData(d,0,0);
}
function applyPdfFilter(ctx,w,h,filter,sharp){
  const d=ctx.getImageData(0,0,w,h), px=d.data, n=px.length;
  if(filter==='bw'){
    const bs=Math.max(12,Math.round(Math.min(w,h)/28)), gw=Math.ceil(w/bs), gh=Math.ceil(h/bs);
    const sums=new Float64Array(gw*gh), cnts=new Int32Array(gw*gh);
    for(let y=0;y<h;y++){ const gy=(y/bs)|0;
      for(let x=0;x<w;x++){ const i=(y*w+x)*4, gi=gy*gw+((x/bs)|0);
        sums[gi]+=0.299*px[i]+0.587*px[i+1]+0.114*px[i+2]; cnts[gi]++; } }
    const means=new Float32Array(gw*gh);
    for(let gy=0;gy<gh;gy++){ for(let gx=0;gx<gw;gx++){
      let s=0,c=0;
      for(let dy=-1;dy<=1;dy++){ const yy=gy+dy; if(yy<0||yy>=gh) continue;
        for(let dx=-1;dx<=1;dx++){ const xx=gx+dx; if(xx<0||xx>=gw) continue;
          const k=yy*gw+xx; s+=sums[k]; c+=cnts[k]; } }
      means[gy*gw+gx]=c?s/c:200;
    } }
    for(let y=0;y<h;y++){ const gy=(y/bs)|0;
      for(let x=0;x<w;x++){ const i=(y*w+x)*4, bg=means[gy*gw+((x/bs)|0)];
        const lum=0.299*px[i]+0.587*px[i+1]+0.114*px[i+2];
        const v=clamp((lum-(bg-22))/18,0,1)*255;
        px[i]=px[i+1]=px[i+2]=v; } }
  } else if(filter==='clear'){
    for(let i=0;i<n;i+=4){
      let r=px[i], g=px[i+1], b=px[i+2];
      const y=0.299*r+0.587*g+0.114*b, mx=Math.max(r,g,b), mn=Math.min(r,g,b);
      if(y>188&&mx-mn<34){
        const t=clamp((y-188)/32,0,1);
        r=r+(255-r)*t; g=g+(255-g)*t; b=b+(255-b)*t;
      } else {
        r=(r-128)*1.32+124; g=(g-128)*1.32+124; b=(b-128)*1.32+124;
        const avg=(r+g+b)/3;
        r=avg+(r-avg)*1.18; g=avg+(g-avg)*1.18; b=avg+(b-avg)*1.18;
      }
      px[i]=r; px[i+1]=g; px[i+2]=b;
    }
  } else if(filter==='sharp'){
    for(let i=0;i<n;i+=4){
      px[i]=(px[i]-128)*1.18+130; px[i+1]=(px[i+1]-128)*1.18+130; px[i+2]=(px[i+2]-128)*1.18+130;
    }
  } else if(filter==='gray'){
    for(let i=0;i<n;i+=4){
      const y=0.299*px[i]+0.587*px[i+1]+0.114*px[i+2];
      const v=(y-128)*1.24+134;
      px[i]=px[i+1]=px[i+2]=v;
    }
  } else if(filter==='whiten'){
    for(let i=0;i<n;i+=4){
      let r=px[i], g=px[i+1], b=px[i+2];
      const y=0.299*r+0.587*g+0.114*b, chr=Math.max(r,g,b)-Math.min(r,g,b);
      if(y>165&&chr<38){ const t=clamp((y-165)/45,0,1);
        r=r+(255-r)*t; g=g+(255-g)*t; b=b+(255-b)*t; }
      px[i]=r; px[i+1]=g; px[i+2]=b;
    }
  } else if(filter==='ink'){
    for(let i=0;i<n;i+=4){
      let r=px[i], g=px[i+1], b=px[i+2];
      const y=0.299*r+0.587*g+0.114*b;
      if(y>208){ const t=clamp((y-208)/28,0,1); r+=(255-r)*t; g+=(255-g)*t; b+=(255-b)*t; }
      else { r=Math.pow(r/255,1.45)*255; g=Math.pow(g/255,1.45)*255; b=Math.pow(b/255,1.45)*255; }
      px[i]=r; px[i+1]=g; px[i+2]=b;
    }
  } else if(filter==='invert'){
    for(let i=0;i<n;i+=4){ px[i]=255-px[i]; px[i+1]=255-px[i+1]; px[i+2]=255-px[i+2]; }
  }
  const sharpAmt=(filter==='sharp'?0.55:filter==='clear'?0.25:0)+(sharp||0)/100*0.9;
  if(sharpAmt>0&&w>=3&&h>=3){
    const src=new Uint8ClampedArray(px), row=w*4;
    for(let y=1;y<h-1;y++){
      for(let x=1;x<w-1;x++){
        const i=y*row+x*4;
        for(let k=0;k<3;k++){
          const c=src[i+k];
          px[i+k]=c+sharpAmt*(4*c-src[i+k-4]-src[i+k+4]-src[i+k-row]-src[i+k+row]);
        }
      }
    }
  }
  ctx.putImageData(d,0,0);
}
async function ensureFonts(){ if(fontsReady) return; try{ await Promise.all(FONT_PRELOAD.map(f=>document.fonts.load(f))); await document.fonts.ready; }catch(e){} fontsReady=true; }
function drawStroke(ctx,st,outW,outH,crop){
  const pts=st.points; if(!pts.length) return;
  ctx.save(); ctx.globalAlpha=st.opacity; ctx.strokeStyle=st.color; ctx.fillStyle=st.color;
  ctx.lineWidth=st.size*outW; ctx.lineCap='round'; ctx.lineJoin='round';
  const X=n=>(n.x-crop.x)/crop.w*outW, Y=n=>(n.y-crop.y)/crop.h*outH;
  if(pts.length===1){ ctx.beginPath(); ctx.arc(X(pts[0].x),Y(pts[0].y),st.size*outW/2,0,7); ctx.fill(); }
  else { ctx.beginPath(); ctx.moveTo(X(pts[0].x),Y(pts[0].y));
    for(let i=1;i<pts.length;i++) ctx.lineTo(X(pts[i].x),Y(pts[i].y)); ctx.stroke(); }
  ctx.restore();
}
function fontString(t,px){ return `${t.italic?'italic ':''}${t.bold?'bold ':''}${px}px ${fontCss(t.font)}`; }
function layoutLines(ctx,t,fontPx,maxW){
  const sp=t.spacing||0, paras=String(t.text===''?' ':t.text).split('\n'), lines=[];
  const wOf=s=>{ let w=ctx.measureText(s).width; if(sp&&s.length>1) w+=sp*(s.length-1); return w; };
  for(const para of paras){ if(!para.length){ lines.push(''); continue; }
    const words=para.split(/\s+/).filter(Boolean); let line='';
    for(const wd of words){ const test=line?line+' '+wd:wd;
      if(wOf(test)<=maxW||!line){ line=test; }
      else{ lines.push(line);
        if(wOf(wd)>maxW){ let chunk=''; for(const ch of wd){ if(wOf(chunk+ch)>maxW&&chunk){lines.push(chunk);chunk=ch;} else chunk+=ch; } line=chunk; }
        else line=wd; } }
    lines.push(line); }
  return lines;
}
function gradStops(g){
  const s=[{p:clamp(g.p1??0,0,1),c:g.c1},{p:clamp(g.p2??1,0,1),c:g.c2}];
  return s.sort((a,b)=>a.p-b.p);
}
function gradCss(g,degOverride){
  const [a,b]=gradStops(g), deg=degOverride??g.deg??90;
  return `linear-gradient(${deg}deg, ${a.c} ${Math.round(a.p*1000)/10}%, ${b.c} ${Math.round(b.p*1000)/10}%)`;
}
function drawTextOnCanvas(ctx,t,outW,outH,crop){
  const fontPx=t.size*outW/800, lineH=fontPx*1.3;
  const x=(t.x-crop.x)/crop.w*outW, y=(t.y-crop.y)/crop.h*outH, wPx=t.w/crop.w*outW;
  ctx.save(); ctx.font=fontString(t,fontPx); ctx.textBaseline='alphabetic';
  const lines=layoutLines(ctx,t,fontPx,wPx), sp=t.spacing||0;
  ctx.globalAlpha=clamp(t.opacity,0,1); 
  if(t.bgColor) {
    ctx.fillStyle=t.bgColor;
    ctx.fillRect(x, y, wPx, lines.length*lineH + fontPx*0.1);
  }
  if(t.grad&&t.grad.c1&&t.grad.c2){
    const boxH=Math.max(fontPx,lines.length*lineH), cx=x+wPx/2, cy=y+boxH/2;
    const rad=((t.grad.deg??90)*Math.PI)/180, dx=Math.sin(rad), dy=-Math.cos(rad);
    const span=(Math.abs(wPx*dx)+Math.abs(boxH*dy))/2;
    const g=ctx.createLinearGradient(cx-dx*span,cy-dy*span,cx+dx*span,cy+dy*span);
    const [a,b]=gradStops(t.grad);
    g.addColorStop(a.p,a.c); g.addColorStop(b.p,b.c);
    ctx.fillStyle=g;
  } else ctx.fillStyle=t.color;
  if(t.shadowColor) {
    ctx.shadowColor = t.shadowColor;
    ctx.shadowBlur = Math.max(2, fontPx * 0.1);
    ctx.shadowOffsetX = Math.max(1, fontPx * 0.05);
    ctx.shadowOffsetY = Math.max(1, fontPx * 0.05);
  }
  lines.forEach((line,i)=>{ const base=y+fontPx*0.94+i*lineH; let lw=ctx.measureText(line).width; if(sp&&line.length>1) lw+=sp*(line.length-1);
    let sx=x; if(t.align==='center') sx=x+(wPx-lw)/2; else if(t.align==='right') sx=x+wPx-lw;
    if(sp){ let cx=sx; for(const ch of line){ ctx.fillText(ch,cx,base); cx+=ctx.measureText(ch).width+sp; } }
    else ctx.fillText(line,sx,base);
    if(t.underline){ ctx.fillRect(sx,base+fontPx*0.09,lw,Math.max(1,fontPx*0.06)); } });
  ctx.restore(); return lines.length*lineH;
}
async function getRotatedBase(p, src, width, opts={}){
  const base = await getBase(src, width, opts);
  if(!p.rot) return base;
  const cv = document.createElement('canvas');
  if(p.rot===90 || p.rot===270){ cv.width=base.height; cv.height=base.width; }
  else { cv.width=base.width; cv.height=base.height; }
  const ctx = cv.getContext('2d');
  ctx.translate(cv.width/2, cv.height/2);
  ctx.rotate(p.rot * Math.PI/180);
  ctx.drawImage(base, -base.width/2, -base.height/2);
  if(opts.noCache){ base.width=0; base.height=0; }
  return cv;
}
async function composePage(p,outW,{text=true,erase=true,noCache=false}={}){
  outW=Math.min(outW,4096);
  const crop=cropOf(p), src=getSrc(p.srcId);
  const cw=crop.w*p.w, ch=crop.h*p.h;
  const base=await getRotatedBase(p, src, outW/crop.w, {noCache}), s=base.width/p.w;
  const W=Math.max(1,Math.round(outW)), H=Math.max(1,Math.round(outW*ch/cw));
  const cv=document.createElement('canvas'); cv.width=W; cv.height=H;
  const ctx=cv.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,W,H);
  const useFilter='filter' in ctx; ctx.save();
  if(useFilter&&(p.bright||p.contrast||p.hue)) ctx.filter=`brightness(${1+p.bright/100}) contrast(${1+p.contrast/100}) hue-rotate(${p.hue*1.8}deg)`;
  ctx.drawImage(base,crop.x*p.w*s,crop.y*p.h*s,cw*s,ch*s,0,0,W,H); ctx.restore();
  if(noCache&&src.kind!=='image'&&base){ base.width=0; base.height=0; }
  if(!useFilter&&(p.bright||p.contrast)) pixelAdjust(ctx,W,H,p.bright,p.contrast);
  if(p.dark>0){ ctx.fillStyle=`rgba(10,12,18,${p.dark/100*0.88})`; ctx.fillRect(0,0,W,H); }
  else if(p.dark<0){ ctx.fillStyle=`rgba(255,255,255,${-p.dark/100*0.88})`; ctx.fillRect(0,0,W,H); }
  if((p.filter&&p.filter!=='none')||p.sharp>0) applyPdfFilter(ctx,W,H,p.filter||'none',p.sharp||0);
  if(text||erase){
    if(text) await ensureFonts();
    const items=[
      ...(text?p.texts.map(t=>({k:'t',z:t.z??0,o:t})):[]),
      ...(erase?p.erasures.map((s,i)=>({k:'e',z:s.z??(i+1),o:s})):[])
    ].sort((a,b)=>a.z-b.z||(a.k==='t'?-1:1));
    for(const it of items){
      if(it.k==='e') drawStroke(ctx,it.o,W,H,crop);
      else drawTextOnCanvas(ctx,it.o,W,H,crop);
    }
  }
  return cv;
}

/* ================= THUMBNAILS ================= */
const cardEls=new Map(), visibleThumbs=new Set();
const thumbQueue=[]; let thumbActive=0;
function enqueueThumbTask(fn){
  return new Promise((res,rej)=>{
    thumbQueue.push({fn,res,rej});
    drainThumbQueue();
  });
}
function drainThumbQueue(){
  while(thumbActive<2&&thumbQueue.length){
    const {fn,res,rej}=thumbQueue.shift();
    thumbActive++;
    Promise.resolve().then(fn).then(res,rej).finally(()=>{ thumbActive--; drainThumbQueue(); });
  }
}
const io=new IntersectionObserver(es=>{ for(const e of es){ const id=e.target.dataset.id;
  if(e.isIntersecting){ visibleThumbs.add(id); renderThumbById(id); } else visibleThumbs.delete(id); } },
  {rootMargin:'380px'});
async function renderThumbById(id){
  const p=state.pages.find(x=>x.id===id); const holder=cardEls.get(id)?.querySelector('.thumb-box');
  if(!p||!holder) return;
  if(p._tv===p.v&&holder.querySelector('canvas')) return;
  holder.classList.add('loading');
  try{ const cv=await enqueueThumbTask(()=>composePage(p,isMobile()?340:460)); cv.className='thumb-cv';
    if(p._tv===p.v&&holder.querySelector('canvas')){holder.classList.remove('loading');return;}
    holder.replaceChildren(cv); p._tv=p.v; }
  catch(e){ holder.innerHTML='<div class="thumb-err">Preview failed</div>'; }
  holder.classList.remove('loading');
}
function markDirty(pages){ pages.forEach(p=>p.v++); visibleThumbs.forEach(renderThumbById);
  if(state.editingId&&pages.some(p=>p.id===state.editingId)) refreshEditor(); renderRail(); }

/* ================= IMPORT ================= */
const IMG_EXT=['jpg','jpeg','png','webp','gif','bmp','tif','tiff','svg','heic','heif'];
async function openPdfDocument(file){
  const blobUrl=URL.createObjectURL(file);
  try{
    return await pdfjsLib.getDocument({url:blobUrl,rangeChunkSize:65536,disableAutoFetch:true,disableStream:false}).promise;
  }catch(e){
    URL.revokeObjectURL(blobUrl);
    if(/password/i.test(e&&e.message||'')) throw e;
    const buf=await file.arrayBuffer();
    return await pdfjsLib.getDocument({data:new Uint8Array(buf)}).promise;
  }
}
async function decodeImage(file){
  const ext=(file.name.split('.').pop()||'').toLowerCase();
  try{ const bmp=await createImageBitmap(file,{imageOrientation:'from-image'});
    return {img:bmp,w:bmp.width||1024,h:bmp.height||1024}; }catch(e){}
  try{ const url=URL.createObjectURL(file), img=new Image();
    try{
      await new Promise((res,rej)=>{ img.onload=res; img.onerror=rej; img.src=url; });
      await img.decode?.().catch(()=>{});
      return {img,w:img.naturalWidth||1024,h:img.naturalHeight||1024};
    }finally{ URL.revokeObjectURL(url); }
  }catch(e){}
  throw new Error(ext==='heic'||ext==='heif'
    ? 'HEIC/HEIF isn\'t supported by this browser — please convert it to JPG or PNG first.'
    : ext==='tif'||ext==='tiff' ? 'This browser can\'t decode TIFF. Please convert it to JPG or PNG.'
    : 'The image could not be decoded — the file may be corrupted.');
}
async function importFiles(fileList,opts={}){
  const files=[...fileList]; if(!files.length) return {added:0};
  const at=opts.atIndex??state.pages.length;
  showLoader('Importing files…');
  const added=[], errs=[]; 
  for(let fi=0;fi<files.length;fi++){
    const f=files[fi], ext=(f.name.split('.').pop()||'').toLowerCase();
    try{
      if(ext==='pdf'||f.type==='application/pdf'){
        setLoader(fi/files.length,`Opening ${f.name}…`); await tick();
        let doc; try{ doc=await openPdfDocument(f); }
        catch(e){ throw new Error(/password/i.test(e&&e.message||'')
          ? 'This PDF is password-protected. Remove the password and try again.'
          : 'Unable to open this PDF. Please check that the file is a valid, uncorrupted PDF.'); }
        pdfSeq++;
        for(let i=1;i<=doc.numPages;i++){
          if(i===1||i%10===0||i===doc.numPages){
            setLoader((fi+(i/doc.numPages))/files.length,`Processing page ${i} of ${doc.numPages} — ${f.name}`);
            await tick();
          }
          const pg=await doc.getPage(i), vp=pg.getViewport({scale:1});
          pg.cleanup?.();
          const srcId=regSrc({kind:'pdf',doc,pageNum:i});
          added.push(makePage(srcId,vp.width,vp.height,{ptype:'pdf',fileName:f.name,tag:`PDF ${pad2(pdfSeq-1)} · Page ${i}`}));
        }
      } else if(IMG_EXT.includes(ext)||(f.type||'').startsWith('image/')){
        setLoader(fi/files.length,`Reading ${f.name}…`);
        const {img,w,h}=await decodeImage(f);
        added.push(makePage(regSrc({kind:'image',img,w,h}),w,h,{ptype:'image',fileName:f.name,tag:'Image'}));
      } else errs.push({name:f.name,msg:'Unsupported format'});
    }catch(e){ errs.push({name:f.name,msg:e.message||'Could not process this file.'}); }
  }
  hideLoader();
  if(added.length){
    const autoSelect=state.pages.length===0||state.selection.size===state.pages.length;
    state.pages.splice(at,0,...added);
    if(autoSelect) added.forEach(p=>state.selection.add(p.id));
    pushHistory(); renderWorkspace();
    const firstPdf=added.find(p=>p.ptype==='pdf');
    if(firstPdf) openEditor(firstPdf.id);
    else if(!$('#editor').hidden) openEditor(added[0].id);
  }
  if(errs.length) toast(errs.length===1
      ? `Couldn't import “${errs[0].name}” — ${errs[0].msg}`
      : `Couldn't import ${errs.length} file(s). ${errs[0].msg}`,
    'err',{label:'Try again',fn:()=>$('#fileImport').click()});
  else if(added.length) toast(`Imported ${added.length} page${added.length>1?'s':''}`,'ok');
  return {added:added.length};
}

/* ================= WORKSPACE ================= */
function renderWorkspace(){
  const n=state.pages.length;
  $('#emptyState').hidden=n>0; $('#workspace').hidden=n===0;
  document.body.classList.toggle('has-doc',n>0);
  const files=new Set(state.pages.map(p=>p.fileName)).size;
  $('#docMeta').textContent=`${n} page${n===1?'':'s'} · ${files} source file${files===1?'':'s'}`;
  const area=$('#pageArea'); 
  area.className=state.view; 
  area.innerHTML='';
  cardEls.clear(); io.disconnect?.(); visibleThumbs.clear();
  state.pages.forEach((p,i)=>{ const el=cardEl(p,i); cardEls.set(p.id,el); area.appendChild(el);
    io.observe(el.querySelector('.thumb-box')); });
  updateSelectionUI();
}
function cardEl(p,i){
  const el=document.createElement('article');
  el.className='pcard'+(state.selection.has(p.id)?' selected':'');
  el.dataset.id=p.id; el.setAttribute('role','listitem'); el.tabIndex=0;
  el.style.animationDelay=state.pages.length>40?'0ms':Math.min(i*22,330)+'ms';
  el.setAttribute('aria-label',`Page ${i+1}: ${p.fileName}`);
  const badge=p.ptype==='pdf'?'<span class="badge acc pc-badge">PDF</span>':p.ptype==='blank'?'<span class="badge amb pc-badge">BLANK</span>':'<span class="badge pc-badge">IMG</span>';
  const isList=state.view==='list';
  const actHtml=isList?`
      <button class="pa-btn mv" data-act="up" title="Move up" aria-label="Move up" ${i===0?'disabled':''}>${ic('arrowU')}</button>
      <button class="pa-btn mv" data-act="down" title="Move down" aria-label="Move down" ${i===state.pages.length-1?'disabled':''}>${ic('arrowD')}</button>
      <button class="pa-btn" data-act="edit" title="Edit" aria-label="Edit">${ic('pencil')}</button>
      <button class="pa-btn" data-act="replace" title="Replace" aria-label="Replace">${ic('replace')}</button>
      <button class="pa-btn danger" data-act="remove" title="Remove" aria-label="Remove">${ic('trash')}</button>
      <button class="pa-grip" data-drag aria-label="Drag to reorder">${ic('grip')}</button>`:`
      <button class="pa-btn" data-act="rotL" title="Rotate left" aria-label="Rotate left">${ic('rotL')}</button>
      <button class="pa-btn" data-act="rotR" title="Rotate right" aria-label="Rotate right">${ic('rotR')}</button>
      <button class="pa-btn" data-act="edit" title="Edit" aria-label="Edit">${ic('pencil')}</button>
      <button class="pa-btn" data-act="replace" title="Replace" aria-label="Replace">${ic('replace')}</button>
      <button class="pa-btn danger" data-act="remove" title="Remove" aria-label="Remove">${ic('trash')}</button>
      <button class="pa-btn mv" data-act="left" title="Move left" aria-label="Move left">${ic('chevL')}</button>
      <button class="pa-btn mv" data-act="right" title="Move right" aria-label="Move right">${ic('chevR')}</button>
      <button class="pa-grip" data-drag aria-label="Drag to reorder">${ic('grip')}</button>`;
  el.innerHTML=`
    <div class="pc-top">
      <label class="pcheck"><input type="checkbox" aria-label="Select page ${i+1}" ${state.selection.has(p.id)?'checked':''}><span class="box">${ic('check')}</span></label>
      <div class="pc-names"><span class="pc-num">${pad2(i)}</span></div>
      <button class="icon-btn pa-more" data-act="menu" aria-label="Page actions" style="width:34px;height:34px">${ic('dots')}</button>
    </div>
    <div class="pc-thumb"><div class="thumb-box" data-id="${p.id}">${badge}</div></div>
    <div class="pc-actions">${actHtml}</div>`;
  el.querySelector('input[type=checkbox]').addEventListener('change',e=>{ e.stopPropagation(); toggleSelect(p.id,e.target.checked); });
  el.querySelectorAll('[data-act]').forEach(b=>b.addEventListener('click',e=>{ e.stopPropagation(); pageAction(p.id,b.dataset.act,b); }));
  el.addEventListener('click',e=>{ if(e.target.closest('button,label,input')) return; if(el._draggedAt&&Date.now()-el._draggedAt<300) return; toggleSelect(p.id); });
  el.addEventListener('dblclick',e=>{ if(!e.target.closest('button,input')) openEditor(p.id); });
  el.addEventListener('keydown',e=>{ if(e.key==='Enter') openEditor(p.id); if(e.key===' '){e.preventDefault();toggleSelect(p.id);} });
  el.addEventListener('contextmenu',e=>{ if(e.target.closest('.pcard')) e.preventDefault(); });
  bindCardDrag(el,p); bindCardFileDrop(el,p);
  return el;
}
function pageAction(id,act,anchor){
  const i=idxOf(id); if(i<0) return;
  if(act==='edit') openEditor(id);
  else if(act==='replace'){ replaceTargetId=id; $('#fileReplace').click(); }
  else if(act==='remove') removePages([id]);
  else if(act==='left'||act==='up') movePage(id,-1);
  else if(act==='right'||act==='down') movePage(id,1);
  else if(act==='rotL') rotatePage(id,-90);
  else if(act==='rotR') rotatePage(id,90);
  else if(act==='duplicate') duplicatePage(id);
  else if(act==='menu') openPageMenu(id,anchor);
}
function openPageMenu(id,anchor){
  const isList=state.view==='list';
  const items=[
    {label:'Edit',icon:'pencil',fn:()=>openEditor(id)},
    {label:'Rotate left',icon:'rotL',fn:()=>rotatePage(id,-90)},
    {label:'Rotate right',icon:'rotR',fn:()=>rotatePage(id,90)},
    {label:'Replace',icon:'replace',fn:()=>pageAction(id,'replace')},
    {label:'Duplicate',icon:'pages',fn:()=>duplicatePage(id)},
    isList?{label:'Move up',icon:'arrowU',fn:()=>movePage(id,-1)}:{label:'Move left',icon:'arrowL',fn:()=>movePage(id,-1)},
    isList?{label:'Move down',icon:'arrowD',fn:()=>movePage(id,1)}:{label:'Move right',icon:'arrowR',fn:()=>movePage(id,1)},
    {label:'Remove',icon:'trash',fn:()=>removePages([id]),danger:true}];
  if(isMobile()) openSheet({title:pageLabel(id),body:sheetList(items)});
  else openPopover(anchor,items);
}
const pageLabel=id=>{ const i=idxOf(id); return i<0?'Page':`Page ${pad2(i)} · ${state.pages[i].fileName}`; };
function sheetList(items){ const w=document.createElement('div'); w.className='sheet-list';
  items.forEach(it=>{ const b=document.createElement('button'); b.className='sheet-item'+(it.danger?' danger':'');
    b.innerHTML=ic(it.icon)+`<span>${it.label}</span>`;
    b.addEventListener('click',()=>{ closeSheet(); it.fn(); }); w.appendChild(b); }); return w; }
function toggleSelect(id,on){ on===undefined? (state.selection.has(id)?state.selection.delete(id):state.selection.add(id))
    : (on?state.selection.add(id):state.selection.delete(id));
  const el=cardEls.get(id); if(el){ el.classList.toggle('selected',state.selection.has(id));
    el.querySelector('input').checked=state.selection.has(id); }
  updateSelectionUI(); }
function updateSelectionUI(){
  const n=state.selection.size;
  $('#bulkBar').hidden=n===0;
  $('#bulkSavePdf').hidden=n===0;
  $('#bulkRemove').hidden=n===0;
  if(n){ $('#bulkCount').textContent=`${n} selected`; }
  $('#selAll').checked = state.pages.length===0 || n===state.pages.length;
  const imgBtn=$('#btnSelImages');
  if(imgBtn){
    const hasImg=state.pages.some(p=>p.ptype==='image');
    const hasNonImg=state.pages.some(p=>p.ptype!=='image');
    imgBtn.hidden=!(hasImg&&hasNonImg);
  }
}

/* ---- page operations ---- */
function removePages(ids){
  if(!ids.length) return;
  const oldIdx=state.editingId?idxOf(state.editingId):-1;
  state.pages=state.pages.filter(p=>!ids.includes(p.id));
  ids.forEach(id=>state.selection.delete(id));
  pushHistory();
  if(state.editingId&&!state.pages.some(p=>p.id===state.editingId)){
    if(state.pages.length){
      state.editingId=state.pages[Math.min(Math.max(0,oldIdx),state.pages.length-1)].id;
      resetStageZoom(); setTool(''); selectedTextId=null; refreshEditor(); renderRail();
    } else closeEditor(true);
  }
  renderWorkspace();
  toast(`Removed ${ids.length} page${ids.length>1?'s':''}`,'info',{label:'Undo',fn:undo});
}
function movePage(id,dir){ const i=idxOf(id), j=i+dir; if(i<0||j<0||j>=state.pages.length) return;
  const [p]=state.pages.splice(i,1); state.pages.splice(j,0,p);
  pushHistory(); renderWorkspace(); if(state.editingId===id) updateEditorChrome(); }
function duplicatePage(id){ const i=idxOf(id); if(i<0) return;
  const p=state.pages[i], c=JSON.parse(JSON.stringify(p)); c.id=uid(); c.v=0;
  state.pages.splice(i+1,0,c); if(state.selection.has(id)) state.selection.add(c.id); pushHistory(); renderWorkspace(); toast('Page duplicated','ok'); }
function reorderPage(dragId,targetId,before){
  const from=idxOf(dragId), t=idxOf(targetId); if(from<0||t<0||dragId===targetId) return;
  const [p]=state.pages.splice(from,1);
  const to=idxOf(targetId)+(before?0:1);
  if(to===from){ state.pages.splice(from,0,p); return; }
  state.pages.splice(to,0,p);
  pushHistory(); renderWorkspace();
}
function rotatePage(id, angle){
  const p=state.pages.find(x=>x.id===id); if(!p) return;
  p.rot = ((p.rot||0) + angle + 360) % 360;
  if(Math.abs(angle)===90 || Math.abs(angle)===270){
    const t=p.w; p.w=p.h; p.h=t;
  }
  if(p.crop || p.texts.length || p.erasures.length){
    p.crop = null; p.texts = []; p.erasures = [];
    toast('Crop and edits were reset due to rotation');
  }
  pushHistory(); markDirty([p]);
  if(state.editingId===id) refreshEditor();
}

/* ---- drag to reorder (pointer-based, mouse + touch) ---- */
let drag=null;
function bindCardDrag(el,p){
  const grip=el.querySelector('[data-drag]');
  el.addEventListener('dragstart',e=>e.preventDefault());
  grip.addEventListener('pointerdown',e=>{ if(e.button!==0&&e.pointerType==='mouse') return; e.preventDefault(); startCardDrag(e,el,p); });
  let timer=null,sx=0,sy=0;
  el.addEventListener('pointerdown',e=>{
    if(e.target.closest('button,input,label,a')) return;
    if(e.pointerType==='mouse'){
      if(e.button!==0) return;
      sx=e.clientX; sy=e.clientY;
      const pid=e.pointerId;
      const onMove=mv=>{
        if(mv.pointerId!==pid) return;
        if(Math.hypot(mv.clientX-sx,mv.clientY-sy)>6){
          cleanup(); el._draggedAt=Date.now();
          startCardDrag(mv,el,p,sx,sy);
        }
      };
      const cleanup=()=>{
        window.removeEventListener('pointermove',onMove);
        window.removeEventListener('pointerup',cleanup);
        window.removeEventListener('pointercancel',cleanup);
      };
      window.addEventListener('pointermove',onMove);
      window.addEventListener('pointerup',cleanup);
      window.addEventListener('pointercancel',cleanup);
      return;
    }
    sx=e.clientX; sy=e.clientY;
    timer=setTimeout(()=>{ timer=null; startCardDrag(e,el,p); },330);
  });
  el.addEventListener('pointermove',e=>{ if(timer&&(Math.abs(e.clientX-sx)>9||Math.abs(e.clientY-sy)>9)){clearTimeout(timer);timer=null;} });
  ['pointerup','pointercancel'].forEach(ev=>el.addEventListener(ev,()=>{ if(timer){clearTimeout(timer);timer=null;} }));
}
function startCardDrag(e,el,p,startX,startY){
  if(drag) return;
  const r=el.getBoundingClientRect();
  const ax=startX??e.clientX, ay=startY??e.clientY;
  const ghost=el.cloneNode(true); ghost.id='dragGhost';
  ghost.style.width=r.width+'px'; document.body.appendChild(ghost);
  drag={id:p.id,pid:e.pointerId,ghost,el,ox:ax-r.left,oy:ay-r.top,target:null,before:true};
  el.classList.add('dragging'); document.body.classList.add('is-dragging');
  const prevent=ev=>ev.preventDefault();
  document.addEventListener('touchmove',prevent,{passive:false});
  const fromIdx=idxOf(p.id);
  const move=ev=>{
    if(ev.pointerId!==drag.pid) return;
    ghost.style.left=(ev.clientX-drag.ox)+'px'; ghost.style.top=(ev.clientY-drag.oy)+'px';
    if(ev.clientY<90) window.scrollBy(0,-16); else if(innerHeight-ev.clientY<90) window.scrollBy(0,16);
    ghost.style.display='none'; const under=document.elementFromPoint(ev.clientX,ev.clientY);
    ghost.style.display='';
    let card=under?.closest?.('.pcard');
    if(!card&&state.view==='list'){
      const cards=$$('#pageArea .pcard');
      const first=cards[0]?.getBoundingClientRect(), last=cards[cards.length-1]?.getBoundingClientRect();
      if(first&&ev.clientY<=first.top) card=cards[0];
      else if(last&&ev.clientY>=last.bottom) card=cards[cards.length-1];
      else card=cards.find(c=>{ const cr=c.getBoundingClientRect(); return ev.clientY>=cr.top-6&&ev.clientY<=cr.bottom+6; })||null;
    }
    $$('.pcard.drop-before,.pcard.drop-after').forEach(c=>c.classList.remove('drop-before','drop-after'));
    if(card&&card.dataset.id!==p.id){
      const cr=card.getBoundingClientRect(), tIdx=idxOf(card.dataset.id);
      const before= state.view==='grid' ? (ev.clientX-cr.left)<cr.width/2 : (ev.clientY-cr.top)<cr.height/2;
      const isNoOp=(tIdx===fromIdx+1&&before)||(tIdx===fromIdx-1&&!before);
      if(!isNoOp){
        card.classList.add(before?'drop-before':'drop-after'); drag.target=card.dataset.id; drag.before=before;
      } else drag.target=null;
    }
    else drag.target=null;
  };
  const up=ev=>{
    if(ev.pointerId!==drag.pid) return;
    document.removeEventListener('touchmove',prevent);
    window.removeEventListener('pointermove',move); window.removeEventListener('pointerup',up); window.removeEventListener('pointercancel',up);
    ghost.remove(); el.classList.remove('dragging'); document.body.classList.remove('is-dragging');
    el._draggedAt=Date.now();
    $$('.pcard.drop-before,.pcard.drop-after').forEach(c=>c.classList.remove('drop-before','drop-after'));
    if(drag.target) reorderPage(drag.id,drag.target,drag.before);
    drag=null;
  };
  window.addEventListener('pointermove',move); window.addEventListener('pointerup',up); window.addEventListener('pointercancel',up);
  move(e);
}
/* drop files onto a card = replace */
function bindCardFileDrop(el,p){
  el.addEventListener('dragover',e=>{ if([...e.dataTransfer.types].includes('Files')){ e.preventDefault(); e.stopPropagation(); el.classList.add('file-target'); } });
  el.addEventListener('dragleave',()=>el.classList.remove('file-target'));
  el.addEventListener('drop',e=>{ e.preventDefault(); e.stopPropagation(); el.classList.remove('file-target');
    hideVeil(); if(e.dataTransfer.files.length) handleReplaceFiles(e.dataTransfer.files,p.id); });
}

/* ================= REPLACE ================= */
async function handleReplaceFiles(files,targetId){
  const t=idxOf(targetId); if(t<0) return;
  showLoader('Preparing replacement…');
  const temp=[];
  for(const f of files){
    const ext=(f.name.split('.').pop()||'').toLowerCase();
    try{
      if(ext==='pdf'||f.type==='application/pdf'){
        const doc=await openPdfDocument(f);
        pdfSeq++;
        for(let i=1;i<=doc.numPages;i++){ const pg=await doc.getPage(i), vp=pg.getViewport({scale:1});
          pg.cleanup?.();
          temp.push(makePage(regSrc({kind:'pdf',doc,pageNum:i}),vp.width,vp.height,
            {ptype:'pdf',fileName:f.name,tag:`PDF ${pad2(pdfSeq-1)} · Page ${i}`})); }
      } else { const {img,w,h}=await decodeImage(f);
        temp.push(makePage(regSrc({kind:'image',img,w,h}),w,h,{ptype:'image',fileName:f.name,tag:'Image'})); }
    }catch(e){ toast(`Couldn't use “${f.name}” — ${e.message||'unsupported file.'}`,'err'); }
  }
  hideLoader();
  if(!temp.length) return;
  const finish=pages=>{ const wasSel=state.selection.delete(targetId); state.pages.splice(t,1,...pages);
    if(wasSel) pages.forEach(p=>state.selection.add(p.id)); pushHistory(); renderWorkspace();
    toast(`Page replaced with ${pages.length} page${pages.length>1?'s':''}`,'ok');
    if(state.editingId===targetId){ state.editingId=pages[0].id; resetStageZoom(); refreshEditor(); renderRail(); } };
  if(temp.length>1) openPicker(temp,finish); else finish(temp);
}
function openPicker(temp,done){
  const grid=$('#pickerGrid'); grid.innerHTML=''; const sel=new Set(temp.map(p=>p.id));
  temp.forEach((p,i)=>{ const d=document.createElement('div'); d.className='pick on'; d.tabIndex=0;
    d.innerHTML=`<span class="ptick">${ic('check')}</span><span class="pn">${i+1}</span>`;
    composePage(p,200).then(cv=>d.prepend(cv)).catch(()=>{});
    const tog=()=>{ sel.has(p.id)?sel.delete(p.id):sel.add(p.id); d.classList.toggle('on',sel.has(p.id));
      $('#pickAll').checked=sel.size===temp.length; upd(); };
    d.addEventListener('click',tog); d.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();tog();}});
    grid.appendChild(d); });
  const upd=()=>$('#pickConfirm').textContent=`Use ${sel.size} page${sel.size===1?'':'s'}`; upd();
  $('#pickAll').onchange=e=>{ sel.clear(); if(e.target.checked) temp.forEach(p=>sel.add(p.id));
    [...grid.children].forEach((d,i)=>d.classList.toggle('on',sel.has(temp[i].id))); upd(); };
  $('#pickConfirm').onclick=()=>{ hideModal('#pickerModal'); done(temp.filter(p=>sel.has(p.id))); };
  showModal('#pickerModal');
}

/* ================= EDITOR ================= */
const layer=$('#layer'), mainCanvas=$('#mainCanvas'), eraseCanvas=$('#eraseCanvas');
let dispW=0,dispH=0,dpr=1, renderQueued=false, cropQuad=null, cropAspect=0;
let edZoom=1, edPanX=0, edPanY=0;
const textBoxEls=new Map();

function applyStageTransform(animate=false){
  const stageEl=$('#edStage'), wrapEl=$('#canvasWrap');
  if(!stageEl||!wrapEl) return;
  edZoom=clamp(edZoom,1,4);
  if(edZoom<=1.02){ edZoom=1; edPanX=0; edPanY=0; }
  else {
    const sw=Math.max(80,stageEl.clientWidth-28), sh=Math.max(80,stageEl.clientHeight-28);
    const maxX=Math.max(0,(dispW*edZoom-sw)/2+12), maxY=Math.max(0,(dispH*edZoom-sh)/2+12);
    edPanX=clamp(edPanX,-maxX,maxX); edPanY=clamp(edPanY,-maxY,maxY);
  }
  wrapEl.style.transition=animate?'transform .18s var(--ease)':'none';
  wrapEl.style.transform=(edZoom===1&&!edPanX&&!edPanY)?'':`translate3d(${edPanX}px, ${edPanY}px, 0) scale(${edZoom})`;
}
function resetStageZoom(animate=false){ edZoom=1; edPanX=0; edPanY=0; applyStageTransform(animate); }

function openEditor(id){
  if(!state.pages.some(p=>p.id===id)) return;
  state.editingId=id; $('#editor').hidden=false; document.body.style.overflow='hidden';
  resetStageZoom(); setTool(''); selectedTextId=null;
  renderRail(); refreshEditor();
  $('#mbEdit')?.classList.add('on');
}
function closeEditor(silent){
  setTool(''); closeSheet();
  resetStageZoom();
  $('#editor').hidden=true; state.editingId=null; document.body.style.overflow='';
  $('#mbEdit')?.classList.remove('on');
  textBoxEls.clear(); removeCropBox();
  if(!silent) renderWorkspace();
}
function refreshEditor(){
  const p=currentPage(); if(!p) return;
  updateEditorChrome(); layoutEditor(); renderEditorCanvas();
  syncAdjust(); syncTextPanel();
}
function updateEditorChrome(){
  const p=currentPage(); if(!p) return; const i=idxOf(p.id);
  $('#edTitle').textContent=`Page ${pad2(i)}`;
  $('#edSub').textContent=`${p.fileName} · ${p.tag}`;
  $('#edPrev').disabled=i===0; $('#edNext').disabled=i===state.pages.length-1;
  $$('.rail-item').forEach(r=>r.classList.toggle('on',r.dataset.id===p.id));
  $('#edRail .rail-item.on')?.scrollIntoView({inline:'nearest',block:'nearest'});
}
function layoutEditor(){
  const p=currentPage(); if(!p) return;
  const stage=$('#edStage'), crop=cropOf(p);
  const aspect=(crop.w*p.w)/(crop.h*p.h);
  const availW=stage.clientWidth-36, availH=stage.clientHeight-36;
  dispW=clamp(Math.min(availW,availH*aspect),140,2200); dispH=dispW/aspect;
  dpr=Math.min(devicePixelRatio||1,2);
  mainCanvas.style.width=dispW+'px'; mainCanvas.style.height=dispH+'px';
  const wrap=$('#canvasWrap'); wrap.style.width=dispW+'px'; wrap.style.height=dispH+'px';
  eraseCanvas.width=Math.round(dispW*dpr); eraseCanvas.height=Math.round(dispH*dpr);
  eraseCanvas.style.width=dispW+'px'; eraseCanvas.style.height=dispH+'px';
}
async function renderEditorCanvas(){
  const p=currentPage(); if(!p) return;
  if(renderQueued) return; renderQueued=true;
  requestAnimationFrame(async()=>{ renderQueued=false;
    try{ const cv=await composePage(p,Math.round(dispW*dpr),{text:false,erase:false});
      mainCanvas.width=cv.width; mainCanvas.height=cv.height;
      mainCanvas.style.width=dispW+'px'; mainCanvas.style.height=dispH+'px';
      mainCanvas.getContext('2d').drawImage(cv,0,0);
      drawEraseOverlay(); positionTextBoxes();
    }catch(e){} });
}
function drawEraseOverlay(){
  const p=currentPage(); if(!p) return;
  const ctx=eraseCanvas.getContext('2d'); ctx.clearRect(0,0,eraseCanvas.width,eraseCanvas.height);
  const crop=cropOf(p);
  ctx.save(); ctx.scale(eraseCanvas.width/dispW,eraseCanvas.height/dispH);
  for(const st of p.erasures) drawStroke(ctx,st,dispW,dispH,crop);
  ctx.restore();
}
/* ---- tools ---- */
function setTool(t){
  const prevTool = state.tool;
  if(prevTool==='crop'&&t!=='crop') removeCropBox();
  state.tool=t; layer.dataset.tool=t;
  $('#secCrop').hidden=t!=='crop'; $('#secText').hidden=t!=='text'; $('#secErase').hidden=t!=='erase'; $('#secPgNum').hidden=t!=='pgnum';
  $$('.tool-btn').forEach(b=>b.classList.toggle('on',b.dataset.tool===t));
  eraseCanvas.style.pointerEvents=t==='erase'?'none':'';
  const secMap={crop:'#secCrop',text:'#secText',erase:'#secErase',pgnum:'#secPgNum'};
  if(secMap[t]) $(secMap[t])?.scrollIntoView({block:'nearest',behavior:'smooth'});
  if(t!=='erase') hideEraseCursor();
  if(t==='crop') initCropBox();
  if(t!=='text'){ selectedTextId=null; positionTextBoxes(); syncTextPanel(); }
  else {
    const p = currentPage();
    if(p) {
      if(prevTool !== 'text' && p.texts.length === 0) addTextBox(0.5, 0.42);
      else if(prevTool === 'text') addTextBox(0.5, 0.42);
    }
  }
}
/* ---- crop ---- */
const CROP_PRESETS=[['Free',0],['Original','orig'],['1:1',1],['4:3',4/3],['3:4',3/4],['16:9',16/9],['A4',210/297],['Letter',8.5/11]];
const CROP_CORNERS=['tl','tr','br','bl'];
const CROP_MIDS=[['tm','tl','tr'],['rm','tr','br'],['bm','br','bl'],['lm','bl','tl']];
const quadFromRect=r=>({tl:{x:r.x,y:r.y},tr:{x:r.x+r.w,y:r.y},br:{x:r.x+r.w,y:r.y+r.h},bl:{x:r.x,y:r.y+r.h}});
const cloneQuad=q=>({tl:{...q.tl},tr:{...q.tr},br:{...q.br},bl:{...q.bl}});
function quadBounds(q){
  const xs=[q.tl.x,q.tr.x,q.br.x,q.bl.x], ys=[q.tl.y,q.tr.y,q.br.y,q.bl.y];
  const minX=Math.min(...xs), maxX=Math.max(...xs), minY=Math.min(...ys), maxY=Math.max(...ys);
  return {x:minX,y:minY,w:maxX-minX,h:maxY-minY};
}
function isValidQuad(q){
  const pts=[q.tl,q.tr,q.br,q.bl];
  for(let i=0;i<4;i++){
    const a=pts[i], b=pts[(i+1)%4], c=pts[(i+2)%4];
    if((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)<=150) return false;
    if(Math.hypot(b.x-a.x,b.y-a.y)<20) return false;
  }
  return true;
}
function initCropBox(){
  removeCropBox();
  const ov=document.createElement('div'); ov.id='cropOverlay';
  ov.innerHTML=`<svg class="crop-svg" preserveAspectRatio="none">
    <path class="crop-mask" fill-rule="evenodd"></path>
    <line class="crop-grid" data-g="h1"></line><line class="crop-grid" data-g="h2"></line>
    <line class="crop-grid" data-g="v1"></line><line class="crop-grid" data-g="v2"></line>
    <polygon class="crop-poly"></polygon>
    <polygon class="crop-hit" data-h="move"></polygon>
  </svg>`+
  CROP_CORNERS.map(h=>`<div class="cp cp-corner" data-h="${h}" aria-label="Corner ${h}"></div>`).join('')+
  CROP_MIDS.map(([h])=>`<div class="cp cp-mid" data-h="${h}" aria-label="Edge midpoint ${h}"></div>`).join('');
  layer.appendChild(ov);
  cropQuad=quadFromRect({x:0,y:0,w:dispW,h:dispH}); cropAspect=0;
  paintCropBox();
  ov.addEventListener('pointerdown',cropDown);
  $$('#cropPresets .preset').forEach(b=>b.classList.toggle('on',b.dataset.a==='0'));
}
function removeCropBox(){ $('#cropOverlay')?.remove(); cropQuad=null; }
function paintCropBox(){
  const ov=$('#cropOverlay'); if(!ov||!cropQuad) return;
  const {tl,tr,br,bl}=cropQuad;
  const pts=`${tl.x},${tl.y} ${tr.x},${tr.y} ${br.x},${br.y} ${bl.x},${bl.y}`;
  ov.querySelector('.crop-poly').setAttribute('points',pts);
  ov.querySelector('.crop-hit').setAttribute('points',pts);
  ov.querySelector('.crop-mask').setAttribute('d',
    `M-9999 -9999 H19999 V19999 H-9999 Z M${tl.x} ${tl.y} L${tr.x} ${tr.y} L${br.x} ${br.y} L${bl.x} ${bl.y} Z`);
  const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  const setL=(k,a,b)=>{ const l=ov.querySelector(`[data-g="${k}"]`);
    l.setAttribute('x1',a.x); l.setAttribute('y1',a.y); l.setAttribute('x2',b.x); l.setAttribute('y2',b.y); };
  setL('h1',lerp(tl,bl,1/3),lerp(tr,br,1/3)); setL('h2',lerp(tl,bl,2/3),lerp(tr,br,2/3));
  setL('v1',lerp(tl,tr,1/3),lerp(bl,br,1/3)); setL('v2',lerp(tl,tr,2/3),lerp(bl,br,2/3));
  const pos=(h,pt)=>{ const el=ov.querySelector(`.cp[data-h="${h}"]`); el.style.left=pt.x+'px'; el.style.top=pt.y+'px'; };
  CROP_CORNERS.forEach(h=>pos(h,cropQuad[h]));
  CROP_MIDS.forEach(([h,a,b])=>pos(h,{x:(cropQuad[a].x+cropQuad[b].x)/2,y:(cropQuad[a].y+cropQuad[b].y)/2}));
}
function cropDown(e){
  const tgt=e.target.closest('[data-h]'); if(!tgt) return;
  e.preventDefault(); e.stopPropagation();
  const p=currentPage(); if(!p||!cropQuad) return;
  const h=tgt.dataset.h, start=cloneQuad(cropQuad), sx=e.clientX, sy=e.clientY;
  const ov=$('#cropOverlay'); ov.setPointerCapture(e.pointerId);
  const move=ev=>{
    const dx=(ev.clientX-sx)/edZoom, dy=(ev.clientY-sy)/edZoom;
    if(h==='move'){ cropQuad=moveQuad(start,dx,dy); }
    else if(cropAspect){
      const map={tl:'nw',tr:'ne',br:'se',bl:'sw',tm:'n',rm:'e',bm:'s',lm:'w'};
      cropQuad=quadFromRect(computeCropRect(map[h],quadBounds(start),dx,dy,cropAspect));
    } else {
      cropQuad=updateFreeQuad(h,start,dx,dy);
    }
    paintCropBox();
  };
  const up=()=>{ ov?.removeEventListener('pointermove',move); ov?.removeEventListener('pointerup',up); ov?.removeEventListener('pointercancel',up); };
  ov.addEventListener('pointermove',move); ov.addEventListener('pointerup',up); ov.addEventListener('pointercancel',up);
}
function moveQuad(s,dx,dy){
  const b=quadBounds(s);
  const cdx=clamp(dx,-b.x,dispW-(b.x+b.w)), cdy=clamp(dy,-b.y,dispH-(b.y+b.h));
  const out=cloneQuad(s);
  CROP_CORNERS.forEach(k=>{ out[k].x+=cdx; out[k].y+=cdy; });
  return out;
}
function updateFreeQuad(h,s,dx,dy){
  const mid=CROP_MIDS.find(m=>m[0]===h);
  if(mid){
    const [,k1,k2]=mid, p1=s[k1], p2=s[k2];
    const cdx=clamp(dx,-Math.min(p1.x,p2.x),dispW-Math.max(p1.x,p2.x));
    const cdy=clamp(dy,-Math.min(p1.y,p2.y),dispH-Math.max(p1.y,p2.y));
    for(const [tx,ty] of [[cdx,cdy],[cdx,0],[0,cdy]]){
      const cand=cloneQuad(s);
      cand[k1].x+=tx; cand[k1].y+=ty; cand[k2].x+=tx; cand[k2].y+=ty;
      if(isValidQuad(cand)) return cand;
    }
    return cropQuad;
  }
  const tx=clamp(s[h].x+dx,0,dispW), ty=clamp(s[h].y+dy,0,dispH);
  for(const [nx,ny] of [[tx,ty],[tx,cropQuad[h].y],[cropQuad[h].x,ty]]){
    const cand=cloneQuad(s); cand[h].x=nx; cand[h].y=ny;
    if(isValidQuad(cand)) return cand;
  }
  return cropQuad;
}
function computeCropRect(h,s,dx,dy,A){
  let L=s.x,T=s.y,R=s.x+s.w,B=s.y+s.h;
  if(h.includes('w')) L=s.x+dx; if(h.includes('e')) R=s.x+s.w+dx;
  if(h.includes('n')) T=s.y+dy; if(h.includes('s')) B=s.y+s.h+dy;
  L=clamp(L,0,dispW); R=clamp(R,0,dispW); T=clamp(T,0,dispH); B=clamp(B,0,dispH);
  if(R-L<24){ h.includes('w')?L=R-24:R=L+24; } if(B-T<24){ h.includes('n')?T=B-24:B=T+24; }
  if(A){
    const corner=h.length===2;
    if(corner){
      let w=R-L, ht=w/A;
      if(h==='se'){
        if(T+ht>dispH){ ht=dispH-T; w=ht*A; }
        R=L+w; B=T+ht;
      } else if(h==='nw'){
        ht=B-T; w=ht*A;
        if(R-w<0){ w=R; ht=w/A; }
        if(B-ht<0){ ht=B; w=ht*A; }
        L=R-w; T=B-ht;
      } else if(h==='ne'){
        if(B-ht<0){ ht=B; w=ht*A; }
        R=L+w; T=B-ht;
      } else if(h==='sw'){
        ht=B-T; w=ht*A;
        if(R-w<0){ w=R; ht=w/A; }
        if(T+ht>dispH){ ht=dispH-T; w=ht*A; }
        L=R-w; B=T+ht;
      }
    } else if(h==='e'||h==='w'){
      const cy=(T+B)/2; let w=R-L, ht=w/A;
      if(ht>dispH){ ht=dispH; w=ht*A; if(h==='w') L=R-w; else R=L+w; }
      T=cy-ht/2; B=cy+ht/2;
      if(T<0){ B-=T; T=0; } if(B>dispH){ T-=B-dispH; B=dispH; }
    } else {
      const cx=(L+R)/2; let ht=B-T, w=ht*A;
      if(w>dispW){ w=dispW; ht=w/A; if(h==='n') T=B-ht; else B=T+ht; }
      L=cx-w/2; R=cx+w/2;
      if(L<0){ R-=L; L=0; } if(R>dispW){ L-=R-dispW; R=dispW; }
    }
  }
  return {x:L,y:T,w:Math.max(24,R-L),h:Math.max(24,B-T)};
}
function warpQuadToCanvas(srcCv,q,outW,outH){
  const sw=srcCv.width, sh=srcCv.height;
  const src=srcCv.getContext('2d').getImageData(0,0,sw,sh).data;
  const outCv=document.createElement('canvas'); outCv.width=outW; outCv.height=outH;
  const outCtx=outCv.getContext('2d'), outImg=outCtx.createImageData(outW,outH), dst=outImg.data;
  const x0=q.tl.x, y0=q.tl.y, x1=q.tr.x, y1=q.tr.y, x2=q.br.x, y2=q.br.y, x3=q.bl.x, y3=q.bl.y;
  const dx1=x1-x2, dy1=y1-y2, dx2=x3-x2, dy2=y3-y2;
  const sx=x0-x1+x2-x3, sy=y0-y1+y2-y3;
  let a,b,c,d,e,f,g,h;
  if(Math.abs(sx)<1e-6&&Math.abs(sy)<1e-6){
    a=x1-x0; b=x3-x0; c=x0; d=y1-y0; e=y3-y0; f=y0; g=0; h=0;
  } else {
    const det=dx1*dy2-dx2*dy1||1e-9;
    g=(sx*dy2-dx2*sy)/det; h=(dx1*sy-sx*dy1)/det;
    a=x1-x0+g*x1; b=x3-x0+h*x3; c=x0;
    d=y1-y0+g*y1; e=y3-y0+h*y3; f=y0;
  }
  for(let py=0;py<outH;py++){
    const v=(py+0.5)/outH;
    for(let px=0;px<outW;px++){
      const u=(px+0.5)/outW, den=g*u+h*v+1;
      const sxp=clamp((a*u+b*v+c)/den,0,sw-1), syp=clamp((d*u+e*v+f)/den,0,sh-1);
      const ix=Math.min(sxp|0,sw-1), iy=Math.min(syp|0,sh-1);
      const ix1=Math.min(ix+1,sw-1), iy1=Math.min(iy+1,sh-1);
      const fx=sxp-ix, fy=syp-iy;
      const i00=(iy*sw+ix)*4, i10=(iy*sw+ix1)*4, i01=(iy1*sw+ix)*4, i11=(iy1*sw+ix1)*4;
      const w00=(1-fx)*(1-fy), w10=fx*(1-fy), w01=(1-fx)*fy, w11=fx*fy;
      const di=(py*outW+px)*4;
      dst[di]=src[i00]*w00+src[i10]*w10+src[i01]*w01+src[i11]*w11;
      dst[di+1]=src[i00+1]*w00+src[i10+1]*w10+src[i01+1]*w01+src[i11+1]*w11;
      dst[di+2]=src[i00+2]*w00+src[i10+2]*w10+src[i01+2]*w01+src[i11+2]*w11;
      dst[di+3]=src[i00+3]*w00+src[i10+3]*w10+src[i01+3]*w01+src[i11+3]*w11;
    }
  }
  outCtx.putImageData(outImg,0,0);
  return outCv;
}
async function applyCrop(){
  const p=currentPage(); if(!p||!cropQuad) return;
  const {tl,tr,br,bl}=cropQuad, cur=cropOf(p);
  const isRect=Math.abs(tl.x-bl.x)<1.5&&Math.abs(tr.x-br.x)<1.5&&Math.abs(tl.y-tr.y)<1.5&&Math.abs(bl.y-br.y)<1.5;
  if(isRect){
    const b=quadBounds(cropQuad);
    const nx=cur.x+(b.x/dispW)*cur.w, ny=cur.y+(b.y/dispH)*cur.h;
    const nw=(b.w/dispW)*cur.w, nh=(b.h/dispH)*cur.h;
    if(nw>=0.999*cur.w&&nh>=0.999*cur.h&&b.x<=1&&b.y<=1){ setTool(''); return; }
    p.crop={x:nx,y:ny,w:nw,h:nh}; pushHistory(); setTool(''); markDirty([p]); return;
  }
  showLoader('Cropping page…'); await tick();
  try{
    const base=await getRotatedBase(p,getSrc(p.srcId),2400), s=base.width/p.w;
    const ox=cur.x*p.w*s, oy=cur.y*p.h*s, ow=cur.w*p.w*s, oh=cur.h*p.h*s;
    const qSrc={
      tl:{x:ox+(tl.x/dispW)*ow,y:oy+(tl.y/dispH)*oh},
      tr:{x:ox+(tr.x/dispW)*ow,y:oy+(tr.y/dispH)*oh},
      br:{x:ox+(br.x/dispW)*ow,y:oy+(br.y/dispH)*oh},
      bl:{x:ox+(bl.x/dispW)*ow,y:oy+(bl.y/dispH)*oh}
    };
    const rw=Math.max(Math.hypot(qSrc.tr.x-qSrc.tl.x,qSrc.tr.y-qSrc.tl.y),Math.hypot(qSrc.br.x-qSrc.bl.x,qSrc.br.y-qSrc.bl.y));
    const rh=Math.max(Math.hypot(qSrc.bl.x-qSrc.tl.x,qSrc.bl.y-qSrc.tl.y),Math.hypot(qSrc.br.x-qSrc.tr.x,qSrc.br.y-qSrc.tr.y));
    const sc=Math.min(1,2400/Math.max(rw,rh,1));
    const outW=Math.max(24,Math.round(rw*sc)), outH=Math.max(24,Math.round(rh*sc));
    const warped=warpQuadToCanvas(base,qSrc,outW,outH);
    if(!p.preWarp) p.preWarp={srcId:p.srcId,w:p.w,h:p.h,crop:p.crop,rot:p.rot};
    p.srcId=regSrc({kind:'image',img:warped,w:outW,h:outH});
    p.w=outW; p.h=outH; p.crop=null; p.rot=0;
    if(p.texts.length||p.erasures.length){ p.texts=[]; p.erasures=[]; }
    pushHistory(); setTool(''); markDirty([p]);
  }finally{ hideLoader(); }
}
function resetCrop(){ const p=currentPage(); if(!p) return;
  let changed=false;
  if(p.preWarp){
    p.srcId=p.preWarp.srcId; p.w=p.preWarp.w; p.h=p.preWarp.h; p.crop=p.preWarp.crop; p.rot=p.preWarp.rot;
    p.preWarp=null; changed=true;
  }
  if(p.crop){ p.crop=null; changed=true; }
  if(changed){ pushHistory(); markDirty([p]); }
  setTool(''); }

/* ---- adjustments ---- */
let activeAdj = 'bright', activeAdjTab = 'bright', fltPrevSeq = 0, fltPrevKey = '';
const PDF_FILTERS = [
  ['none','Original'],['clear','Clear Scan'],['sharp','Sharp Text'],['bw','B&W Clean'],
  ['gray','Gray Clean'],['whiten','Whiten BG'],['ink','Ink Boost'],['invert','Invert']
];
async function renderFilterPreviews(){
  const p = currentPage(); if(!p || activeAdjTab !== 'filters') return;
  const key = `${p.id}|${p.srcId}|${p.bright}|${p.contrast}|${p.sharp||0}|${p.dark}|${p.hue}|${p.rot||0}|${JSON.stringify(p.crop||null)}`;
  if(fltPrevKey === key) return;
  const seq = ++fltPrevSeq;
  try{
    const base = await composePage({...p, filter:'none', sharp:0}, 84, {text:false, erase:false});
    if(seq !== fltPrevSeq || currentPage()?.id !== p.id) return;
    fltPrevKey = key;
    $$('#adjPaneFilters .flt-btn').forEach(b => {
      const cv = b.querySelector('canvas'); if(!cv) return;
      cv.width = base.width; cv.height = base.height;
      const ctx = cv.getContext('2d');
      ctx.drawImage(base, 0, 0);
      const fk = b.dataset.filter;
      if(fk !== 'none' || p.sharp > 0) applyPdfFilter(ctx, cv.width, cv.height, fk, p.sharp || 0);
    });
  }catch(e){}
}
const ADJ_MODES = [
  ['bright','sun','Brightness'],
  ['contrast','contrast','Contrast'],
  ['sharp','sharp','Sharpness'],
  ['dark','moon','Darkness'],
  ['hue','sparkle','Hue']
];
function buildAdjust(){
  $('#secAdjust').innerHTML='<h4>Adjust</h4>' +
    `<div class="seg adj-tabs" role="tablist" aria-label="Adjust tabs">
      <button type="button" class="adj-tab on" data-tab="bright" role="tab" aria-selected="true">Bright</button>
      <button type="button" class="adj-tab" data-tab="filters" role="tab" aria-selected="false">Filters</button>
    </div>` +
    `<div id="adjPaneBright">
      <div class="adj-modes">` +
        ADJ_MODES.map(([k,icn,lab])=>`<button type="button" class="btn btn-sec btn-sm adj-mode-btn" data-mode="${k}">${ic(icn)}<span>${lab}</span></button>`).join('') +
      `</div>
      <div class="adj-row" style="margin-bottom:0;">
        <div class="adj-head">
          <span class="adj-label" id="adj-main-label" style="display:flex;align-items:center;gap:6px;"></span>
          <span class="adj-val" id="adj-main-val">0</span>
          <button type="button" class="mini-reset" id="adj-main-reset">Reset</button>
        </div>
        <input type="range" min="-100" max="100" value="0" step="1" id="adj-main-slider">
      </div>
    </div>` +
    `<div id="adjPaneFilters" hidden>
      <div class="flt-grid">` +
        PDF_FILTERS.map(([k,lab])=>`<button type="button" class="flt-btn" data-filter="${k}"><span class="flt-thumb"><canvas></canvas></span><span class="flt-lbl">${lab}</span></button>`).join('') +
      `</div>
      <button type="button" class="btn btn-primary btn-sm btn-block" id="fltApplyAll" style="margin-top:12px"></button>
    </div>`;

  $$('.adj-tab').forEach(b => b.addEventListener('click', () => {
    activeAdjTab = b.dataset.tab; syncAdjust();
  }));

  const slider = $('#adj-main-slider');
  $$('.adj-mode-btn').forEach(b => {
    b.addEventListener('click', () => { activeAdj = b.dataset.mode; syncAdjust(); });
  });
  slider.addEventListener('input', () => {
    const p = currentPage(); if(!p) return;
    p[activeAdj] = +slider.value;
    $('#adj-main-val').textContent = (activeAdj !== 'sharp' && slider.value > 0 ? '+' : '') + slider.value;
    renderEditorCanvas(); markDirty([p]);
  });
  slider.addEventListener('change', () => pushHistory());
  $('#adj-main-reset').addEventListener('click', () => {
    const p = currentPage(); if(!p) return;
    p[activeAdj] = 0;
    syncAdjust(); renderEditorCanvas(); markDirty([p]); pushHistory();
  });

  const fltGrid = $('#adjPaneFilters .flt-grid');
  let fgDown = false, fgStartX = 0, fgScroll = 0, fgDragged = false;
  fltGrid.addEventListener('pointerdown', e => {
    if(e.pointerType !== 'mouse' || e.button !== 0) return;
    fgDown = true; fgStartX = e.clientX; fgScroll = fltGrid.scrollLeft; fgDragged = false;
  });
  window.addEventListener('pointermove', e => {
    if(!fgDown) return;
    const dx = e.clientX - fgStartX;
    if(Math.abs(dx) > 5) fgDragged = true;
    if(fgDragged) fltGrid.scrollLeft = fgScroll - dx;
  });
  window.addEventListener('pointerup', () => { fgDown = false; });

  $$('.flt-btn').forEach(b => b.addEventListener('click', () => {
    if(fgDragged){ fgDragged = false; return; }
    const p = currentPage(); if(!p) return;
    p.filter = b.dataset.filter;
    b.scrollIntoView({inline:'nearest', block:'nearest'});
    syncAdjust(); renderEditorCanvas(); markDirty([p]); pushHistory();
  }));
  $('#fltApplyAll').addEventListener('click', () => {
    const p = currentPage(); if(!p || !state.pages.length) return;
    const f = p.filter || 'none';
    state.pages.forEach(pg => { pg.filter = f; });
    pushHistory(); markDirty(state.pages);
    const lbl = (PDF_FILTERS.find(x => x[0] === f) || [,'Original'])[1];
    toast(`Applied “${lbl}” to all ${state.pages.length} page${state.pages.length===1?'':'s'}`,'ok');
  });
}
function syncAdjust(){
  const p = currentPage(); if(!p) return;
  $$('.adj-tab').forEach(b => {
    const on = b.dataset.tab === activeAdjTab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  $('#adjPaneBright').hidden = activeAdjTab !== 'bright';
  $('#adjPaneFilters').hidden = activeAdjTab !== 'filters';

  $$('.adj-mode-btn').forEach(b => {
    const isAct = b.dataset.mode === activeAdj;
    b.classList.toggle('btn-sec', !isAct);
    b.classList.toggle('btn-primary', isAct);
  });
  const modeData = ADJ_MODES.find(m => m[0] === activeAdj);
  if(modeData){
    $('#adj-main-label').innerHTML = `${ic(modeData[1])} ${modeData[2]}`;
    const svg = $('#adj-main-label svg');
    if(svg){ svg.style.width = '15px'; svg.style.height = '15px'; }
  }
  const slider = $('#adj-main-slider');
  slider.min = activeAdj === 'sharp' ? 0 : -100;
  slider.max = 100;
  const val = p[activeAdj] || 0;
  slider.value = val;
  $('#adj-main-val').textContent = (activeAdj !== 'sharp' && val > 0 ? '+' : '') + val;

  const curF = p.filter || 'none';
  $$('.flt-btn').forEach(b => b.classList.toggle('on', b.dataset.filter === curF));
  const fltAll = $('#fltApplyAll');
  if(fltAll){
    const lbl = (PDF_FILTERS.find(x => x[0] === curF) || [,'Original'])[1];
    fltAll.innerHTML = `${ic('check')} Apply “${lbl}” to all pages (${state.pages.length})`;
    fltAll.disabled = state.pages.length <= 1;
  }
  if(activeAdjTab === 'filters'){
    renderFilterPreviews();
    $('#adjPaneFilters .flt-btn.on')?.scrollIntoView({inline:'nearest', block:'nearest'});
  }
}

/* ---- text ---- */
function buildTextControls(host){
  host.innerHTML=`
    <div class="ctl-row"><label for="txFont">Font</label>
      <select id="txFont" style="flex:1">${FONTS.map(f=>`<option>${f.name}</option>`).join('')}</select></div>
    <div class="ctl-row"><label for="txSize">Size</label>
      <input type="range" id="txSize" min="10" max="160" value="30" style="flex:1"><input class="num-in" id="txSizeNum" type="number" min="6" max="300" value="30"></div>
    <div class="ctl-row"><label>Style</label><div class="seg-mini">
      <button id="txBold" aria-label="Bold" style="font-weight:800">B</button>
      <button id="txItalic" aria-label="Italic" style="font-style:italic;font-family:Georgia">I</button>
      <button id="txUnder" aria-label="Underline" style="text-decoration:underline">U</button></div></div>
    <div class="ctl-row"><label>Align</label><div class="seg-mini">
      <button id="txAl" aria-label="Align left"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 6h16M4 12h10M4 18h14"/></svg></button>
      <button id="txAc" aria-label="Align center"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 6h16M7 12h10M5 18h14"/></svg></button>
      <button id="txAr" aria-label="Align right"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 6h16M10 12h10M6 18h14"/></svg></button></div></div>
    <div class="ctl-row"><label>Color</label>
      <button type="button" class="btn btn-sec btn-sm tx-clr-btn" id="txColorBtn" aria-expanded="false">
        <span class="tx-clr-dot" id="txColorDot"></span>
        <span id="txColorLbl">Solid</span>
      </button>
    </div>
    <div class="tx-clr-pop" id="txColorPop" hidden>
      <div class="seg-mini" style="margin-bottom:10px">
        <button type="button" id="txModeSolid" class="on" style="flex:1">Solid</button>
        <button type="button" id="txModeGrad" style="flex:1">Gradient</button>
      </div>
      <div id="txSolidPane">
        <div class="swatches" id="txSwatches">
          ${['#171b26','#ffffff','#d8443c','#2743e3','#e8960c'].map(c=>`<button class="sw" data-c="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join('')}
          <span class="sw custom" title="Custom color"><input type="color" id="txColor" value="#171b26" aria-label="Custom text color"></span>
        </div>
      </div>
      <div id="txGradPane" hidden>
        <div class="swatches" id="txGrads" style="margin-bottom:10px">
          ${[['#2743e3','#8b5cf6',90],['#f97316','#ec4899',90],['#10b981','#0ea5e9',90],['#ef4444','#f59e0b',135]].map(([c1,c2,deg])=>
            `<button class="sw" data-g1="${c1}" data-g2="${c2}" data-gd="${deg}" style="background:linear-gradient(${deg}deg,${c1},${c2})" aria-label="Gradient ${c1} to ${c2}"></button>`).join('')}
        </div>
        <div class="grad-track-wrap">
          <div class="grad-track" id="txGradTrack">
            <div class="grad-stop" data-stop="0" id="txStop0" title="Drag to move start color position"></div>
            <div class="grad-stop" data-stop="1" id="txStop1" title="Drag to move end color position"></div>
          </div>
        </div>
        <div class="ctl-row" style="margin-top:10px;margin-bottom:0">
          <span class="sw custom" title="Start color"><input type="color" id="txGrad1" value="#2743e3" aria-label="Gradient start color"></span>
          <span class="sw custom" title="End color"><input type="color" id="txGrad2" value="#8b5cf6" aria-label="Gradient end color"></span>
          <span class="mono" id="txGradPos" style="font-size:11px;color:var(--ink2)">0% – 100%</span>
          <select id="txGradDir" style="height:30px;padding:0 6px;font-size:12px;margin-left:auto" aria-label="Gradient direction">
            <option value="90">→</option><option value="180">↓</option><option value="135">↘</option><option value="45">↗</option><option value="0">↑</option><option value="270">←</option>
          </select>
        </div>
      </div>
    </div>
    <div class="ctl-row"><label>Background</label><div class="swatches">
      <span class="sw custom" title="Background color"><input type="color" id="txBgColor" value="#ffffff" aria-label="Background color"></span>
      <button class="btn btn-sm btn-ghost" id="txBgClear" style="padding:0 6px">None</button></div></div>
    <div class="ctl-row"><label>Shadow</label><div class="swatches">
      <span class="sw custom" title="Shadow color"><input type="color" id="txShadowColor" value="#000000" aria-label="Shadow color"></span>
      <button class="btn btn-sm btn-ghost" id="txShadowClear" style="padding:0 6px">None</button></div></div>
    <div class="ctl-row"><label for="txOp">Opacity</label>
      <input type="range" id="txOp" min="10" max="100" value="100" style="flex:1"><span class="adj-val" id="txOpVal">100%</span></div>
    <div class="ctl-row"><label for="txSp">Spacing</label>
      <input type="range" id="txSp" min="-2" max="14" step="0.5" value="0" style="flex:1"><span class="adj-val" id="txSpVal">0</span></div>
    <div class="order-row" style="margin-top:4px">
      <button class="btn btn-sec btn-sm" id="txAdd" style="flex:1">${ic('plus')} Add text</button>
      <button class="btn btn-sec btn-sm danger" id="txDel" style="color:var(--danger)" disabled>${ic('trash')} Delete</button>
    </div>
    <p class="panel-hint">Double-tap a box to type, drag to move, drag corner or top/bottom points to resize font size, or side points to adjust width.</p>`;
  const tgt=()=>state.pages.find(p=>p.id===state.editingId)?.texts.find(t=>t.id===selectedTextId)||null;
  const apply=(fn,commit)=>{ 
    const t=tgt(); 
    if(t){ fn(t); styleTextBox(t); markDirty([currentPage()]); if(commit) pushHistory(); } 
    else { fn(textDefaults); syncTextPanel(); }
  };
  
  host.addEventListener('mousedown', e => {
    if (e.target.closest('button')) {
      if (document.activeElement && document.activeElement.classList.contains('tb-text')) {
        e.preventDefault();
      }
    }
  });

  host.querySelector('#txFont').addEventListener('input',e=>apply((t)=>{t.font=e.target.value;}));
  host.querySelector('#txFont').addEventListener('change',e=>apply((t)=>{t.font=e.target.value;},true));
  const size=host.querySelector('#txSize'), sizeN=host.querySelector('#txSizeNum');
  size.addEventListener('input',()=>{ sizeN.value=size.value; apply(t=>{t.size=+size.value;}); });
  size.addEventListener('change',()=>pushHistory());
  sizeN.addEventListener('change',()=>{ size.value=clamp(+sizeN.value||30,6,300); sizeN.value=size.value; apply(t=>{t.size=+size.value;},true); });
  [['#txBold','bold'],['#txItalic','italic'],['#txUnder','underline']].forEach(([s,k])=>
    host.querySelector(s).addEventListener('click',()=>{ const t=tgt(); const on=t?!t[k]:!textDefaults[k];
      textDefaults[k]=on; apply(x=>{x[k]=on;},true); syncTextPanel(); }));
  [['#txAl','left'],['#txAc','center'],['#txAr','right']].forEach(([s,a])=>
    host.querySelector(s).addEventListener('click',()=>{ textDefaults.align=a; apply(t=>{t.align=a;},true); syncTextPanel(); }));
  const clrBtn=host.querySelector('#txColorBtn'), clrPop=host.querySelector('#txColorPop');
  clrBtn.addEventListener('click',()=>{ const open=clrPop.hidden; clrPop.hidden=!open; clrBtn.setAttribute('aria-expanded',String(open)); });
  host.querySelector('#txModeSolid').addEventListener('click',()=>{
    textDefaults.grad=null; apply(t=>{t.grad=null;},true); syncTextPanel();
  });
  host.querySelector('#txModeGrad').addEventListener('click',()=>{
    const t=tgt(), cur=(t||textDefaults).grad;
    const g=cur?{...cur}:{c1:host.querySelector('#txGrad1').value,c2:host.querySelector('#txGrad2').value,p1:0,p2:1,deg:+host.querySelector('#txGradDir').value};
    textDefaults.grad=g; apply(x=>{x.grad={...g};},true); syncTextPanel();
  });
  host.querySelectorAll('#txSwatches .sw[data-c]').forEach(b=>b.addEventListener('click',()=>{
    textDefaults.color=b.dataset.c; textDefaults.grad=null; apply(t=>{t.color=b.dataset.c;t.grad=null;},true); syncTextPanel(); }));
  host.querySelector('#txColor').addEventListener('input',e=>{ textDefaults.color=e.target.value; textDefaults.grad=null; apply(t=>{t.color=e.target.value;t.grad=null;}); syncTextPanel(); });
  host.querySelector('#txColor').addEventListener('change',()=>pushHistory());
  const setGrad=(patch,commit)=>{
    const t=tgt(), base=(t||textDefaults).grad||{c1:host.querySelector('#txGrad1').value,c2:host.querySelector('#txGrad2').value,p1:0,p2:1,deg:+host.querySelector('#txGradDir').value};
    const g={...base,...patch}; textDefaults.grad=g; apply(x=>{x.grad={...g};},commit); syncTextPanel();
  };
  host.querySelectorAll('#txGrads .sw[data-g1]').forEach(b=>b.addEventListener('click',()=>setGrad({c1:b.dataset.g1,c2:b.dataset.g2,p1:0,p2:1,deg:+b.dataset.gd},true)));
  host.querySelector('#txGrad1').addEventListener('input',e=>setGrad({c1:e.target.value},false));
  host.querySelector('#txGrad1').addEventListener('change',()=>pushHistory());
  host.querySelector('#txGrad2').addEventListener('input',e=>setGrad({c2:e.target.value},false));
  host.querySelector('#txGrad2').addEventListener('change',()=>pushHistory());
  host.querySelector('#txGradDir').addEventListener('change',e=>setGrad({deg:+e.target.value},true));
  const track=host.querySelector('#txGradTrack');
  track.querySelectorAll('.grad-stop').forEach(st=>st.addEventListener('pointerdown',e=>{
    e.preventDefault(); e.stopPropagation();
    const idx=+st.dataset.stop, r=track.getBoundingClientRect();
    let moved=false; st.setPointerCapture(e.pointerId);
    const upd=ev=>{ const pos=Math.round(clamp((ev.clientX-r.left)/r.width,0,1)*100)/100;
      moved=true; setGrad(idx===0?{p1:pos}:{p2:pos},false); };
    const up=()=>{ st.removeEventListener('pointermove',upd); st.removeEventListener('pointerup',up); st.removeEventListener('pointercancel',up);
      if(moved) pushHistory(); };
    st.addEventListener('pointermove',upd); st.addEventListener('pointerup',up); st.addEventListener('pointercancel',up);
  }));
  
  host.querySelector('#txBgColor').addEventListener('input',e=>apply(t=>{t.bgColor=e.target.value;}));
  host.querySelector('#txBgColor').addEventListener('change',()=>pushHistory());
  host.querySelector('#txBgClear').addEventListener('click',()=>apply(t=>{t.bgColor='';},true));
  
  host.querySelector('#txShadowColor').addEventListener('input',e=>apply(t=>{t.shadowColor=e.target.value;}));
  host.querySelector('#txShadowColor').addEventListener('change',()=>pushHistory());
  host.querySelector('#txShadowClear').addEventListener('click',()=>apply(t=>{t.shadowColor='';},true));
  
  const op=host.querySelector('#txOp');
  op.addEventListener('input',()=>{ host.querySelector('#txOpVal').textContent=op.value+'%'; apply(t=>{t.opacity=op.value/100;}); });
  op.addEventListener('change',()=>pushHistory());
  const sp=host.querySelector('#txSp');
  sp.addEventListener('input',()=>{ host.querySelector('#txSpVal').textContent=sp.value; apply(t=>{t.spacing=+sp.value;}); });
  sp.addEventListener('change',()=>pushHistory());
  host.querySelector('#txAdd').addEventListener('click',()=>addTextBox(0.5,0.42));
  host.querySelector('#txDel').addEventListener('click',()=>{ if(selectedTextId) deleteTextBox(selectedTextId); });
}
function syncTextPanel(){
  const t=state.pages.find(p=>p.id===state.editingId)?.texts.find(x=>x.id===selectedTextId)||null;
  const v=t||textDefaults;
  const q=s=>document.querySelector('#secText '+s);
  const set=(s,val)=>{ const el=q(s); if(el) el.value=val; };
  set('#txFont',v.font); set('#txSize',v.size); set('#txSizeNum',v.size); set('#txOp',Math.round(v.opacity*100));
  set('#txColor',v.color);
  set('#txBgColor',v.bgColor||'#ffffff'); set('#txShadowColor',v.shadowColor||'#000000');
  const g=v.grad||{c1:'#2743e3',c2:'#8b5cf6',p1:0,p2:1,deg:90};
  const p1=clamp(g.p1??0,0,1), p2=clamp(g.p2??1,0,1);
  set('#txGrad1',g.c1); set('#txGrad2',g.c2); set('#txGradDir',String(g.deg??90));
  const dot=q('#txColorDot'); if(dot) dot.style.background=v.grad?gradCss(v.grad):v.color;
  const lbl=q('#txColorLbl'); if(lbl) lbl.textContent=v.grad?'Gradient':'Solid';
  const isG=!!v.grad;
  q('#txModeSolid')?.classList.toggle('on',!isG); q('#txModeGrad')?.classList.toggle('on',isG);
  const spn=q('#txSolidPane'); if(spn) spn.hidden=isG;
  const gpn=q('#txGradPane'); if(gpn) gpn.hidden=!isG;
  const trk=q('#txGradTrack'); if(trk) trk.style.background=gradCss({c1:g.c1,c2:g.c2,p1,p2},90);
  const s0=q('#txStop0'); if(s0){ s0.style.left=(p1*100)+'%'; s0.style.background=g.c1; }
  const s1=q('#txStop1'); if(s1){ s1.style.left=(p2*100)+'%'; s1.style.background=g.c2; }
  const gp=q('#txGradPos'); if(gp) gp.textContent=`${Math.round(p1*100)}% – ${Math.round(p2*100)}%`;
  const opv=q('#txOpVal'); if(opv) opv.textContent=Math.round(v.opacity*100)+'%';
  set('#txSp',v.spacing); const spv=q('#txSpVal'); if(spv) spv.textContent=v.spacing;
  [['#txBold','bold'],['#txItalic','italic'],['#txUnder','underline']].forEach(([s,k])=>q(s)?.classList.toggle('on',!!v[k]));
  [['#txAl','left'],['#txAc','center'],['#txAr','right']].forEach(([s,a])=>q(s)?.classList.toggle('on',v.align===a));
  q('#txSwatches')?.querySelectorAll('.sw[data-c]').forEach(b=>b.classList.toggle('on',!v.grad&&b.dataset.c.toLowerCase()===String(v.color).toLowerCase()));
  q('#txGrads')?.querySelectorAll('.sw[data-g1]').forEach(b=>b.classList.toggle('on',!!v.grad&&b.dataset.g1===v.grad.c1&&b.dataset.g2===v.grad.c2&&+b.dataset.gd===(v.grad.deg??90)));
  const del=q('#txDel'); if(del) del.disabled=!t;
}
function addTextBox(nx,ny){
  const p=currentPage(); if(!p) return;
  const crop=cropOf(p);
  const t={id:uid(),z:nextPageZ(p),x:crop.x+crop.w*nx-crop.w*0.2,y:crop.y+crop.h*ny,w:crop.w*0.42,
    text:'Tap to type',...JSON.parse(JSON.stringify(textDefaults))};
  t.x=clamp(t.x,crop.x,crop.x+crop.w-t.w);
  p.texts.push(t); selectedTextId=t.id; pushHistory();
  positionTextBoxes(); markDirty([p]); syncTextPanel();
  const el=textBoxEls.get(t.id); if(el) enterTextEditMode(el,t);
}
function deleteTextBox(tid){ const p=currentPage(); if(!p) return;
  p.texts=p.texts.filter(t=>t.id!==tid);
  textBoxEls.get(tid)?.remove(); textBoxEls.delete(tid);
  if(selectedTextId===tid) selectedTextId=null;
  pushHistory(); syncTextPanel(); markDirty([p]); }
function positionTextBoxes(){
  const p=currentPage(); if(!p) return;
  const crop=cropOf(p), seen=new Set();
  p.texts.forEach(t=>{ seen.add(t.id); const el=ensureTextBoxEl(t); styleTextBox(t,el); });
  [...textBoxEls.keys()].forEach(id=>{ if(!seen.has(id)){ textBoxEls.get(id).remove(); textBoxEls.delete(id); } });
}
const TEXT_HANDLES=['nw','n','ne','e','se','s','sw','w'];
function ensureTextBoxEl(t){
  let el=textBoxEls.get(t.id); if(el) return el;
  el=document.createElement('div'); el.className='tbox'; el.dataset.tid=t.id;
  el.innerHTML='<div class="tb-text" spellcheck="false"></div>'+
    TEXT_HANDLES.map(h=>`<div class="tb-h ${h}" data-th="${h}" aria-hidden="true"></div>`).join('');
  const txt=el.querySelector('.tb-text');
  el.addEventListener('pointerdown',e=>{
    if(e.target.closest('[data-th]')) return;
    if(el.classList.contains('editing')) { e.stopPropagation(); return; }
    e.preventDefault(); e.stopPropagation();
    selectTextBox(t.id);
    const p=currentPage(), crop=cropOf(p), r=layer.getBoundingClientRect();
    const sx=e.clientX, sy=e.clientY, ox=t.x, oy=t.y; let moved=false;
    el.setPointerCapture(e.pointerId);
    const mv=ev=>{ const dx=(ev.clientX-sx)/r.width*crop.w, dy=(ev.clientY-sy)/r.height*crop.h;
      if(Math.abs(dx)>0.001||Math.abs(dy)>0.001) moved=true;
      t.x=clamp(ox+dx,crop.x-t.w*0.6,crop.x+crop.w-t.w*0.4);
      t.y=clamp(oy+dy,crop.y-0.02,crop.y+crop.h-0.02); styleTextBox(t); };
    const up=()=>{ el.removeEventListener('pointermove',mv); el.removeEventListener('pointerup',up);
      el.removeEventListener('pointercancel',up);
      if(moved){ pushHistory(); markDirty([p]); } };
    el.addEventListener('pointermove',mv); el.addEventListener('pointerup',up); el.addEventListener('pointercancel',up);
  });
  el.addEventListener('dblclick',e=>{ if(e.target.closest('[data-th]')) return; e.stopPropagation(); enterTextEditMode(el,t); });
  el.querySelectorAll('.tb-h').forEach(hEl=>hEl.addEventListener('pointerdown',e=>{
    e.preventDefault(); e.stopPropagation();
    const th=hEl.dataset.th, p=currentPage(), crop=cropOf(p), r=layer.getBoundingClientRect();
    const elRect=el.getBoundingClientRect(), sx=e.clientX, sy=e.clientY;
    const x0=t.x, y0=t.y, w0=t.w, size0=t.size;
    const w0px=Math.max(20,elRect.width), h0px=Math.max(16,elRect.height);
    const normH0=(h0px/r.height)*crop.h, minW=(40/r.width)*crop.w;
    hEl.setPointerCapture(e.pointerId);
    const mv=ev=>{
      const dx=ev.clientX-sx, dy=ev.clientY-sy;
      if(th==='e'||th==='w'){
        const nw=Math.max(minW, w0+((th==='e'?dx:-dx)/r.width)*crop.w);
        t.w=nw; if(th==='w') t.x=x0+(w0-nw);
      } else if(th==='n'||th==='s'){
        const dh=th==='s'?dy:-dy;
        const newSize=clamp(Math.round(size0*((h0px+dh)/h0px)),6,300);
        const scale=newSize/size0;
        t.size=newSize;
        if(th==='n') t.y=y0+normH0*(1-scale);
      } else {
        const dw=th.includes('e')?dx:-dx, dh=th.includes('s')?dy:-dy;
        const rawScale=Math.abs(dw/w0px)>=Math.abs(dh/h0px)?(w0px+dw)/w0px:(h0px+dh)/h0px;
        const newSize=clamp(Math.round(size0*rawScale),6,300);
        const scale=newSize/size0, nw=Math.max(minW,w0*scale);
        t.size=newSize; t.w=nw;
        if(th.includes('w')) t.x=x0+(w0-nw);
        if(th.includes('n')) t.y=y0+normH0*(1-scale);
      }
      styleTextBox(t); syncTextPanel();
    };
    const up=()=>{ hEl.removeEventListener('pointermove',mv); hEl.removeEventListener('pointerup',up);
      hEl.removeEventListener('pointercancel',up);
      if(t.size!==size0||t.w!==w0||t.x!==x0||t.y!==y0){ textDefaults.size=t.size; pushHistory(); markDirty([p]); } };
    hEl.addEventListener('pointermove',mv); hEl.addEventListener('pointerup',up); hEl.addEventListener('pointercancel',up);
  }));
  txt.addEventListener('blur',()=>{ if(!el.classList.contains('editing')) return;
    el.classList.remove('editing'); txt.contentEditable='false';
    const nt=txt.innerText.replace(/\u00a0/g,' ');
    if(nt!==t.text){ t.text=nt; pushHistory(); markDirty([currentPage()]); } });
  layer.appendChild(el); textBoxEls.set(t.id,el);
  return el;
}
function selectTextBox(tid){ selectedTextId=tid;
  textBoxEls.forEach((el,id)=>el.classList.toggle('sel',id===tid)); syncTextPanel(); }
function enterTextEditMode(el,t){
  const txt=el.querySelector('.tb-text');
  el.classList.add('editing','sel'); txt.contentEditable='true'; txt.focus();
  const range=document.createRange(); range.selectNodeContents(txt);
  const sel=getSelection(); sel.removeAllRanges(); sel.addRange(range);
}
function styleTextBox(t,el){
  el=el||textBoxEls.get(t.id); if(!el) return;
  const p=currentPage(); if(!p) return; const crop=cropOf(p);
  const txt=el.querySelector('.tb-text');
  el.style.left=((t.x-crop.x)/crop.w*100)+'%'; el.style.top=((t.y-crop.y)/crop.h*100)+'%';
  el.style.width=(t.w/crop.w*100)+'%';
  const maxEz=Math.max(-1,...p.erasures.map((s,i)=>s.z??(i+1)),eraseStroke?eraseStroke.z:-1);
  el.style.zIndex=(state.tool==='text'&&el.classList.contains('sel'))?5:((t.z??0)<=maxEz?1:3);
  const px=t.size*dispW/800;
  txt.style.fontSize=px+'px'; txt.style.fontFamily=fontCss(t.font);
  txt.style.fontWeight=t.bold?'700':'400'; txt.style.fontStyle=t.italic?'italic':'normal';
  txt.style.textDecoration=t.underline?'underline':'none';
  if(t.grad&&t.grad.c1&&t.grad.c2){
    txt.style.backgroundImage=gradCss(t.grad);
    txt.style.webkitBackgroundClip='text'; txt.style.backgroundClip='text';
    txt.style.color='transparent'; txt.style.webkitTextFillColor='transparent';
    txt.style.textDecorationColor=t.grad.c1;
  } else {
    txt.style.backgroundImage=''; txt.style.webkitBackgroundClip=''; txt.style.backgroundClip='';
    txt.style.color=t.color; txt.style.webkitTextFillColor=''; txt.style.textDecorationColor='';
  }
  txt.style.textAlign=t.align; txt.style.opacity=t.opacity;
  el.style.backgroundColor=t.bgColor||''; txt.style.backgroundColor='transparent';
  txt.style.textShadow=t.shadowColor?`1px 1px 3px ${t.shadowColor}`:'none';
  txt.style.letterSpacing=(t.spacing||0)*dispW/800+'px';
  if(txt.innerText!==t.text&&document.activeElement!==txt) txt.textContent=t.text;
}
/* ---- erase (MS Paint style) ---- */
function buildEraseControls(host){
  host.innerHTML=`
    <div class="ctl-row"><label>Erase color</label><div class="swatches" id="erSwatches">
      ${['#ffffff','#171b26','#f5f0e6','#d8443c','#2743e3'].map(c=>`<button class="sw${c===brush.color?' on':''}" data-c="${c}" style="background:${c}" aria-label="Erase color ${c}"></button>`).join('')}
      <span class="sw custom" title="Custom color"><input type="color" id="erColor" value="${brush.color}" aria-label="Custom erase color"></span></div></div>
    <div class="ctl-row"><label for="erSize">Size</label>
      <input type="range" id="erSize" min="4" max="120" value="${brush.px}" style="flex:1"><span class="adj-val" id="erSizeVal">${brush.px}</span></div>
    <div class="ctl-row"><label for="erOp">Opacity</label>
      <input type="range" id="erOp" min="10" max="100" value="${brush.opacity*100}" style="flex:1"><span class="adj-val" id="erOpVal">${Math.round(brush.opacity*100)}%</span></div>
    <div class="order-row" style="margin-top:4px">
      <button class="btn btn-sec btn-sm danger" id="erClear" style="flex:1;color:var(--danger)">${ic('trash')} Clear all erasures</button>
    </div>
    <p class="panel-hint">Drag across the page to erase text or areas using the selected erase color (white by default, like MS Paint).</p>`;
  const size=host.querySelector('#erSize');
  size.addEventListener('input',()=>{ brush.px=+size.value; host.querySelector('#erSizeVal').textContent=size.value; });
  const op=host.querySelector('#erOp');
  op.addEventListener('input',()=>{ brush.opacity=op.value/100; host.querySelector('#erOpVal').textContent=op.value+'%'; });
  host.querySelectorAll('#erSwatches .sw[data-c]').forEach(b=>b.addEventListener('click',()=>{
    brush.color=b.dataset.c; host.querySelectorAll('#erSwatches .sw').forEach(x=>x.classList.remove('on')); b.classList.add('on');
    const ci=host.querySelector('#erColor'); if(ci) ci.value=b.dataset.c; }));
  host.querySelector('#erColor').addEventListener('input',e=>{ brush.color=e.target.value;
    host.querySelectorAll('#erSwatches .sw[data-c]').forEach(x=>x.classList.remove('on')); });
  host.querySelector('#erClear').addEventListener('click',()=>{ const p=currentPage(); if(!p||!p.erasures.length) return;
    p.erasures=[]; pushHistory(); drawEraseOverlay(); positionTextBoxes(); commitEraseChange(p); });
}
function commitEraseChange(p){
  p.v++; visibleThumbs.forEach(renderThumbById); renderRail();
}
function updateEraseCursor(e){
  let cur=layer.querySelector('.er-cursor');
  if(!cur){ cur=document.createElement('div'); cur.className='er-cursor'; layer.appendChild(cur); }
  const r=layer.getBoundingClientRect();
  cur.style.display='block';
  cur.style.width=brush.px+'px'; cur.style.height=brush.px+'px';
  cur.style.left=((e.clientX-r.left)/edZoom)+'px'; cur.style.top=((e.clientY-r.top)/edZoom)+'px';
  cur.style.background=brush.color; cur.style.opacity=Math.max(0.25,brush.opacity*0.7);
}
function hideEraseCursor(){ const cur=layer.querySelector('.er-cursor'); if(cur) cur.style.display='none'; }
let eraseStroke=null;
function paintActiveErase(){
  drawEraseOverlay();
  if(!eraseStroke) return;
  const p=currentPage(); if(!p) return;
  const ctx=eraseCanvas.getContext('2d');
  ctx.save(); ctx.scale(eraseCanvas.width/dispW,eraseCanvas.height/dispH);
  drawStroke(ctx,eraseStroke,dispW,dispH,cropOf(p));
  ctx.restore();
}
layer.addEventListener('pointermove',e=>{ if(state.tool==='erase') updateEraseCursor(e); });
layer.addEventListener('pointerleave',()=>{ if(!eraseStroke) hideEraseCursor(); });
layer.addEventListener('pointerdown',e=>{
  if(state.tool!=='erase') return;
  if(e.button&&e.button!==0) return;
  e.preventDefault();
  const p=currentPage(); if(!p) return;
  const r=layer.getBoundingClientRect(), crop=cropOf(p);
  const norm=ev=>({x:crop.x+((ev.clientX-r.left)/r.width)*crop.w, y:crop.y+((ev.clientY-r.top)/r.height)*crop.h});
  eraseStroke={z:nextPageZ(p),color:brush.color,opacity:brush.opacity,size:brush.px/dispW,points:[norm(e)]};
  try{ layer.setPointerCapture(e.pointerId); }catch(err){}
  positionTextBoxes();
  updateEraseCursor(e);
  paintActiveErase();
  const mv=ev=>{
    if(!eraseStroke) return;
    eraseStroke.points.push(norm(ev));
    updateEraseCursor(ev);
    paintActiveErase();
  };
  const up=()=>{
    window.removeEventListener('pointermove',mv); window.removeEventListener('pointerup',up); window.removeEventListener('pointercancel',up);
    if(eraseStroke){ p.erasures.push(eraseStroke); eraseStroke=null; pushHistory(); drawEraseOverlay(); positionTextBoxes(); commitEraseChange(p); }
  };
  window.addEventListener('pointermove',mv); window.addEventListener('pointerup',up); window.addEventListener('pointercancel',up);
});
layer.addEventListener('click',e=>{
  if(state.tool!=='text') return;
  if(e.target.closest('.tbox')) return;
  if(selectedTextId) {
    selectedTextId = null;
    positionTextBoxes();
    syncTextPanel();
  }
});

/* ---- editor rail ---- */
let railIo=null;
function renderRail(){
  const rail=$('#edRail'); rail.innerHTML='';
  railIo?.disconnect();
  railIo=new IntersectionObserver(es=>{
    for(const e of es){
      if(!e.isIntersecting) continue;
      const d=e.target, p=state.pages.find(x=>x.id===d.dataset.id);
      railIo.unobserve(d);
      if(!p||d.querySelector('canvas')) continue;
      enqueueThumbTask(()=>composePage(p,120)).then(cv=>{ if(d.isConnected&&!d.querySelector('canvas')) d.prepend(cv); }).catch(()=>{});
    }
  },{root:rail,rootMargin:'220px'});
  state.pages.forEach((p,i)=>{ const d=document.createElement('div');
    d.className='rail-item'+(p.id===state.editingId?' on':''); d.dataset.id=p.id; d.tabIndex=0;
    d.innerHTML=`<i>${i+1}</i>`; d.setAttribute('aria-label',`Go to page ${i+1}`);
    d.addEventListener('click',()=>{ state.editingId=p.id; resetStageZoom(); setTool(''); selectedTextId=null; refreshEditor(); renderRail(); });
    d.addEventListener('keydown',e=>{ if(e.key==='Enter') d.click(); });
    rail.appendChild(d);
    railIo.observe(d);
  });
  rail.querySelector('.rail-item.on')?.scrollIntoView({inline:'nearest',block:'nearest'});
}

/* ================= SHEETS / POPOVERS / MODALS ================= */
function openSheet({title,body}){
  closeSheet(); const host=$('#sheetHost');
  host.innerHTML=`<div class="backdrop"></div><div class="sheet" role="dialog" aria-modal="true"><div class="sheet-grab"></div><button type="button" class="icon-btn sheet-close" aria-label="Close">${ic('x')}</button>${title?`<h3>${esc(title)}</h3>`:''}<div class="sheet-body"></div></div>`;
  host.hidden=false; host.querySelector('.sheet-body').appendChild(body);
  host.querySelector('.backdrop').addEventListener('click',closeSheet);
  host.querySelector('.sheet-close').addEventListener('click',closeSheet);
}
function closeSheet(){ const host=$('#sheetHost'); if(host.hidden) return;
  const moved=host.querySelector('#secCrop,#secText,#secErase,#secAdjust,#secPgNum');
  if(moved){ $('#edPanel').appendChild(moved); restorePanelOrder(); }
  host.hidden=true; host.innerHTML=''; }
function restorePanelOrder(){ const panel=$('#edPanel');
  ['secTools','secCrop','secText','secErase','secPgNum','secAdjust'].forEach(id=>{ const el=document.getElementById(id); if(el) panel.appendChild(el); }); }
let popoverEl=null;
function openPopover(anchor,items){
  closePopover(); const m=document.createElement('div'); m.className='popmenu'; m.setAttribute('role','menu');
  items.forEach(it=>{ const b=document.createElement('button'); b.setAttribute('role','menuitem');
    b.className=it.danger?'danger':''; b.innerHTML=ic(it.icon)+`<span>${it.label}</span>`;
    b.addEventListener('click',()=>{ closePopover(); it.fn(); }); m.appendChild(b); });
  document.body.appendChild(m); popoverEl=m;
  const r=anchor.getBoundingClientRect(), mw=m.offsetWidth, mh=m.offsetHeight;
  m.style.left=clamp(r.right-mw,8,innerWidth-mw-8)+'px';
  m.style.top=(r.bottom+mh+8<innerHeight? r.bottom+6 : r.top-mh-6)+'px';
  setTimeout(()=>{ document.addEventListener('pointerdown',popOut); },0);
}
function popOut(e){ if(popoverEl&&!popoverEl.contains(e.target)) closePopover(); }
function closePopover(){ if(popoverEl){ popoverEl.remove(); popoverEl=null; } document.removeEventListener('pointerdown',popOut); }
function showModal(sel){ $(sel).hidden=false; }
function hideModal(sel){ $(sel).hidden=true; }
$$('.overlay [data-close]').forEach(b=>b.addEventListener('click',e=>{ const ov=e.target.closest('.overlay'); if(ov) hideModal('#'+ov.id); }));
$$('.overlay').forEach(ov=>ov.addEventListener('pointerdown',e=>{ if(e.target===ov&&ov.id!=='exportModal') hideModal('#'+ov.id); }));

/* ================= TOASTS / LOADER ================= */
function toast(msg,kind='info',action=null,timeout=4200){
  const t=document.createElement('div'); t.className='toast '+kind;
  t.innerHTML=ic(kind==='err'?'alert':kind==='ok'?'check':'sparkle')+`<span>${esc(msg)}</span>`;
  if(action){ const b=document.createElement('button'); b.textContent=action.label;
    b.addEventListener('click',()=>{ action.fn(); dismiss(); }); t.appendChild(b); }
  $('#toasts').appendChild(t);
  const dismiss=()=>{ t.classList.add('out'); setTimeout(()=>t.remove(),260); };
  setTimeout(dismiss,timeout);
}
function showLoader(label){ $('#loaderLabel').textContent=label; $('#loaderBar').style.width='4%'; $('#loader').hidden=false; }
function setLoader(frac,label){ if(label) $('#loaderLabel').textContent=label;
  $('#loaderBar').style.width=Math.round(clamp(frac,0,1)*100)+'%'; }
function hideLoader(){ $('#loader').hidden=true; }

/* ================= EXPORT ================= */
const expOpts={format:'pdf',scope:'all',pdfq:'high',size:'original',orient:'auto',zipq:'high',uniformSize:false};
function openExport(prefScope){
  if(!state.pages.length){ toast('Import some pages first','info'); return; }
  lastExport=null;
  expOpts.scope=(prefScope==='sel'||(!prefScope&&state.selection.size>0))&&state.selection.size?'sel':'all';
  buildExportBody(); showModal('#exportModal');
}
function exportScope(){ return expOpts.scope==='sel'&&state.selection.size
  ? state.pages.filter(p=>state.selection.has(p.id)) : state.pages; }
function buildExportBody(){
  const n=exportScope().length, hasSel=state.selection.size>0&&state.selection.size<state.pages.length;
  $('#expBody').innerHTML=`
    ${hasSel?`<div class="opt-group"><h5>Scope</h5><div class="seg-wide">
      <button class="chip ${expOpts.scope==='all'?'on':''}" data-x="scope" data-v="all">All pages (${state.pages.length})</button>
      <button class="chip ${expOpts.scope==='sel'?'on':''}" data-x="scope" data-v="sel">Selected (${state.selection.size})</button></div></div>`:''}
    <div class="opt-group"><h5>Format</h5><div class="opt-cards">
      <button class="opt-card ${expOpts.format==='pdf'?'on':''}" data-x="format" data-v="pdf">${ic('file')}<span><b>Save as PDF</b><span>One merged PDF document</span></span></button>
      <button class="opt-card ${expOpts.format==='zip'?'on':''}" data-x="format" data-v="zip">${ic('archive')}<span><b>Save as ZIP</b><span>Each page as an image</span></span></button></div></div>
    <div id="expPdfOpts" ${expOpts.format!=='pdf'?'hidden':''}>
      <div class="opt-group"><h5>PDF quality</h5><div class="opt-cards" style="grid-template-columns: repeat(2, 1fr)">
        ${[['standard','Standard','Compact · 1240px'],['high','High','Balanced · 1750px'],['maximum','Maximum','Crisp · 2400px'],['heavy','Heavy','Lossless · Ultra HD']].map(([v,l,sub])=>`<button class="opt-card ${expOpts.pdfq===v?'on':''}" data-x="pdfq" data-v="${v}" style="justify-content:center;padding:10px 8px;text-align:center"><span><b>${l}</b><span>${sub}</span></span></button>`).join('')}</div></div>
      <div class="opt-group"><h5>Page size</h5><div class="opt-cards">
        ${[['original','Original'],['a4','A4'],['letter','Letter'],['fit','Fit to content']].map(([v,l])=>`<button class="opt-card ${expOpts.size===v?'on':''}" data-x="size" data-v="${v}" style="justify-content:center;padding:12px 6px"><b>${l}</b></button>`).join('')}</div>
        <div style="margin-top:10px;"><label style="display:flex;align-items:center;gap:8px;font-size:13.5px;color:var(--ink);cursor:pointer;font-weight:500;"><input type="checkbox" id="chkUniform" ${expOpts.uniformSize?'checked':''}> Force all pages to match first page size</label></div>
      </div>
      <div class="opt-group" id="orientGroup" ${['original','fit'].includes(expOpts.size)?'hidden':''}><h5>Orientation</h5><div class="opt-cards" style="grid-template-columns: repeat(3, 1fr)">
        ${[['auto','Automatic'],['portrait','Portrait'],['landscape','Landscape']].map(([v,l])=>`<button class="opt-card ${expOpts.orient===v?'on':''}" data-x="orient" data-v="${v}" style="justify-content:center;padding:12px 6px"><b>${l}</b></button>`).join('')}</div></div>
    </div>
    <div id="expZipOpts" ${expOpts.format!=='zip'?'hidden':''}>
      <div class="opt-group"><h5>Image quality</h5><div class="opt-cards" style="grid-template-columns: repeat(3, 1fr)">
        ${[['low','Low'],['medium','Medium'],['high','High']].map(([v,l])=>`<button class="opt-card ${expOpts.zipq===v?'on':''}" data-x="zipq" data-v="${v}" style="justify-content:center;padding:12px 6px"><b>${l}</b></button>`).join('')}</div></div>
    </div>
    <button class="btn btn-primary btn-block" id="btnGenerate" style="height:48px;font-size:15.5px">${ic('download')} ${expOpts.format==='pdf'?'Export PDF':'Export ZIP'} · ${n} page${n===1?'':'s'}</button>
    <button type="button" class="btn btn-sec btn-block" id="btnExportCancel" style="margin-top:8px">Cancel</button>
    <div class="exp-prog" id="expProg" hidden><div class="bar striped"><i id="expBar"></i></div><div class="prog-label" id="expProgLabel"></div></div>`;
  $('#expBody').querySelectorAll('[data-x]').forEach(b=>b.addEventListener('click',()=>{
    expOpts[b.dataset.x]=b.dataset.v; buildExportBody(); }));
  const chk = $('#chkUniform');
  if(chk) chk.addEventListener('change', (e) => { expOpts.uniformSize = e.target.checked; });
  $('#btnGenerate').addEventListener('click',generateExport);
  $('#btnExportCancel').addEventListener('click',()=>hideModal('#exportModal'));
}
async function canvasJpeg(cv,q){ return new Promise(res=>cv.toBlob(b=>res(b),'image/jpeg',q)); }
async function canvasPng(cv){ return new Promise(res=>cv.toBlob(b=>res(b),'image/png')); }
async function buildPdfBlob(pages,opts,setP){
  const doc=await PDFLib.PDFDocument.create();
  doc.setTitle('Rkrid document'); doc.setCreator('Rkrid — local PDF studio');
  const isHeavy=opts.pdfq==='heavy';
  const baseW=isHeavy?(pages.length>60?2800:3400):{standard:1240,high:1750,maximum:2400}[opts.pdfq];
  const q={standard:.78,high:.88,maximum:.95}[opts.pdfq]||.88;
  let uniformW, uniformH;
  for(let i=0;i<pages.length;i++){
    setP(i/pages.length*0.9,`Rendering page ${i+1} of ${pages.length}…`); await tick();
    const cv=await composePage(pages[i],baseW,{noCache:true});
    const iw=cv.width*0.75, ih=cv.height*0.75;
    let pw=iw, ph=ih;
    if(i===0 && opts.uniformSize) { uniformW=iw; uniformH=ih; }
    if(opts.size==='a4'||opts.size==='letter'){
      const base=opts.size==='a4'?[595.28,841.89]:[612,792];
      const land = opts.orient==='landscape'||(opts.orient==='auto'&&iw>ih);
      pw=land?base[1]:base[0]; ph=land?base[0]:base[1];
    } else if(opts.uniformSize && uniformW) {
      pw=uniformW; ph=uniformH;
    }
    const imgBlob=isHeavy?await canvasPng(cv):await canvasJpeg(cv,q);
    cv.width=0; cv.height=0;
    const imgBytes=await imgBlob.arrayBuffer();
    const img=isHeavy?await doc.embedPng(imgBytes):await doc.embedJpg(imgBytes);
    const pg=doc.addPage([pw,ph]);
    const sc=Math.min(pw/iw,ph/ih), dw=iw*sc, dh=ih*sc;
    pg.drawImage(img,{x:(pw-dw)/2,y:(ph-dh)/2,width:dw,height:dh});
  }
  setP(0.94,isHeavy?'Generating heavy PDF…':'Generating PDF…');
  return new Blob([await doc.save()],{type:'application/pdf'});
}
async function saveSelectedPdf(){
  const pages=state.pages.filter(p=>state.selection.has(p.id));
  if(!pages.length){ toast('Select at least one page first','info'); return; }
  showLoader('Creating PDF…');
  await ensureFonts();
  try{
    const blob=await buildPdfBlob(pages,expOpts,(f,l)=>setLoader(f,l));
    setLoader(1,'Done');
    const name='rkrid-document.pdf';
    saveBlob(blob,name);
    toast(`Saved ${name} (${pages.length} page${pages.length===1?'':'s'})`,'ok');
  }catch(e){
    toast('Could not create PDF — '+(e.message||'something went wrong.'),'err');
  }finally{
    hideLoader();
  }
}
async function generateExport(){
  const pages=exportScope(), n=pages.length; if(!n) return;
  $('#btnGenerate').disabled=true; $('#expProg').hidden=false;
  const setP=(f,l)=>{ $('#expBar').style.width=Math.round(f*100)+'%'; if(l) $('#expProgLabel').textContent=l; };
  await ensureFonts();
  try{
    let blob,name;
    if(expOpts.format==='pdf'){
      blob=await buildPdfBlob(pages,expOpts,setP);
      name='rkrid-document.pdf';
    } else {
      const zip=new JSZip(), w={low:1000,medium:1600,high:2200}[expOpts.zipq], q={low:.7,medium:.85,high:.92}[expOpts.zipq];
      for(let i=0;i<n;i++){
        setP(i/n*0.7,`Rendering page ${i+1} of ${n}…`); await tick();
        const cv=await composePage(pages[i],w,{noCache:true});
        const jpg=await canvasJpeg(cv,q); cv.width=0; cv.height=0;
        zip.file(`page-${pad3(i)}.jpg`, jpg);
      }
      setP(0.72,'Preparing ZIP…');
      blob=await zip.generateAsync({type:'blob'},m=>setP(0.72+m.percent/100*0.26));
      name='rkrid-pages.zip';
    }
    setP(1,'Done');
    lastExport={blob,name};
    saveBlob(lastExport.blob,lastExport.name);
    $('#expBody').innerHTML=`
      <div class="success-big">
        <span class="ok">${ic('check')}</span>
        <h3>Your document is ready</h3>
        <p>${n} page${n===1?'':'s'} · ${fmtBytes(blob.size)}</p>
        <div class="meta mono">${name}</div>
        <button class="btn btn-primary btn-block" id="btnDownload" style="height:50px;margin-top:18px">${ic('download')} Download ${expOpts.format.toUpperCase()}</button>
        <button class="btn btn-sec btn-block" id="btnOther" style="margin-top:9px">${expOpts.format==='pdf'?ic('archive')+' Export as ZIP instead':ic('file')+' Export as PDF instead'}</button>
        <button class="btn btn-ghost btn-block" id="btnAgain" style="margin-top:4px">${ic('pencil')} Edit again</button>
      </div>`;
    $('#btnDownload').addEventListener('click',()=>saveBlob(lastExport.blob,lastExport.name));
    $('#btnOther').addEventListener('click',()=>{ expOpts.format=expOpts.format==='pdf'?'zip':'pdf'; buildExportBody(); });
    $('#btnAgain').addEventListener('click',()=>hideModal('#exportModal'));
  }catch(e){
    $('#expProg').hidden=true; $('#btnGenerate').disabled=false;
    toast('Export failed — '+(e.message||'something went wrong. Try again or lower the quality.'),'err',{label:'Try again',fn:generateExport});
  }
}
function saveBlob(blob,name){ const a=document.createElement('a');
  const url=URL.createObjectURL(blob); a.href=url; a.download=name; document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(url); a.remove(); },30000); }

/* ================= WIRING ================= */
function wireStatic(){
  /* theme toggle */
  const savedTheme = localStorage.getItem('bindery-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', savedTheme);
  const updateThemeIcon = (t) => { const btn = $('#btnThemeToggle'); if(btn) btn.innerHTML = t === 'dark' ? ic('sun') : ic('moon'); };
  updateThemeIcon(savedTheme);
  $('#btnThemeToggle')?.addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const newTheme = isDark ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('bindery-theme', newTheme);
    updateThemeIcon(newTheme);
  });
  /* icons into buttons */
  $('#btnAdd').innerHTML=ic('plus')+'<span>Add</span>'; $('#btnExport').innerHTML=ic('download')+'<span>Export PDF</span>';
  $('#btnScanEmpty').innerHTML=ic('camera')+' Camera Scan';
  $('#btnImportMain').innerHTML=ic('upload')+' Import Files';
  $('#privacyLine').innerHTML=ic('shield')+'<span><b>Your files are processed locally whenever possible.</b> Nothing is uploaded — Rkrid runs entirely in your browser. *HEIC works where your browser supports it.</span>';
  $('#mbEdit').innerHTML=ic('pencil')+'Edit';
  $('#mbCam').innerHTML=ic('camera'); $('#mbGallery').innerHTML=ic('image');
  $('#mbTools').innerHTML=ic('grid')+'Tools'; $('#mbAdjust').innerHTML=ic('sun')+'Adjust';
  $('#mbExport').innerHTML=ic('download')+'Export';
  $('#bulkCamera').innerHTML=ic('camera');
  $('#bulkImport').innerHTML=ic('upload');
  $('#scanClose').innerHTML=ic('x');
  $('#scanGallery').innerHTML=ic('image');
  $('#bulkSavePdf').innerHTML=ic('file')+'<span>Save PDF</span>';
  $('#bulkRemove').innerHTML=ic('trash')+'<span>Remove</span>'; $('#bulkClear').innerHTML=ic('x');
  $('#edBack').innerHTML=ic('arrowL'); $('#edDone').innerHTML=ic('check')+'<span>Done</span>';
  $('#edPrev').innerHTML=ic('chevL'); $('#edNext').innerHTML=ic('chevR');
  $('#toolCrop').innerHTML=ic('crop')+'Crop'; $('#toolText').innerHTML=ic('type')+'Text'; $('#toolErase').innerHTML=ic('eraser')+'Erase';
  $('#btnEdReplace').innerHTML=ic('replace')+' Replace'; $('#btnEdDup').innerHTML=ic('pages')+' Duplicate';
  $('#btnEdRemove').innerHTML=ic('trash')+' Remove';
  $('#cropApply').innerHTML=ic('check')+' Apply';
  $('#cropRotL').innerHTML=ic('rotL')+'<span>Left</span>'; $('#cropRotR').innerHTML=ic('rotR')+'<span>Right</span>';
  $$('.selall .pcheck .box, #pickerModal .pcheck .box').forEach(b=>b.innerHTML=ic('check'));
  $$('.modal-h [data-close]').forEach(b=>b.innerHTML=ic('x'));
  /* crop presets */
  $('#cropPresets').innerHTML=CROP_PRESETS.map(([l,a],i)=>`<button class="preset${i===0?' on':''}" data-a="${a}">${l}</button>`).join('');
  $$('#cropPresets .preset').forEach(b=>b.addEventListener('click',()=>{
    const p = currentPage(); if(!p || !cropQuad) return;
    $$('#cropPresets .preset').forEach(x=>x.classList.remove('on')); b.classList.add('on');
    const a=b.dataset.a; cropAspect=a==='orig'?(p.w/p.h):+a;
    if(cropAspect){ const bnd=quadBounds(cropQuad), cx=bnd.x+bnd.w/2, cy=bnd.y+bnd.h/2;
      let w=bnd.w, h=w/cropAspect; if(h>dispH){h=dispH;w=h*cropAspect;}
      if(w>dispW){w=dispW;h=w/cropAspect;}
      cropQuad=quadFromRect({x:clamp(cx-w/2,0,dispW-w),y:clamp(cy-h/2,0,dispH-h),w,h}); paintCropBox(); }
  }));
  $('#cropApply').addEventListener('click',applyCrop);
  $('#cropCancel').addEventListener('click',()=>setTool(''));
  $('#cropReset').addEventListener('click',resetCrop);
  $('#cropRotL').addEventListener('click',()=>rotatePage(state.editingId,-90));
  $('#cropRotR').addEventListener('click',()=>rotatePage(state.editingId,90));
  $('#toolPgNum').innerHTML=ic('hash')+'<span>Pg Number</span>';
  $('#pnAl').innerHTML=ic('alignL'); $('#pnAc').innerHTML=ic('alignC'); $('#pnAr').innerHTML=ic('alignR');
  $$('#secPgNum .seg-mini button').forEach(b=>b.addEventListener('click',e=>{
    if(b.id.startsWith('pnMv')) return;
    $$('#secPgNum .seg-mini button').forEach(x=>{ if(!x.id.startsWith('pnMv')) x.classList.remove('on'); });
    b.classList.add('on');
  }));
  $('#pnMvU').innerHTML=ic('arrowU'); $('#pnMvD').innerHTML=ic('arrowD');
  $('#pnMvL').innerHTML=ic('arrowL'); $('#pnMvR').innerHTML=ic('arrowR');
  const updatePgNums = (fn, commit=false) => { let changed = false; state.pages.forEach(p => { p.texts.forEach(t => { if(t.isPgNum) { fn(t, p); changed = true; } }); }); if(changed) { if(commit) pushHistory(); markDirty(state.pages); if(!$('#editor').hidden) refreshEditor(); } };
  $('#pnMvU').addEventListener('click', () => updatePgNums((t,p) => t.y -= p.h * 0.015, true));
  $('#pnMvD').addEventListener('click', () => updatePgNums((t,p) => t.y += p.h * 0.015, true));
  $('#pnMvL').addEventListener('click', () => updatePgNums((t,p) => t.x -= p.w * 0.015, true));
  $('#pnMvR').addEventListener('click', () => updatePgNums((t,p) => t.x += p.w * 0.015, true));
  $('#pnColor').addEventListener('input', e => updatePgNums(t => t.color = e.target.value));
  $('#pnColor').addEventListener('change', () => pushHistory());
  $('#pnShadow').addEventListener('input', e => updatePgNums(t => t.shadowColor = e.target.value));
  $('#pnShadow').addEventListener('change', () => pushHistory());
  $('#pnShadowClear').addEventListener('click', () => { $('#pnShadow').value='#ffffff'; updatePgNums(t => t.shadowColor = null, true); });

  $('#pnMode').addEventListener('change',e=>{ $('#pnFormatRow').hidden = e.target.value === 'auto'; });
  $('#pnMargin').addEventListener('input',e=>{ $('#pnMarginVal').textContent=e.target.value+'%'; });
  const applyPgNum = (onlySel) => {
    const targets = onlySel && state.selection.size ? [...state.selection].map(id=>state.pages.find(p=>p.id===id)).filter(Boolean) : state.pages;
    if(!targets.length) return toast('No target pages','info');
    const mode = $('#pnMode').value;
    const format = mode === 'auto' ? 'Page {n}' : $('#pnFormat').value;
    const alignId = $('#secPgNum .seg-mini .on').id;
    const align = alignId === 'pnAl' ? 'l' : alignId === 'pnAr' ? 'r' : 'c';
    const pos = $('#pnPos').value;
    const margin = +$('#pnMargin').value / 100;
    const color = $('#pnColor').value;
    const shadowColor = $('#pnShadow').value === '#ffffff' ? null : $('#pnShadow').value;
    pushHistory();
    targets.forEach((p, i) => {
      p.texts = p.texts.filter(t => !t.isPgNum);
      let txt = format.replace('{n}', i+1).replace('{t}', targets.length).replace('{f}', p.fileName.replace(/\.[^/.]+$/, ""));
      const crop = cropOf(p);
      const w = Math.min(crop.w * 0.8, 600);
      let x = crop.x + (crop.w - w) / 2;
      if(align === 'l') x = crop.x + crop.w * 0.05;
      if(align === 'r') x = crop.x + crop.w * 0.95 - w;
      let y = pos === 'bottom' ? crop.y + crop.h * (1 - margin) : crop.y + crop.h * margin;
      p.texts.push({ id: uid(), z: nextPageZ(p), isPgNum: true, x, y, w, text: txt, font: 'Helvetica', size: Math.max(16, crop.w*0.035), bold: false, italic: false, underline: false, color, shadowColor, align: align==='l'?'left':align==='r'?'right':'center', opacity: 1, spacing: 0 });
    });
    markDirty(targets);
    if(!$('#editor').hidden) refreshEditor();
    toast(`Page numbers added to ${targets.length} page(s)`);
  };
  $('#pnApplyAll').addEventListener('click',()=>applyPgNum(false));
  $('#pnApplySel').addEventListener('click',()=>applyPgNum(true));
  $$('.tool-btn').forEach(b=>b.addEventListener('click',()=>setTool(state.tool===b.dataset.tool?'':b.dataset.tool)));
  /* adjust/text/erase panels */
  buildAdjust(); buildTextControls($('#textContent')); buildEraseControls($('#eraseContent'));
  /* editor chrome */
  $('#edBack').addEventListener('click',()=>closeEditor());
  $('#edDone').addEventListener('click',()=>closeEditor());
  const goEditorPage = (dir) => {
    const i=idxOf(state.editingId), j=i+dir;
    if(i<0||j<0||j>=state.pages.length) return;
    state.editingId=state.pages[j].id; resetStageZoom(); setTool(''); refreshEditor(); renderRail();
  };
  $('#edPrev').addEventListener('click',()=>goEditorPage(-1));
  $('#edNext').addEventListener('click',()=>goEditorPage(1));
  /* mobile two-finger pinch zoom (in/out) + pan when zoomed + left/right page swipe at 1x */
  const stageEl=$('#edStage'), wrapEl=$('#canvasWrap');
  let swPid=null, swX=0, swY=0, pinch=null, tPan=null;
  const resetSwipe=()=>{ swPid=null; if(edZoom<=1.01&&!pinch) applyStageTransform(true); };
  const touchPair=touches=>{
    const a=touches[0], b=touches[1], sr=stageEl.getBoundingClientRect();
    return {
      dist:Math.max(10,Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY)),
      mx:(a.clientX+b.clientX)/2-(sr.left+sr.width/2),
      my:(a.clientY+b.clientY)/2-(sr.top+sr.height/2)
    };
  };
  stageEl.addEventListener('touchstart',e=>{
    if(!isMobile()||$('#editor').hidden) return;
    if(e.touches.length===2){
      e.preventDefault();
      swPid=null; tPan=null;
      if(eraseStroke&&eraseStroke.points.length<=3){ eraseStroke=null; paintActiveErase(); }
      pinch={...touchPair(e.touches), zoom0:edZoom, panX0:edPanX, panY0:edPanY};
    } else if(e.touches.length===1&&edZoom>1.01){
      if(e.target.closest('button,input,select,textarea,.tbox,.cp,#cropOverlay')) return;
      if(state.tool==='erase'&&e.target.closest('#layer')) return;
      e.preventDefault();
      tPan={sx:e.touches[0].clientX, sy:e.touches[0].clientY, x0:edPanX, y0:edPanY};
    }
  },{passive:false});
  stageEl.addEventListener('touchmove',e=>{
    if(!isMobile()||$('#editor').hidden) return;
    if(e.touches.length===2){
      e.preventDefault();
      swPid=null; tPan=null;
      if(!pinch) pinch={...touchPair(e.touches), zoom0:edZoom, panX0:edPanX, panY0:edPanY};
      const cur=touchPair(e.touches);
      const nz=clamp(pinch.zoom0*(cur.dist/pinch.dist),1,4), ratio=nz/pinch.zoom0;
      edPanX=cur.mx-(pinch.mx-pinch.panX0)*ratio;
      edPanY=cur.my-(pinch.my-pinch.panY0)*ratio;
      edZoom=nz;
      applyStageTransform(false);
    } else if(e.touches.length===1&&tPan&&edZoom>1.01){
      e.preventDefault();
      edPanX=tPan.x0+(e.touches[0].clientX-tPan.sx);
      edPanY=tPan.y0+(e.touches[0].clientY-tPan.sy);
      applyStageTransform(false);
    }
  },{passive:false});
  const endTouch=e=>{
    if(e.touches.length<2&&pinch){
      pinch=null;
      if(edZoom<=1.02) resetStageZoom(true);
    }
    if(e.touches.length===0) tPan=null;
    else if(e.touches.length===1&&edZoom>1.01&&!e.target.closest('.tbox,.cp,#cropOverlay')&&!(state.tool==='erase'&&e.target.closest('#layer'))){
      tPan={sx:e.touches[0].clientX, sy:e.touches[0].clientY, x0:edPanX, y0:edPanY};
    }
  };
  stageEl.addEventListener('touchend',endTouch);
  stageEl.addEventListener('touchcancel',endTouch);

  stageEl.addEventListener('pointerdown',e=>{
    if(!isMobile()||$('#editor').hidden||pinch||edZoom>1.01||(state.tool&&state.tool!=='pgnum')) return;
    if(e.target.closest('button,input,select,textarea,.tbox,.cp,#cropOverlay')) return;
    swPid=e.pointerId; swX=e.clientX; swY=e.clientY;
  });
  window.addEventListener('pointermove',e=>{
    if(e.pointerId!==swPid||pinch||edZoom>1.01) return;
    const dx=e.clientX-swX, dy=e.clientY-swY;
    if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.2){
      wrapEl.style.transition='none';
      wrapEl.style.transform=`translateX(${clamp(dx*0.35,-80,80)}px)`;
    }
  });
  const endSwipe=e=>{
    if(e.pointerId!==swPid) return;
    const dx=e.clientX-swX, dy=e.clientY-swY;
    resetSwipe();
    if(!pinch&&edZoom<=1.01&&e.type==='pointerup'&&Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.25){
      goEditorPage(dx<0?1:-1);
    }
  };
  window.addEventListener('pointerup',endSwipe);
  window.addEventListener('pointercancel',endSwipe);
  $('#btnEdReplace').addEventListener('click',()=>pageAction(state.editingId,'replace'));
  $('#btnEdDup').addEventListener('click',()=>duplicatePage(state.editingId));
  $('#btnEdRemove').addEventListener('click',()=>removePages([state.editingId]));
  /* view toggle */
  const updateViewBtn = () => {
    const btn = $('#btnViewToggle'); if(!btn) return;
    const toList = state.view === 'grid';
    const label = toList ? 'Switch to list view' : 'Switch to grid view';
    btn.innerHTML = ic(toList ? 'list' : 'grid');
    btn.setAttribute('aria-label', label);
    btn.title = label;
  };
  updateViewBtn();
  $('#btnViewToggle')?.addEventListener('click', () => {
    state.view = state.view === 'grid' ? 'list' : 'grid';
    updateViewBtn(); renderWorkspace();
  });
  /* import */
  const openImport=()=>$('#fileImport').click();
  $('#btnScanEmpty').addEventListener('click',openCameraScanner);
  $('#btnImportMain').addEventListener('click',openImport);
  $('#trayDrop').addEventListener('click',openImport);
  $('#trayDrop').addEventListener('keydown',e=>{ if(e.key==='Enter'||e.key===' '){e.preventDefault();openImport();} });
  $('#btnAdd').addEventListener('click',openAddSheet);
  $('#mbCam').addEventListener('click',openCameraScanner);
  $('#mbGallery').addEventListener('click',()=>$('#fileGallery').click());
  $('#bulkCamera').addEventListener('click',openCameraScanner);
  $('#bulkImport').addEventListener('click',openImport);
  $('#fileImport').addEventListener('change',e=>{ importFiles(e.target.files); e.target.value=''; });
  $('#fileGallery').addEventListener('change',e=>{ importFiles(e.target.files); e.target.value=''; });
  $('#fileReplace').addEventListener('change',e=>{ if(replaceTargetId) handleReplaceFiles(e.target.files,replaceTargetId);
    replaceTargetId=null; e.target.value=''; });
  $('#fileCamera').addEventListener('change',e=>{ const f=e.target.files?.[0]; e.target.value=''; if(f) handleCameraPhotoFile(f); });
  /* camera auto-scanner bindings */
  $('#scanClose').addEventListener('click',closeScanner);
  $('#scanCapture').addEventListener('click',captureCameraScan);
  $('#scanGallery').addEventListener('click',()=>{ closeScanner(); $('#fileGallery').click(); });
  $('#scanNativeBtn').addEventListener('click',()=>{ closeScanner(); $('#fileCamera').click(); });
  $('#scanAutoToggle').addEventListener('click',()=>{
    scanState.auto=!scanState.auto; scanState.steadyTicks=0;
    $('#scanAutoToggle').classList.toggle('on',scanState.auto);
    $('#scanAutoToggle').textContent=`Auto: ${scanState.auto?'ON':'OFF'}`;
  });
  $$('#scanOverlay .scan-ratio button').forEach(b=>b.addEventListener('click',()=>{
    scanState.ratio=b.dataset.ratio; scanState.steadyTicks=0; scanState.smoothQuad=null;
    $$('#scanOverlay .scan-ratio button').forEach(x=>x.classList.toggle('on',x===b));
  }));
  $('#scanTorch').addEventListener('click',async()=>{
    const track=scanState.stream?.getVideoTracks?.()[0]; if(!track) return;
    scanState.torch=!scanState.torch;
    try{ await track.applyConstraints({advanced:[{torch:scanState.torch}]}); $('#scanTorch').classList.toggle('on',scanState.torch); }
    catch(e){ scanState.torch=false; }
  });
  /* export */
  $('#btnExport').addEventListener('click',()=>openExport());
  $('#mbExport').addEventListener('click',()=>openExport());
  $('#bulkSavePdf').addEventListener('click',saveSelectedPdf);
  /* selection */
  $('#selAll').addEventListener('change',e=>{ state.selection.clear();
    if(e.target.checked) state.pages.forEach(p=>state.selection.add(p.id));
    renderWorkspace(); });
  $('#btnSelImages')?.addEventListener('click',()=>{ state.selection.clear();
    state.pages.filter(p=>p.ptype==='image').forEach(p=>state.selection.add(p.id));
    renderWorkspace(); });
  $('#bulkRemove').addEventListener('click',()=>removePages([...state.selection]));
  $('#bulkClear').addEventListener('click',()=>{ state.selection.clear(); renderWorkspace(); });
  /* mobile bar */
  // ensureEditor: opens editor if not open; returns true if already open, false + toast if no pages
  // returns 'opened' if editor was just opened (caller should defer sheet opening)
  const ensureEditor = () => {
    if($('#editor').hidden){
      const id=[...state.selection][0]||state.pages[0]?.id;
      if(id){ openEditor(id); return 'opened'; }
      else{ toast('Import some pages first','info'); return false; }
    }
    return true;
  };
  $('#mbEdit').addEventListener('click',()=>{ const r=ensureEditor(); if(r===true){ setTool(''); closeSheet(); } });
  const withEditor = (fn) => {
    const r = ensureEditor();
    if(!r) return;
    if(r==='opened') requestAnimationFrame(fn); else fn();
  };
  $('#mbTools').addEventListener('click', () => withEditor(() => {
    openSheet({title:'Tools',body:sheetList([
      {label:'Crop',icon:'crop',fn:()=>{ setTool('crop'); openSheet({title:'Crop',body:$('#secCrop')}); }},
      {label:'Text',icon:'type',fn:()=>{ setTool('text'); openSheet({title:'Text',body:$('#secText')}); }},
      {label:'Erase',icon:'eraser',fn:()=>{ setTool('erase'); openSheet({title:'Erase',body:$('#secErase')}); }},
      {label:'Page Numbers',icon:'hash',fn:()=>{ setTool('pgnum'); openSheet({title:'Page Numbers',body:$('#secPgNum')}); }},
      {label:'Rotate left',icon:'rotL',fn:()=>rotatePage(state.editingId,-90)},
      {label:'Rotate right',icon:'rotR',fn:()=>rotatePage(state.editingId,90)},
      {label:'Replace page',icon:'replace',fn:()=>pageAction(state.editingId,'replace')},
      {label:'Duplicate page',icon:'pages',fn:()=>duplicatePage(state.editingId)},
      {label:'Remove page',icon:'trash',fn:()=>removePages([state.editingId]),danger:true}
    ])});
  }));
  $('#mbAdjust').addEventListener('click', () => withEditor(() => {
    setTool(''); openSheet({body:$('#secAdjust')});
  }));
  const renderMobToolBar = () => {
    const bar = $('#mobToolBar'); if(!bar) return;
    const t = state.tool;
    if(!isMobile() || !t || $('#editor').hidden){ bar.hidden = true; bar.innerHTML = ''; return; }
    const titles = {crop:'Crop', text:'Text', erase:'Erase', pgnum:'Page Numbers'};
    const secs = {crop:'#secCrop', text:'#secText', erase:'#secErase', pgnum:'#secPgNum'};
    bar.hidden = false;
    if(t === 'crop'){
      bar.innerHTML = `<button class="btn btn-sec btn-sm" id="mtOpt">Options</button><button class="btn btn-primary btn-sm" id="mtApply">${ic('check')} Apply</button><button class="btn btn-ghost btn-sm" id="mtCancel">Cancel</button>`;
      bar.querySelector('#mtOpt').onclick = () => openSheet({title:'Crop', body:$(secs.crop)});
      bar.querySelector('#mtApply').onclick = applyCrop;
      bar.querySelector('#mtCancel').onclick = () => setTool('');
    } else if(t === 'text'){
      bar.innerHTML = `<button class="btn btn-sec btn-sm" id="mtAdd">${ic('plus')} Add text</button><button class="btn btn-sec btn-sm" id="mtOpt">Options</button><button class="btn btn-primary btn-sm" id="mtDone">Done</button>`;
      bar.querySelector('#mtAdd').onclick = () => addTextBox(0.5, 0.42);
      bar.querySelector('#mtOpt').onclick = () => openSheet({title:'Text', body:$(secs.text)});
      bar.querySelector('#mtDone').onclick = () => setTool('');
    } else {
      bar.innerHTML = `<button class="btn btn-sec btn-sm" id="mtOpt">${titles[t]} options</button><button class="btn btn-primary btn-sm" id="mtDone">Done</button>`;
      bar.querySelector('#mtOpt').onclick = () => openSheet({title:titles[t], body:$(secs[t])});
      bar.querySelector('#mtDone').onclick = () => setTool('');
    }
  };
  // Highlight active mobile tab when tool changes
  const updateMbActive = () => {
    renderMobToolBar();
    if(!isMobile()) return;
    const t = state.tool;
    $('#mbTools').classList.toggle('on', ['crop','text','erase','pgnum'].includes(t));
    $('#mbAdjust').classList.remove('on');
  };
  // Patch setTool to keep mobile bar in sync
  const _origSetTool = setTool;
  setTool = (t) => { _origSetTool(t); updateMbActive(); };
  /* file drag & drop (desktop) */
  let dragDepth=0;
  document.addEventListener('dragenter',e=>{ if([...e.dataTransfer.types].includes('Files')){ dragDepth++;
    if($('#editor').hidden) $('#dropVeil').hidden=false; } });
  document.addEventListener('dragleave',()=>{ dragDepth=Math.max(0,dragDepth-1); if(!dragDepth) hideVeil(); });
  document.addEventListener('dragover',e=>{ if([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  document.addEventListener('drop',e=>{ if(![...e.dataTransfer.types].includes('Files')) return;
    e.preventDefault(); dragDepth=0; hideVeil();
    if(e.target.closest?.('.pcard')) return; /* handled by card */
    if(e.dataTransfer.files.length) importFiles(e.dataTransfer.files); });
  /* keyboard */
  document.addEventListener('keydown',e=>{
    const typing=e.target.closest('input,textarea,select')||e.target.isContentEditable;
    if(e.key==='Escape'){
      if(!$('#scanOverlay').hidden) return closeScanner();
      if(popoverEl) return closePopover();
      if(!$('#sheetHost').hidden) return closeSheet();
      if(!$('#pickerModal').hidden) return hideModal('#pickerModal');
      if(!$('#exportModal').hidden) return hideModal('#exportModal');
      if(!$('#editor').hidden) return closeEditor();
      if(state.selection.size){ state.selection.clear(); renderWorkspace(); }
      return;
    }
    if(typing) return;
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){ e.preventDefault(); e.shiftKey?redo():undo(); return; }
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='y'){ e.preventDefault(); redo(); return; }
    if((e.key==='Delete'||e.key==='Backspace')&&state.selection.size&&$('#editor').hidden){
      e.preventDefault(); removePages([...state.selection]); }
    if(!$('#editor').hidden&&state.tool==='text'&&selectedTextId&&e.key==='Delete') deleteTextBox(selectedTextId);
  });
  let rsT; addEventListener('resize',()=>{ clearTimeout(rsT); rsT=setTimeout(()=>{
    closePopover();
    if(!isMobile()&&!$('#scanOverlay').hidden) closeScanner();
    if(!isMobile()&&!$('#sheetHost').hidden&&$('#sheetHost').querySelector('#secCrop,#secText,#secErase,#secAdjust,#secPgNum')) closeSheet();
    updateMbActive();
    if(!$('#editor').hidden&&state.tool!=='crop'){ layoutEditor(); renderEditorCanvas(); applyStageTransform(); } },160); });
  addEventListener('beforeunload',e=>{ if(state.pages.length){ e.preventDefault(); e.returnValue=''; } });
}
function hideVeil(){ $('#dropVeil').hidden=true; }

/* ================= MOBILE CAMERA DOCUMENT SCANNER ================= */
let scanSeq = 0, scanAnalCv = null;
const scanState = { stream:null, timer:null, ratio:'auto', auto:true, torch:false, smoothQuad:null, is16x9:false, steadyTicks:0, busy:false };

function default16x9Guide(vw, vh){
  const frameAr=vw/Math.max(1,vh), docAr = frameAr >= 1 ? 16/9 : 9/16;
  let w=0.86, h=(w*vw/docAr)/Math.max(1,vh);
  if(h>0.82){ h=0.82; w=(h*vh*docAr)/Math.max(1,vw); }
  const x0=(1-w)/2, y0=(1-h)/2;
  return { tl:{x:x0,y:y0}, tr:{x:x0+w,y:y0}, br:{x:x0+w,y:y0+h}, bl:{x:x0,y:y0+h} };
}

function detectWhiteDocument(src, ratioMode='auto'){
  const sw=src.videoWidth||src.width, sh=src.videoHeight||src.height; if(!sw||!sh) return null;
  const maxS=180, sc=Math.min(1,maxS/Math.max(sw,sh));
  const aw=Math.max(24,Math.round(sw*sc)), ah=Math.max(24,Math.round(sh*sc)), total=aw*ah;
  const tmp=scanAnalCv||(scanAnalCv=document.createElement('canvas')); tmp.width=aw; tmp.height=ah;
  const tctx=tmp.getContext('2d',{willReadFrequently:true}); tctx.drawImage(src,0,0,aw,ah);
  const px=tctx.getImageData(0,0,aw,ah).data;
  const lum=new Uint8Array(total), chr=new Uint8Array(total), histBins=new Int32Array(256);
  for(let i=0,p=0;i<total;i++,p+=4){
    const r=px[p], g=px[p+1], b=px[p+2];
    const y=(0.299*r+0.587*g+0.114*b)|0;
    const c=Math.max(r,g,b)-Math.min(r,g,b);
    lum[i]=y; chr[i]=c; histBins[y]++;
  }
  let acc=0, p45=0, p85=255, got45=false;
  for(let k=0;k<256;k++){
    acc+=histBins[k];
    if(!got45&&acc>=total*0.45){ p45=k; got45=true; }
    if(acc>=total*0.85){ p85=k; break; }
  }
  if(p85-p45<22&&p85<195) return null;
  const lumMin=p85-p45<22 ? 185 : Math.max(125,Math.min(205,Math.round(p45+(p85-p45)*0.48)));
  const mask=new Uint8Array(total), vis=new Uint8Array(total), stack=new Int32Array(total);
  for(let i=0;i<total;i++) mask[i]=(lum[i]>=lumMin&&chr[i]<=54)?1:0;

  let bestPts=null, bestArea=0;
  for(let s=0;s<total;s++){
    if(!mask[s]||vis[s]) continue;
    let sp=0, area=0, minX=aw, maxX=0, minY=ah, maxY=0;
    const pts=[];
    stack[sp++]=s; vis[s]=1;
    while(sp>0){
      const idx=stack[--sp];
      const x=idx%aw, y=(idx/aw)|0;
      area++; pts.push(idx);
      if(x<minX) minX=x; if(x>maxX) maxX=x;
      if(y<minY) minY=y; if(y>maxY) maxY=y;
      if(x>0&&mask[idx-1]&&!vis[idx-1]){ vis[idx-1]=1; stack[sp++]=idx-1; }
      if(x<aw-1&&mask[idx+1]&&!vis[idx+1]){ vis[idx+1]=1; stack[sp++]=idx+1; }
      if(y>0&&mask[idx-aw]&&!vis[idx-aw]){ vis[idx-aw]=1; stack[sp++]=idx-aw; }
      if(y<ah-1&&mask[idx+aw]&&!vis[idx+aw]){ vis[idx+aw]=1; stack[sp++]=idx+aw; }
    }
    const bbox=(maxX-minX+1)*(maxY-minY+1);
    if(area>=total*0.08&&area<=total*0.92&&area/Math.max(1,bbox)>=0.42&&area>bestArea){
      bestArea=area; bestPts=pts;
    }
  }
  if(!bestPts) return null;
  let tlIdx=bestPts[0], trIdx=bestPts[0], brIdx=bestPts[0], blIdx=bestPts[0];
  let tlV=1e9, trV=-1e9, brV=-1e9, blV=1e9;
  for(let k=0;k<bestPts.length;k++){
    const idx=bestPts[k], x=idx%aw, y=(idx/aw)|0;
    const s1=x+y, s2=x-y;
    if(s1<tlV){ tlV=s1; tlIdx=idx; }
    if(s1>brV){ brV=s1; brIdx=idx; }
    if(s2>trV){ trV=s2; trIdx=idx; }
    if(s2<blV){ blV=s2; blIdx=idx; }
  }
  const toNorm=idx=>({ x:clamp((idx%aw)/(aw-1),0.01,0.99), y:clamp(((idx/aw)|0)/(ah-1),0.01,0.99) });
  let q={ tl:toNorm(tlIdx), tr:toNorm(trIdx), br:toNorm(brIdx), bl:toNorm(blIdx) };
  const pxW=Math.max(Math.hypot((q.tr.x-q.tl.x)*sw,(q.tr.y-q.tl.y)*sh),Math.hypot((q.br.x-q.bl.x)*sw,(q.br.y-q.bl.y)*sh));
  const pxH=Math.max(Math.hypot((q.bl.x-q.tl.x)*sw,(q.bl.y-q.tl.y)*sh),Math.hypot((q.br.x-q.tr.x)*sw,(q.br.y-q.tr.y)*sh));
  if(pxW<sw*0.18||pxH<sh*0.18) return null;
  const ar=Math.max(pxW,pxH)/Math.max(1,Math.min(pxW,pxH));
  const is16x9 = ratioMode==='16:9' || (ar>=1.56&&ar<=1.98);
  if(ratioMode==='16:9'){
    const pxQ={ tl:{x:q.tl.x*sw,y:q.tl.y*sh}, tr:{x:q.tr.x*sw,y:q.tr.y*sh}, br:{x:q.br.x*sw,y:q.br.y*sh}, bl:{x:q.bl.x*sw,y:q.bl.y*sh} };
    const cx=(pxQ.tl.x+pxQ.tr.x+pxQ.br.x+pxQ.bl.x)/4, cy=(pxQ.tl.y+pxQ.tr.y+pxQ.br.y+pxQ.bl.y)/4;
    const land=pxW>=pxH, tAr=land?16/9:9/16;
    let rw=pxW, rh=rw/tAr;
    if(rh>sh*0.92){ rh=sh*0.92; rw=rh*tAr; }
    if(rw>sw*0.92){ rw=sw*0.92; rh=rw/tAr; }
    const x0=clamp((cx-rw/2)/sw,0.02,0.98-rw/sw), y0=clamp((cy-rh/2)/sh,0.02,0.98-rh/sh);
    const nw=rw/sw, nh=rh/sh;
    q={ tl:{x:x0,y:y0}, tr:{x:x0+nw,y:y0}, br:{x:x0+nw,y:y0+nh}, bl:{x:x0,y:y0+nh} };
  }
  return { quad:q, is16x9 };
}

function cropCanvasByQuad(srcCv, quadNorm, is16x9){
  const sw=srcCv.width, sh=srcCv.height;
  const q={
    tl:{x:quadNorm.tl.x*sw,y:quadNorm.tl.y*sh}, tr:{x:quadNorm.tr.x*sw,y:quadNorm.tr.y*sh},
    br:{x:quadNorm.br.x*sw,y:quadNorm.br.y*sh}, bl:{x:quadNorm.bl.x*sw,y:quadNorm.bl.y*sh}
  };
  const rw=Math.max(Math.hypot(q.tr.x-q.tl.x,q.tr.y-q.tl.y),Math.hypot(q.br.x-q.bl.x,q.br.y-q.bl.y));
  const rh=Math.max(Math.hypot(q.bl.x-q.tl.x,q.bl.y-q.tl.y),Math.hypot(q.br.x-q.tr.x,q.br.y-q.tr.y));
  let tw=rw, th=rh;
  if(is16x9){
    if(rw>=rh) th=tw*(9/16);
    else tw=th*(9/16);
  }
  const sc=Math.min(1,2200/Math.max(tw,th,1));
  const outW=Math.max(120,Math.round(tw*sc)), outH=Math.max(120,Math.round(th*sc));
  return warpQuadToCanvas(srcCv,q,outW,outH);
}

function commitScannedCanvas(cv, note){
  scanSeq++;
  const name=`Scan-${pad2(scanSeq-1)}.jpg`;
  const srcId=regSrc({kind:'image',img:cv,w:cv.width,h:cv.height});
  const p=makePage(srcId,cv.width,cv.height,{ptype:'image',fileName:name,tag:'Camera scan'});
  const autoSelect=state.pages.length===0||state.selection.size===state.pages.length;
  state.pages.push(p);
  if(autoSelect) state.selection.add(p.id);
  pushHistory(); renderWorkspace(); openEditor(p.id);
  toast(note||'Scanned & auto-cropped page','ok');
}

async function handleCameraPhotoFile(file){
  showLoader('Scanning & cropping document…');
  try{
    const {img,w,h}=await decodeImage(file);
    const cv=document.createElement('canvas');
    const sc=Math.min(1,2200/Math.max(w,h,1));
    cv.width=Math.max(1,Math.round(w*sc)); cv.height=Math.max(1,Math.round(h*sc));
    cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
    const det=detectWhiteDocument(cv,'auto');
    if(det){
      const out=cropCanvasByQuad(cv,det.quad,det.is16x9);
      commitScannedCanvas(out,det.is16x9?'Scanned & auto-cropped (16:9)':'Scanned & auto-cropped white page');
    } else {
      commitScannedCanvas(cv,'Photo imported');
    }
  }catch(e){
    toast(e.message||'Could not read camera photo','err');
  }finally{
    hideLoader();
  }
}

async function openCameraScanner(){
  if(!isMobile()) return;
  if(!navigator.mediaDevices?.getUserMedia){
    $('#fileCamera').click();
    return;
  }
  const ov=$('#scanOverlay'), vid=$('#scanVideo'), hud=$('#scanHud'), status=$('#scanStatus');
  scanState.smoothQuad=null; scanState.is16x9=false; scanState.steadyTicks=0; scanState.busy=false; scanState.torch=false;
  ov.hidden=false; document.body.style.overflow='hidden';
  status.textContent=scanState.ratio==='16:9'?'Align 16:9 document…':'Point camera at white page…';
  try{
    let stream;
    try{
      stream=await navigator.mediaDevices.getUserMedia({
        video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080},aspectRatio:{ideal:16/9}},
        audio:false
      });
    }catch(e){
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});
    }
    if(ov.hidden){ stream.getTracks().forEach(t=>t.stop()); return; }
    scanState.stream=stream;
    vid.srcObject=stream;
    await vid.play().catch(()=>{});
    const track=stream.getVideoTracks?.()[0];
    const hasTorch=!!track?.getCapabilities?.()?.torch;
    $('#scanTorch').hidden=!hasTorch;
    $('#scanTorch').classList.remove('on');
    clearInterval(scanState.timer);
    scanState.timer=setInterval(scanTick,150);
  }catch(e){
    closeScanner();
    $('#fileCamera').click();
  }
}

function closeScanner(){
  clearInterval(scanState.timer); scanState.timer=null;
  if(scanState.stream){ scanState.stream.getTracks().forEach(t=>t.stop()); scanState.stream=null; }
  const vid=$('#scanVideo'); if(vid) vid.srcObject=null;
  $('#scanOverlay').hidden=true;
  if($('#editor').hidden) document.body.style.overflow='';
}

function scanTick(){
  const vid=$('#scanVideo'), hud=$('#scanHud'), status=$('#scanStatus');
  if($('#scanOverlay').hidden||vid.readyState<2||!vid.videoWidth||scanState.busy) return;
  const rect=hud.getBoundingClientRect();
  const hw=Math.max(1,Math.round(rect.width)), hh=Math.max(1,Math.round(rect.height));
  if(hud.width!==hw||hud.height!==hh){ hud.width=hw; hud.height=hh; }
  const det=detectWhiteDocument(vid,scanState.ratio);
  const ctx=hud.getContext('2d');
  ctx.clearRect(0,0,hw,hh);

  // Map video coordinates (object-fit: cover) to HUD canvas pixels
  const vr=vid.videoWidth/vid.videoHeight, hr=hw/hh;
  const dispW=vr>hr?hh*vr:hw, dispH=vr>hr?hh:hw/vr;
  const ox=(hw-dispW)/2, oy=(hh-dispH)/2;
  const mapPt=pt=>({ x:ox+pt.x*dispW, y:oy+pt.y*dispH });

  if(det){
    const prev=scanState.smoothQuad;
    let delta=1;
    if(prev){
      const lerp=(a,b)=>a+(b-a)*0.38;
      const nq={
        tl:{x:lerp(prev.tl.x,det.quad.tl.x),y:lerp(prev.tl.y,det.quad.tl.y)},
        tr:{x:lerp(prev.tr.x,det.quad.tr.x),y:lerp(prev.tr.y,det.quad.tr.y)},
        br:{x:lerp(prev.br.x,det.quad.br.x),y:lerp(prev.br.y,det.quad.br.y)},
        bl:{x:lerp(prev.bl.x,det.quad.bl.x),y:lerp(prev.bl.y,det.quad.bl.y)}
      };
      delta=Math.max(
        Math.hypot(nq.tl.x-prev.tl.x,nq.tl.y-prev.tl.y),
        Math.hypot(nq.tr.x-prev.tr.x,nq.tr.y-prev.tr.y),
        Math.hypot(nq.br.x-prev.br.x,nq.br.y-prev.br.y),
        Math.hypot(nq.bl.x-prev.bl.x,nq.bl.y-prev.bl.y)
      );
      scanState.smoothQuad=nq;
    } else scanState.smoothQuad=det.quad;
    scanState.is16x9=det.is16x9;
    if(delta<0.028) scanState.steadyTicks++; else scanState.steadyTicks=0;

    const q=scanState.smoothQuad, p0=mapPt(q.tl), p1=mapPt(q.tr), p2=mapPt(q.br), p3=mapPt(q.bl);
    const locked=scanState.steadyTicks>=3;
    ctx.strokeStyle=locked?'#2dc38d':'#5e76fb';
    ctx.fillStyle=locked?'rgba(45,195,141,.16)':'rgba(94,118,251,.14)';
    ctx.lineWidth=3;
    ctx.beginPath();
    ctx.moveTo(p0.x,p0.y); ctx.lineTo(p1.x,p1.y); ctx.lineTo(p2.x,p2.y); ctx.lineTo(p3.x,p3.y);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    status.textContent=scanState.auto
      ? (locked?(det.is16x9?'16:9 document locked — capturing…':'Hold steady — auto scanning…'):(det.is16x9?'16:9 white document detected':'White page detected — hold steady'))
      : (det.is16x9?'16:9 document ready — tap capture':'White page ready — tap capture');

    if(scanState.auto&&scanState.steadyTicks>=6){
      captureCameraScan();
    }
  } else {
    scanState.smoothQuad=null; scanState.is16x9=false; scanState.steadyTicks=0;
    if(scanState.ratio==='16:9'){
      const g=default16x9Guide(vid.videoWidth,vid.videoHeight);
      const p0=mapPt(g.tl), p1=mapPt(g.tr), p2=mapPt(g.br), p3=mapPt(g.bl);
      ctx.strokeStyle='rgba(255,255,255,.72)'; ctx.lineWidth=2; ctx.setLineDash([8,6]);
      ctx.beginPath(); ctx.moveTo(p0.x,p0.y); ctx.lineTo(p1.x,p1.y); ctx.lineTo(p2.x,p2.y); ctx.lineTo(p3.x,p3.y); ctx.closePath(); ctx.stroke();
      ctx.setLineDash([]);
      status.textContent='Align document inside 16:9 frame…';
    } else {
      status.textContent='Point camera at white page…';
    }
  }
}

function captureCameraScan(){
  const vid=$('#scanVideo');
  if(!vid||!vid.videoWidth||scanState.busy) return;
  scanState.busy=true;
  const fcv=document.createElement('canvas'); fcv.width=vid.videoWidth; fcv.height=vid.videoHeight;
  fcv.getContext('2d').drawImage(vid,0,0,fcv.width,fcv.height);
  const fresh=detectWhiteDocument(fcv,scanState.ratio);
  const quad=fresh?.quad||scanState.smoothQuad||(scanState.ratio==='16:9'?default16x9Guide(fcv.width,fcv.height):null);
  const is16x9=fresh?.is16x9||scanState.is16x9||(scanState.ratio==='16:9');
  closeScanner();
  if(quad){
    const out=cropCanvasByQuad(fcv,quad,is16x9);
    commitScannedCanvas(out,is16x9?'Scanned & auto-cropped (16:9)':'Scanned & auto-cropped white page');
  } else {
    commitScannedCanvas(fcv,'Scanned document');
  }
}

function openAddSheet(){
  const body=document.createElement('div'); body.className='sheet-list';
  const mk=(icon,label,fn)=>{ const b=document.createElement('button'); b.className='sheet-item';
    b.innerHTML=ic(icon)+`<span>${label}</span>`; b.addEventListener('click',()=>{closeSheet();fn();}); body.appendChild(b); };
  if(isMobile()) mk('camera','Camera auto-scanner',openCameraScanner);
  mk('upload','Import files (PDF, JPG, PNG, …)',()=>$('#fileImport').click());
  mk('blank','Add blank page — A4 portrait',()=>addBlank(1240,1754,'Blank A4'));
  mk('blank','Add blank page — A4 landscape',()=>addBlank(1754,1240,'Blank A4 · landscape'));
  mk('blank','Add blank page — Letter',()=>addBlank(1275,1650,'Blank Letter'));
  mk('blank','Add blank page — Square',()=>addBlank(1400,1400,'Blank square'));
  openSheet({title:'Add pages',body});
}
function addBlank(w,h,label){
  const autoSelect=state.pages.length===0||state.selection.size===state.pages.length;
  const srcId=regSrc({kind:'blank',w,h,color:'#ffffff'});
  const p=makePage(srcId,w,h,{ptype:'blank',fileName:label,tag:'Blank page'});
  state.pages.push(p); if(autoSelect) state.selection.add(p.id);
  pushHistory(); renderWorkspace(); toast('Blank page added','ok');
}

/* ================= INIT ================= */
if(!window.pdfjsLib||!window.PDFLib||!window.JSZip){
  addEventListener('load',()=>toast('Some libraries failed to load. Check your connection and reload.','err',null,9000));
} else {
  pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}
wireStatic(); renderWorkspace();
})();