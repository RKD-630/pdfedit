/* =========================================================
   PDF EDITOR — MAIN APPLICATION
   ========================================================= */
pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const { PDFDocument, rgb, degrees, StandardFonts } = PDFLib;

/* ---------- STATE ---------- */
const state = {
  pdfDoc: null,
  pdfBytes: null,
  fileName: "document.pdf",
  currentPage: 1,
  totalPages: 0,
  scale: 1.0,
  baseScale: 1.0,
  pageDimensions: [], // {width, height} in PDF points
  tool: "select",
  // Per-page annotations:
  // pages[i] = { texts:[], strokes:[], erasers:[], highlights:[] }
  pages: [],
  // Global settings:
  pageNum: null,   // { apply, range, position, format, prefix, suffix, font, size, color, bold, italic, margin }
  headerFooter: null,
  // Tool options
  pencil: { color: "#000000", thickness: 3 },
  eraser: { mode: "rectangle", color: "#ffffff", size: 40 },
  text: {
    fontFamily: "Arial",
    fontSize: 14,
    bold: false, italic: false, underline: false,
    color: "#000000",
    highlight: null,
    align: "left"
  },
  // History
  history: [],
  historyIndex: -1,
  // Selection
  selectedTextId: null,
  // Find
  findMatches: [],
  findCurrent: -1,
  // Fonts
  fonts: [
    "Arial","Times New Roman","Georgia","Verdana","Courier New",
    "Noto Sans","Noto Serif","Noto Sans Devanagari","Noto Serif Devanagari",
    "Kruti Dev 010","Kruti Dev 014"
  ],
  customFonts: {}, // name -> {face, dataUrl}
  // Rendering
  rendering: false,
  pageRenderTask: null,
  textContent: [], // per-page extracted text items
};

/* ---------- DOM ---------- */
const $ = id => document.getElementById(id);
const pdfCanvas = $("pdfCanvas");
const drawCanvas = $("drawCanvas");
const pdfCtx = pdfCanvas.getContext("2d");
const drawCtx = drawCanvas.getContext("2d");
const annotLayer = $("annotLayer");
const textLayer = $("textLayer");
const pageWrap = $("pageWrap");
const ctxBar = $("ctxBar");
const eraserCanvas = $("eraserCanvas");
const eraserCtx = eraserCanvas.getContext("2d");
const eraserCursor = $("eraserCursor");
const textCopyBtn = $("textCopyBtn");

/* ---------- UTILITIES ---------- */
function toast(msg, type=""){
  const t = $("toast");
  t.textContent = msg;
  t.className = "show " + type;
  clearTimeout(t._t);
  t._t = setTimeout(()=>t.className="", 2800);
}
function showLoading(msg="Loading…", progress=null){
  $("loadingMsg").textContent = msg;
  $("progressFill").style.width = (progress==null?0:Math.round(progress*100))+"%";
  $("loading").classList.add("show");
}
function hideLoading(){ $("loading").classList.remove("show"); }

function uid(){ return "o"+Math.random().toString(36).slice(2,10); }

function parseRange(str, max){
  const set = new Set();
  if(!str) return set;
  str.split(",").forEach(part=>{
    part = part.trim();
    if(!part) return;
    const m = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if(m){
      let a=+m[1], b=+m[2];
      if(a>b)[a,b]=[b,a];
      for(let i=a;i<=b;i++) if(i>=1 && i<=max) set.add(i);
    } else {
      const n = +part;
      if(n>=1 && n<=max) set.add(n);
    }
  });
  return set;
}

/* ---------- FONT LOADING ---------- */
function populateFontSelects(){
  const allFonts = [...state.fonts, ...Object.keys(state.customFonts)];
  const unique = [...new Set(allFonts)];
  document.querySelectorAll(".font-select, #pnFont, #hfFont").forEach(sel=>{
    const cur = sel.value;
    sel.innerHTML = "";
    unique.forEach(f=>{
      const o = document.createElement("option");
      o.value = f; o.textContent = f;
      o.style.fontFamily = `"${f}", sans-serif`;
      sel.appendChild(o);
    });
    if(unique.includes(cur)) sel.value = cur;
  });
}
$("fontLoadBtn").addEventListener("click", async ()=>{
  const name = $("fontName").value.trim();
  const file = $("fontFile").files[0];
  if(!name){ toast("Please enter a font name","err"); return; }
  if(!file){ toast("Please choose a font file","err"); return; }
  try{
    const buf = await file.arrayBuffer();
    const face = new FontFace(name, buf);
    await face.load();
    document.fonts.add(face);
    // Store data URL for export (pdf-lib needs raw bytes)
    const blob = new Blob([buf], {type: file.type || "font/ttf"});
    const dataUrl = await new Promise(r=>{
      const fr = new FileReader();
      fr.onload = ()=>r(fr.result);
      fr.readAsArrayBuffer(blob);
    });
    state.customFonts[name] = { face, data: dataUrl };
    if(!state.fonts.includes(name)) state.fonts.push(name);
    populateFontSelects();
    toast(`Font "${name}" loaded ✓`,"ok");
    $("fontModal").classList.remove("show");
  }catch(e){
    console.error(e);
    toast("Failed to load font: "+e.message,"err");
  }
});

/* ---------- IMPORT ---------- */
$("importBtn").addEventListener("click", ()=>$("fileInput").click());
$("fileInput").addEventListener("change", async e=>{
  const file = e.target.files[0];
  if(!file) return;
  if(file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")){
    toast("Please select a PDF file","err"); return;
  }
  try{
    showLoading("Reading PDF…", 0.1);
    state.fileName = file.name;
    const buf = await file.arrayBuffer();
    state.pdfBytes = new Uint8Array(buf);
    showLoading("Parsing PDF…", 0.3);
    state.pdfDoc = await pdfjsLib.getDocument({
      data: state.pdfBytes.slice(0),
      cMapUrl: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/cmaps/",
      cMapPacked: true,
    }).promise;
    state.totalPages = state.pdfDoc.numPages;
    state.pages = new Array(state.totalPages).fill(null).map(()=>({
      texts: [], strokes: [], erasers: [], highlights: []
    }));
    state.textContent = new Array(state.totalPages).fill(null);
    state.pageDimensions = new Array(state.totalPages).fill(null);
    state.currentPage = 1;
    showLoading("Measuring pages…", 0.5);
    for(let i=1;i<=state.totalPages;i++){
      const p = await state.pdfDoc.getPage(i);
      const vp = p.getViewport({scale:1});
      state.pageDimensions[i-1] = { width: vp.width, height: vp.height };
    }
    showLoading("Building thumbnails…", 0.7);
    await buildThumbnails();
    showLoading("Rendering page 1…", 0.9);
    await renderCurrentPage();
    fitToWidth();
    hideLoading();
    $("emptyState").style.display = "none";
    pageWrap.style.display = "block";
    $("saveBtn").disabled = false;
    ["undoBtn","redoBtn","zoomInBtn","zoomOutBtn","fitBtn","findBtn","thumbToggle",
     "prevPageBtn","nextPageBtn"].forEach(id=>$(id).disabled=false);
    updatePageLabel();
    pushHistory("import");
    toast(`Loaded ${state.totalPages} page(s)`,"ok");
  }catch(err){
    console.error(err);
    hideLoading();
    if(/password/i.test(err.message||"")){
      toast("This PDF is password-protected and cannot be opened.","err");
    } else {
      toast("Failed to load PDF: "+(err.message||err),"err");
    }
  }
  e.target.value = "";
});

/* ---------- THUMBNAILS ---------- */
async function buildThumbnails(){
  const list = $("thumbList");
  list.innerHTML = "";
  for(let i=1;i<=state.totalPages;i++){
    const page = await state.pdfDoc.getPage(i);
    const vp = page.getViewport({scale:0.3});
    const c = document.createElement("canvas");
    c.width = vp.width; c.height = vp.height;
    await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
    const isDeleted = state.deletedPages && state.deletedPages.has(i);
    const div = document.createElement("div");
    div.className = "thumb" + (i===state.currentPage?" active":"") + (isDeleted?" deleted":"");
    div.dataset.page = i;
    div.appendChild(c);
    const num = document.createElement("div");
    num.className = "num"; num.textContent = i;
    div.appendChild(num);
    const actions = document.createElement("div");
    actions.className = "actions";
    const rot = document.createElement("button");
    rot.textContent = "⟳"; rot.title = "Rotate 90°";
    rot.onclick = ev=>{ev.stopPropagation(); rotatePage(i);};
    const del = document.createElement("button");
    del.textContent = "✕"; del.title = "Delete page";
    del.onclick = ev=>{ev.stopPropagation(); deletePage(i);};
    actions.appendChild(rot); actions.appendChild(del);
    div.appendChild(actions);
    div.onclick = ()=>goToPage(i);
    list.appendChild(div);
  }
}
function updateThumbActive(){
  document.querySelectorAll(".thumb").forEach(t=>{
    t.classList.toggle("active", +t.dataset.page === state.currentPage);
  });
}

/* ---------- RENDER PAGE ---------- */
async function renderCurrentPage(){
  if(!state.pdfDoc) return;
  if(state.rendering){
    if(state.pageRenderTask) state.pageRenderTask.cancel();
  }
  state.rendering = true;
  const page = await state.pdfDoc.getPage(state.currentPage);
  const vp0 = page.getViewport({scale:1});
  const scale = state.baseScale * state.scale;
  const viewport = page.getViewport({scale});

  pdfCanvas.width = viewport.width;
  pdfCanvas.height = viewport.height;
  drawCanvas.width = viewport.width;
  drawCanvas.height = viewport.height;
  eraserCanvas.width = viewport.width;
  eraserCanvas.height = viewport.height;
  pageWrap.style.width = viewport.width + "px";
  pageWrap.style.height = viewport.height + "px";

  try{
    state.pageRenderTask = page.render({
      canvasContext: pdfCtx, viewport
    });
    await state.pageRenderTask.promise;
  }catch(e){
    if(e.name !== "RenderingCancelledException") throw e;
    state.rendering = false; return;
  }
  state.rendering = false;

  // Render annotations for this page
  renderAnnotations();
  // Extract text content (lazy)
  if(!state.textContent[state.currentPage-1]){
    const tc = await page.getTextContent();
    state.textContent[state.currentPage-1] = tc;
  }
  buildTextLayer();
}

function buildTextLayer(){
  textLayer.querySelectorAll(".pdf-text-item").forEach(e=>e.remove());
  const tc = state.textContent[state.currentPage-1];
  if(!tc || !tc.items || tc.items.length === 0) return;

  const scale = state.baseScale * state.scale;
  const pageDim = state.pageDimensions[state.currentPage-1];
  if(!pageDim) return;
  const pageH = pageDim.height;

  const frag = document.createDocumentFragment();

  tc.items.forEach(item=>{
    if(!item.str || !item.transform) return;
    const tx = item.transform[4];
    const ty = item.transform[5];
    const w = item.width;
    const h = item.height || 12;

    const cx = tx * scale;
    const cy = (pageH - ty) * scale;
    const cw = w * scale;
    const ch = h * scale;

    const span = document.createElement("span");
    span.className = "pdf-text-item";
    span.textContent = item.str;
    span.style.left = cx + "px";
    span.style.top = (cy - ch) + "px";
    span.style.fontSize = ch + "px";
    span.style.lineHeight = ch + "px";
    if(cw > 0) span.style.width = cw + "px";
    span.style.fontFamily = `"${guessFontFamily(item)}", sans-serif`;

    frag.appendChild(span);
  });

  textLayer.appendChild(frag);
  textLayer.classList.toggle("active", state.tool === "select");
}

function renderAnnotations(){
  annotLayer.innerHTML = "";
  const pg = state.pages[state.currentPage-1];
  if(!pg) return;
  // Highlights
  pg.highlights.forEach(h=>{
    const d = document.createElement("div");
    d.className = "highlight-bg";
    d.style.left = h.x+"px"; d.style.top = h.y+"px";
    d.style.width = h.w+"px"; d.style.height = h.h+"px";
    d.style.background = h.color;
    annotLayer.appendChild(d);
  });
  // Redraw eraser canvas
  redrawErasers();
  // Pencil strokes
  redrawStrokes();
  // Text objects
  pg.texts.forEach(t=>createTextElement(t));
  // Page number
  if(state.pageNum){
    const set = resolvePageSet(state.pageNum.apply, state.pageNum.range, state.totalPages, state.currentPage);
    if(set.has(state.currentPage)){
      drawPageNumber();
    }
  }
  // Header/footer
  if(state.headerFooter){
    const set = resolvePageSet(state.headerFooter.apply, state.headerFooter.range, state.totalPages, state.currentPage);
    if(set.has(state.currentPage)){
      drawHeaderFooter();
    }
  }
}

function resolvePageSet(apply, range, total, current){
  if(apply==="all"){
    const s = new Set(); for(let i=1;i<=total;i++) s.add(i); return s;
  }
  if(apply==="current") return new Set([current]);
  return parseRange(range||"", total);
}

/* ---------- TEXT OBJECTS ---------- */
function createTextElement(t){
  const el = document.createElement("div");
  el.className = "text-obj";
  el.dataset.id = t.id;
  el.style.left = t.x+"px";
  el.style.top = t.y+"px";
  el.style.width = t.w+"px";
  el.style.minHeight = t.h+"px";
  el.style.direction = "ltr";
  el.style.textAlign = t.align || "left";

  const content = document.createElement("div");
  content.className = "text-content";
  content.dir = "ltr";
  content.style.fontFamily = `"${t.fontFamily}", sans-serif`;
  content.style.fontSize = t.fontSize+"px";
  content.style.color = t.color;
  content.style.fontWeight = t.bold?"700":"400";
  content.style.fontStyle = t.italic?"italic":"normal";
  content.style.textDecoration = t.underline?"underline":"none";
  content.style.textAlign = t.align || "left";
  content.style.direction = "ltr";
  content.style.lineHeight = "1.2";
  content.style.whiteSpace = "pre-wrap";
  content.style.wordBreak = "break-word";
  content.style.outline = "none";
  content.style.minWidth = "20px";
  content.style.minHeight = "1em";
  content.textContent = t.text;
  el.appendChild(content);

  if(state.selectedTextId === t.id) el.classList.add("selected");
  // Handles
  ["nw","ne","sw","se"].forEach(pos=>{
    const h = document.createElement("div");
    h.className = "handle "+pos;
    h.dataset.handle = pos;
    h.contentEditable = "false";
    el.appendChild(h);
  });
  attachTextHandlers(el, t);
  annotLayer.appendChild(el);
  return el;
}

function attachTextHandlers(el, t){
  let dragState = null;
  const start = (ev)=>{
    if(ev.target.classList.contains("handle")){
      startResize(ev, el, t, ev.target.dataset.handle); return;
    }
    ev.stopPropagation();
    selectText(t.id);
    const pt = getPointer(ev);
    dragState = { startX: pt.x, startY: pt.y, origX: t.x, origY: t.y };
    const move = (e)=>{
      const p = getPointer(e);
      t.x = dragState.origX + (p.x - dragState.startX);
      t.y = dragState.origY + (p.y - dragState.startY);
      el.style.left = t.x+"px"; el.style.top = t.y+"px";
    };
    const end = ()=>{
      if(dragState && (t.x !== dragState.origX || t.y !== dragState.origY)){
        pushHistory("move-text");
      }
      dragState = null;
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", end);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
    window.addEventListener("touchmove", move, {passive:false});
    window.addEventListener("touchend", end);
  };
  el.addEventListener("mousedown", start);
  el.addEventListener("touchstart", start, {passive:false});
  el.addEventListener("dblclick", ev=>{
    ev.stopPropagation();
    enterTextEdit(el, t);
  });
}

function startResize(ev, el, t, handle){
  ev.stopPropagation(); ev.preventDefault();
  const pt = getPointer(ev);
  const orig = { x:t.x, y:t.y, w:t.w, h:parseFloat(el.style.minHeight)||t.h };
  const move = (e)=>{
    const p = getPointer(e);
    const dx = p.x - pt.x, dy = p.y - pt.y;
    if(handle.includes("e")) t.w = Math.max(30, orig.w + dx);
    if(handle.includes("s")){
      t.h = Math.max(20, orig.h + dy);
      el.style.minHeight = t.h + "px";
    }
    if(handle.includes("w")){
      const newW = Math.max(30, orig.w - dx);
      t.x = orig.x + (orig.w - newW);
      t.w = newW;
    }
    if(handle.includes("n")){
      const newH = Math.max(20, orig.h - dy);
      t.y = orig.y + (orig.h - newH);
      t.h = newH;
      el.style.minHeight = newH + "px";
    }
    el.style.left = t.x+"px"; el.style.top = t.y+"px"; el.style.width = t.w+"px";
  };
  const end = ()=>{
    pushHistory("resize-text");
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", end);
    window.removeEventListener("touchmove", move);
    window.removeEventListener("touchend", end);
  };
  window.addEventListener("mousemove", move);
  window.addEventListener("mouseup", end);
  window.addEventListener("touchmove", move, {passive:false});
  window.addEventListener("touchend", end);
}

function selectText(id){
  state.selectedTextId = id;
  document.querySelectorAll(".text-obj").forEach(e=>{
    e.classList.toggle("selected", e.dataset.id === id);
  });
  if(id){
    const t = findText(id);
    if(t){
      state.text.fontFamily = t.fontFamily;
      state.text.fontSize = t.fontSize;
      state.text.bold = t.bold;
      state.text.italic = t.italic;
      state.text.underline = t.underline;
      state.text.color = t.color;
      state.text.align = t.align;
      updateCtxBar();
    }
  }
}
function findText(id){
  const pg = state.pages[state.currentPage-1];
  return pg.texts.find(t=>t.id===id);
}

function enterTextEdit(el, t){
  const content = el.querySelector(".text-content") || el;
  content.contentEditable = "true";
  content.dir = "ltr";
  content.style.direction = "ltr";
  content.style.textAlign = t.align || "left";
  content.focus();

  // If text exists, select all; if empty, collapse to start so typing begins at left
  const range = document.createRange();
  range.selectNodeContents(content);
  if(!t.text){
    range.collapse(true);
  }
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);

  const finish = ()=>{
    content.contentEditable = "false";
    const newText = content.innerText.replace(/\r\n/g, "\n");
    if(newText !== t.text){
      t.text = newText;
      pushHistory("edit-text");
    }
    content.removeEventListener("blur", finish);
    content.removeEventListener("keydown", keyHandler);
  };
  const keyHandler = (e)=>{
    if(e.key==="Escape"){ content.blur(); }
  };
  content.addEventListener("blur", finish);
  content.addEventListener("keydown", keyHandler);
}

/* ---------- POINTER HELPERS ---------- */
function getPointer(ev){
  if(ev.touches && ev.touches[0]) return {x:ev.touches[0].clientX, y:ev.touches[0].clientY};
  if(ev.changedTouches && ev.changedTouches[0]) return {x:ev.changedTouches[0].clientX, y:ev.changedTouches[0].clientY};
  return {x:ev.clientX, y:ev.clientY};
}
function getLocalPointer(ev){
  const rect = pageWrap.getBoundingClientRect();
  const p = getPointer(ev);
  return { x: p.x - rect.left, y: p.y - rect.top };
}

/* ---------- PENCIL ---------- */
let pencilState = null;
function startPencil(ev){
  if(state.tool !== "pencil") return;
  ev.preventDefault();
  const p = getLocalPointer(ev);
  const pg = state.pages[state.currentPage-1];
  const stroke = {
    id: uid(),
    color: state.pencil.color,
    thickness: state.pencil.thickness,
    points: [p]
  };
  pg.strokes.push(stroke);
  pencilState = { stroke };
  drawStroke(stroke);
  const move = (e)=>{
    e.preventDefault();
    const pt = getLocalPointer(e);
    stroke.points.push(pt);
    drawStroke(stroke);
  };
  const end = ()=>{
    pushHistory("pencil");
    pencilState = null;
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", end);
    window.removeEventListener("touchmove", move);
    window.removeEventListener("touchend", end);
  };
  window.addEventListener("mousemove", move);
  window.addEventListener("mouseup", end);
  window.addEventListener("touchmove", move, {passive:false});
  window.addEventListener("touchend", end);
}
function drawStroke(s){
  // Redraw all strokes (simple approach)
  redrawStrokes();
}
function redrawStrokes(){
  const pg = state.pages[state.currentPage-1];
  drawCtx.clearRect(0,0,drawCanvas.width,drawCanvas.height);
  pg.strokes.forEach(s=>{
    if(s.points.length < 2) return;
    drawCtx.strokeStyle = s.color;
    drawCtx.lineWidth = s.thickness;
    drawCtx.lineCap = "round";
    drawCtx.lineJoin = "round";
    drawCtx.beginPath();
    // Smoothing via quadratic curves
    drawCtx.moveTo(s.points[0].x, s.points[0].y);
    for(let i=1;i<s.points.length-1;i++){
      const mid = {
        x: (s.points[i].x + s.points[i+1].x)/2,
        y: (s.points[i].y + s.points[i+1].y)/2
      };
      drawCtx.quadraticCurveTo(s.points[i].x, s.points[i].y, mid.x, mid.y);
    }
    const last = s.points[s.points.length-1];
    drawCtx.lineTo(last.x, last.y);
    drawCtx.stroke();
  });
}

/* ---------- ERASER ---------- */
let eraserState = null;

function redrawErasers(){
  eraserCtx.clearRect(0, 0, eraserCanvas.width, eraserCanvas.height);
  const pg = state.pages[state.currentPage-1];
  if(!pg) return;
  pg.erasers.forEach(e=>drawEraserItem(eraserCtx, e));
}

function drawEraserItem(ctx, e, scale=1){
  if(e.shape === "rectangle"){
    ctx.fillStyle = e.color;
    ctx.fillRect(e.x * scale, e.y * scale, e.w * scale, e.h * scale);
  } else if(e.shape === "circle"){
    ctx.fillStyle = e.color;
    ctx.beginPath();
    const cx = (e.x + e.r) * scale;
    const cy = (e.y + e.r) * scale;
    ctx.arc(cx, cy, e.r * scale, 0, Math.PI*2);
    ctx.fill();
  } else if(e.shape === "stroke" || e.shape === "brush"){
    if(!e.points || e.points.length === 0) return;
    const r = (e.size || (state.eraser.size * 2)) * scale;
    if(e.points.length === 1){
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(e.points[0].x * scale, e.points[0].y * scale, r / 2, 0, Math.PI*2);
      ctx.fill();
    } else {
      ctx.strokeStyle = e.color;
      ctx.lineWidth = r;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(e.points[0].x * scale, e.points[0].y * scale);
      for(let i=1; i<e.points.length; i++){
        ctx.lineTo(e.points[i].x * scale, e.points[i].y * scale);
      }
      ctx.stroke();
    }
  }
}

function startEraser(ev){
  if(state.tool !== "eraser") return;
  ev.preventDefault();
  const p = getLocalPointer(ev);
  const pg = state.pages[state.currentPage-1];

  if(state.eraser.mode === "circle"){
    // Live continuous circle eraser
    const r = state.eraser.size;
    const stroke = {
      id: uid(),
      shape: "stroke",
      color: state.eraser.color,
      size: r * 2,
      points: [p]
    };
    pg.erasers.push(stroke);
    eraserState = { stroke, r, lastPoint: p };

    // Erase live at start position
    eraserCtx.fillStyle = state.eraser.color;
    eraserCtx.beginPath();
    eraserCtx.arc(p.x, p.y, r, 0, Math.PI*2);
    eraserCtx.fill();

    eraseTextUnderPoint(pg, p.x, p.y, r);
    updateEraserCursor(p.x, p.y);

    const move = (e)=>{
      e.preventDefault();
      const pt = getLocalPointer(e);
      if(!eraserState) return;
      stroke.points.push(pt);

      // Draw continuous live eraser segment
      eraserCtx.strokeStyle = stroke.color;
      eraserCtx.lineWidth = stroke.size;
      eraserCtx.lineCap = "round";
      eraserCtx.lineJoin = "round";
      eraserCtx.beginPath();
      eraserCtx.moveTo(eraserState.lastPoint.x, eraserState.lastPoint.y);
      eraserCtx.lineTo(pt.x, pt.y);
      eraserCtx.stroke();

      eraseTextUnderPoint(pg, pt.x, pt.y, r);
      eraserState.lastPoint = pt;
      updateEraserCursor(pt.x, pt.y);
    };

    const end = ()=>{
      pushHistory("erase");
      eraserState = null;
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", end);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
    };

    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
    window.addEventListener("touchmove", move, {passive:false});
    window.addEventListener("touchend", end);

  } else {
    // Rectangle area eraser
    eraserState = { start: p, current: p };
    const move = (e)=>{
      e.preventDefault();
      eraserState.current = getLocalPointer(e);
      drawEraserRectPreview();
    };
    const end = ()=>{
      applyEraserRect();
      eraserState = null;
      drawCtx.clearRect(0,0,drawCanvas.width,drawCanvas.height);
      redrawStrokes();
      redrawErasers();
      renderAnnotations();
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", end);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
    window.addEventListener("touchmove", move, {passive:false});
    window.addEventListener("touchend", end);
  }
}

function drawEraserRectPreview(){
  redrawStrokes();
  if(!eraserState) return;
  const {start, current} = eraserState;
  drawCtx.save();
  drawCtx.strokeStyle = "#ed4245";
  drawCtx.lineWidth = 2;
  drawCtx.setLineDash([5,5]);
  const x = Math.min(start.x, current.x);
  const y = Math.min(start.y, current.y);
  const w = Math.abs(current.x - start.x);
  const h = Math.abs(current.y - start.y);
  drawCtx.strokeRect(x, y, w, h);
  drawCtx.restore();
}

function applyEraserRect(){
  if(!eraserState) return;
  const pg = state.pages[state.currentPage-1];
  const {start, current} = eraserState;
  const x = Math.min(start.x, current.x);
  const y = Math.min(start.y, current.y);
  const w = Math.abs(current.x - start.x);
  const h = Math.abs(current.y - start.y);
  if(w < 3 || h < 3) return;
  pg.erasers.push({ id: uid(), shape:"rectangle", x, y, w, h, color: state.eraser.color });
  pg.strokes = pg.strokes.filter(s=>!strokeInsideRect(s, x, y, w, h));
  pg.texts = pg.texts.filter(t=>!(t.x>=x && t.y>=y && t.x+t.w<=x+w && t.y+(t.h||20)<=y+h));
  pushHistory("erase");
}

function eraseTextUnderPoint(pg, cx, cy, r){
  const beforeCount = pg.texts.length;
  pg.texts = pg.texts.filter(t=>{
    const tcx = t.x + t.w/2, tcy = t.y + (t.h||20)/2;
    const d = Math.hypot(tcx-cx, tcy-cy);
    return !(d + Math.max(t.w, t.h||20)/2 < r);
  });
  if(pg.texts.length !== beforeCount){
    annotLayer.querySelectorAll(".text-obj").forEach(el=>{
      if(!pg.texts.some(t=>t.id === el.dataset.id)){
        el.remove();
      }
    });
  }
}

function updateEraserCursor(x, y){
  if(state.tool === "eraser" && state.eraser.mode === "circle"){
    const r = state.eraser.size;
    eraserCursor.style.display = "block";
    eraserCursor.style.left = x + "px";
    eraserCursor.style.top = y + "px";
    eraserCursor.style.width = (r * 2) + "px";
    eraserCursor.style.height = (r * 2) + "px";
  } else {
    eraserCursor.style.display = "none";
  }
}
function strokeInsideRect(s, x, y, w, h){
  return s.points.every(p=>p.x>=x && p.y>=y && p.x<=x+w && p.y<=y+h);
}
function strokeInsideCircle(s, cx, cy, r){
  return s.points.every(p=>Math.hypot(p.x-cx, p.y-cy) <= r);
}

/* ---------- WORKSPACE POINTER DISPATCH ---------- */
pageWrap.addEventListener("mousedown", onWorkspaceDown);
pageWrap.addEventListener("touchstart", onWorkspaceDown, {passive:false});
function onWorkspaceDown(ev){
  if(ev.target.closest(".text-obj")) return;
  if(ev.target.closest(".text-copy-btn")) return;
  if(state.tool === "select" && ev.target.closest(".pdf-text-item")) return;
  if(state.tool === "pencil"){ startPencil(ev); return; }
  if(state.tool === "eraser"){ startEraser(ev); return; }
  if(state.tool === "text"){
    // Create new text box at click
    ev.preventDefault();
    const p = getLocalPointer(ev);
    const pg = state.pages[state.currentPage-1];
    const t = {
      id: uid(),
      x: p.x, y: p.y, w: 150, h: 24,
      text: "",
      fontFamily: state.text.fontFamily,
      fontSize: state.text.fontSize,
      bold: state.text.bold,
      italic: state.text.italic,
      underline: state.text.underline,
      color: state.text.color,
      align: state.text.align
    };
    pg.texts.push(t);
    selectText(t.id);
    renderAnnotations();
    const el = annotLayer.querySelector(`[data-id="${t.id}"]`);
    if(el) enterTextEdit(el, t);
    pushHistory("add-text");
    return;
  }
  if(state.tool === "select"){
    // Deselect
    selectText(null);
  }
}

/* ---------- DOUBLE-CLICK TO EDIT EXISTING TEXT ---------- */
pageWrap.addEventListener("dblclick", async (ev)=>{
  if(ev.target.closest(".text-obj")) return;
  if(state.tool !== "text") return;
  // Try to find text item at click location via textContent
  const p = getLocalPointer(ev);
  const tc = state.textContent[state.currentPage-1];
  if(!tc) return;
  const scale = state.baseScale * state.scale;
  // Find the text item whose bbox contains p
  let hit = null;
  for(const item of tc.items){
    if(!item.transform) continue;
    const tx = item.transform[4];
    const ty = item.transform[5];
    const w = item.width;
    const h = item.height;
    // PDF coordinates: origin bottom-left; canvas top-left
    const cx = tx * scale;
    const cy = (state.pageDimensions[state.currentPage-1].height - ty) * scale;
    const cw = w * scale;
    const ch = (h || item.height || 12) * scale;
    if(p.x >= cx && p.x <= cx+cw && p.y >= cy-ch && p.y <= cy){
      hit = { item, cx, cy: cy-ch, cw, ch };
      break;
    }
  }
  if(hit){
    const pg = state.pages[state.currentPage-1];
    const t = {
      id: uid(),
      x: hit.cx, y: hit.cy, w: Math.max(hit.cw, 60), h: hit.ch,
      text: hit.item.str,
      fontFamily: guessFontFamily(hit.item),
      fontSize: Math.max(8, Math.round(hit.item.height || 12)),
      bold: /bold/i.test(hit.item.fontName||""),
      italic: /italic|oblique/i.test(hit.item.fontName||""),
      underline: false,
      color: "#000000",
      align: "left"
    };
    pg.texts.push(t);
    selectText(t.id);
    renderAnnotations();
    const el = annotLayer.querySelector(`[data-id="${t.id}"]`);
    if(el) enterTextEdit(el, t);
    pushHistory("edit-existing-text");
  }
});

function guessFontFamily(item){
  const fn = (item.fontName||"").toLowerCase();
  if(/devanagari|noto.*deva|kruti|mangal|lohit/.test(fn)) return "Noto Sans Devanagari";
  if(/kruti.*010/.test(fn)) return "Kruti Dev 010";
  if(/kruti.*014/.test(fn)) return "Kruti Dev 014";
  if(/times|serif/.test(fn)) return "Times New Roman";
  if(/courier|mono/.test(fn)) return "Courier New";
  if(/georgia/.test(fn)) return "Georgia";
  if(/arial|helvetica/.test(fn)) return "Arial";
  return "Arial";
}

/* ---------- TOOL SWITCHING ---------- */
document.querySelectorAll(".tool-btn[data-tool]").forEach(b=>{
  b.addEventListener("click", ()=>{
    document.querySelectorAll(".tool-btn[data-tool]").forEach(x=>x.classList.remove("active"));
    b.classList.add("active");
    state.tool = b.dataset.tool;
    updateCtxBar();
    updateCursor();
  });
});
function updateCursor(){
  if(state.tool === "pencil") pageWrap.style.cursor = "crosshair";
  else if(state.tool === "eraser"){
    pageWrap.style.cursor = state.eraser.mode === "circle" ? "none" : "crosshair";
    if(state.eraser.mode !== "circle") eraserCursor.style.display = "none";
  }
  else if(state.tool === "text") pageWrap.style.cursor = "text";
  else if(state.tool === "select") pageWrap.style.cursor = "default";
  else pageWrap.style.cursor = "default";
  drawCanvas.style.pointerEvents = (state.tool==="pencil"||state.tool==="eraser")?"auto":"none";
  textLayer.classList.toggle("active", state.tool === "select");
  if(state.tool !== "select" && textCopyBtn) textCopyBtn.style.display = "none";
}

pageWrap.addEventListener("mousemove", (e)=>{
  if(state.tool === "eraser" && state.eraser.mode === "circle"){
    const p = getLocalPointer(e);
    updateEraserCursor(p.x, p.y);
  }
});
pageWrap.addEventListener("mouseleave", ()=>{
  eraserCursor.style.display = "none";
});

document.addEventListener("selectionchange", ()=>{
  if(state.tool !== "select") {
    if(textCopyBtn) textCopyBtn.style.display = "none";
    return;
  }
  const sel = window.getSelection();
  const txt = sel ? sel.toString().trim() : "";
  if(txt.length > 0 && sel.rangeCount > 0){
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const wrapRect = pageWrap.getBoundingClientRect();
    if(rect.width > 0 && rect.height > 0){
      const x = rect.left + rect.width / 2 - wrapRect.left;
      const y = rect.top - wrapRect.top - 8;
      textCopyBtn.style.left = Math.max(50, Math.min(wrapRect.width - 50, x)) + "px";
      textCopyBtn.style.top = Math.max(12, y) + "px";
      textCopyBtn.style.display = "flex";
      return;
    }
  }
  if(textCopyBtn) textCopyBtn.style.display = "none";
});

textCopyBtn.onclick = (e)=>{
  e.stopPropagation();
  e.preventDefault();
  const sel = window.getSelection();
  const txt = sel ? sel.toString() : "";
  if(txt){
    navigator.clipboard.writeText(txt).then(()=>{
      toast("Text copied to clipboard ✓", "ok");
    }).catch(()=>{
      document.execCommand("copy");
      toast("Text copied to clipboard ✓", "ok");
    });
  }
  textCopyBtn.style.display = "none";
};

/* ---------- CONTEXT BAR ---------- */
function updateCtxBar(){
  ctxBar.innerHTML = "";
  ctxBar.classList.remove("show");
  if(state.tool === "text"){
    buildTextCtxBar(); ctxBar.classList.add("show");
  } else if(state.tool === "pencil"){
    buildPencilCtxBar(); ctxBar.classList.add("show");
  } else if(state.tool === "eraser"){
    buildEraserCtxBar(); ctxBar.classList.add("show");
  }
}
function buildTextCtxBar(){
  const fontSel = document.createElement("select");
  fontSel.className = "font-select";
  [...state.fonts, ...Object.keys(state.customFonts)].forEach(f=>{
    const o = document.createElement("option"); o.value=f; o.textContent=f;
    o.style.fontFamily=`"${f}",sans-serif`;
    fontSel.appendChild(o);
  });
  fontSel.value = state.text.fontFamily;
  fontSel.onchange = ()=>{ state.text.fontFamily = fontSel.value; applyTextFormat(); };
  ctxBar.appendChild(fontSel);

  const upFont = mkBtn("📤","Upload Font",()=>{ $("fontModal").classList.add("show"); });
  ctxBar.appendChild(upFont);

  const sizeInp = document.createElement("input");
  sizeInp.type="number"; sizeInp.min=6; sizeInp.max=200;
  sizeInp.value = state.text.fontSize; sizeInp.style.width="60px";
  sizeInp.onchange = ()=>{ state.text.fontSize = +sizeInp.value || 14; applyTextFormat(); };
  ctxBar.appendChild(sizeInp);

  const decS = mkBtn("A−","",()=>{ state.text.fontSize=Math.max(6,state.text.fontSize-1); sizeInp.value=state.text.fontSize; applyTextFormat(); });
  const incS = mkBtn("A+","",()=>{ state.text.fontSize=Math.min(200,state.text.fontSize+1); sizeInp.value=state.text.fontSize; applyTextFormat(); });
  ctxBar.appendChild(decS); ctxBar.appendChild(incS);

  const bold = mkBtn("B","",()=>{ state.text.bold=!state.text.bold; bold.classList.toggle("active",state.text.bold); applyTextFormat(); });
  bold.classList.toggle("active", state.text.bold);
  const italic = mkBtn("I","",()=>{ state.text.italic=!state.text.italic; italic.classList.toggle("active",state.text.italic); applyTextFormat(); });
  italic.classList.toggle("active", state.text.italic);
  const under = mkBtn("U","",()=>{ state.text.underline=!state.text.underline; under.classList.toggle("active",state.text.underline); applyTextFormat(); });
  under.classList.toggle("active", state.text.underline);
  ctxBar.appendChild(bold); ctxBar.appendChild(italic); ctxBar.appendChild(under);

  const color = document.createElement("input");
  color.type="color"; color.value = state.text.color;
  color.oninput = ()=>{ state.text.color = color.value; applyTextFormat(); };
  ctxBar.appendChild(color);

  const hl = document.createElement("select");
  hl.title = "Highlight";
  [
    {v:"",t:"No highlight"},
    {v:"rgba(255,255,0,.45)",t:"Yellow"},
    {v:"rgba(0,255,0,.4)",t:"Green"},
    {v:"rgba(0,150,255,.4)",t:"Blue"},
    {v:"rgba(255,105,180,.4)",t:"Pink"},
    {v:"rgba(255,165,0,.4)",t:"Orange"}
  ].forEach(o=>{
    const op = document.createElement("option"); op.value=o.v; op.textContent=o.t; hl.appendChild(op);
  });
  hl.value = state.text.highlight || "";
  hl.onchange = ()=>{ state.text.highlight = hl.value || null; applyHighlight(); };
  ctxBar.appendChild(hl);

  const al = document.createElement("select");
  al.title = "Alignment";
  [{v:"left",t:"⬅ Left"},{v:"center",t:"↔ Center"},{v:"right",t:"➡ Right"}].forEach(o=>{
    const op = document.createElement("option"); op.value=o.v; op.textContent=o.t; al.appendChild(op);
  });
  al.value = state.text.align;
  al.onchange = ()=>{ state.text.align = al.value; applyTextFormat(); };
  ctxBar.appendChild(al);

  const del = mkBtn("🗑","Delete",()=>{
    if(state.selectedTextId){
      const pg = state.pages[state.currentPage-1];
      pg.texts = pg.texts.filter(t=>t.id !== state.selectedTextId);
      state.selectedTextId = null;
      renderAnnotations();
      pushHistory("delete-text");
    }
  });
  ctxBar.appendChild(del);
}

function buildPencilCtxBar(){
  const color = document.createElement("input");
  color.type="color"; color.value = state.pencil.color;
  color.oninput = ()=>{ state.pencil.color = color.value; };
  ctxBar.appendChild(color);

  const dec = mkBtn("−","",()=>{
    state.pencil.thickness = Math.max(1, state.pencil.thickness-1);
    slider.value = state.pencil.thickness; lbl.textContent = state.pencil.thickness+"px";
  });
  const inc = mkBtn("+","",()=>{
    state.pencil.thickness = Math.min(40, state.pencil.thickness+1);
    slider.value = state.pencil.thickness; lbl.textContent = state.pencil.thickness+"px";
  });
  ctxBar.appendChild(dec);

  const slider = document.createElement("input");
  slider.type="range"; slider.min=1; slider.max=40; slider.value=state.pencil.thickness;
  slider.oninput = ()=>{ state.pencil.thickness = +slider.value; lbl.textContent = slider.value+"px"; };
  ctxBar.appendChild(slider);
  ctxBar.appendChild(inc);

  const lbl = document.createElement("span");
  lbl.textContent = state.pencil.thickness+"px";
  lbl.style.fontSize="12px"; lbl.style.color="var(--muted)"; lbl.style.minWidth="40px";
  ctxBar.appendChild(lbl);
}

function buildEraserCtxBar(){
  const rect = mkBtn("▭","Rectangle",()=>{
    state.eraser.mode = "rectangle";
    rect.classList.add("active"); circ.classList.remove("active");
    updateCursor();
  });
  const circ = mkBtn("◯","Circle",()=>{
    state.eraser.mode = "circle";
    circ.classList.add("active"); rect.classList.remove("active");
    updateCursor();
  });
  if(state.eraser.mode==="rectangle") rect.classList.add("active"); else circ.classList.add("active");
  ctxBar.appendChild(rect); ctxBar.appendChild(circ);

  const color = document.createElement("input");
  color.type="color"; color.value = state.eraser.color;
  color.title = "Eraser fill color";
  color.oninput = ()=>{ state.eraser.color = color.value; };
  ctxBar.appendChild(color);

  const dec = mkBtn("−","",()=>{
    state.eraser.size = Math.max(10, state.eraser.size-5);
    slider.value = state.eraser.size; lbl.textContent = state.eraser.size+"px";
  });
  const inc = mkBtn("+","",()=>{
    state.eraser.size = Math.min(300, state.eraser.size+5);
    slider.value = state.eraser.size; lbl.textContent = state.eraser.size+"px";
  });
  ctxBar.appendChild(dec);
  const slider = document.createElement("input");
  slider.type="range"; slider.min=10; slider.max=300; slider.value=state.eraser.size;
  slider.oninput = ()=>{ state.eraser.size = +slider.value; lbl.textContent = slider.value+"px"; };
  ctxBar.appendChild(slider);
  ctxBar.appendChild(inc);
  const lbl = document.createElement("span");
  lbl.textContent = state.eraser.size+"px";
  lbl.style.fontSize="12px"; lbl.style.color="var(--muted)"; lbl.style.minWidth="45px";
  ctxBar.appendChild(lbl);
}

function mkBtn(ic, title, fn){
  const b = document.createElement("button");
  b.className = "mini-btn";
  b.innerHTML = ic;
  if(title) b.title = title;
  b.onclick = fn;
  return b;
}

function applyTextFormat(){
  if(!state.selectedTextId) return;
  const t = findText(state.selectedTextId);
  if(!t) return;
  t.fontFamily = state.text.fontFamily;
  t.fontSize = state.text.fontSize;
  t.bold = state.text.bold;
  t.italic = state.text.italic;
  t.underline = state.text.underline;
  t.color = state.text.color;
  t.align = state.text.align;
  renderAnnotations();
  pushHistory("format-text");
}
function applyHighlight(){
  if(!state.selectedTextId) return;
  const t = findText(state.selectedTextId);
  if(!t) return;
  const pg = state.pages[state.currentPage-1];
  pg.highlights = pg.highlights.filter(h=>h.textId !== t.id);
  if(state.text.highlight){
    pg.highlights.push({
      id: uid(), textId: t.id,
      x: t.x-2, y: t.y-2, w: t.w+4, h: (t.h||24)+4,
      color: state.text.highlight
    });
  }
  renderAnnotations();
  pushHistory("highlight");
}

/* ---------- PAGE NAVIGATION ---------- */
$("prevPageBtn").onclick = ()=>{ if(state.currentPage>1) goToPage(state.currentPage-1); };
$("nextPageBtn").onclick = ()=>{ if(state.currentPage<state.totalPages) goToPage(state.currentPage+1); };
async function goToPage(n){
  if(n<1 || n>state.totalPages) return;
  state.currentPage = n;
  state.selectedTextId = null;
  updateThumbActive();
  updatePageLabel();
  await renderCurrentPage();
}
function updatePageLabel(){
  $("pageLabel").textContent = `${state.currentPage} / ${state.totalPages}`;
  $("prevPageBtn").disabled = state.currentPage <= 1;
  $("nextPageBtn").disabled = state.currentPage >= state.totalPages;
}

/* ---------- ZOOM ---------- */
$("zoomInBtn").onclick = ()=>{ state.scale = Math.min(5, state.scale*1.2); applyZoom(); };
$("zoomOutBtn").onclick = ()=>{ state.scale = Math.max(0.25, state.scale/1.2); applyZoom(); };
$("fitBtn").onclick = fitToWidth;
function applyZoom(){
  $("zoomLabel").textContent = Math.round(state.scale*100)+"%";
  renderCurrentPage();
}
function fitToWidth(){
  if(!state.pdfDoc) return;
  const ws = $("workspace");
  const dim = state.pageDimensions[state.currentPage-1];
  if(!dim) return;
  const avail = ws.clientWidth - 40;
  state.baseScale = avail / dim.width;
  state.scale = 1.0;
  $("zoomLabel").textContent = Math.round(state.baseScale*100)+"%";
  renderCurrentPage();
}

/* ---------- PAGE OPERATIONS ---------- */
async function rotatePage(n){
  // We'll record rotation in a per-page map and apply on export
  if(!state.pageRotations) state.pageRotations = {};
  state.pageRotations[n] = ((state.pageRotations[n]||0) + 90) % 360;
  // Re-render thumbnail
  await buildThumbnails();
  if(n === state.currentPage) await renderCurrentPage();
  pushHistory("rotate");
  toast("Page rotated (applied on export)","ok");
}
async function deletePage(n){
  if(state.totalPages <= 1){ toast("Cannot delete the only page","err"); return; }
  if(!confirm(`Delete page ${n}?`)) return;
  // Mark deleted (applied on export)
  if(!state.deletedPages) state.deletedPages = new Set();
  state.deletedPages.add(n);
  await buildThumbnails();
  if(state.currentPage >= state.totalPages - state.deletedPages.size){
    state.currentPage = Math.max(1, state.currentPage - 1);
  }
  updatePageLabel();
  await renderCurrentPage();
  pushHistory("delete-page");
  toast("Page marked for deletion (applied on export)","ok");
}

/* ---------- HISTORY ---------- */
function snapshot(){
  return JSON.stringify({
    pages: state.pages,
    pageNum: state.pageNum,
    headerFooter: state.headerFooter,
    pageRotations: state.pageRotations||{},
    deletedPages: [...(state.deletedPages||[])],
  });
}
function restore(snap){
  const d = JSON.parse(snap);
  state.pages = d.pages;
  state.pageNum = d.pageNum;
  state.headerFooter = d.headerFooter;
  state.pageRotations = d.pageRotations;
  state.deletedPages = new Set(d.deletedPages);
  state.selectedTextId = null;
  renderAnnotations();
  updateUndoRedoButtons();
}
function pushHistory(label){
  // Drop future
  state.history = state.history.slice(0, state.historyIndex+1);
  state.history.push(snapshot());
  state.historyIndex = state.history.length - 1;
  // Limit
  if(state.history.length > 50){
    state.history.shift();
    state.historyIndex--;
  }
  updateUndoRedoButtons();
}
function updateUndoRedoButtons(){
  $("undoBtn").disabled = state.historyIndex <= 0;
  $("redoBtn").disabled = state.historyIndex >= state.history.length - 1;
}
$("undoBtn").onclick = ()=>{
  if(state.historyIndex>0){ state.historyIndex--; restore(state.history[state.historyIndex]); }
};
$("redoBtn").onclick = ()=>{
  if(state.historyIndex<state.history.length-1){ state.historyIndex++; restore(state.history[state.historyIndex]); }
};
document.addEventListener("keydown", e=>{
  if(e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.isContentEditable) return;
  if((e.ctrlKey||e.metaKey) && e.key==="z" && !e.shiftKey){ e.preventDefault(); $("undoBtn").click(); }
  if((e.ctrlKey||e.metaKey) && (e.key==="y" || (e.key==="z" && e.shiftKey))){ e.preventDefault(); $("redoBtn").click(); }
  if((e.ctrlKey||e.metaKey) && e.key==="s"){ e.preventDefault(); $("saveBtn").click(); }
  if(e.key==="Delete" && state.selectedTextId){
    const pg = state.pages[state.currentPage-1];
    pg.texts = pg.texts.filter(t=>t.id !== state.selectedTextId);
    state.selectedTextId = null;
    renderAnnotations();
    pushHistory("delete-text");
  }
});

/* ---------- PAGE NUMBER MODAL ---------- */
$("pageNumBtn").onclick = ()=>{
  populateFontSelects();
  if(state.pageNum){
    $("pnApply").value = state.pageNum.apply;
    $("pnRange").value = state.pageNum.range||"";
    document.querySelectorAll("#pnPosGrid button").forEach(b=>b.classList.toggle("active", b.dataset.pos===state.pageNum.position));
    $("pnFormat").value = state.pageNum.format;
    $("pnPrefix").value = state.pageNum.prefix||"";
    $("pnSuffix").value = state.pageNum.suffix||"";
    $("pnFont").value = state.pageNum.font;
    $("pnSize").value = state.pageNum.size;
    $("pnColor").value = state.pageNum.color;
    $("pnBold").checked = state.pageNum.bold;
    $("pnItalic").checked = state.pageNum.italic;
    $("pnMargin").value = state.pageNum.margin;
  }
  toggleRange("pn");
  toggleCustom();
  $("pageNumModal").classList.add("show");
};
$("pnApply").onchange = ()=>toggleRange("pn");
$("pnFormat").onchange = toggleCustom;
document.querySelectorAll("#pnPosGrid button").forEach(b=>{
  b.onclick = ()=>{
    document.querySelectorAll("#pnPosGrid button").forEach(x=>x.classList.remove("active"));
    b.classList.add("active");
  };
});
function toggleRange(prefix){
  const v = $(prefix+"Apply").value;
  $(prefix+"RangeWrap").style.display = v==="range"?"block":"none";
}
function toggleCustom(){
  $("pnCustomWrap").style.display = $("pnFormat").value==="custom"?"block":"none";
}
$("pnApplyBtn").onclick = ()=>{
  const activeBtn = document.querySelector("#pnPosGrid button.active");
  const pos = activeBtn ? activeBtn.dataset.pos : "bottom-center";
  state.pageNum = {
    apply: $("pnApply").value,
    range: $("pnRange").value,
    position: pos,
    format: $("pnFormat").value,
    prefix: $("pnPrefix").value,
    suffix: $("pnSuffix").value,
    font: $("pnFont").value || "Arial",
    size: +$("pnSize").value || 12,
    color: $("pnColor").value,
    bold: $("pnBold").checked,
    italic: $("pnItalic").checked,
    margin: +$("pnMargin").value || 20,
  };
  $("pageNumModal").classList.remove("show");
  renderAnnotations();
  pushHistory("page-number");
  toast("Page numbers applied","ok");
};
$("pnClearBtn").onclick = ()=>{
  state.pageNum = null;
  $("pageNumModal").classList.remove("show");
  renderAnnotations();
  pushHistory("clear-page-number");
  toast("Page numbers cleared","ok");
};

/* ---------- HEADER/FOOTER MODAL ---------- */
$("headerBtn").onclick = ()=>{
  populateFontSelects();
  if(state.headerFooter){
    $("hfApply").value = state.headerFooter.apply;
    $("hfRange").value = state.headerFooter.range||"";
    ["HL","HC","HR","FL","FC","FR"].forEach(k=>{
      $("hf"+k).value = state.headerFooter[k]||"";
    });
    $("hfFont").value = state.headerFooter.font;
    $("hfSize").value = state.headerFooter.size;
    $("hfColor").value = state.headerFooter.color;
    $("hfBold").checked = state.headerFooter.bold;
    $("hfItalic").checked = state.headerFooter.italic;
    $("hfUnderline").checked = state.headerFooter.underline;
    $("hfMargin").value = state.headerFooter.margin;
  }
  toggleRange("hf");
  $("headerModal").classList.add("show");
};
$("hfApply").onchange = ()=>toggleRange("hf");
$("hfApplyBtn").onclick = ()=>{
  state.headerFooter = {
    apply: $("hfApply").value,
    range: $("hfRange").value,
    HL: $("hfHL").value, HC: $("hfHC").value, HR: $("hfHR").value,
    FL: $("hfFL").value, FC: $("hfFC").value, FR: $("hfFR").value,
    font: $("hfFont").value,
    size: +$("hfSize").value,
    color: $("hfColor").value,
    bold: $("hfBold").checked,
    italic: $("hfItalic").checked,
    underline: $("hfUnderline").checked,
    margin: +$("hfMargin").value,
  };
  $("headerModal").classList.remove("show");
  renderAnnotations();
  pushHistory("header-footer");
  toast("Header/footer applied","ok");
};
$("hfClearBtn").onclick = ()=>{
  state.headerFooter = null;
  $("headerModal").classList.remove("show");
  renderAnnotations();
  pushHistory("clear-header-footer");
  toast("Header/footer cleared","ok");
};

/* Close modal buttons */
document.querySelectorAll("[data-close]").forEach(b=>{
  b.onclick = ()=>b.closest(".modal-bg").classList.remove("show");
});
document.querySelectorAll(".modal-bg").forEach(bg=>{
  bg.addEventListener("click", e=>{ if(e.target===bg) bg.classList.remove("show"); });
});

/* ---------- DRAW PAGE NUMBER ON CANVAS ---------- */
function drawPageNumber(){
  const s = state.pageNum;
  const W = pdfCanvas.width, H = pdfCanvas.height;
  const num = computePageNumber(state.currentPage);
  const ctx = pdfCtx;
  ctx.save();
  const style = (s.bold?"700 ":"400 ") + (s.italic?"italic ":"") + s.size+"px \""+s.font+"\", sans-serif";
  ctx.font = style;
  ctx.fillStyle = s.color;
  ctx.textBaseline = "top";
  const {x, align} = positionFor(s.position, W, H, s.margin, ctx.measureText(num).width);
  ctx.textAlign = align;
  ctx.fillText(num, x, s.position.startsWith("top")? s.margin : H - s.margin - s.size);
  ctx.restore();
}
function computePageNumber(pageIdx){
  // Count visible (non-deleted) pages up to this one
  const visible = [];
  for(let i=1;i<=state.totalPages;i++){
    if(state.deletedPages && state.deletedPages.has(i)) continue;
    visible.push(i);
  }
  const pos = visible.indexOf(pageIdx);
  const n = pos+1;
  const total = visible.length;
  const s = state.pageNum;
  switch(s.format){
    case "n": return String(n);
    case "page-n": return "Page "+n;
    case "page-of": return `Page ${n} of ${total}`;
    case "n-of": return `${n} / ${total}`;
    case "dash-n-dash": return `— ${n} —`;
    case "custom": return (s.prefix||"") + n + (s.suffix||"");
  }
  return String(n);
}
function positionFor(pos, W, H, margin, textW){
  if(pos.includes("left")) return { x: margin, align: "left" };
  if(pos.includes("right")) return { x: W - margin, align: "right" };
  return { x: W/2, align: "center" };
}

/* ---------- DRAW HEADER/FOOTER ---------- */
function drawHeaderFooter(){
  const s = state.headerFooter;
  const W = pdfCanvas.width, H = pdfCanvas.height;
  const ctx = pdfCtx;
  ctx.save();
  const style = (s.bold?"700 ":"400 ") + (s.italic?"italic ":"") + s.size+"px \""+s.font+"\", sans-serif";
  ctx.font = style;
  ctx.fillStyle = s.color;
  const draw = (text, x, align, y)=>{
    if(!text) return;
    ctx.textAlign = align;
    ctx.textBaseline = "top";
    ctx.fillText(text, x, y);
    if(s.underline){
      const m = ctx.measureText(text);
      let sx = x;
      if(align==="center") sx = x - m.width/2;
      else if(align==="right") sx = x - m.width;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, y + s.size + 2);
      ctx.lineTo(sx + m.width, y + s.size + 2);
      ctx.stroke();
    }
  };
  // Header
  draw(s.HL, s.margin, "left", s.margin);
  draw(s.HC, W/2, "center", s.margin);
  draw(s.HR, W - s.margin, "right", s.margin);
  // Footer
  const fy = H - s.margin - s.size;
  draw(s.FL, s.margin, "left", fy);
  draw(s.FC, W/2, "center", fy);
  draw(s.FR, W - s.margin, "right", fy);
  ctx.restore();
}

/* ---------- FIND ---------- */
$("findBtn").onclick = ()=>{
  $("findBar").classList.toggle("show");
  if($("findBar").classList.contains("show")) $("findInput").focus();
  else clearFind();
};
$("findCloseBtn").onclick = ()=>{ $("findBar").classList.remove("show"); clearFind(); };
$("findInput").addEventListener("input", doFind);
$("findNextBtn").onclick = ()=>cycleFind(1);
$("findPrevBtn").onclick = ()=>cycleFind(-1);
function clearFind(){
  state.findMatches = []; state.findCurrent = -1;
  document.querySelectorAll(".find-match").forEach(e=>e.remove());
  $("findCount").textContent = "0/0";
}
function doFind(){
  clearFind();
  const q = $("findInput").value.trim();
  if(!q) return;
  const scale = state.baseScale * state.scale;
  const tc = state.textContent[state.currentPage-1];
  if(!tc) return;
  const pageH = state.pageDimensions[state.currentPage-1].height;
  const ql = q.toLowerCase();
  tc.items.forEach(item=>{
    const str = item.str||"";
    const idx = str.toLowerCase().indexOf(ql);
    if(idx < 0) return;
    const tx = item.transform[4];
    const ty = item.transform[5];
    const w = item.width;
    const h = item.height || 12;
    // Approximate character width ratio
    const charW = str.length>0 ? w/str.length : 0;
    const matchW = charW * q.length;
    const cx = (tx + charW*idx) * scale;
    const cy = (pageH - ty) * scale;
    const cw = matchW * scale;
    const ch = h * scale;
    const div = document.createElement("div");
    div.className = "find-match";
    div.style.left = cx+"px"; div.style.top = (cy-ch)+"px";
    div.style.width = cw+"px"; div.style.height = ch+"px";
    textLayer.appendChild(div);
    state.findMatches.push(div);
  });
  $("findCount").textContent = state.findMatches.length>0 ? `1/${state.findMatches.length}` : "0/0";
  if(state.findMatches.length>0){
    state.findCurrent = 0;
    state.findMatches[0].classList.add("current");
  }
}
function cycleFind(dir){
  if(state.findMatches.length===0) return;
  state.findMatches[state.findCurrent].classList.remove("current");
  state.findCurrent = (state.findCurrent + dir + state.findMatches.length) % state.findMatches.length;
  state.findMatches[state.findCurrent].classList.add("current");
  $("findCount").textContent = `${state.findCurrent+1}/${state.findMatches.length}`;
}

/* ---------- THUMBNAIL TOGGLE (MOBILE) ---------- */
$("thumbToggle").onclick = ()=>{
  $("sidebar").classList.toggle("open");
};

/* ---------- SAVE / EXPORT ---------- */
$("saveBtn").onclick = async ()=>{
  if(!state.pdfBytes){ toast("No PDF loaded","err"); return; }
  try{
    showLoading("Preparing export…", 0.1);
    const pdf = await PDFDocument.load(state.pdfBytes.slice(0), {ignoreEncryption:true});
    const pages = pdf.getPages();

    // Build list of visible pages (in order), applying deletions and rotations
    const visibleIndices = []; // original 0-based index
    for(let i=0;i<pages.length;i++){
      if(state.deletedPages && state.deletedPages.has(i+1)) continue;
      visibleIndices.push(i);
    }

    // We'll create a new PDF if deletions/rotations exist; otherwise modify in place
    let outPdf = pdf;
    if((state.deletedPages && state.deletedPages.size>0) || (state.pageRotations && Object.keys(state.pageRotations).length>0)){
      outPdf = await PDFDocument.create();
    }

    // For each visible page, render annotations to a PNG and embed
    const total = visibleIndices.length;
    for(let idx=0; idx<total; idx++){
      const origIdx = visibleIndices[idx];
      const pageNum = origIdx + 1;
      showLoading(`Exporting page ${idx+1}/${total}…`, 0.1 + 0.8*(idx/total));

      // Render this page with all annotations to an offscreen canvas
      const pngBytes = await renderPageToPng(pageNum);

      let targetPage;
      if(outPdf === pdf){
        targetPage = pages[origIdx];
      } else {
        // Copy page
        const [copied] = await outPdf.copyPages(pdf, [origIdx]);
        targetPage = outPdf.addPage(copyPageDims(copied));
        // Draw original content via PNG
        const origPng = await renderPageOriginalPng(pageNum);
        targetPage.drawImage(await outPdf.embedPng(origPng), {
          x:0, y:0, width: targetPage.getWidth(), height: targetPage.getHeight()
        });
      }

      // Draw annotations PNG on top
      if(pngBytes){
        const img = await outPdf.embedPng(pngBytes);
        targetPage.drawImage(img, {
          x:0, y:0, width: targetPage.getWidth(), height: targetPage.getHeight()
        });
      }

      // Apply rotation
      const rot = (state.pageRotations && state.pageRotations[pageNum]) || 0;
      if(rot) targetPage.setRotation(degrees(rot));
    }

    // If we created a new PDF, remove the original pages we copied from
    if(outPdf !== pdf){
      // nothing — we built it fresh
    } else {
      // Remove deleted pages (in reverse order)
      if(state.deletedPages && state.deletedPages.size>0){
        const toRemove = [...state.deletedPages].map(n=>n-1).sort((a,b)=>b-a);
        toRemove.forEach(i=>pdf.removePage(i));
      }
    }

    showLoading("Finalizing PDF…", 0.95);
    const outBytes = await outPdf.save();
    const blob = new Blob([outBytes], {type:"application/pdf"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const base = state.fileName.replace(/\.pdf$/i,"");
    a.download = base + "-edited.pdf";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 2000);
    hideLoading();
    toast("PDF saved ✓","ok");
  }catch(e){
    console.error(e);
    hideLoading();
    toast("Export failed: "+(e.message||e),"err");
  }
};

function copyPageDims(p){ return [p.getWidth(), p.getHeight()]; }

async function renderPageOriginalPng(pageNum){
  // Render the original PDF page (no annotations)
  const page = await state.pdfDoc.getPage(pageNum);
  const dim = state.pageDimensions[pageNum-1];
  // Use a reasonable scale for export (2x for quality)
  const scale = Math.max(2, 1500 / dim.width);
  const viewport = page.getViewport({scale});
  const c = document.createElement("canvas");
  c.width = viewport.width; c.height = viewport.height;
  await page.render({canvasContext:c.getContext("2d"), viewport}).promise;
  return await pngFromCanvas(c);
}

async function renderPageToPng(pageNum){
  // Render only the annotations (transparent background)
  const pg = state.pages[pageNum-1];
  const dim = state.pageDimensions[pageNum-1];
  const scale = Math.max(2, 1500 / dim.width);
  // We'll draw at this scale so annotations align with the original page PNG
  // But our annotations are stored at current screen scale. Convert them.
  const screenScale = state.baseScale * state.scale;
  const factor = scale / screenScale;

  const W = dim.width * scale;
  const H = dim.height * scale;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");

  // Eraser masks (white/colored rectangles/circles/strokes)
  pg.erasers.forEach(e=>{
    drawEraserItem(ctx, e, factor);
  });

  // Highlights
  pg.highlights.forEach(h=>{
    ctx.fillStyle = h.color;
    ctx.fillRect(h.x*factor, h.y*factor, h.w*factor, h.h*factor);
  });

  // Strokes
  pg.strokes.forEach(s=>{
    if(s.points.length<2) return;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.thickness * factor;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(s.points[0].x*factor, s.points[0].y*factor);
    for(let i=1;i<s.points.length-1;i++){
      const mid = {
        x: (s.points[i].x + s.points[i+1].x)/2 * factor,
        y: (s.points[i].y + s.points[i+1].y)/2 * factor
      };
      ctx.quadraticCurveTo(s.points[i].x*factor, s.points[i].y*factor, mid.x, mid.y);
    }
    const last = s.points[s.points.length-1];
    ctx.lineTo(last.x*factor, last.y*factor);
    ctx.stroke();
  });

  // Text objects
  pg.texts.forEach(t=>{
    const fs = t.fontSize * factor;
    const style = (t.bold?"700 ":"400 ") + (t.italic?"italic ":"") + fs+"px \""+t.fontFamily+"\", sans-serif";
    ctx.font = style;
    ctx.fillStyle = t.color;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    // Wrap text within t.w
    const lines = wrapText(ctx, t.text, t.w*factor);
    const lineH = fs * 1.2;
    let x = t.x*factor;
    let y = t.y*factor;
    lines.forEach(line=>{
      let drawX = x;
      if(t.align==="center"){
        const m = ctx.measureText(line);
        drawX = x + (t.w*factor - m.width)/2;
      } else if(t.align==="right"){
        const m = ctx.measureText(line);
        drawX = x + t.w*factor - m.width;
      }
      ctx.fillText(line, drawX, y);
      if(t.underline){
        const m = ctx.measureText(line);
        ctx.strokeStyle = t.color;
        ctx.lineWidth = Math.max(1, fs/20);
        ctx.beginPath();
        ctx.moveTo(drawX, y + fs + 2);
        ctx.lineTo(drawX + m.width, y + fs + 2);
        ctx.stroke();
      }
      y += lineH;
    });
  });

  // Page number
  if(state.pageNum){
    const set = resolvePageSet(state.pageNum.apply, state.pageNum.range, state.totalPages, pageNum);
    if(set.has(pageNum)){
      const s = state.pageNum;
      const num = computePageNumberFor(pageNum);
      const fs = s.size * factor;
      ctx.font = (s.bold?"700 ":"400 ") + (s.italic?"italic ":"") + fs+"px \""+s.font+"\", sans-serif";
      ctx.fillStyle = s.color;
      const m = ctx.measureText(num);
      let x, align = s.position.includes("left")?"left":(s.position.includes("right")?"right":"center");
      if(align==="left") x = s.margin*factor;
      else if(align==="right") x = W - s.margin*factor;
      else x = W/2;
      ctx.textAlign = align;
      const y = s.position.startsWith("top") ? s.margin*factor : H - s.margin*factor - fs;
      ctx.textBaseline = "top";
      ctx.fillText(num, x, y);
    }
  }
  // Header/footer
  if(state.headerFooter){
    const set = resolvePageSet(state.headerFooter.apply, state.headerFooter.range, state.totalPages, pageNum);
    if(set.has(pageNum)){
      const s = state.headerFooter;
      const fs = s.size * factor;
      ctx.font = (s.bold?"700 ":"400 ") + (s.italic?"italic ":"") + fs+"px \""+s.font+"\", sans-serif";
      ctx.fillStyle = s.color;
      ctx.textBaseline = "top";
      const draw = (text, align, y)=>{
        if(!text) return;
        ctx.textAlign = align;
        let x;
        if(align==="left") x = s.margin*factor;
        else if(align==="right") x = W - s.margin*factor;
        else x = W/2;
        ctx.fillText(text, x, y);
        if(s.underline){
          const m = ctx.measureText(text);
          let sx = x;
          if(align==="center") sx = x - m.width/2;
          else if(align==="right") sx = x - m.width;
          ctx.strokeStyle = s.color;
          ctx.lineWidth = Math.max(1, fs/20);
          ctx.beginPath();
          ctx.moveTo(sx, y + fs + 2);
          ctx.lineTo(sx + m.width, y + fs + 2);
          ctx.stroke();
        }
      };
      draw(s.HL, "left", s.margin*factor);
      draw(s.HC, "center", s.margin*factor);
      draw(s.HR, "right", s.margin*factor);
      const fy = H - s.margin*factor - fs;
      draw(s.FL, "left", fy);
      draw(s.FC, "center", fy);
      draw(s.FR, "right", fy);
    }
  }

  // Only return PNG if there's anything drawn
  const hasContent = pg.erasers.length || pg.highlights.length || pg.strokes.length || pg.texts.length;
  const hasPN = state.pageNum && resolvePageSet(state.pageNum.apply, state.pageNum.range, state.totalPages, pageNum).has(pageNum);
  const hasHF = state.headerFooter && resolvePageSet(state.headerFooter.apply, state.headerFooter.range, state.totalPages, pageNum).has(pageNum);
  if(!hasContent && !hasPN && !hasHF) return null;
  return await pngFromCanvas(c);
}

function computePageNumberFor(pageIdx){
  const visible = [];
  for(let i=1;i<=state.totalPages;i++){
    if(state.deletedPages && state.deletedPages.has(i)) continue;
    visible.push(i);
  }
  const pos = visible.indexOf(pageIdx);
  const n = pos+1;
  const total = visible.length;
  const s = state.pageNum;
  switch(s.format){
    case "n": return String(n);
    case "page-n": return "Page "+n;
    case "page-of": return `Page ${n} of ${total}`;
    case "n-of": return `${n} / ${total}`;
    case "dash-n-dash": return `— ${n} —`;
    case "custom": return (s.prefix||"") + n + (s.suffix||"");
  }
  return String(n);
}

function wrapText(ctx, text, maxWidth){
  if(!text) return [""];
  const rawLines = text.split("\n");
  const out = [];
  rawLines.forEach(line=>{
    if(line === ""){ out.push(""); return; }
    const words = line.split(" ");
    let cur = "";
    words.forEach(w=>{
      const test = cur? cur+" "+w : w;
      if(ctx.measureText(test).width <= maxWidth || !cur){
        cur = test;
      } else {
        out.push(cur);
        cur = w;
      }
    });
    if(cur) out.push(cur);
  });
  return out;
}

function pngFromCanvas(c){
  return new Promise(res=>{
    c.toBlob(b=>{
      const fr = new FileReader();
      fr.onload = ()=>res(new Uint8Array(fr.result));
      fr.readAsArrayBuffer(b);
    }, "image/png");
  });
}

/* ---------- INIT ---------- */
populateFontSelects();
updateCtxBar();
updateCursor();
updateUndoRedoButtons();
window.addEventListener("resize", ()=>{
  if(state.pdfDoc){ /* keep current scale; user can click Fit */ }
});

// Prevent workspace scroll while drawing
$("workspace").addEventListener("touchmove", e=>{
  if(state.tool==="pencil" || state.tool==="eraser"){
    if(e.target.closest("#pageWrap")) e.preventDefault();
  }
}, {passive:false});