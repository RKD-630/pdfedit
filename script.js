'use strict';

    // =========================================================================
    // 1. GLOBAL STATE & CONSTANTS
    // =========================================================================
    const FILTER_META = {
      brightness: { label: 'Brightness', min: 20,   max: 200, def: 100, unit: '%' },
      contrast:   { label: 'Contrast',   min: 20,   max: 200, def: 100, unit: '%' },
      darkness:   { label: 'Darkness',   min: 0,    max: 80,  def: 0,   unit: '%' },
      colour:     { label: 'Colour',     min: 0,    max: 200, def: 100, unit: '%' },
      hue:        { label: 'Hue',        min: -180, max: 180, def: 0,   unit: '°' },
      sharpness:  { label: 'Sharpness',  min: 0,    max: 100, def: 0,   unit: '%' }
    };

    const PDF_FILTER_TEMPLATES = [
      { id: 'original',    name: 'Original',     adj: { brightness: 100, contrast: 100, darkness: 0,  colour: 100, hue: 0,   sharpness: 0  } },
      { id: 'magic',       name: 'Magic Color',  adj: { brightness: 112, contrast: 135, darkness: 0,  colour: 130, hue: 0,   sharpness: 35 } },
      { id: 'autoscan',    name: 'Doc Scan',     adj: { brightness: 118, contrast: 145, darkness: 0,  colour: 105, hue: 0,   sharpness: 45 } },
      { id: 'bwcrisp',     name: 'B&W Crisp',    adj: { brightness: 115, contrast: 185, darkness: 0,  colour: 0,   hue: 0,   sharpness: 50 } },
      { id: 'grayscale',   name: 'Grayscale',    adj: { brightness: 105, contrast: 120, darkness: 0,  colour: 0,   hue: 0,   sharpness: 15 } },
      { id: 'lighten',     name: 'Lighten',      adj: { brightness: 132, contrast: 110, darkness: 0,  colour: 100, hue: 0,   sharpness: 10 } },
      { id: 'deepink',     name: 'Deep Ink',     adj: { brightness: 98,  contrast: 165, darkness: 8,  colour: 115, hue: 0,   sharpness: 35 } },
      { id: 'warmpaper',   name: 'Warm Paper',   adj: { brightness: 106, contrast: 112, darkness: 0,  colour: 125, hue: -12, sharpness: 10 } },
      { id: 'coolink',     name: 'Cool White',   adj: { brightness: 104, contrast: 118, darkness: 0,  colour: 115, hue: 14,  sharpness: 15 } },
      { id: 'softdark',    name: 'Soft Dim',     adj: { brightness: 92,  contrast: 115, darkness: 18, colour: 90,  hue: 0,   sharpness: 0  } }
    ];

    const DEFAULT_PDF_NAME = 'New PDF file';
    const A4_PAGE_WIDTH = 1240;
    const A4_PAGE_HEIGHT = 1754;

    const state = {
      pdfName: DEFAULT_PDF_NAME,
      layoutMode: 'grid',
      pages: [],
      selectedPageIds: new Set(),
      autoSelectNewPages: true,
      activePageIndex: 0,
      activeFilterKey: 'brightness',
      exportFormat: 'pdf',
      exportQuality: 'standard',
      exportPageFit: 'a4',
      operationCancelled: false,
      notificationsEnabled: false,
      templateTarget: 'front',
      editingTemplatePageId: null,
      cameraStream: null,
      cameraFacing: 'environment',
      cameraMultiPage: false,
      cameraCaptureMode: 'document',
      cameraTorchOn: false,
      cameraGridVisible: false,
      cameraFocusMode: 'auto',
      cameraFocusLevel: 0.5,
      cameraFocusHwSupported: false,
      cameraMaxClarityFilter: '',
      pageNumbers: {
        enabled: true,
        position: 'footer',
        align: 'center',
        start: 1,
        format: 'pageOf',
        fontSize: 12,
        whiteShadow: true,
        skipFront: false,
        skipLast: false
      }
    };

    const viewerZoomState = {
      scale: 1,
      minScale: 1,
      maxScale: 4,
      panX: 0,
      panY: 0
    };

    const eraserState = {
      active: false,
      shape: 'round',
      size: 28,
      color: '#ffffff',
      strokes: [],
      currentStroke: null,
      isDrawing: false
    };

    const cropState = {
      active: false,
      rotationDeg: 0,
      rotating: false,
      applying: false,
      startBaseSrc: null,
      startThumbSrc: null,
      corners: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 }
      ],
      dragType: null,
      dragHandleEl: null,
      pointerId: null,
      startPtr: { x: 0, y: 0 },
      startCorners: null
    };

    const textEditState = {
      text: '',
      fontFamily: 'Inter, sans-serif',
      fontSize: 44,
      bold: false,
      italic: false,
      underline: false,
      color: '#0f172a',
      bgEnabled: false,
      bgColor: '#fef08a',
      x: 0.5,
      y: 0.5,
      previewImg: null,
      dragging: false
    };

    let sharedThumbCanvas = null;
    let sharedExportCanvas = null;
    let activeViewerImgCache = { src: null, img: null };
    let sharpenDebounceTimer = null;
    let isDraggingCard = false;
    let draggedPageId = null;

    function createDefaultAdjustments() {
      return { brightness: 100, contrast: 100, darkness: 0, colour: 100, hue: 0, sharpness: 0 };
    }

    function isDefaultAdjustments(adj) {
      return (
        adj.brightness === 100 &&
        adj.contrast === 100 &&
        adj.darkness === 0 &&
        adj.colour === 100 &&
        adj.hue === 0 &&
        adj.sharpness === 0
      );
    }

    function adjustmentsMatch(a, b) {
      return (
        a.brightness === b.brightness &&
        a.contrast === b.contrast &&
        a.darkness === b.darkness &&
        a.colour === b.colour &&
        a.hue === b.hue &&
        a.sharpness === b.sharpness
      );
    }

    function getCssFilterString(adj) {
      return `brightness(${adj.brightness}%) contrast(${adj.contrast}%) saturate(${adj.colour}%) hue-rotate(${adj.hue}deg)`;
    }

    // =========================================================================
    // 2. THEME MANAGEMENT
    // =========================================================================
    function initTheme() {
      let saved = 'light';
      try { saved = localStorage.getItem('docuscan_theme') || 'light'; } catch (_) {}
      applyTheme(saved);
    }

    function refreshApp() {
      window.location.reload();
    }

    function toggleTheme() {
      const current = document.documentElement.getAttribute('data-theme') || 'light';
      const next = current === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try { localStorage.setItem('docuscan_theme', next); } catch (_) {}
    }

    function applyTheme(theme) {
      document.documentElement.setAttribute('data-theme', theme);
      const sun = document.getElementById('themeIconSun');
      const moon = document.getElementById('themeIconMoon');
      if (sun && moon) {
        sun.classList.toggle('hidden', theme !== 'dark');
        moon.classList.toggle('hidden', theme === 'dark');
      }
    }

    // =========================================================================
    // 3. UTILITIES, TOAST & PROGRESS OVERLAY
    // =========================================================================
    let toastTimer = null;
    function showToast(msg) {
      const toast = document.getElementById('toast');
      const msgEl = document.getElementById('toastMsg');
      if (!state.notificationsEnabled) {
        clearTimeout(toastTimer);
        if (toast) {
          toast.classList.add('hidden');
          toast.classList.remove('flex');
        }
        return;
      }
      if (!toast || !msgEl) return;
      msgEl.textContent = msg;
      toast.classList.remove('hidden');
      toast.classList.add('flex');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toast.classList.add('hidden');
        toast.classList.remove('flex');
      }, 2800);
    }

    function escapeHtml(str) {
      return String(str || '').replace(/[&<>"']/g, m => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[m]));
    }

    function sanitizeFilename(name) {
      return (name || DEFAULT_PDF_NAME).trim().replace(/[<>:"/\\|?*]+/g, '_') || DEFAULT_PDF_NAME;
    }

    function yieldToMain() {
      return new Promise(resolve => setTimeout(resolve, 0));
    }

    function freeCanvas(canvas) {
      if (!canvas) return;
      try {
        canvas.width = 0;
        canvas.height = 0;
      } catch (_) {}
    }

    function isValidImageDataUrl(url) {
      return typeof url === 'string' && url.startsWith('data:image/') && url.length > 64;
    }

    function loadImage(src) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });
    }

    async function decodeImageFast(src) {
      if (typeof createImageBitmap === 'function' && src.startsWith('data:')) {
        try {
          const res = await fetch(src);
          const blob = await res.blob();
          const bitmap = await createImageBitmap(blob);
          return {
            drawable: bitmap,
            width: bitmap.width,
            height: bitmap.height,
            close: () => { try { bitmap.close(); } catch (_) {} }
          };
        } catch (_) {}
      }
      const img = await loadImage(src);
      return { drawable: img, width: img.naturalWidth, height: img.naturalHeight, close: null };
    }

    async function generateThumbnail(src, maxWidth = 360) {
      try {
        const decoded = await decodeImageFast(src);
        const scale = Math.min(1, maxWidth / Math.max(decoded.width, decoded.height, 1));
        const w = Math.max(1, Math.round(decoded.width * scale));
        const h = Math.max(1, Math.round(decoded.height * scale));
        if (!sharedThumbCanvas) sharedThumbCanvas = document.createElement('canvas');
        sharedThumbCanvas.width = w;
        sharedThumbCanvas.height = h;
        const ctx = sharedThumbCanvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(decoded.drawable, 0, 0, w, h);
        if (decoded.close) decoded.close();
        return sharedThumbCanvas.toDataURL('image/jpeg', 0.75);
      } catch (_) {
        return src;
      }
    }

    function readFileAsDataURL(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }

    function readFileAsArrayBuffer(file) {
      if (file && typeof file.arrayBuffer === 'function') {
        return file.arrayBuffer();
      }
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsArrayBuffer(file);
      });
    }

    function readFileSliceArrayBuffer(file, maxBytes = 1024) {
      const slice = file && typeof file.slice === 'function' ? file.slice(0, maxBytes) : file;
      return readFileAsArrayBuffer(slice);
    }

    function loadExternalScript(url) {
      return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
      });
    }

    let progressStartTime = 0;
    let progressTimerInterval = null;

    function openProgressOverlay(title, subtitle = 'Preparing...', allowCancel = true) {
      state.operationCancelled = false;
      progressStartTime = performance.now();
      document.getElementById('progressTitle').textContent = title;
      document.getElementById('progressSubtitle').textContent = subtitle;
      document.getElementById('progressCounter').textContent = '';
      document.getElementById('progressPercent').textContent = '0%';
      document.getElementById('progressElapsed').textContent = '0.0s';
      document.getElementById('progressBarFill').style.width = '0%';
      document.getElementById('progressCancelBtn').classList.toggle('hidden', !allowCancel);
      document.getElementById('progressOverlay').classList.remove('hidden');

      clearInterval(progressTimerInterval);
      progressTimerInterval = setInterval(() => {
        const sec = ((performance.now() - progressStartTime) / 1000).toFixed(1);
        document.getElementById('progressElapsed').textContent = `${sec}s`;
      }, 100);
    }

    function updateProgressOverlay({ title, subtitle, current, total, pct }) {
      if (title !== undefined) document.getElementById('progressTitle').textContent = title;
      if (subtitle !== undefined) document.getElementById('progressSubtitle').textContent = subtitle;
      if (current !== undefined && total !== undefined) {
        document.getElementById('progressCounter').textContent = `Page ${current} of ${total}`;
      }
      const computedPct = pct !== undefined
        ? Math.min(100, Math.max(0, Math.round(pct)))
        : (total ? Math.min(100, Math.round((current / total) * 100)) : 0);
      document.getElementById('progressPercent').textContent = `${computedPct}%`;
      document.getElementById('progressBarFill').style.width = `${computedPct}%`;
      const sec = ((performance.now() - progressStartTime) / 1000).toFixed(1);
      document.getElementById('progressElapsed').textContent = `${sec}s`;
    }

    function closeProgressOverlay() {
      clearInterval(progressTimerInterval);
      progressTimerInterval = null;
      document.getElementById('progressOverlay').classList.add('hidden');
    }

    function cancelActiveOperation() {
      state.operationCancelled = true;
      document.getElementById('progressSubtitle').textContent = 'Cancelling...';
    }

    // =========================================================================
    // 4. CAMERA MODAL (FULL MOBILE) & RENAME MODAL
    // =========================================================================
    let cameraStreamReqId = 0;
    let isCapturingCamera = false;
    let isStoppingCameraStream = false;

    function showCameraError(msg) {
      const modal = document.getElementById('cameraModal');
      const errBox = document.getElementById('cameraErrorBox');
      const errMsg = document.getElementById('cameraErrorMsg');
      if (modal) modal.classList.remove('hidden');
      if (errMsg && msg) errMsg.textContent = msg;
      if (errBox) errBox.classList.remove('hidden');
    }

    async function waitForVideoReady(video, reqId, timeoutMs = 1500) {
      if (!video) return false;
      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) return true;
      return await new Promise(resolve => {
        let done = false;
        let timer = null;
        const cleanup = () => {
          video.removeEventListener('loadedmetadata', check);
          video.removeEventListener('loadeddata', check);
          video.removeEventListener('canplay', check);
          if (timer) clearTimeout(timer);
        };
        const finish = ok => {
          if (done) return;
          done = true;
          cleanup();
          resolve(ok);
        };
        const check = () => {
          if (reqId !== cameraStreamReqId) { finish(false); return; }
          if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
            finish(true);
          }
        };
        video.addEventListener('loadedmetadata', check);
        video.addEventListener('loadeddata', check);
        video.addEventListener('canplay', check);
        timer = setTimeout(() => {
          finish(Boolean(reqId === cameraStreamReqId && video.videoWidth > 0 && video.videoHeight > 0));
        }, timeoutMs);
        check();
      });
    }

    const DEFAULT_CAMERA_RATIO = 9 / 16;
    const CAMERA_CAPTURE_MODES = {
      document: { label: 'Document', enhanceMode: 'crystal', convertA4: true,  idleHint: 'Document • 2× tap max focus' },
      idcard:   { label: 'ID Card',  enhanceMode: 'crystal', convertA4: false, idleHint: 'ID Card • 2× tap max focus' },
      receipt:  { label: 'Receipt',  enhanceMode: 'bw',      convertA4: true,  idleHint: 'Receipt • 2× tap max focus' },
      card:     { label: 'Business Card', enhanceMode: 'magic', convertA4: false, idleHint: 'Business Card • 2× tap max focus' }
    };
    let cameraBatchCount = 0;
    let cameraFocusHwBusy = false;
    let cameraFocusHwPending = null;
    let cameraFocusReticleTimer = null;
    let cameraFocusMaxSettleTimer = null;
    let cameraScanHintTimer = null;

    function triggerHapticFeedback(pattern = 22) {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(pattern);
        }
      } catch (_) {}
    }

    function getCameraModeConfig() {
      return CAMERA_CAPTURE_MODES[state.cameraCaptureMode] || CAMERA_CAPTURE_MODES.document;
    }

    function getCameraIdleHint() {
      return getCameraModeConfig().idleHint;
    }

    function setCameraHintText(text) {
      const textEl = document.getElementById('cameraScanHintText');
      if (textEl) {
        textEl.textContent = text;
        return;
      }
      const hintEl = document.getElementById('cameraScanHint');
      if (hintEl) hintEl.textContent = text;
    }

    function resetCameraScanHint() {
      clearTimeout(cameraScanHintTimer);
      cameraScanHintTimer = null;
      if (!isCapturingCamera) setCameraHintText(getCameraIdleHint());
    }

    function flashCameraScanHint(text, ms = 1200) {
      if (isCapturingCamera) return;
      setCameraHintText(text);
      clearTimeout(cameraScanHintTimer);
      cameraScanHintTimer = setTimeout(() => {
        cameraScanHintTimer = null;
        if (!isCapturingCamera) setCameraHintText(getCameraIdleHint());
      }, ms);
    }

    function syncCameraCaptureModeUI() {
      const mode = CAMERA_CAPTURE_MODES[state.cameraCaptureMode] ? state.cameraCaptureMode : 'document';
      state.cameraCaptureMode = mode;
      document.querySelectorAll('.camera-mode-btn').forEach(btn => {
        const active = btn.dataset.mode === mode;
        btn.className = active
          ? 'camera-mode-btn shrink-0 px-2.5 py-1 rounded-full bg-emerald-500/25 border border-emerald-400/70 text-emerald-200 text-[11px] font-semibold backdrop-blur-sm transition'
          : 'camera-mode-btn shrink-0 px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/15 border border-white/15 text-slate-300 text-[11px] font-semibold backdrop-blur-sm transition';
      });
      if (!cameraScanHintTimer && !isCapturingCamera) resetCameraScanHint();
    }

    function setCameraCaptureMode(mode) {
      if (!CAMERA_CAPTURE_MODES[mode]) return;
      state.cameraCaptureMode = mode;
      triggerHapticFeedback(12);
      syncCameraCaptureModeUI();
      flashCameraScanHint(`${CAMERA_CAPTURE_MODES[mode].label} mode`, 1000);
    }

    function syncCameraMultiPageUI() {
      const btn = document.getElementById('cameraMultiBtn');
      const doneBtn = document.getElementById('cameraDoneBatchBtn');
      if (btn) {
        btn.setAttribute('aria-pressed', state.cameraMultiPage ? 'true' : 'false');
        btn.className = state.cameraMultiPage
          ? 'px-2.5 py-1.5 rounded-full bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-400/70 text-cyan-200 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 backdrop-blur-md transition'
          : 'px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-slate-300 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 backdrop-blur-md transition';
        btn.textContent = state.cameraMultiPage && cameraBatchCount > 0 ? `Multi (${cameraBatchCount})` : 'Multi';
      }
      if (doneBtn) {
        doneBtn.classList.toggle('hidden', cameraBatchCount <= 0);
        doneBtn.textContent = `Done (${cameraBatchCount})`;
      }
    }

    function toggleCameraMultiPage() {
      state.cameraMultiPage = !state.cameraMultiPage;
      triggerHapticFeedback(14);
      syncCameraMultiPageUI();
      flashCameraScanHint(state.cameraMultiPage ? 'Multi-page scan ON' : 'Single-page scan ON', 1100);
    }

    function finishCameraBatchSession() {
      if (isCapturingCamera) return;
      cameraBatchCount = 0;
      closeCameraModal();
      if (state.pages.length) {
        state.exportFormat = 'pdf';
        state.exportPageFit = 'a4';
        openViewerById(state.pages[state.pages.length - 1].id);
      }
    }

    function clampCameraFocusLevel(val) {
      const n = Number(val);
      if (!Number.isFinite(n)) return 0.5;
      return Math.round(Math.max(0, Math.min(1, n)) * 100) / 100;
    }

    function analyzeCameraFocusClarity(nx = 0.5, ny = 0.5) {
      const video = document.getElementById('cameraVideo');
      if (!video || !video.videoWidth || !video.videoHeight) {
        return 'contrast(124%) brightness(105%) saturate(108%)';
      }
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const roiW = Math.max(32, Math.round(vw * 0.36));
      const roiH = Math.max(32, Math.round(vh * 0.36));
      const sx = Math.max(0, Math.min(vw - roiW, Math.round(nx * vw - roiW / 2)));
      const sy = Math.max(0, Math.min(vh - roiH, Math.round(ny * vh - roiH / 2)));
      const sampleCanvas = document.createElement('canvas');
      try {
        sampleCanvas.width = 72;
        sampleCanvas.height = 72;
        const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
        if (!sctx) return 'contrast(124%) brightness(105%) saturate(108%)';
        sctx.drawImage(video, sx, sy, roiW, roiH, 0, 0, 72, 72);
        const data = sctx.getImageData(0, 0, 72, 72).data;

        let sumLum = 0;
        let gradSum = 0;
        const n = 72;
        const lums = new Float32Array(n * n);
        for (let i = 0; i < lums.length; i++) {
          const p = i * 4;
          const l = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
          lums[i] = l;
          sumLum += l;
        }
        for (let y = 0; y < n - 1; y++) {
          for (let x = 0; x < n - 1; x++) {
            const idx = y * n + x;
            gradSum += Math.abs(lums[idx] - lums[idx + 1]) + Math.abs(lums[idx] - lums[idx + n]);
          }
        }
        const meanLum = sumLum / lums.length;
        const edgeScore = gradSum / ((n - 1) * (n - 1));

        // Adaptive clarity: lift shadows slightly in dim lighting, keep high contrast on soft frames
        let brightnessPct = 104;
        if (meanLum < 95) brightnessPct = 113;
        else if (meanLum < 125) brightnessPct = 108;
        else if (meanLum > 195) brightnessPct = 99;

        const contrastPct = edgeScore < 14 ? 128 : edgeScore < 24 ? 124 : 118;
        return `contrast(${contrastPct}%) brightness(${brightnessPct}%) saturate(108%)`;
      } catch (_) {
        return 'contrast(124%) brightness(105%) saturate(108%)';
      } finally {
        freeCanvas(sampleCanvas);
      }
    }

    function getCameraFocusCssFilter() {
      if (state.cameraFocusMode === 'max') {
        return state.cameraMaxClarityFilter || 'contrast(124%) brightness(105%) saturate(108%)';
      }
      if (state.cameraFocusMode !== 'manual' || state.cameraFocusHwSupported) return '';
      const offset = (clampCameraFocusLevel(state.cameraFocusLevel) - 0.5);
      const contrastPct = Math.round(100 + offset * 28);
      const brightnessPct = Math.round(100 + offset * 16);
      return `contrast(${contrastPct}%) brightness(${brightnessPct}%)`;
    }

    function syncCameraFocusUI() {
      const level = clampCameraFocusLevel(state.cameraFocusLevel ?? 0.5);
      const mode = state.cameraFocusMode;
      const isMax = mode === 'max';
      const isManual = mode === 'manual';
      const pct = Math.round(level * 100);

      const autoBtn = document.getElementById('cameraFocusAutoBtn');
      const track = document.getElementById('cameraFocusTrack');
      const fill = document.getElementById('cameraFocusFill');
      const pctEl = document.getElementById('cameraFocusPct');

      if (autoBtn) {
        if (isMax) {
          autoBtn.textContent = 'MAX';
          autoBtn.className = 'px-2 py-0.5 rounded-full bg-emerald-500/35 border border-emerald-300 text-emerald-100 text-[10px] font-extrabold backdrop-blur-sm shadow-sm shadow-emerald-500/40 transition';
        } else if (isManual) {
          autoBtn.textContent = 'MF';
          autoBtn.className = 'px-2 py-0.5 rounded-full bg-amber-500/25 border border-amber-400/70 text-amber-200 text-[10px] font-bold backdrop-blur-sm transition';
        } else {
          autoBtn.textContent = 'AF';
          autoBtn.className = 'px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/60 text-emerald-200 text-[10px] font-bold backdrop-blur-sm transition';
        }
      }
      if (track) track.setAttribute('aria-valuenow', String(pct));
      if (fill) {
        fill.style.height = `${pct}%`;
        fill.className = isMax
          ? 'absolute bottom-0 inset-x-0 bg-emerald-400/40 border-t-2 border-emerald-300 pointer-events-none'
          : 'absolute bottom-0 inset-x-0 bg-amber-400/35 border-t-2 border-amber-300 pointer-events-none';
      }
      if (pctEl) pctEl.textContent = isMax ? 'Max' : isManual ? `${pct}%` : 'Cont';

      const video = document.getElementById('cameraVideo');
      if (video) {
        video.style.filter = getCameraFocusCssFilter();
      }
    }

    function pulseCameraFocusReticle(clientX, clientY, isMax = false) {
      const reticle = document.getElementById('cameraFocusReticle');
      const shell = document.getElementById('cameraShell');
      if (!reticle || !shell) return;
      const rect = shell.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = (typeof clientX === 'number') ? (clientX - rect.left) : rect.width / 2;
      const y = (typeof clientY === 'number') ? (clientY - rect.top) : rect.height / 2;
      reticle.style.left = `${Math.max(28, Math.min(rect.width - 28, x))}px`;
      reticle.style.top = `${Math.max(56, Math.min(rect.height - 96, y))}px`;
      reticle.classList.remove('is-max-focus');
      if (isMax) {
        void reticle.offsetWidth;
        reticle.classList.add('is-max-focus');
      }
      reticle.classList.remove('hidden');
      clearTimeout(cameraFocusReticleTimer);
      cameraFocusReticleTimer = setTimeout(() => {
        reticle.classList.add('hidden');
        reticle.classList.remove('is-max-focus');
      }, isMax ? 1200 : 950);
    }

    async function flushPendingHardwareCameraFocus() {
      if (cameraFocusHwBusy) return;
      cameraFocusHwBusy = true;
      try {
        while (cameraFocusHwPending !== null) {
          const req = cameraFocusHwPending;
          cameraFocusHwPending = null;
          const track = state.cameraStream && state.cameraStream.getVideoTracks()[0];
          if (!track || typeof track.getCapabilities !== 'function' || typeof track.applyConstraints !== 'function') {
            continue;
          }
          try {
            const caps = track.getCapabilities();
            const settings = typeof track.getSettings === 'function' ? track.getSettings() : {};
            const modes = Array.isArray(caps?.focusMode) ? caps.focusMode : [];
            const poi = (caps && caps.pointsOfInterest && typeof req.nx === 'number' && typeof req.ny === 'number')
              ? [{ x: req.nx, y: req.ny }]
              : null;

            if (req.mode === 'auto') {
              if (modes.includes('continuous')) {
                await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
              } else if (modes.includes('single-shot')) {
                await track.applyConstraints({ advanced: [{ focusMode: 'single-shot' }] });
              }
            } else if (req.mode === 'tap') {
              const adv = {};
              if (modes.includes('continuous')) adv.focusMode = 'continuous';
              else if (modes.includes('single-shot')) adv.focusMode = 'single-shot';
              if (poi) adv.pointsOfInterest = poi;
              if (Object.keys(adv).length) {
                await track.applyConstraints({ advanced: [adv] });
              }
            } else if (req.mode === 'max') {
              // Force optical lens AF re-sweep, then keep continuous AF active for clear full-page tracking
              if (modes.includes('single-shot')) {
                const adv = { focusMode: 'single-shot' };
                if (poi) adv.pointsOfInterest = poi;
                await track.applyConstraints({ advanced: [adv] }).catch(() => {});
                if (modes.includes('continuous')) {
                  await new Promise(r => setTimeout(r, 120));
                  const contAdv = { focusMode: 'continuous' };
                  if (poi) contAdv.pointsOfInterest = poi;
                  await track.applyConstraints({ advanced: [contAdv] });
                }
              } else if (modes.includes('continuous')) {
                const fd = caps?.focusDistance;
                if (modes.includes('manual') && fd && typeof fd.min === 'number' && typeof fd.max === 'number' && fd.max > fd.min) {
                  try {
                    const curFd = typeof settings?.focusDistance === 'number' ? settings.focusDistance : (fd.min + fd.max) * 0.5;
                    const nudge = Math.min(fd.max, Math.max(fd.min, curFd + (fd.max - fd.min) * 0.08));
                    await track.applyConstraints({ advanced: [{ focusMode: 'manual', focusDistance: nudge }] });
                    await new Promise(r => setTimeout(r, 80));
                  } catch (_) {}
                }
                const adv = { focusMode: 'continuous' };
                if (poi) adv.pointsOfInterest = poi;
                await track.applyConstraints({ advanced: [adv] });
              }
            } else if (req.mode === 'manual') {
              const fd = caps?.focusDistance;
              if (modes.includes('manual') && fd && typeof fd.min === 'number' && typeof fd.max === 'number' && fd.max > fd.min) {
                let dist = fd.min + (fd.max - fd.min) * req.level;
                if (typeof fd.step === 'number' && fd.step > 0) {
                  dist = fd.min + Math.round((dist - fd.min) / fd.step) * fd.step;
                }
                dist = Math.max(fd.min, Math.min(fd.max, dist));
                await track.applyConstraints({ advanced: [{ focusMode: 'manual', focusDistance: dist }] });
              } else if (modes.includes('continuous')) {
                await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
              }
            }
          } catch (_) {}
        }
      } finally {
        cameraFocusHwBusy = false;
      }
    }

    function setCameraManualFocus(level) {
      clearTimeout(cameraFocusMaxSettleTimer);
      cameraFocusMaxSettleTimer = null;
      const clamped = clampCameraFocusLevel(level);
      state.cameraFocusMode = 'manual';
      state.cameraFocusLevel = clamped;
      state.cameraMaxClarityFilter = '';
      syncCameraFocusUI();
      if (state.cameraStream) {
        cameraFocusHwPending = { mode: 'manual', level: clamped };
        flushPendingHardwareCameraFocus();
      }
    }

    function resetCameraAutoFocus() {
      clearTimeout(cameraFocusMaxSettleTimer);
      cameraFocusMaxSettleTimer = null;
      state.cameraFocusMode = 'auto';
      state.cameraFocusLevel = 0.5;
      state.cameraMaxClarityFilter = '';
      syncCameraFocusUI();
      pulseCameraFocusReticle();
      if (state.cameraStream) {
        cameraFocusHwPending = { mode: 'auto' };
        flushPendingHardwareCameraFocus();
      }
      flashCameraScanHint('Continuous Focus Active', 1200);
    }

    function applyContinuousCameraFocus(track) {
      if (!track || typeof track.getCapabilities !== 'function' || typeof track.applyConstraints !== 'function') return;
      try {
        const caps = track.getCapabilities();
        const adv = {};
        if (Array.isArray(caps?.focusMode) && caps.focusMode.includes('continuous')) {
          adv.focusMode = 'continuous';
        } else if (Array.isArray(caps?.focusMode) && caps.focusMode.includes('single-shot')) {
          adv.focusMode = 'single-shot';
        }
        if (Array.isArray(caps?.exposureMode) && caps.exposureMode.includes('continuous')) {
          adv.exposureMode = 'continuous';
        }
        if (Array.isArray(caps?.whiteBalanceMode) && caps.whiteBalanceMode.includes('continuous')) {
          adv.whiteBalanceMode = 'continuous';
        }
        if (Object.keys(adv).length) {
          track.applyConstraints({ advanced: [adv] }).catch(() => {});
        }
      } catch (_) {}
    }

    function triggerCameraTapFocus(clientX, clientY) {
      clearTimeout(cameraFocusMaxSettleTimer);
      cameraFocusMaxSettleTimer = null;
      const shell = document.getElementById('cameraShell');
      pulseCameraFocusReticle(clientX, clientY, false);
      const rect = shell && shell.getBoundingClientRect();
      const nx = rect && rect.width ? Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) : 0.5;
      const ny = rect && rect.height ? Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)) : 0.5;
      state.cameraFocusMode = 'auto';
      state.cameraFocusLevel = 0.5;
      state.cameraMaxClarityFilter = '';
      syncCameraFocusUI();
      if (state.cameraStream) {
        cameraFocusHwPending = { mode: 'tap', nx, ny };
        flushPendingHardwareCameraFocus();
      }
      flashCameraScanHint('Focus Locked', 1000);
    }

    function triggerCameraMaxClearFocus(clientX, clientY) {
      clearTimeout(cameraFocusMaxSettleTimer);
      cameraFocusMaxSettleTimer = null;
      const shell = document.getElementById('cameraShell');
      pulseCameraFocusReticle(clientX, clientY, true);
      const rect = shell && shell.getBoundingClientRect();
      const nx = (rect && rect.width && typeof clientX === 'number') ? Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) : 0.5;
      const ny = (rect && rect.height && typeof clientY === 'number') ? Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)) : 0.5;

      state.cameraFocusMode = 'max';
      state.cameraFocusLevel = 1.0;
      state.cameraMaxClarityFilter = analyzeCameraFocusClarity(nx, ny);
      syncCameraFocusUI();

      if (state.cameraStream) {
        cameraFocusHwPending = { mode: 'max', nx, ny };
        flushPendingHardwareCameraFocus();
      }
      flashCameraScanHint('Max Clear Focus Locked', 1600);

      // Re-sample once optical AF finishes settling so brightness/contrast matches focused paper
      cameraFocusMaxSettleTimer = setTimeout(() => {
        cameraFocusMaxSettleTimer = null;
        const modal = document.getElementById('cameraModal');
        if (!modal || modal.classList.contains('hidden') || state.cameraFocusMode !== 'max') return;
        state.cameraMaxClarityFilter = analyzeCameraFocusClarity(nx, ny);
        syncCameraFocusUI();
      }, 280);
    }

    function resetAppViewportZoom() {
      try {
        window.scrollTo(0, 0);
        if (document.documentElement) document.documentElement.scrollLeft = 0;
        if (document.body) document.body.scrollLeft = 0;
        const meta = document.getElementById('appViewportMeta') || document.querySelector('meta[name="viewport"]');
        if (meta) {
          const vv = window.visualViewport;
          const lockedContent = 'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
          if (vv && vv.scale > 1.01) {
            meta.setAttribute('content', 'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=yes, viewport-fit=cover');
            requestAnimationFrame(() => {
              meta.setAttribute('content', lockedContent);
              window.scrollTo(0, 0);
            });
          } else {
            meta.setAttribute('content', lockedContent);
          }
        }
      } catch (_) {}
    }

    function syncCameraScannerLayout() {
      const shell = document.getElementById('cameraShell');
      const stage = document.getElementById('cameraScannerStage');
      const box = document.getElementById('cameraScannerBox');
      const video = document.getElementById('cameraVideo');
      if (shell) {
        const isDesktopViewport = window.innerWidth >= 768 && window.innerHeight >= 620;
        shell.style.aspectRatio = isDesktopViewport ? '9 / 16' : '';
      }
      if (stage && box) {
        const sRect = stage.getBoundingClientRect();
        if (sRect.width > 0 && sRect.height > 0) {
          let boxW = sRect.width;
          let boxH = sRect.height;
          if (video && video.videoWidth > 0 && video.videoHeight > 0) {
            const vRect = video.getBoundingClientRect();
            const fitW = vRect.width > 0 ? vRect.width : sRect.width;
            const fitH = vRect.height > 0 ? vRect.height : sRect.height;
            const scale = Math.min(fitW / video.videoWidth, fitH / video.videoHeight);
            boxW = Math.min(sRect.width, video.videoWidth * scale);
            boxH = Math.min(sRect.height, video.videoHeight * scale);
          } else {
            const natRatio = 3 / 4;
            boxW = Math.min(sRect.width, sRect.height * natRatio);
            boxH = Math.min(sRect.height, boxW / natRatio);
          }
          box.style.width = `${Math.max(40, Math.round(boxW))}px`;
          box.style.height = `${Math.max(40, Math.round(boxH))}px`;
        } else {
          box.style.width = '100%';
          box.style.height = '100%';
        }
      }
      resetCameraScanHint();
    }

    function initCameraControls() {
      const shell = document.getElementById('cameraShell');
      const hintEl = document.getElementById('cameraScanHint');

      // Vertical Focus Drag Slider + Viewfinder 1-Finger Drag Up/Down Focus + Tap / 2-Tap Focus
      const focusTrack = document.getElementById('cameraFocusTrack');
      const updateFocusHint = level => {
        const pct = Math.round(clampCameraFocusLevel(level) * 100);
        setCameraHintText(`Focus • ${pct}%`);
      };
      const resetFocusHint = () => {
        resetCameraScanHint();
      };

      if (focusTrack) {
        let fDragging = false;
        let fStartY = 0;
        let fStartLevel = 0.5;

        focusTrack.addEventListener('pointerdown', e => {
          e.preventDefault();
          e.stopPropagation();
          fDragging = true;
          fStartY = e.clientY;
          fStartLevel = clampCameraFocusLevel(state.cameraFocusLevel ?? 0.5);
          try { focusTrack.setPointerCapture(e.pointerId); } catch (_) {}
          const tr = focusTrack.getBoundingClientRect();
          if (tr.height > 10) {
            const rel = Math.max(0, Math.min(1, 1 - (e.clientY - tr.top) / tr.height));
            fStartLevel = rel;
            setCameraManualFocus(rel);
            updateFocusHint(rel);
            pulseCameraFocusReticle();
          }
        });

        focusTrack.addEventListener('pointermove', e => {
          if (!fDragging) return;
          if (e.cancelable) e.preventDefault();
          e.stopPropagation();
          const tr = focusTrack.getBoundingClientRect();
          const span = Math.max(80, tr.height || 128);
          const dy = e.clientY - fStartY;
          const nextLevel = clampCameraFocusLevel(fStartLevel - dy / span);
          setCameraManualFocus(nextLevel);
          updateFocusHint(nextLevel);
        });

        const endFocusTrack = e => {
          if (!fDragging) return;
          fDragging = false;
          try { focusTrack.releasePointerCapture(e.pointerId); } catch (_) {}
          resetFocusHint();
        };

        focusTrack.addEventListener('pointerup', endFocusTrack);
        focusTrack.addEventListener('pointercancel', endFocusTrack);
      }

      if (shell) {
        let focusDrag = null;
        let lastTap = { time: 0, x: 0, y: 0 };
        let lastMaxFocusAt = 0;

        shell.addEventListener('pointerdown', e => {
          if (e.target.closest('button, label, #cameraTopBar, #cameraFocusControl, #cameraErrorBox')) return;
          focusDrag = {
            ptrId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            startFocus: clampCameraFocusLevel(state.cameraFocusLevel ?? 0.5),
            moved: false
          };
        });

        shell.addEventListener('pointermove', e => {
          if (!focusDrag || e.pointerId !== focusDrag.ptrId) return;
          const dx = e.clientX - focusDrag.startX;
          const dy = e.clientY - focusDrag.startY;
          if (!focusDrag.moved) {
            if (Math.hypot(dx, dy) <= 8) return;
            if (Math.abs(dy) >= Math.abs(dx)) {
              focusDrag.moved = true;
              pulseCameraFocusReticle(focusDrag.startX, focusDrag.startY);
            } else {
              focusDrag = null;
              return;
            }
          }
          if (focusDrag.moved) {
            if (e.cancelable) e.preventDefault();
            const nextFocus = clampCameraFocusLevel(focusDrag.startFocus - dy / 170);
            setCameraManualFocus(nextFocus);
            updateFocusHint(nextFocus);
          }
        });

        const endShellPtr = e => {
          const wasFocusTap = focusDrag && e.pointerId === focusDrag.ptrId && !focusDrag.moved && e.type === 'pointerup';
          const wasFocusDrag = focusDrag && e.pointerId === focusDrag.ptrId && focusDrag.moved;
          if (focusDrag && e.pointerId === focusDrag.ptrId) {
            focusDrag = null;
          }
          if (wasFocusDrag) {
            resetFocusHint();
          } else if (wasFocusTap) {
            const now = performance.now();
            const dist = Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y);
            if (lastTap.time && (now - lastTap.time) <= 380 && dist <= 44) {
              lastTap.time = 0;
              lastMaxFocusAt = now;
              triggerCameraMaxClearFocus(e.clientX, e.clientY);
            } else {
              lastTap = { time: now, x: e.clientX, y: e.clientY };
              triggerCameraTapFocus(e.clientX, e.clientY);
            }
          }
        };
        shell.addEventListener('pointerup', endShellPtr);
        shell.addEventListener('pointercancel', endShellPtr);
        shell.addEventListener('dblclick', e => {
          if (e.target.closest('button, label, #cameraTopBar, #cameraFocusControl, #cameraErrorBox')) return;
          e.preventDefault();
          const now = performance.now();
          if (now - lastMaxFocusAt > 350) {
            lastMaxFocusAt = now;
            lastTap.time = 0;
            triggerCameraMaxClearFocus(e.clientX, e.clientY);
          }
        });
      }

      initCameraTopBarDrag();

      const syncCameraIfOpen = () => {
        const modal = document.getElementById('cameraModal');
        if (modal && !modal.classList.contains('hidden')) syncCameraScannerLayout();
      };
      const camVideo = document.getElementById('cameraVideo');
      if (camVideo && !camVideo.dataset.metaInit) {
        camVideo.dataset.metaInit = '1';
        camVideo.addEventListener('loadedmetadata', syncCameraIfOpen);
        camVideo.addEventListener('resize', syncCameraIfOpen);
      }
      window.addEventListener('resize', syncCameraIfOpen);
      window.addEventListener('orientationchange', () => setTimeout(syncCameraIfOpen, 120));
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', syncCameraIfOpen);
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        resetAppViewportZoom();
        const modal = document.getElementById('cameraModal');
        if (!modal || modal.classList.contains('hidden') || isCapturingCamera) return;
        const track = state.cameraStream && state.cameraStream.getVideoTracks()[0];
        if (!track || track.readyState !== 'live') {
          startCameraStream();
        } else {
          if (state.cameraFocusMode === 'auto') applyContinuousCameraFocus(track);
          syncCameraIfOpen();
        }
      });
      window.addEventListener('focus', resetAppViewportZoom);
      window.addEventListener('pageshow', resetAppViewportZoom);
    }

    function initCameraTopBarDrag() {
      const bar = document.getElementById('cameraTopBar');
      if (!bar || bar.dataset.dragInit === '1') return;
      bar.dataset.dragInit = '1';

      let dragging = false;
      let moved = false;
      let suppressClick = false;
      let startX = 0;
      let startScrollLeft = 0;
      let activePtrId = null;

      bar.addEventListener('pointerdown', e => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        e.stopPropagation();
        if (e.pointerType === 'touch') return;
        dragging = true;
        moved = false;
        startX = e.clientX;
        startScrollLeft = bar.scrollLeft;
        activePtrId = e.pointerId;
      });

      window.addEventListener('pointermove', e => {
        if (!dragging || e.pointerId !== activePtrId) return;
        const dx = e.clientX - startX;
        if (!moved && Math.abs(dx) <= 6) return;
        if (!moved) {
          moved = true;
          bar.classList.add('is-dragging');
        }
        if (e.cancelable) e.preventDefault();
        const maxScroll = Math.max(0, bar.scrollWidth - bar.clientWidth);
        if (maxScroll > 0) {
          bar.scrollLeft = Math.max(0, Math.min(maxScroll, startScrollLeft - dx));
        } else {
          const clampedDx = Math.max(-28, Math.min(28, dx * 0.45));
          bar.style.transform = `translateX(${clampedDx.toFixed(1)}px)`;
        }
      });

      const endTopDrag = e => {
        if (!dragging || (activePtrId !== null && e.pointerId !== activePtrId)) return;
        dragging = false;
        activePtrId = null;
        bar.classList.remove('is-dragging');
        if (bar.style.transform) {
          bar.style.transition = 'transform 0.18s ease-out';
          bar.style.transform = '';
          setTimeout(() => { bar.style.transition = ''; }, 190);
        }
        if (moved) {
          suppressClick = true;
          setTimeout(() => { suppressClick = false; }, 80);
        }
        moved = false;
      };

      window.addEventListener('pointerup', endTopDrag);
      window.addEventListener('pointercancel', endTopDrag);

      bar.addEventListener('click', e => {
        if (suppressClick) {
          e.preventDefault();
          e.stopPropagation();
          suppressClick = false;
        }
      }, true);
    }

    async function openCameraModal() {
      resetAppViewportZoom();
      state.cameraTorchOn = false;
      state.cameraCaptureMode = 'document';
      state.cameraFocusMode = 'auto';
      state.cameraFocusLevel = 0.5;
      state.cameraFocusHwSupported = false;
      state.cameraMaxClarityFilter = '';
      clearTimeout(cameraFocusMaxSettleTimer);
      cameraFocusMaxSettleTimer = null;
      isCapturingCamera = false;
      cameraBatchCount = 0;
      syncCameraCaptureModeUI();
      syncCameraMultiPageUI();
      const reticle = document.getElementById('cameraFocusReticle');
      if (reticle) {
        reticle.classList.add('hidden');
        reticle.classList.remove('is-max-focus');
      }
      const captureBtn = document.getElementById('cameraCaptureBtn');
      if (captureBtn) captureBtn.disabled = false;
      const modal = document.getElementById('cameraModal');
      modal.classList.remove('hidden');
      const topBar = document.getElementById('cameraTopBar');
      if (topBar) topBar.scrollLeft = 0;
      syncCameraGridUI();
      syncCameraScannerLayout();
      syncCameraFocusUI();
      requestAnimationFrame(() => syncCameraScannerLayout());
      try {
        await startCameraStream();
      } catch (err) {
        console.error('openCameraModal error:', err);
        showCameraError('Unable to start camera. Tap Retry Camera or import a photo instead.');
      }
    }

    function syncCameraGridUI() {
      const overlay = document.getElementById('cameraGridOverlay');
      const btn = document.getElementById('cameraGridBtn');
      if (overlay) overlay.classList.toggle('hidden', !state.cameraGridVisible);
      if (btn) {
        btn.className = state.cameraGridVisible
          ? 'px-3 py-1.5 rounded-xl bg-indigo-600/40 border border-indigo-400/60 text-indigo-200 text-xs font-semibold whitespace-nowrap shrink-0 backdrop-blur-sm transition'
          : 'px-3 py-1.5 rounded-xl bg-black/55 hover:bg-black/75 border border-white/20 text-slate-300 text-xs font-semibold whitespace-nowrap shrink-0 backdrop-blur-sm transition';
      }
    }

    function toggleCameraGrid() {
      state.cameraGridVisible = !state.cameraGridVisible;
      syncCameraGridUI();
    }

    async function toggleCameraTorch() {
      if (!state.cameraStream) return;
      const track = state.cameraStream.getVideoTracks()[0];
      if (!track || typeof track.applyConstraints !== 'function') return;
      const next = !state.cameraTorchOn;
      try {
        await track.applyConstraints({ advanced: [{ torch: next }] });
        state.cameraTorchOn = next;
        const btn = document.getElementById('cameraTorchBtn');
        if (btn) {
          btn.textContent = next ? 'Flash On' : 'Flash';
          btn.className = next
            ? 'px-3 py-1.5 rounded-xl bg-amber-500/25 border border-amber-400/60 text-amber-300 text-xs font-semibold whitespace-nowrap shrink-0 backdrop-blur-sm transition'
            : 'px-3 py-1.5 rounded-xl bg-black/55 hover:bg-black/75 border border-white/20 text-slate-200 text-xs font-semibold whitespace-nowrap shrink-0 backdrop-blur-sm transition';
        }
      } catch (_) {
        showToast('Flash is unavailable on this camera');
      }
    }

    async function startCameraStream() {
      const reqId = ++cameraStreamReqId;
      stopCameraStream();
      const video = document.getElementById('cameraVideo');
      const errBox = document.getElementById('cameraErrorBox');
      const torchBtn = document.getElementById('cameraTorchBtn');
      errBox.classList.add('hidden');
      if (torchBtn) torchBtn.classList.add('hidden');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const isInsecure = typeof window !== 'undefined' && !window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1';
        showCameraError(
          isInsecure
            ? 'Camera requires HTTPS on mobile browsers. Tap Import Photo Instead.'
            : 'Camera API is not supported in this browser.'
        );
        return;
      }

      state.cameraFacing = 'environment';
      state.cameraCaptureMode = 'document';
      state.cameraFocusMode = 'auto';
      state.cameraFocusLevel = 0.5;
      const isPortrait = window.innerHeight >= window.innerWidth;
      // High-res 4:3 sensor stream keeps small document text sharp & uncropped in portrait
      const prefRatio = isPortrait ? (3 / 4) : (4 / 3);
      const prefW = isPortrait ? 1440 : 1920;
      const prefH = isPortrait ? 1920 : 1440;

      // Mobile-compatible rear camera constraints cascade (auto-adapts to device sensor & WebViews)
      const attempts = [
        { video: { facingMode: { exact: 'environment' }, aspectRatio: { ideal: prefRatio }, width: { ideal: prefW }, height: { ideal: prefH } }, audio: false },
        { video: { facingMode: { ideal: 'environment' }, aspectRatio: { ideal: prefRatio }, width: { ideal: prefW }, height: { ideal: prefH } }, audio: false },
        { video: { facingMode: { exact: 'environment' } }, audio: false },
        { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false },
        { video: { facingMode: { ideal: 'environment' } }, audio: false },
        { video: true, audio: false }
      ];

      let stream = null;
      let lastErr = null;
      for (const constraints of attempts) {
        if (reqId !== cameraStreamReqId || document.getElementById('cameraModal').classList.contains('hidden')) {
          return;
        }
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          if (stream) break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!stream) {
        if (reqId !== cameraStreamReqId) return;
        let msg = 'Camera access was denied or unavailable.';
        if (lastErr && lastErr.name === 'NotAllowedError') {
          msg = 'Camera permission denied. Allow camera access and tap Retry Camera.';
        } else if (lastErr && lastErr.name === 'NotReadableError') {
          msg = 'Camera is in use by another app or failed to start. Tap Retry Camera.';
        } else if (lastErr && lastErr.name === 'NotFoundError') {
          msg = 'No rear camera found on this device. You can import a photo instead.';
        }
        showCameraError(msg);
        return;
      }

      if (reqId !== cameraStreamReqId || document.getElementById('cameraModal').classList.contains('hidden')) {
        try { stream.getTracks().forEach(t => t.stop()); } catch (_) {}
        return;
      }

      state.cameraStream = stream;
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.addEventListener('ended', () => {
          if (isStoppingCameraStream || isCapturingCamera || reqId !== cameraStreamReqId) return;
          const modal = document.getElementById('cameraModal');
          if (modal && !modal.classList.contains('hidden')) {
            stopCameraStream();
            showCameraError('Camera connection closed unexpectedly. Tap Retry Camera.');
          }
        });
      }

      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.setAttribute('autoplay', '');
      video.playsInline = true;
      video.muted = true;
      video.srcObject = stream;
      try { await video.play(); } catch (_) {}
      await waitForVideoReady(video, reqId, 1500);

      if (reqId !== cameraStreamReqId || document.getElementById('cameraModal').classList.contains('hidden')) {
        stopCameraStream();
        return;
      }

      if (track && typeof track.getCapabilities === 'function') {
        try {
          const caps = track.getCapabilities();
          if (caps && caps.torch && torchBtn) {
            torchBtn.textContent = 'Flash';
            torchBtn.className = 'px-3 py-1.5 rounded-xl bg-black/55 hover:bg-black/75 border border-white/20 text-xs font-semibold whitespace-nowrap shrink-0 backdrop-blur-sm transition';
            torchBtn.classList.remove('hidden');
          }
          if (caps && Array.isArray(caps.focusMode)) {
            const fd = caps.focusDistance;
            state.cameraFocusHwSupported = Boolean(
              caps.focusMode.includes('manual') && fd && typeof fd.min === 'number' && typeof fd.max === 'number' && fd.max > fd.min
            );
          }
          // Always engage continuous focus + continuous exposure/WB for crisp live document readability
          if (state.cameraFocusMode === 'auto') {
            applyContinuousCameraFocus(track);
          }
          // Reset hardware camera zoom to normal wide 1x view so sensor never opens zoomed in
          if (caps && caps.zoom && typeof caps.zoom.min === 'number' && typeof caps.zoom.max === 'number') {
            const normalZoom = Math.max(caps.zoom.min, Math.min(caps.zoom.max, 1));
            track.applyConstraints({ advanced: [{ zoom: normalZoom }] }).catch(() => {});
          }
        } catch (_) {}
      }
      syncCameraFocusUI();
      syncCameraScannerLayout();
      resetCameraScanHint();
    }

    function stopCameraStream() {
      isStoppingCameraStream = true;
      try {
        state.cameraTorchOn = false;
        if (state.cameraStream) {
          state.cameraStream.getTracks().forEach(t => {
            try { t.stop(); } catch (_) {}
          });
          state.cameraStream = null;
        }
        const video = document.getElementById('cameraVideo');
        if (video) {
          try { video.pause(); } catch (_) {}
          video.srcObject = null;
          video.style.filter = '';
        }
        cameraFocusHwPending = null;
        state.cameraMaxClarityFilter = '';
        clearTimeout(cameraFocusMaxSettleTimer);
        clearTimeout(cameraScanHintTimer);
        cameraFocusMaxSettleTimer = null;
        cameraScanHintTimer = null;
      } finally {
        isStoppingCameraStream = false;
      }
    }

    function closeCameraModal() {
      cameraStreamReqId++;
      stopCameraStream();
      document.getElementById('cameraModal').classList.add('hidden');
      resetAppViewportZoom();
    }

    function closeCameraModalForGallery() {
      const req = ++cameraStreamReqId;
      stopCameraStream();
      setTimeout(() => {
        if (req !== cameraStreamReqId) return;
        const modal = document.getElementById('cameraModal');
        if (modal) modal.classList.add('hidden');
        resetAppViewportZoom();
      }, 80);
    }

    function encodeCameraCropCanvas(drawable, sx, sy, sw, sh, focusFilter = '') {
      const maxDim = 1920;
      const scale = Math.min(1, maxDim / Math.max(sw, sh, 1));
      const c = document.createElement('canvas');
      try {
        c.width = Math.max(1, Math.round(sw * scale));
        c.height = Math.max(1, Math.round(sh * scale));
        const ctx = c.getContext('2d');
        if (!ctx) {
          throw new Error('Unable to allocate camera capture buffer.');
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        if (focusFilter) ctx.filter = focusFilter;
        ctx.drawImage(drawable, sx, sy, sw, sh, 0, 0, c.width, c.height);
        ctx.filter = 'none';
        const url = c.toDataURL('image/jpeg', 0.94);
        if (!isValidImageDataUrl(url)) {
          throw new Error('Captured photo could not be encoded.');
        }
        return url;
      } finally {
        freeCanvas(c);
      }
    }

    function getCameraVisibleCropRect(video, box, viewRatio = DEFAULT_CAMERA_RATIO) {
      const vw = video && video.videoWidth;
      const vh = video && video.videoHeight;
      if (!vw || !vh) return null;

      const vRect = video.getBoundingClientRect();
      const bRect = box && box.getBoundingClientRect();
      if (vRect && bRect && vRect.width > 20 && vRect.height > 20 && bRect.width > 20 && bRect.height > 20) {
        const isContain = window.getComputedStyle(video).objectFit === 'contain';
        const scale = isContain
          ? Math.min(vRect.width / vw, vRect.height / vh)
          : Math.max(vRect.width / vw, vRect.height / vh);
        const renderW = vw * scale;
        const renderH = vh * scale;
        const renderLeft = vRect.left + (vRect.width - renderW) / 2;
        const renderTop = vRect.top + (vRect.height - renderH) / 2;
        const interLeft = Math.max(renderLeft, bRect.left);
        const interRight = Math.min(renderLeft + renderW, bRect.right);
        const interTop = Math.max(renderTop, bRect.top);
        const interBottom = Math.min(renderTop + renderH, bRect.bottom);
        const interW = interRight - interLeft;
        const interH = interBottom - interTop;
        if (interW > 16 && interH > 16) {
          const sx = Math.max(0, Math.round(((interLeft - renderLeft) / renderW) * vw));
          const sy = Math.max(0, Math.round(((interTop - renderTop) / renderH) * vh));
          const sw = Math.min(vw - sx, Math.max(1, Math.round((interW / renderW) * vw)));
          const sh = Math.min(vh - sy, Math.max(1, Math.round((interH / renderH) * vh)));
          return { sx, sy, sw, sh };
        }
      }

      const srcRatio = vw / Math.max(1, vh);
      let coverW = vw;
      let coverH = vh;
      if (viewRatio > 0.1 && Math.abs(srcRatio - viewRatio) > 0.01) {
        if (srcRatio > viewRatio) {
          coverW = vh * viewRatio;
        } else {
          coverH = vw / viewRatio;
        }
      }
      const sw = Math.min(vw, Math.max(1, Math.round(coverW)));
      const sh = Math.min(vh, Math.max(1, Math.round(coverH)));
      const sx = Math.max(0, Math.round((vw - sw) / 2));
      const sy = Math.max(0, Math.round((vh - sh) / 2));
      return { sx, sy, sw, sh };
    }

    function captureVisibleScannerRegion(video, box, viewRatio, focusFilter = '') {
      const cropRect = getCameraVisibleCropRect(video, box, viewRatio);
      if (!cropRect) throw new Error('Camera frame is not available.');
      return encodeCameraCropCanvas(video, cropRect.sx, cropRect.sy, cropRect.sw, cropRect.sh, focusFilter);
    }

    async function addCapturedPhotoAsA4Page(dataUrl, modeCfg = getCameraModeConfig()) {
      const img = await loadImage(dataUrl);
      const capCanvas = document.createElement('canvas');
      let outCanvas = null;
      try {
        capCanvas.width = img.naturalWidth;
        capCanvas.height = img.naturalHeight;
        const cctx = capCanvas.getContext('2d');
        if (!cctx) throw new Error('Unable to allocate capture processing buffer.');
        cctx.drawImage(img, 0, 0);

        const enhanceMode = modeCfg.enhanceMode || 'crystal';
        if (enhanceMode !== 'original') {
          enhanceDocumentCanvas(capCanvas, enhanceMode);
        }

        if (modeCfg.convertA4 !== false) {
          outCanvas = convertCanvasToA4Sheet(capCanvas);
        } else {
          outCanvas = capCanvas;
        }

        const pageBase = outCanvas.toDataURL('image/jpeg', 0.92);
        if (!isValidImageDataUrl(pageBase)) {
          throw new Error('Captured photo could not be encoded.');
        }
        const thumbSrc = await generateThumbnail(pageBase);
        state.exportFormat = 'pdf';
        state.exportPageFit = 'a4';
        const newPage = {
          id: 'pg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          title: `${modeCfg.label.replace(/\s+/g, '_')}_${state.pages.length + 1}.jpg`,
          type: 'camera',
          baseSrc: pageBase,
          thumbSrc,
          adjustments: createDefaultAdjustments()
        };
        state.pages.push(newPage);
        if (state.autoSelectNewPages) state.selectedPageIds.add(newPage.id);
        return newPage;
      } finally {
        if (outCanvas && outCanvas !== capCanvas) freeCanvas(outCanvas);
        freeCanvas(capCanvas);
      }
    }

    async function captureCameraPhoto() {
      if (isCapturingCamera) return;
      const video = document.getElementById('cameraVideo');
      const modal = document.getElementById('cameraModal');
      const shell = document.getElementById('cameraShell');
      if (!video || !state.cameraStream) {
        showCameraError('Camera stream is closed. Tap Retry Camera.');
        return;
      }

      isCapturingCamera = true;
      const myReqId = cameraStreamReqId;
      const captureBtn = document.getElementById('cameraCaptureBtn');
      const beam = document.getElementById('cameraScannerBeam');
      const flash = document.getElementById('cameraCaptureFlash');
      const successCheck = document.getElementById('cameraSuccessCheck');
      if (captureBtn) {
        captureBtn.disabled = true;
        captureBtn.classList.remove('is-capturing-pulse');
        void captureBtn.offsetWidth;
        captureBtn.classList.add('is-capturing-pulse');
      }
      if (beam) beam.classList.add('is-capturing');
      if (flash) flash.classList.remove('hidden');
      if (successCheck) successCheck.classList.add('hidden');
      setCameraHintText('Capturing clear image...');
      triggerHapticFeedback([16, 26, 22]);

      const modeCfg = getCameraModeConfig();
      const box = document.getElementById('cameraScannerBox');
      const targetEl = box || shell || video;
      const boxRect = targetEl && targetEl.getBoundingClientRect();
      const rect = (boxRect && boxRect.width > 20 && boxRect.height > 20) ? boxRect : (shell || video).getBoundingClientRect();
      const viewRatio = (rect.width && rect.height) ? (rect.width / rect.height) : DEFAULT_CAMERA_RATIO;

      try {
        const ready = await waitForVideoReady(video, myReqId, 600);
        if (myReqId !== cameraStreamReqId || (modal && modal.classList.contains('hidden'))) return;
        const activeTrack = state.cameraStream && state.cameraStream.getVideoTracks()[0];
        if (!ready || !video.videoWidth || !video.videoHeight || (activeTrack && activeTrack.readyState !== 'live')) {
          throw new Error('Camera is not ready or was closed. Tap Retry Camera.');
        }

        const focusFilter = getCameraFocusCssFilter();
        const dataUrl = captureVisibleScannerRegion(video, targetEl, viewRatio, focusFilter);
        if (successCheck) successCheck.classList.remove('hidden');
        setCameraHintText('✓ Document captured');

        const newPage = await addCapturedPhotoAsA4Page(dataUrl, modeCfg);
        await syncExistingTemplatePagesSize();
        updateWorkspaceUI();

        if (state.cameraMultiPage) {
          cameraBatchCount++;
          syncCameraMultiPageUI();
          await new Promise(r => setTimeout(r, 240));
          if (myReqId !== cameraStreamReqId || (modal && modal.classList.contains('hidden'))) return;
          if (state.cameraFocusMode === 'auto') applyContinuousCameraFocus(activeTrack);
          flashCameraScanHint(`Added Page ${cameraBatchCount} • Scan next`, 1400);
          return;
        }

        try { video.pause(); } catch (_) {}
        await new Promise(r => setTimeout(r, 200));
        if (myReqId !== cameraStreamReqId || (modal && modal.classList.contains('hidden'))) return;

        closeCameraModal();
        openViewerById(newPage.id);
      } catch (err) {
        console.error('captureCameraPhoto error:', err);
        stopCameraStream();
        showCameraError((err && err.message) ? err.message : 'Scan failed. Tap Retry Camera or import a photo instead.');
      } finally {
        isCapturingCamera = false;
        if (captureBtn) {
          captureBtn.disabled = false;
          captureBtn.classList.remove('is-capturing-pulse');
        }
        if (beam) beam.classList.remove('is-capturing');
        if (flash) flash.classList.add('hidden');
        if (successCheck) successCheck.classList.add('hidden');
        resetCameraScanHint();
      }
    }

    function openRenameModal() {
      const input = document.getElementById('renamePdfInput');
      input.value = state.pdfName;
      document.getElementById('renameModal').classList.remove('hidden');
      setTimeout(() => { input.focus(); input.select(); }, 50);
    }

    function closeRenameModal() {
      document.getElementById('renameModal').classList.add('hidden');
    }

    function confirmRenamePdf() {
      const val = sanitizeFilename(document.getElementById('renamePdfInput').value);
      state.pdfName = val;
      updateWorkspaceUI();
      closeRenameModal();
      showToast(`Renamed to ${val}`);
    }

    // =========================================================================
    // 5. PAGE NUMBER SETTINGS
    // =========================================================================
    function toRoman(num) {
      const map = [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
      let n = Math.max(1, num), res = '';
      for (const [v, s] of map) { while (n >= v) { res += s; n -= v; } }
      return res;
    }

    function getFormattedPageNumber(pageIdx, totalCount = state.pages.length) {
      const pn = state.pageNumbers;
      if (!pn.enabled) return '';
      const total = Math.max(1, totalCount);
      if (pn.skipFront && pageIdx === 0) return '';
      if (pn.skipLast && pageIdx === total - 1) return '';

      const offset = pn.skipFront ? pageIdx - 1 : pageIdx;
      const num = Math.max(1, (parseInt(pn.start, 10) || 1) + Math.max(0, offset));
      const totalDisplay = Math.max(1, total - (pn.skipFront ? 1 : 0) - (pn.skipLast ? 1 : 0));

      switch (pn.format) {
        case 'page': return `Page ${num}`;
        case 'slash': return `${num} / ${totalDisplay}`;
        case 'pageOf': return `Page ${num} of ${totalDisplay}`;
        case 'dash': return `- ${num} -`;
        case 'roman': return toRoman(num);
        default: return String(num);
      }
    }

    function clampPageNumberFontSize(val) {
      const n = parseInt(val, 10);
      if (!Number.isFinite(n)) return 12;
      return Math.max(8, Math.min(48, n));
    }

    function syncPageNumberFontSizeUI(rawVal) {
      const slider = document.getElementById('pnFontSize');
      const valEl = document.getElementById('pnFontSizeValue');
      const prevEl = document.getElementById('pnFontSizePreview');
      if (!slider) return;
      const fs = clampPageNumberFontSize(rawVal !== undefined ? rawVal : slider.value);
      slider.value = fs;
      if (valEl) valEl.textContent = `${fs} px`;
      if (prevEl) {
        const startNum = Math.max(1, parseInt(document.getElementById('pnStart')?.value, 10) || 1);
        const fmt = document.getElementById('pnFormat')?.value || 'pageOf';
        const total = Math.max(startNum, state.pages.length || 5);
        let sample = String(startNum);
        if (fmt === 'page') sample = `Page ${startNum}`;
        else if (fmt === 'slash') sample = `${startNum} / ${total}`;
        else if (fmt === 'pageOf') sample = `Page ${startNum} of ${total}`;
        else if (fmt === 'dash') sample = `- ${startNum} -`;
        else if (fmt === 'roman') sample = toRoman(startNum);
        prevEl.textContent = sample;
        prevEl.style.fontSize = `${fs}px`;
        const useWhiteShadow = document.getElementById('pnWhiteShadow')?.checked !== false;
        prevEl.style.textShadow = useWhiteShadow
          ? '0 0 3px #ffffff, 0 0 6px rgba(255, 255, 255, 0.95), 0 1px 2px #ffffff'
          : 'none';
      }
    }

    function nudgePageNumberFontSize(delta) {
      const slider = document.getElementById('pnFontSize');
      if (!slider) return;
      const next = clampPageNumberFontSize((parseInt(slider.value, 10) || 12) + delta);
      syncPageNumberFontSizeUI(next);
    }

    function openPageNumberModal() {
      const pn = state.pageNumbers;
      document.getElementById('pnEnabled').checked = pn.enabled;
      document.getElementById('pnPosition').value = pn.position;
      document.getElementById('pnAlign').value = pn.align;
      document.getElementById('pnStart').value = pn.start;
      document.getElementById('pnFormat').value = pn.format;
      const whiteShadowEl = document.getElementById('pnWhiteShadow');
      if (whiteShadowEl) whiteShadowEl.checked = pn.whiteShadow !== false;
      document.getElementById('pnSkipFront').checked = pn.skipFront;
      document.getElementById('pnSkipLast').checked = pn.skipLast;
      syncPageNumberFontSizeUI(pn.fontSize || 12);
      document.getElementById('pageNumberModal').classList.remove('hidden');
    }

    function closePageNumberModal() {
      document.getElementById('pageNumberModal').classList.add('hidden');
    }

    function savePageNumberSettings() {
      state.pageNumbers = {
        enabled: document.getElementById('pnEnabled').checked,
        position: document.getElementById('pnPosition').value,
        align: document.getElementById('pnAlign').value,
        start: Math.max(1, parseInt(document.getElementById('pnStart').value, 10) || 1),
        format: document.getElementById('pnFormat').value,
        fontSize: clampPageNumberFontSize(document.getElementById('pnFontSize')?.value),
        whiteShadow: document.getElementById('pnWhiteShadow')?.checked !== false,
        skipFront: document.getElementById('pnSkipFront').checked,
        skipLast: document.getElementById('pnSkipLast').checked
      };
      closePageNumberModal();
      if (!document.getElementById('viewerView').classList.contains('hidden')) {
        renderViewerOverlays();
      }
      showToast('Page number settings updated');
    }

    // =========================================================================
    // 6. ROBUST FILE IMPORT (IMAGES, PDF.JS, WORD .DOCX / .TXT)
    // =========================================================================
    function resetInputValue(id) {
      const el = document.getElementById(id);
      if (el) el.value = '';
      return el;
    }

    function prepareGalleryInputReset() {
      resetInputValue('galleryImportInput');
    }

    function prepareNativeCameraInputReset() {
      resetInputValue('nativeCameraCaptureInput');
    }

    function triggerGalleryImport() {
      const el = resetInputValue('galleryImportInput');
      if (el) el.click();
    }

    let pendingPageImportAction = null;

    function triggerPageAddAfter(targetIndex) {
      pendingPageImportAction = { action: 'insertAfter', targetIndex };
      const el = resetInputValue('pageActionImportInput');
      if (el) el.click();
    }

    function triggerPageReplace(targetIndex) {
      pendingPageImportAction = { action: 'replace', targetIndex };
      const el = resetInputValue('pageActionImportInput');
      if (el) el.click();
    }

    async function handlePageActionFileImport(event) {
      const inputEl = event.target;
      const files = Array.from(inputEl.files || []);
      const pending = pendingPageImportAction || { action: 'append', targetIndex: state.pages.length - 1 };
      pendingPageImportAction = null;
      try { inputEl.value = ''; } catch (_) {}
      await importFilesList(files, pending);
    }

    function triggerNativeCameraCapture() {
      const el = resetInputValue('nativeCameraCaptureInput');
      if (el) el.click();
    }

    async function handleNativeCameraCapture(event) {
      const inputEl = event.target;
      const file = inputEl && inputEl.files && inputEl.files[0];
      try {
        if (inputEl) inputEl.value = '';
      } catch (_) {}
      if (!file) return;
      try {
        const dataUrl = await importImageFileToDataUrl(file);
        closeCameraModal();
        const newPage = await addCapturedPhotoAsA4Page(dataUrl, getCameraModeConfig());
        await syncExistingTemplatePagesSize();
        updateWorkspaceUI();
        openViewerById(newPage.id);
      } catch (err) {
        console.error('Native camera capture error:', err);
        showToast('Unable to read captured camera photo');
      }
    }

    function hasImageMagicBytes(buffer) {
      if (!buffer || buffer.byteLength < 12) return false;
      const b = new Uint8Array(buffer, 0, Math.min(16, buffer.byteLength));
      if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return true; // JPEG
      if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return true; // PNG
      if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return true; // GIF
      if (b[0] === 0x42 && b[1] === 0x4D) return true; // BMP
      if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
          b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return true; // WEBP
      if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return true; // HEIC/HEIF/AVIF ftyp
      return false;
    }

    function hasPdfMagicBytes(buffer) {
      if (!buffer || buffer.byteLength < 5) return false;
      const len = Math.min(1024, buffer.byteLength);
      const bytes = new Uint8Array(buffer, 0, len);
      for (let i = 0; i <= len - 5; i++) {
        if (bytes[i] === 0x25 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x44 && bytes[i + 3] === 0x46 && bytes[i + 4] === 0x2D) {
          return true;
        }
      }
      return false;
    }

    async function ensurePdfJsLoaded() {
      const getLib = () => window.pdfjsLib || window['pdfjs-dist/build/pdf'];
      const hasBoth = () => Boolean(getLib() && window.pdfjsWorker);

      if (!hasBoth()) {
        updateProgressOverlay({ subtitle: 'Loading PDF engine...' });
        const cdns = [
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174',
          'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build',
          'https://unpkg.com/pdfjs-dist@3.11.174/build'
        ];
        for (const base of cdns) {
          if (hasBoth()) break;
          try {
            if (!getLib()) await loadExternalScript(`${base}/pdf.min.js`);
            if (!window.pdfjsWorker) await loadExternalScript(`${base}/pdf.worker.min.js`);
          } catch (_) {}
        }
      }

      const lib = getLib();
      if (!lib) throw new Error('PDF.js could not be loaded.');
      window.pdfjsLib = lib;
      return lib;
    }

    async function importImageFileToDataUrl(file) {
      const maxDim = 2200;
      const mime = (file.type || '').toLowerCase();
      let bitmap = null;
      let objUrl = null;
      let imgEl = null;

      try {
        let drawable = null;
        let w = 0;
        let h = 0;

        if (typeof createImageBitmap === 'function') {
          try {
            bitmap = await createImageBitmap(file);
            drawable = bitmap;
            w = bitmap.width || 0;
            h = bitmap.height || 0;
          } catch (_) {
            bitmap = null;
          }
        }

        if (!drawable) {
          objUrl = (typeof URL !== 'undefined' && URL.createObjectURL) ? URL.createObjectURL(file) : null;
          const src = objUrl || (await readFileAsDataURL(file));
          imgEl = await loadImage(src);
          drawable = imgEl;
          w = imgEl.naturalWidth || 0;
          h = imgEl.naturalHeight || 0;
        }

        if (w > 0 && h > 0 && Math.max(w, h) <= maxDim && ['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
          return await readFileAsDataURL(file);
        }

        if (w > 0 && h > 0 && drawable) {
          const scale = Math.min(1, maxDim / Math.max(w, h, 1));
          const cw = Math.max(1, Math.round(w * scale));
          const ch = Math.max(1, Math.round(h * scale));
          const c = document.createElement('canvas');
          try {
            c.width = cw;
            c.height = ch;
            const ctx = c.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, cw, ch);
              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(drawable, 0, 0, cw, ch);
              const encoded = c.toDataURL('image/jpeg', 0.92);
              if (isValidImageDataUrl(encoded)) return encoded;
            }
          } finally {
            freeCanvas(c);
          }
        }

        const fallbackUrl = await readFileAsDataURL(file);
        const probe = await loadImage(fallbackUrl);
        try { probe.src = ''; } catch (_) {}
        return fallbackUrl;
      } finally {
        if (bitmap) {
          try { bitmap.close(); } catch (_) {}
        }
        if (imgEl) {
          try { imgEl.src = ''; } catch (_) {}
        }
        if (objUrl) {
          try { URL.revokeObjectURL(objUrl); } catch (_) {}
        }
      }
    }

    async function handleFileImport(event) {
      const inputEl = event.target;
      const fromGallery = Boolean(inputEl && inputEl.id === 'galleryImportInput');
      const files = Array.from(inputEl.files || []);
      try {
        inputEl.value = '';
      } catch (_) {}
      await importFilesList(files, { fromGallery });
    }

    async function importFilesList(files, opts = {}) {
      if (!files || !files.length) return;
      const fromGallery = Boolean(opts && opts.fromGallery);
      const action = (opts && opts.action) || 'append';
      const targetIndex = (opts && typeof opts.targetIndex === 'number') ? opts.targetIndex : (state.pages.length - 1);
      const targetList = action === 'append' ? state.pages : [];
      const existingPageIds = action === 'append' ? new Set(state.pages.map(p => p.id)) : null;

      openProgressOverlay(
        fromGallery ? 'Importing Gallery / PDF...' : 'Importing Files...',
        fromGallery
          ? `Preparing ${files.length} file${files.length === 1 ? '' : 's'}...`
          : `Processing ${files.length} file(s)...`,
        true
      );
      let addedCount = 0;
      let singlePdfSummary = null;

      try {
        for (let i = 0; i < files.length; i++) {
          if (state.operationCancelled) break;
          const file = files[i];
          const lowerName = (file.name || '').toLowerCase();
          const ext = lowerName.includes('.') ? lowerName.split('.').pop() : '';
          const mime = (file.type || '').toLowerCase();

          try {
            const isImageExt = ['jpg', 'jpeg', 'jfif', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif', 'avif', 'tif', 'tiff'].includes(ext);
            let isPdf = lowerName.endsWith('.pdf') || mime.includes('pdf');
            let isMagicImage = false;

            if (!isPdf && !mime.startsWith('image/') && !isImageExt && ext !== 'docx' && ext !== 'txt') {
              try {
                // Only inspect the first 1KB header so large PDFs do not double-buffer into RAM
                const headBuf = await readFileSliceArrayBuffer(file, 1024);
                if (hasPdfMagicBytes(headBuf)) isPdf = true;
                else if (hasImageMagicBytes(headBuf)) isMagicImage = true;
              } catch (_) {}
            }

            if (isPdf) {
              const pdfPages = await importPdfFile(file, targetList);
              addedCount += pdfPages;
              if (files.length === 1 && pdfPages > 0) {
                singlePdfSummary = `Imported ${pdfPages} page${pdfPages > 1 ? 's' : ''} from ${file.name}`;
              }
            } else if (mime.startsWith('image/') || isImageExt || isMagicImage || (fromGallery && ext !== 'docx' && ext !== 'txt')) {
              const label = file.name || `Gallery_Photo_${i + 1}.jpg`;
              updateProgressOverlay({
                title: fromGallery ? 'Importing Gallery Photos...' : 'Importing Images...',
                subtitle: `${label} (${i + 1} / ${files.length})`,
                current: i + 1,
                total: files.length
              });
              const dataUrl = await importImageFileToDataUrl(file);
              if (state.operationCancelled) break;
              const thumbSrc = await generateThumbnail(dataUrl);
              if (state.operationCancelled) break;
              targetList.push({
                id: 'pg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
                title: label,
                type: 'image',
                baseSrc: dataUrl,
                thumbSrc,
                adjustments: createDefaultAdjustments()
              });
              addedCount++;
              await yieldToMain();
            } else if (ext === 'docx') {
              updateProgressOverlay({ title: 'Converting Word File...', subtitle: file.name, current: i + 1, total: files.length });
              addedCount += await importDocxFile(file, targetList);
            } else if (ext === 'txt') {
              updateProgressOverlay({ title: 'Paginating Text File...', subtitle: file.name, current: i + 1, total: files.length });
              const text = await file.text();
              addedCount += await paginateTextToPages(text, file.name, 'word', targetList);
            } else {
              showToast(`Unsupported file: ${file.name}`);
            }
          } catch (err) {
            console.error('Import error:', err);
            if (err && err.name === 'PasswordException') {
              showToast(`"${file.name}" is password-protected.`);
            } else if (err && (err.name === 'InvalidPDFException' || err.name === 'FormatError')) {
              showToast(`"${file.name}" is corrupted or not a valid PDF.`);
            } else {
              showToast(`Failed to import ${file.name || 'image'}`);
            }
          }
        }
      } finally {
        closeProgressOverlay();
      }

      let activeSlot = state.activePageIndex;
      if (action === 'replace' && targetList.length && targetIndex >= 0 && targetIndex < state.pages.length) {
        const replacedPage = state.pages[targetIndex];
        const wasReplacedSelected = Boolean(replacedPage && state.selectedPageIds.has(replacedPage.id));
        state.pages.splice(targetIndex, 1, ...targetList);
        if (state.autoSelectNewPages || wasReplacedSelected) {
          targetList.forEach(p => state.selectedPageIds.add(p.id));
        }
        activeSlot = targetIndex;
      } else if (action === 'insertAfter' && targetList.length) {
        const insertPos = Math.max(0, Math.min(state.pages.length, targetIndex + 1));
        state.pages.splice(insertPos, 0, ...targetList);
        if (state.autoSelectNewPages) {
          targetList.forEach(p => state.selectedPageIds.add(p.id));
        }
        activeSlot = insertPos;
      } else if (action === 'append' && existingPageIds && state.autoSelectNewPages) {
        state.pages.forEach(p => {
          if (!existingPageIds.has(p.id)) state.selectedPageIds.add(p.id);
        });
      }

      await syncExistingTemplatePagesSize();
      updateWorkspaceUI();

      const viewerEl = document.getElementById('viewerView');
      if (targetList.length && action !== 'append' && viewerEl && !viewerEl.classList.contains('hidden')) {
        state.activePageIndex = Math.max(0, Math.min(state.pages.length - 1, activeSlot));
        activeViewerImgCache = { src: null, img: null };
        renderActiveViewerPage(true);
      }

      if (state.operationCancelled) {
        showToast(`Import cancelled (${addedCount} page${addedCount === 1 ? '' : 's'} kept)`);
      } else if (action === 'replace' && targetList.length) {
        showToast(`Replaced page ${targetIndex + 1} (${targetList.length} page${targetList.length > 1 ? 's' : ''})`);
      } else if (action === 'insertAfter' && targetList.length) {
        showToast(`Inserted ${targetList.length} page${targetList.length > 1 ? 's' : ''} at position ${Math.min(state.pages.length, targetIndex + 2)}`);
      } else if (singlePdfSummary) {
        showToast(singlePdfSummary);
      } else if (addedCount > 0) {
        showToast(
          fromGallery
            ? `Imported ${addedCount} photo${addedCount > 1 ? 's' : ''} from Gallery!`
            : `Imported ${addedCount} page${addedCount > 1 ? 's' : ''}!`
        );
      }
    }

    async function importPdfFile(file, targetList = state.pages) {
      const pdfjsLib = await ensurePdfJsLoaded();
      let blobUrl = null;
      let pdfDoc = null;

      try {
        // Stream heavy PDFs via object URL first to avoid duplicating multi-hundred-MB buffers in JS heap
        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          try {
            blobUrl = URL.createObjectURL(file);
            pdfDoc = await pdfjsLib.getDocument({
              url: blobUrl,
              isEvalSupported: false,
              useSystemFonts: true,
              rangeChunkSize: 65536
            }).promise;
          } catch (streamErr) {
            if (streamErr && streamErr.name === 'PasswordException') throw streamErr;
            pdfDoc = null;
          }
        }

        if (!pdfDoc) {
          const arrayBuffer = await readFileAsArrayBuffer(file);
          try {
            pdfDoc = await pdfjsLib.getDocument({
              data: new Uint8Array(arrayBuffer),
              isEvalSupported: false,
              useSystemFonts: true
            }).promise;
          } catch (firstErr) {
            if (firstErr && firstErr.name === 'PasswordException') throw firstErr;
            pdfDoc = await pdfjsLib.getDocument({
              data: new Uint8Array(arrayBuffer),
              disableWorker: true,
              isEvalSupported: false
            }).promise;
          }
        }

        const totalPages = pdfDoc.numPages;
        // Adaptive render dimensions & quality so heavy multi-page PDFs (50-300+ pages) import cleanly without OOM
        const targetMaxSide = totalPages > 120 ? 1100 : totalPages > 40 ? 1350 : 1650;
        const pageJpegQuality = totalPages > 120 ? 0.78 : totalPages > 40 ? 0.84 : 0.90;
        const thumbMaxW = totalPages > 40 ? 220 : 340;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          freeCanvas(canvas);
          throw new Error('Unable to allocate PDF render canvas.');
        }

        let imported = 0;
        try {
          for (let p = 1; p <= totalPages; p++) {
            if (state.operationCancelled) break;
            updateProgressOverlay({
              title: totalPages > 40 ? 'Importing Heavy PDF...' : 'Importing PDF...',
              subtitle: `Importing PDF: Page ${p} of ${totalPages}...`,
              current: p,
              total: totalPages
            });

            let pdfPage = null;
            try {
              pdfPage = await pdfDoc.getPage(p);
              const baseVp = pdfPage.getViewport({ scale: 1 });
              const maxSide = Math.max(baseVp.width || 1, baseVp.height || 1, 1);
              const safeScale = Math.min(1.75, targetMaxSide / maxSide);
              const vp = pdfPage.getViewport({ scale: safeScale });

              canvas.width = Math.max(1, Math.round(vp.width));
              canvas.height = Math.max(1, Math.round(vp.height));
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);

              await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;
              const dataUrl = canvas.toDataURL('image/jpeg', pageJpegQuality);
              const thumbSrc = await generateThumbnail(dataUrl, thumbMaxW);

              targetList.push({
                id: 'pg_' + Date.now() + '_' + p + '_' + Math.random().toString(36).slice(2, 6),
                title: totalPages > 1 ? `${file.name} (p.${p})` : file.name,
                type: 'pdf',
                baseSrc: dataUrl,
                thumbSrc,
                adjustments: createDefaultAdjustments()
              });
              imported++;
            } catch (pageErr) {
              console.warn(`PDF page ${p} render warning:`, pageErr);
            } finally {
              if (pdfPage && typeof pdfPage.cleanup === 'function') {
                try { pdfPage.cleanup(); } catch (_) {}
              }
            }

            if (totalPages > 15 || p % 2 === 0) await yieldToMain();
          }
        } finally {
          freeCanvas(canvas);
        }
        return imported;
      } finally {
        if (pdfDoc && typeof pdfDoc.destroy === 'function') {
          try { await pdfDoc.destroy(); } catch (_) {}
        }
        if (blobUrl) {
          try { URL.revokeObjectURL(blobUrl); } catch (_) {}
        }
      }
    }

    async function importDocxFile(file, targetList = state.pages) {
      const arrayBuffer = await readFileAsArrayBuffer(file);
      let text = '';
      if (window.mammoth) {
        const result = await window.mammoth.extractRawText({ arrayBuffer });
        text = (result.value || '').trim();
      } else if (window.JSZip) {
        const zip = await window.JSZip.loadAsync(arrayBuffer);
        const docXml = zip.file('word/document.xml');
        if (docXml) {
          const xmlStr = await docXml.async('string');
          const parser = new DOMParser();
          const xmlDoc = parser.parseFromString(xmlStr, 'application/xml');
          const paragraphs = Array.from(xmlDoc.getElementsByTagName('w:p'));
          text = paragraphs.map(p =>
            Array.from(p.getElementsByTagName('w:t')).map(t => t.textContent).join('')
          ).join('\n').trim();
        }
      }
      return paginateTextToPages(text || '(Empty Word Document)', file.name, 'word', targetList);
    }

    async function paginateTextToPages(rawText, fileName, type, targetList = state.pages) {
      const pageW = 1240, pageH = 1754;
      const marginX = 95, marginTop = 105, marginBottom = 105;
      const maxWidth = pageW - marginX * 2;
      const fontSize = 26, lineHeight = 40;

      const c = document.createElement('canvas');
      c.width = pageW;
      c.height = pageH;
      const ctx = c.getContext('2d');
      if (!ctx) {
        freeCanvas(c);
        return 0;
      }
      try {
        ctx.font = `${fontSize}px Inter, sans-serif`;

        const wrappedLines = [];
        const paragraphs = rawText.replace(/\r\n/g, '\n').split('\n');
        for (const para of paragraphs) {
          if (para.trim() === '') { wrappedLines.push(''); continue; }
          const words = para.split(/\s+/);
          let line = '';
          for (const word of words) {
            const test = line ? `${line} ${word}` : word;
            if (ctx.measureText(test).width > maxWidth && line) {
              wrappedLines.push(line);
              line = word;
            } else {
              line = test;
            }
          }
          if (line) wrappedLines.push(line);
        }

        const linesPerPage = Math.max(1, Math.floor((pageH - marginTop - marginBottom) / lineHeight));
        const totalPages = Math.max(1, Math.ceil(wrappedLines.length / linesPerPage));
        let created = 0;

        for (let p = 0; p < totalPages; p++) {
          if (state.operationCancelled) break;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, pageW, pageH);
          ctx.fillStyle = '#0f172a';
          ctx.font = `${fontSize}px Inter, sans-serif`;
          ctx.textBaseline = 'top';

          const slice = wrappedLines.slice(p * linesPerPage, (p + 1) * linesPerPage);
          slice.forEach((ln, idx) => ctx.fillText(ln, marginX, marginTop + idx * lineHeight));

          const dataUrl = c.toDataURL('image/jpeg', 0.9);
          const thumbSrc = await generateThumbnail(dataUrl);
          targetList.push({
            id: 'pg_' + Date.now() + '_' + p + '_' + Math.random().toString(36).slice(2, 6),
            title: totalPages > 1 ? `${fileName} (p.${p + 1})` : fileName,
            type,
            baseSrc: dataUrl,
            thumbSrc,
            adjustments: createDefaultAdjustments()
          });
          created++;
          if (p % 3 === 0) await yieldToMain();
        }
        return created;
      } finally {
        freeCanvas(c);
      }
    }

    // =========================================================================
    // 7. WORKSPACE RENDERING (SINGLE GRID / LIST TOGGLE) & DRAG-AND-DROP
    // =========================================================================
    function toggleLayoutMode() {
      const next = state.layoutMode === 'grid' ? 'list' : 'grid';
      setLayoutMode(next);
    }

    function setLayoutMode(mode) {
      state.layoutMode = mode === 'list' ? 'list' : 'grid';
      const isGrid = state.layoutMode === 'grid';

      const gridIcon = document.getElementById('layoutIconGrid');
      const listIcon = document.getElementById('layoutIconList');
      const labelEl = document.getElementById('layoutToggleLabel');
      const toggleBtn = document.getElementById('layoutToggleBtn');

      if (gridIcon) gridIcon.classList.toggle('hidden', !isGrid);
      if (listIcon) listIcon.classList.toggle('hidden', isGrid);
      if (labelEl) labelEl.textContent = isGrid ? 'Grid' : 'List';
      if (toggleBtn) toggleBtn.title = isGrid ? 'Switch to List View' : 'Switch to Grid View';

      updateWorkspaceUI();
    }

    function pruneSelectedPageIds() {
      const validIds = new Set(state.pages.map(p => p.id));
      for (const id of Array.from(state.selectedPageIds)) {
        if (!validIds.has(id)) state.selectedPageIds.delete(id);
      }
    }

    function syncSelectionControlsUI() {
      pruneSelectedPageIds();
      const total = state.pages.length;
      if (total === 0) {
        state.autoSelectNewPages = true;
      }
      const selCount = state.selectedPageIds.size;
      const allChk = document.getElementById('selectAllPagesCheckbox');
      if (allChk) {
        allChk.checked = total > 0 ? selCount === total : state.autoSelectNewPages;
        allChk.indeterminate = selCount > 0 && selCount < total;
      }

      const delBtn = document.getElementById('deleteSelectedBtn');
      const delCountEl = document.getElementById('deleteSelectedCount');
      if (delBtn) {
        delBtn.disabled = selCount === 0;
        delBtn.className = selCount > 0
          ? 'px-2.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-xs font-semibold flex items-center gap-1 text-rose-400 transition'
          : 'px-2.5 py-2 rounded-xl t-elevated border text-xs font-semibold flex items-center gap-1 text-rose-400 disabled:opacity-40 disabled:cursor-not-allowed transition';
      }
      if (delCountEl) {
        delCountEl.textContent = String(selCount);
        delCountEl.classList.toggle('hidden', selCount === 0);
      }

      const saveBtn = document.getElementById('workspaceSaveBtn');
      if (saveBtn) {
        saveBtn.disabled = selCount === 0;
        saveBtn.title = selCount > 0
          ? `Save ${selCount} selected page${selCount === 1 ? '' : 's'} as PDF`
          : 'Select at least one page to Save PDF';
      }
    }

    function syncPageCardSelectionVisual(pageId) {
      const card = document.querySelector(`#pagesContainer [data-page-id="${pageId}"]`);
      if (!card) return;
      const selected = state.selectedPageIds.has(pageId);
      const chk = card.querySelector('.page-select-chk');
      if (chk) chk.checked = selected;
      card.classList.toggle('border-indigo-500', selected);
      card.classList.toggle('ring-2', selected);
      card.classList.toggle('ring-indigo-500/30', selected);
    }

    function togglePageSelection(pageId, checked) {
      if (checked) state.selectedPageIds.add(pageId);
      else state.selectedPageIds.delete(pageId);
      if (state.pages.length > 0 && state.selectedPageIds.size === state.pages.length) {
        state.autoSelectNewPages = true;
      }
      syncPageCardSelectionVisual(pageId);
      syncSelectionControlsUI();
    }

    function toggleSelectAllPages(checked) {
      state.autoSelectNewPages = Boolean(checked);
      if (checked) {
        state.pages.forEach(p => state.selectedPageIds.add(p.id));
      } else {
        state.selectedPageIds.clear();
      }
      state.pages.forEach(p => syncPageCardSelectionVisual(p.id));
      syncSelectionControlsUI();
    }

    function deleteSelectedPages() {
      pruneSelectedPageIds();
      const countToDelete = state.selectedPageIds.size;
      if (!countToDelete) {
        showToast('Select pages to delete');
        return;
      }
      state.pages = state.pages.filter(p => !state.selectedPageIds.has(p.id));
      state.selectedPageIds.clear();
      state.activePageIndex = Math.max(0, Math.min(state.activePageIndex, state.pages.length - 1));
      activeViewerImgCache = { src: null, img: null };
      updateWorkspaceUI();
      showToast(`Deleted ${countToDelete} page${countToDelete === 1 ? '' : 's'}`);
    }

    function syncWorkspaceHeaderOffset() {
      const header = document.getElementById('workspaceHeader');
      const spacer = document.getElementById('workspaceHeaderSpacer');
      if (!header || !spacer) return;
      const h = header.getBoundingClientRect().height;
      if (h > 0) spacer.style.height = `${Math.ceil(h)}px`;
    }

    function updateWorkspaceUI() {
      const count = state.pages.length;
      document.getElementById('workspacePageCount').textContent = `${count} ${count === 1 ? 'page' : 'pages'}`;
      document.getElementById('workspacePdfName').textContent = state.pdfName;
      document.getElementById('viewerPdfName').textContent = state.pdfName;

      const emptyEl = document.getElementById('emptyState');
      const container = document.getElementById('pagesContainer');
      const docTools = document.getElementById('workspaceDocTools');

      if (docTools) {
        docTools.classList.toggle('hidden', !count);
        docTools.classList.toggle('flex', Boolean(count));
      }

      syncSelectionControlsUI();
      syncWorkspaceHeaderOffset();

      if (!count) {
        emptyEl.classList.remove('hidden');
        container.classList.add('hidden');
        container.innerHTML = '';
        return;
      }

      emptyEl.classList.add('hidden');
      container.classList.remove('hidden');
      container.className = state.layoutMode === 'grid'
        ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4'
        : 'flex flex-col gap-2.5 max-w-4xl mx-auto';
      container.innerHTML = '';

      state.pages.forEach((page, idx) => {
        const card = document.createElement('div');
        card.draggable = true;
        card.dataset.pageId = page.id;

        card.addEventListener('dragstart', e => {
          isDraggingCard = true;
          draggedPageId = page.id;
          card.classList.add('dragging-card');
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', page.id);
        });
        card.addEventListener('dragend', () => {
          card.classList.remove('dragging-card');
          document.querySelectorAll('.drag-over-card').forEach(el => el.classList.remove('drag-over-card'));
          setTimeout(() => { isDraggingCard = false; draggedPageId = null; }, 80);
        });
        card.addEventListener('dragover', e => {
          e.preventDefault();
          if (draggedPageId && draggedPageId !== page.id) card.classList.add('drag-over-card');
        });
        card.addEventListener('dragleave', () => card.classList.remove('drag-over-card'));
        card.addEventListener('drop', e => {
          e.preventDefault();
          card.classList.remove('drag-over-card');
          const fromId = draggedPageId || e.dataTransfer.getData('text/plain');
          if (!fromId || fromId === page.id) return;
          const fromIdx = state.pages.findIndex(p => p.id === fromId);
          const toIdx = state.pages.findIndex(p => p.id === page.id);
          if (fromIdx === -1 || toIdx === -1) return;
          const [moved] = state.pages.splice(fromIdx, 1);
          state.pages.splice(toIdx, 0, moved);
          updateWorkspaceUI();
          showToast(`Moved page to position ${toIdx + 1}`);
        });

        const filterCss = getCssFilterString(page.adjustments);
        const darkOpacity = page.adjustments.darkness / 100;
        const previewSrc = page.thumbSrc || page.baseSrc;
        const isSelected = state.selectedPageIds.has(page.id);
        const selectedRingCls = isSelected ? 'border-indigo-500 ring-2 ring-indigo-500/30' : '';

        if (state.layoutMode === 'grid') {
          card.className = `group relative t-surface border hover:border-indigo-500/70 rounded-2xl overflow-hidden shadow-md cursor-pointer transition-all ${selectedRingCls}`;
          card.innerHTML = `
            <div onclick="if(!isDraggingCard) openViewerById('${page.id}')" class="relative aspect-[1/1.414] bg-slate-900/10 overflow-hidden flex items-center justify-center p-2">
              <img src="${previewSrc}" loading="lazy" decoding="async" class="max-w-full max-h-full object-contain rounded shadow pointer-events-none" style="filter:${filterCss}" />
              <div class="absolute inset-0 bg-black pointer-events-none" style="opacity:${darkOpacity}"></div>
              <span class="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-slate-900/85 text-white text-[11px] font-bold">${idx + 1}</span>
              <label onclick="event.stopPropagation()" class="absolute top-1.5 right-1.5 p-1 rounded-lg bg-slate-900/65 hover:bg-slate-900/85 flex items-center justify-center cursor-pointer transition" title="Select page ${idx + 1}">
                <input type="checkbox" class="page-select-chk w-4 h-4 accent-indigo-600 rounded cursor-pointer" ${isSelected ? 'checked' : ''} onchange="togglePageSelection('${page.id}', this.checked)" />
              </label>
            </div>
            <div class="px-2.5 py-2 flex items-center justify-between gap-1 t-surface border-t">
              <span class="text-xs t-text-sec truncate font-medium">${escapeHtml(page.title)}</span>
              <div class="flex items-center gap-0.5 shrink-0">
                <button onclick="event.stopPropagation(); movePage(${idx}, -1)" class="p-1 rounded-lg t-text-muted hover:text-indigo-400 transition" title="Move Back">◀</button>
                <button onclick="event.stopPropagation(); movePage(${idx}, 1)" class="p-1 rounded-lg t-text-muted hover:text-indigo-400 transition" title="Move Forward">▶</button>
                <button onclick="event.stopPropagation(); triggerPageAddAfter(${idx})" class="p-1 rounded-lg t-text-muted hover:text-emerald-400 font-bold transition" title="Add PDF or Image Page After">+</button>
                <button onclick="event.stopPropagation(); triggerPageReplace(${idx})" class="p-1 rounded-lg t-text-muted hover:text-sky-400 transition" title="Replace Page (PDF or Image)">⇄</button>
                <button onclick="event.stopPropagation(); deletePageById('${page.id}')" class="p-1 rounded-lg t-text-muted hover:text-rose-400 transition" title="Remove Page">✕</button>
              </div>
            </div>
          `;
        } else {
          card.className = `group t-surface border hover:border-indigo-500/70 rounded-2xl p-2.5 flex items-center justify-between gap-3 shadow-sm cursor-pointer transition-all ${selectedRingCls}`;
          card.innerHTML = `
            <div onclick="if(!isDraggingCard) openViewerById('${page.id}')" class="flex items-center gap-3 min-w-0 flex-1">
              <label onclick="event.stopPropagation()" class="p-1 rounded-lg flex items-center justify-center cursor-pointer shrink-0" title="Select page ${idx + 1}">
                <input type="checkbox" class="page-select-chk w-4 h-4 accent-indigo-600 rounded cursor-pointer" ${isSelected ? 'checked' : ''} onchange="togglePageSelection('${page.id}', this.checked)" />
              </label>
              <div class="t-text-muted cursor-grab text-sm font-bold px-1">⋮⋮</div>
              <div class="relative w-12 h-16 bg-slate-900/10 rounded-lg overflow-hidden shrink-0 flex items-center justify-center border t-border">
                <img src="${previewSrc}" loading="lazy" decoding="async" class="max-w-full max-h-full object-contain pointer-events-none" style="filter:${filterCss}" />
                <div class="absolute inset-0 bg-black pointer-events-none" style="opacity:${darkOpacity}"></div>
              </div>
              <div class="min-w-0">
                <div class="text-sm font-bold t-text truncate">Page ${idx + 1} — ${escapeHtml(page.title)}</div>
                <div class="text-xs t-text-muted capitalize">${page.type} page</div>
              </div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button onclick="event.stopPropagation(); movePage(${idx}, -1)" class="px-2 py-1.5 rounded-lg t-elevated border text-xs" title="Move Up">▲</button>
              <button onclick="event.stopPropagation(); movePage(${idx}, 1)" class="px-2 py-1.5 rounded-lg t-elevated border text-xs" title="Move Down">▼</button>
              <button onclick="event.stopPropagation(); triggerPageAddAfter(${idx})" class="px-2 py-1.5 rounded-lg t-elevated border hover:text-emerald-400 text-xs font-bold" title="Add PDF or Image Page After">+</button>
              <button onclick="event.stopPropagation(); triggerPageReplace(${idx})" class="px-2 py-1.5 rounded-lg t-elevated border hover:text-sky-400 text-xs" title="Replace Page (PDF or Image)">⇄</button>
              <button onclick="event.stopPropagation(); deletePageById('${page.id}')" class="px-2 py-1.5 rounded-lg t-elevated border hover:text-rose-400 text-xs" title="Remove Page">✕</button>
            </div>
          `;
        }
        container.appendChild(card);
      });
    }

    function movePage(idx, delta) {
      const target = idx + delta;
      if (target < 0 || target >= state.pages.length) return;
      const [item] = state.pages.splice(idx, 1);
      state.pages.splice(target, 0, item);
      updateWorkspaceUI();
    }

    function deletePageById(id) {
      const idx = state.pages.findIndex(p => p.id === id);
      if (idx === -1) return;
      state.pages.splice(idx, 1);
      state.selectedPageIds.delete(id);
      updateWorkspaceUI();
      showToast('Page deleted');
    }

    // =========================================================================
    // 8. FULL-SCREEN PAGE VIEWER, ZOOM ENGINE, FILTER TEMPLATES & BRIGHTNESS
    // =========================================================================
    function clampViewerPan() {
      const canvas = document.getElementById('viewerCanvas');
      const stage = document.getElementById('viewerStage');
      if (!canvas || !stage) return;
      const baseW = parseFloat(canvas.style.width) || canvas.clientWidth || 0;
      const baseH = parseFloat(canvas.style.height) || canvas.clientHeight || 0;
      const s = viewerZoomState.scale;
      if (s <= 1.001) {
        viewerZoomState.panX = 0;
        viewerZoomState.panY = 0;
        return;
      }
      const maxX = Math.max(0, (baseW * s - stage.clientWidth) / 2 + 40);
      const maxY = Math.max(0, (baseH * s - stage.clientHeight) / 2 + 40);
      viewerZoomState.panX = Math.max(-maxX, Math.min(maxX, viewerZoomState.panX));
      viewerZoomState.panY = Math.max(-maxY, Math.min(maxY, viewerZoomState.panY));
    }

    function applyViewerZoomTransform(animate = false) {
      const pageCard = document.getElementById('viewerPageCard');
      const hud = document.getElementById('viewerZoomHud');
      const pctEl = document.getElementById('viewerZoomPercent');
      if (!pageCard) return;

      clampViewerPan();
      const s = viewerZoomState.scale;
      const px = viewerZoomState.panX;
      const py = viewerZoomState.panY;

      pageCard.style.transition = animate ? 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
      pageCard.style.transform = `translate3d(${px}px, ${py}px, 0) scale(${s})`;
      pageCard.style.opacity = '1';

      if (animate) {
        setTimeout(() => { pageCard.style.transition = ''; }, 190);
      }

      const pct = Math.round(s * 100);
      if (pctEl) pctEl.textContent = `${pct}%`;
      if (hud) {
        const isZoomed = s > 1.01;
        hud.classList.toggle('hidden', !isZoomed);
        hud.classList.toggle('flex', isZoomed);
      }
    }

    function setViewerZoom(newScale, animate = false) {
      const clamped = Math.max(viewerZoomState.minScale, Math.min(viewerZoomState.maxScale, newScale));
      viewerZoomState.scale = Math.round(clamped * 100) / 100;
      if (viewerZoomState.scale <= 1.01) {
        viewerZoomState.scale = 1;
        viewerZoomState.panX = 0;
        viewerZoomState.panY = 0;
      }
      applyViewerZoomTransform(animate);
    }

    function resetViewerZoom(animate = true) {
      viewerZoomState.scale = 1;
      viewerZoomState.panX = 0;
      viewerZoomState.panY = 0;
      applyViewerZoomTransform(animate);
    }

    function syncViewerFilterTemplatesVisibility() {
      const bar = document.getElementById('viewerFilterTemplatesBar');
      if (!bar) return;
      const viewerOpen = !document.getElementById('viewerView').classList.contains('hidden');
      const brightnessOpen = !document.getElementById('brightnessPanel').classList.contains('hidden');
      const eraserOpen = eraserState.active || !document.getElementById('eraserPanel').classList.contains('hidden');
      const cropOpen = cropState.active || !document.getElementById('cropPanel').classList.contains('hidden');

      const shouldShow = viewerOpen && state.pages.length > 0 && !brightnessOpen && !eraserOpen && !cropOpen;
      bar.classList.toggle('hidden', !shouldShow);
      const bottomHud = document.getElementById('viewerBottomHud');
      if (bottomHud) bottomHud.classList.toggle('hidden', cropOpen || eraserOpen);
      const cropBtn = document.getElementById('viewerCropBtn');
      if (cropBtn) {
        cropBtn.className = cropOpen
          ? 'px-2 sm:px-2.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400 text-amber-400 text-[11px] sm:text-xs font-semibold flex items-center gap-1 sm:gap-1.5 transition'
          : 'px-2 sm:px-2.5 py-2 rounded-xl t-elevated border text-[11px] sm:text-xs font-semibold flex items-center gap-1 sm:gap-1.5 transition';
      }
      const brightBtn = document.getElementById('viewerBrightnessBtn');
      if (brightBtn) {
        brightBtn.className = brightnessOpen
          ? 'px-2 sm:px-2.5 py-2 rounded-xl bg-sky-500/20 border border-sky-400 text-sky-400 text-[11px] sm:text-xs font-semibold flex items-center gap-1 sm:gap-1.5 transition'
          : 'px-2 sm:px-2.5 py-2 rounded-xl t-elevated border text-[11px] sm:text-xs font-semibold flex items-center gap-1 sm:gap-1.5 transition';
      }
      const eraserBtn = document.getElementById('viewerEraserBtn');
      if (eraserBtn) {
        eraserBtn.className = eraserOpen
          ? 'px-2 sm:px-2.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400 text-rose-400 text-[11px] sm:text-xs font-semibold flex items-center gap-1 sm:gap-1.5 transition'
          : 'px-2 sm:px-2.5 py-2 rounded-xl t-elevated border text-[11px] sm:text-xs font-semibold flex items-center gap-1 sm:gap-1.5 transition';
      }
      if (shouldShow) {
        renderFilterTemplatesBar();
      }
      requestAnimationFrame(fitViewerCanvasToStage);
    }

    function renderFilterTemplatesBar() {
      const bar = document.getElementById('viewerFilterTemplatesBar');
      const strip = document.getElementById('filterTemplatesStrip');
      const page = state.pages[state.activePageIndex];
      if (!bar || bar.classList.contains('hidden') || !strip || !page) return;

      const previewSrc = page.thumbSrc || page.baseSrc;
      strip.innerHTML = '';

      PDF_FILTER_TEMPLATES.forEach(tpl => {
        const isActive = adjustmentsMatch(page.adjustments, tpl.adj);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.onclick = () => applyFilterTemplate(tpl.id);
        btn.className = isActive
          ? 'shrink-0 flex flex-col items-center gap-1 p-1 rounded-xl border-2 border-indigo-500 bg-indigo-500/15 transition'
          : 'shrink-0 flex flex-col items-center gap-1 p-1 rounded-xl border t-border-strong t-elevated hover:border-indigo-400 transition';

        const filterCss = getCssFilterString(tpl.adj);
        const darkOpacity = tpl.adj.darkness / 100;

        btn.innerHTML = `
          <div class="relative w-10 h-12 rounded-lg overflow-hidden bg-white border border-slate-500/30 flex items-center justify-center">
            <img src="${previewSrc}" class="w-full h-full object-cover pointer-events-none" style="filter:${filterCss}" />
            <div class="absolute inset-0 bg-black pointer-events-none" style="opacity:${darkOpacity}"></div>
          </div>
          <span class="text-[10px] font-semibold leading-none whitespace-nowrap px-0.5 ${isActive ? 'text-indigo-400' : 't-text-sec'}">${tpl.name}</span>
        `;
        strip.appendChild(btn);
      });
    }

    function applyFilterTemplate(templateId) {
      const page = state.pages[state.activePageIndex];
      const tpl = PDF_FILTER_TEMPLATES.find(t => t.id === templateId);
      if (!page || !tpl) return;

      page.adjustments = { ...tpl.adj };
      renderActiveViewerPage(true);
      syncFilterUI();
      renderFilterTemplatesBar();
      showToast(`Applied "${tpl.name}" filter`);
    }

    function openViewerById(id) {
      const idx = state.pages.findIndex(p => p.id === id);
      if (idx === -1) return;
      if (eraserState.active) exitEraserMode(false);
      if (cropState.active) exitCropMode(false);
      state.activePageIndex = idx;
      resetViewerZoom(false);
      resetAppViewportZoom();
      document.getElementById('viewerView').classList.remove('hidden');
      document.getElementById('brightnessPanel').classList.add('hidden');
      document.getElementById('viewerPdfName').textContent = state.pdfName;
      syncViewerFilterTemplatesVisibility();
      renderActiveViewerPage(true);
    }

    function closeViewer() {
      isPageTransitioning = false;
      if (eraserState.active) exitEraserMode(false);
      if (cropState.active) exitCropMode(false);
      resetViewerZoom(false);
      const card = document.getElementById('viewerPageCard');
      if (card) {
        card.style.transition = '';
        card.style.transform = '';
        card.style.opacity = '1';
      }
      document.getElementById('viewerView').classList.add('hidden');
      document.getElementById('brightnessPanel').classList.add('hidden');
      document.getElementById('viewerFilterTemplatesBar').classList.add('hidden');
      closeThreeDotsMenu();
      updateWorkspaceUI();
    }

    function navigatePage(delta) {
      if (eraserState.active || cropState.active) return;
      const next = state.activePageIndex + delta;
      if (next < 0 || next >= state.pages.length) return;
      resetViewerZoom(false);
      state.activePageIndex = next;
      renderActiveViewerPage(true);
    }

    async function renderActiveViewerPage(applySharpnessNow = true) {
      const page = state.pages[state.activePageIndex];
      if (!page) { closeViewer(); return; }

      document.getElementById('viewerPageIndicator').textContent = `Page ${state.activePageIndex + 1} of ${state.pages.length}`;
      document.getElementById('viewerPrevBtn').disabled = state.activePageIndex === 0;
      document.getElementById('viewerNextBtn').disabled = state.activePageIndex === state.pages.length - 1;

      let img;
      if (activeViewerImgCache.src === page.baseSrc && activeViewerImgCache.img) {
        img = activeViewerImgCache.img;
      } else {
        try {
          img = await loadImage(page.baseSrc);
          activeViewerImgCache = { src: page.baseSrc, img };
        } catch (err) {
          console.error('Failed to load page image:', err);
          return;
        }
      }

      const canvas = document.getElementById('viewerCanvas');
      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.width = w;
      canvas.height = h;

      const ctx = canvas.getContext('2d', { willReadFrequently: page.adjustments.sharpness > 0 });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.filter = getCssFilterString(page.adjustments);
      ctx.drawImage(img, 0, 0, w, h);
      ctx.filter = 'none';

      if (page.adjustments.darkness > 0) {
        ctx.fillStyle = `rgba(0, 0, 0, ${page.adjustments.darkness / 100})`;
        ctx.fillRect(0, 0, w, h);
      }
      if (applySharpnessNow && page.adjustments.sharpness > 0) {
        applySharpenConvolution(ctx, w, h, page.adjustments.sharpness);
      }

      // Replay active eraser strokes so they never disappear on redraw/resize/undo
      if (eraserState.active && eraserState.strokes.length) {
        drawEraserStrokesOnContext(ctx, w, h, eraserState.strokes);
      }

      renderFilterTemplatesBar();
      fitViewerCanvasToStage();
      renderViewerOverlays();
      syncFilterUI();
    }

    function fitViewerCanvasToStage() {
      const viewer = document.getElementById('viewerView');
      if (!viewer || viewer.classList.contains('hidden')) return;
      const stage = document.getElementById('viewerStage');
      const canvas = document.getElementById('viewerCanvas');
      if (!stage || !canvas || !canvas.width || !canvas.height) return;

      const styles = window.getComputedStyle(stage);
      const padX = (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0) + 18;
      const padY = (parseFloat(styles.paddingTop) || 0) + (parseFloat(styles.paddingBottom) || 0);
      const availW = Math.max(100, stage.clientWidth - padX);
      const availH = Math.max(100, stage.clientHeight - padY);

      const scale = Math.min(availW / canvas.width, availH / canvas.height);
      canvas.style.width = `${Math.floor(canvas.width * scale)}px`;
      canvas.style.height = `${Math.floor(canvas.height * scale)}px`;
      applyViewerZoomTransform(false);
      renderViewerOverlays();
      if (cropState.active) renderCropOverlay();
    }

    function initViewerStageObserver() {
      const stage = document.getElementById('viewerStage');
      if (stage && typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(() => fitViewerCanvasToStage());
        ro.observe(stage);
      }
      window.addEventListener('resize', fitViewerCanvasToStage);
    }

    function renderViewerOverlays() {
      const pnText = getFormattedPageNumber(state.activePageIndex);
      const headerEl = document.getElementById('viewerHeaderNum');
      const footerEl = document.getElementById('viewerFooterNum');
      const alignCls = state.pageNumbers.align === 'left' ? 'text-left' : state.pageNumbers.align === 'right' ? 'text-right' : 'text-center';
      const canvas = document.getElementById('viewerCanvas');
      const dispW = (canvas && (parseFloat(canvas.style.width) || canvas.clientWidth)) || 520;
      const pnFontSize = clampPageNumberFontSize(state.pageNumbers.fontSize);
      const overlayFs = Math.max(9, Math.round(dispW * (pnFontSize / 720)));
      const whiteShadowCss = state.pageNumbers.whiteShadow !== false
        ? '0 0 3px #ffffff, 0 0 6px #ffffff, 0 1px 2px rgba(255, 255, 255, 0.95)'
        : 'none';

      if (pnText && (state.pageNumbers.position === 'header' || state.pageNumbers.position === 'both')) {
        headerEl.textContent = pnText;
        headerEl.className = `absolute top-2 inset-x-4 font-semibold text-slate-800 pointer-events-none leading-tight ${alignCls}`;
        headerEl.style.fontSize = `${overlayFs}px`;
        headerEl.style.textShadow = whiteShadowCss;
      } else {
        headerEl.className = 'hidden';
        headerEl.style.textShadow = 'none';
      }

      if (pnText && (state.pageNumbers.position === 'footer' || state.pageNumbers.position === 'both')) {
        footerEl.textContent = pnText;
        footerEl.className = `absolute bottom-2 inset-x-4 font-semibold text-slate-800 pointer-events-none leading-tight ${alignCls}`;
        footerEl.style.fontSize = `${overlayFs}px`;
        footerEl.style.textShadow = whiteShadowCss;
      } else {
        footerEl.className = 'hidden';
        footerEl.style.textShadow = 'none';
      }
    }

    function applySharpenConvolution(ctx, w, h, amount) {
      const strength = (amount / 100) * 0.85;
      if (w < 3 || h < 3 || strength <= 0) return;
      const srcData = ctx.getImageData(0, 0, w, h);
      const src = srcData.data;
      const out = ctx.createImageData(w, h);
      const dst = out.data;
      // Preserve 1px outer borders so JPEG exports never develop black border artifacts
      dst.set(src);
      const center = 1 + 4 * strength;
      const side = -strength;

      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = (y * w + x) * 4;
          const up = ((y - 1) * w + x) * 4;
          const dn = ((y + 1) * w + x) * 4;
          const lt = (y * w + (x - 1)) * 4;
          const rt = (y * w + (x + 1)) * 4;
          for (let c = 0; c < 3; c++) {
            const val = src[i + c] * center + (src[up + c] + src[dn + c] + src[lt + c] + src[rt + c]) * side;
            dst[i + c] = val < 0 ? 0 : val > 255 ? 255 : val;
          }
          dst[i + 3] = src[i + 3];
        }
      }
      ctx.putImageData(out, 0, 0);
    }

    function toggleThreeDotsMenu(e) {
      if (e) e.stopPropagation();
      document.getElementById('threeDotsMenu').classList.toggle('hidden');
    }

    function closeThreeDotsMenu() {
      document.getElementById('threeDotsMenu').classList.add('hidden');
    }

    function toggleBrightnessPanel(forceOpen) {
      const panel = document.getElementById('brightnessPanel');
      const shouldOpen = forceOpen !== undefined ? forceOpen : panel.classList.contains('hidden');
      if (shouldOpen && eraserState.active) exitEraserMode(false);
      if (shouldOpen && cropState.active) exitCropMode(false);
      panel.classList.toggle('hidden', !shouldOpen);
      if (shouldOpen) syncFilterUI();
      syncViewerFilterTemplatesVisibility();
    }

    function selectFilterParam(key) {
      if (!FILTER_META[key]) return;
      state.activeFilterKey = key;
      document.querySelectorAll('.filter-sub-btn').forEach(btn => {
        const active = btn.dataset.filter === key;
        btn.className = active
          ? 'filter-sub-btn px-2 py-2 rounded-xl text-xs font-semibold flex flex-col items-center gap-1 bg-indigo-600 text-white transition'
          : 'filter-sub-btn px-2 py-2 rounded-xl text-xs font-semibold flex flex-col items-center gap-1 t-elevated border transition';
      });
      syncFilterUI();
    }

    function syncFilterUI() {
      const page = state.pages[state.activePageIndex];
      if (!page) return;
      const key = state.activeFilterKey;
      const meta = FILTER_META[key];
      const val = page.adjustments[key];
      const slider = document.getElementById('filterVolumeSlider');
      slider.min = meta.min;
      slider.max = meta.max;
      slider.value = val;
      document.getElementById('activeFilterLabel').textContent = meta.label;
      document.getElementById('activeFilterValue').textContent = `${val}${meta.unit}`;
    }

    function onFilterSliderInput(rawVal) {
      const page = state.pages[state.activePageIndex];
      if (!page) return;
      const key = state.activeFilterKey;
      const meta = FILTER_META[key];
      const val = Math.max(meta.min, Math.min(meta.max, parseInt(rawVal, 10) || meta.def));
      page.adjustments[key] = val;
      document.getElementById('activeFilterValue').textContent = `${val}${meta.unit}`;

      if (key === 'sharpness') {
        clearTimeout(sharpenDebounceTimer);
        sharpenDebounceTimer = setTimeout(() => renderActiveViewerPage(true), 70);
      } else {
        renderActiveViewerPage(false);
      }
    }

    function nudgeFilter(delta) {
      const page = state.pages[state.activePageIndex];
      if (!page) return;
      const key = state.activeFilterKey;
      const meta = FILTER_META[key];
      const next = Math.max(meta.min, Math.min(meta.max, page.adjustments[key] + delta));
      document.getElementById('filterVolumeSlider').value = next;
      onFilterSliderInput(next);
    }

    function resetActivePageFilters() {
      const page = state.pages[state.activePageIndex];
      if (!page) return;
      page.adjustments = createDefaultAdjustments();
      syncFilterUI();
      renderActiveViewerPage(true);
      showToast('Filters reset');
    }

    function applyFiltersToAllPages(returnHome = false) {
      const page = state.pages[state.activePageIndex];
      if (!page) return;
      const snapshot = { ...page.adjustments };
      state.pages.forEach(p => { p.adjustments = { ...snapshot }; });
      if (returnHome) {
        closeViewer();
      } else {
        updateWorkspaceUI();
      }
      showToast(`Applied filter to all ${state.pages.length} pages`);
    }

    // =========================================================================
    // 8B. BULLETPROOF INTERACTIVE ERASER ENGINE
    // =========================================================================
    function toggleEraserMode() {
      if (eraserState.active) exitEraserMode(true);
      else openEraserMode();
    }

    function openEraserMode() {
      const page = state.pages[state.activePageIndex];
      if (!page) return;

      if (cropState.active) exitCropMode(false);
      resetViewerZoom(false);
      document.getElementById('brightnessPanel').classList.add('hidden');
      eraserState.active = true;
      eraserState.strokes = [];
      eraserState.currentStroke = null;
      eraserState.isDrawing = false;

      const stage = document.getElementById('viewerStage');
      if (stage) stage.classList.remove('viewer-draggable', 'is-dragging');
      const hintEl = document.getElementById('viewerDragHint');
      if (hintEl) hintEl.classList.add('hidden');
      document.getElementById('zoomEdgeLeft').classList.add('hidden');
      document.getElementById('zoomEdgeRight').classList.add('hidden');

      const canvas = document.getElementById('viewerCanvas');
      canvas.style.touchAction = 'none';
      canvas.style.cursor = 'none';

      // Hide/disable nav arrows so user can erase all the way to left/right edges
      document.getElementById('viewerPrevBtn').classList.add('pointer-events-none', 'opacity-0');
      document.getElementById('viewerNextBtn').classList.add('pointer-events-none', 'opacity-0');

      document.getElementById('eraserPanel').classList.remove('hidden');
      syncEraserUI();
      syncViewerFilterTemplatesVisibility();
      showToast('Eraser active — drag on page to erase');
    }

    function exitEraserMode(shouldRerender = true) {
      eraserState.active = false;
      eraserState.strokes = [];
      eraserState.currentStroke = null;
      eraserState.isDrawing = false;

      const stage = document.getElementById('viewerStage');
      if (stage) stage.classList.add('viewer-draggable');

      document.getElementById('zoomEdgeLeft').classList.remove('hidden');
      document.getElementById('zoomEdgeRight').classList.remove('hidden');

      const canvas = document.getElementById('viewerCanvas');
      if (canvas) {
        canvas.style.touchAction = '';
        canvas.style.cursor = '';
      }

      document.getElementById('viewerPrevBtn').classList.remove('pointer-events-none', 'opacity-0');
      document.getElementById('viewerNextBtn').classList.remove('pointer-events-none', 'opacity-0');
      document.getElementById('eraserCursor').classList.add('hidden');
      document.getElementById('eraserPanel').classList.add('hidden');

      syncViewerFilterTemplatesVisibility();

      if (shouldRerender) {
        renderActiveViewerPage(true);
      } else {
        requestAnimationFrame(fitViewerCanvasToStage);
      }
    }

    function setEraserShape(shape) {
      eraserState.shape = shape === 'square' ? 'square' : 'round';
      syncEraserUI();
    }

    function onEraserSizeInput(rawVal) {
      eraserState.size = Math.max(4, Math.min(120, parseInt(rawVal, 10) || 28));
      syncEraserUI();
    }

    function nudgeEraserSize(delta) {
      const next = Math.max(4, Math.min(120, eraserState.size + delta));
      document.getElementById('eraserVolumeSlider').value = next;
      onEraserSizeInput(next);
    }

    function setEraserColor(hex) {
      eraserState.color = hex || '#ffffff';
      const picker = document.getElementById('eraserColorPicker');
      if (picker && /^#[0-9a-f]{6}$/i.test(eraserState.color)) picker.value = eraserState.color;
      syncEraserUI();
    }

    function syncEraserUI() {
      const isRound = eraserState.shape === 'round';
      document.getElementById('eraserShapeRoundBtn').className = isRound
        ? 'px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-indigo-600/20 transition'
        : 'px-3.5 py-2 rounded-xl t-elevated border text-xs font-bold flex items-center gap-2 transition';
      document.getElementById('eraserShapeSquareBtn').className = !isRound
        ? 'px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center gap-2 shadow-md shadow-indigo-600/20 transition'
        : 'px-3.5 py-2 rounded-xl t-elevated border text-xs font-bold flex items-center gap-2 transition';

      document.getElementById('eraserVolumeSlider').value = eraserState.size;
      document.getElementById('eraserSizeValue').textContent = `${eraserState.size} px`;

      const dot = document.getElementById('eraserSizePreviewDot');
      const dotPx = Math.max(6, Math.min(20, Math.round(eraserState.size / 5)));
      dot.style.width = `${dotPx}px`;
      dot.style.height = `${dotPx}px`;
      dot.classList.toggle('rounded-full', isRound);
      dot.classList.toggle('rounded-none', !isRound);

      document.querySelectorAll('.eraser-swatch').forEach(btn => {
        const active = btn.dataset.eraserColor.toLowerCase() === eraserState.color.toLowerCase();
        btn.classList.toggle('border-indigo-500', active);
        btn.classList.toggle('ring-2', active);
        btn.classList.toggle('ring-indigo-500/40', active);
        btn.classList.toggle('border-slate-400/60', !active);
      });

      const undoBtn = document.getElementById('eraserUndoBtn');
      const undoLabel = document.getElementById('eraserUndoLabel');
      const count = eraserState.strokes.length;
      if (undoBtn) undoBtn.disabled = count === 0;
      if (undoLabel) undoLabel.textContent = count > 0 ? `Undo (${count})` : 'Undo';
    }

    function drawEraserStamp(ctx, x, y, sizePx, shape, color) {
      ctx.fillStyle = color;
      if (shape === 'square') {
        const half = sizePx / 2;
        ctx.fillRect(x - half, y - half, sizePx, sizePx);
      } else {
        ctx.beginPath();
        ctx.arc(x, y, sizePx / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawEraserSegment(ctx, w, h, p0, p1, stroke) {
      const minDim = Math.min(w, h);
      const sizePx = Math.max(2, stroke.sizeRatio * minDim);
      const x0 = p0.x * w, y0 = p0.y * h;
      const x1 = p1.x * w, y1 = p1.y * h;

      if (stroke.shape === 'round') {
        ctx.strokeStyle = stroke.color;
        ctx.lineWidth = sizePx;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      } else {
        const dist = Math.hypot(x1 - x0, y1 - y0);
        const stepDist = Math.max(1, sizePx * 0.15);
        const steps = Math.max(1, Math.ceil(dist / stepDist));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          drawEraserStamp(ctx, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, sizePx, 'square', stroke.color);
        }
      }
    }

    function drawEraserStrokesOnContext(ctx, w, h, strokes) {
      const minDim = Math.min(w, h);
      ctx.save();
      for (const stroke of strokes) {
        if (!stroke || !stroke.points.length) continue;
        const sizePx = Math.max(2, stroke.sizeRatio * minDim);
        const pts = stroke.points;
        drawEraserStamp(ctx, pts[0].x * w, pts[0].y * h, sizePx, stroke.shape, stroke.color);
        for (let i = 1; i < pts.length; i++) {
          drawEraserSegment(ctx, w, h, pts[i - 1], pts[i], stroke);
        }
      }
      ctx.restore();
    }

    function undoEraserStroke() {
      if (!eraserState.strokes.length) return;
      eraserState.strokes.pop();
      syncEraserUI();
      renderActiveViewerPage(true);
    }

    async function applyEraserStrokes() {
      if (!eraserState.strokes.length) {
        exitEraserMode(true);
        return;
      }
      const page = state.pages[state.activePageIndex];
      if (!page) { exitEraserMode(false); return; }

      const img = await loadImage(page.baseSrc);
      const offscreen = document.createElement('canvas');
      try {
        offscreen.width = img.naturalWidth;
        offscreen.height = img.naturalHeight;
        const ctx = offscreen.getContext('2d');
        if (!ctx) throw new Error('Unable to allocate eraser buffer.');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, offscreen.width, offscreen.height);
        ctx.drawImage(img, 0, 0, offscreen.width, offscreen.height);
        drawEraserStrokesOnContext(ctx, offscreen.width, offscreen.height, eraserState.strokes);

        page.baseSrc = offscreen.toDataURL('image/jpeg', 0.94);
        page.thumbSrc = await generateThumbnail(page.baseSrc);
        activeViewerImgCache = { src: null, img: null };

        exitEraserMode(true);
        updateWorkspaceUI();
        showToast('Eraser changes saved to page!');
      } finally {
        freeCanvas(offscreen);
      }
    }

    function updateEraserCursor(e) {
      const cursorEl = document.getElementById('eraserCursor');
      const canvas = document.getElementById('viewerCanvas');
      if (!eraserState.active || !cursorEl || !canvas) return;

      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
      if (!inside && !eraserState.isDrawing) {
        cursorEl.classList.add('hidden');
        return;
      }

      const minDim = Math.min(rect.width, rect.height);
      const displaySize = Math.max(4, (eraserState.size / 1000) * minDim);
      cursorEl.style.left = `${e.clientX}px`;
      cursorEl.style.top = `${e.clientY}px`;
      cursorEl.style.width = `${displaySize}px`;
      cursorEl.style.height = `${displaySize}px`;
      cursorEl.classList.toggle('rounded-full', eraserState.shape === 'round');
      cursorEl.classList.toggle('rounded-none', eraserState.shape === 'square');
      cursorEl.classList.remove('hidden');
    }

    function initEraserPointerEvents() {
      const canvas = document.getElementById('viewerCanvas');
      const cursorEl = document.getElementById('eraserCursor');

      const getNormPoint = e => {
        const rect = canvas.getBoundingClientRect();
        return {
          x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
          y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
        };
      };

      canvas.addEventListener('pointerdown', e => {
        if (!eraserState.active) return;
        e.preventDefault();
        e.stopPropagation();
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
        updateEraserCursor(e);

        const pt = getNormPoint(e);
        const stroke = {
          shape: eraserState.shape,
          sizeRatio: eraserState.size / 1000,
          color: eraserState.color,
          points: [pt]
        };
        eraserState.isDrawing = true;
        eraserState.currentStroke = stroke;
        eraserState.strokes.push(stroke);
        syncEraserUI();

        const ctx = canvas.getContext('2d');
        const sizePx = Math.max(2, stroke.sizeRatio * Math.min(canvas.width, canvas.height));
        drawEraserStamp(ctx, pt.x * canvas.width, pt.y * canvas.height, sizePx, stroke.shape, stroke.color);
      });

      canvas.addEventListener('pointermove', e => {
        if (!eraserState.active) return;
        updateEraserCursor(e);
        if (!eraserState.isDrawing || !eraserState.currentStroke) return;
        e.preventDefault();
        e.stopPropagation();

        const pt = getNormPoint(e);
        const stroke = eraserState.currentStroke;
        const prev = stroke.points[stroke.points.length - 1];
        stroke.points.push(pt);

        const ctx = canvas.getContext('2d');
        drawEraserSegment(ctx, canvas.width, canvas.height, prev, pt, stroke);
      });

      const endStroke = e => {
        if (!eraserState.isDrawing) return;
        eraserState.isDrawing = false;
        eraserState.currentStroke = null;
        try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
      };

      canvas.addEventListener('pointerup', endStroke);
      canvas.addEventListener('pointercancel', endStroke);
      canvas.addEventListener('pointerleave', () => {
        if (!eraserState.isDrawing && cursorEl) cursorEl.classList.add('hidden');
      });
    }

    // =========================================================================
    // 8C. INTERACTIVE 8-POINT CROP ENGINE (4 CORNERS + 4 EDGE MIDDLE POINTS)
    // =========================================================================
    function toggleCropMode() {
      if (cropState.active) exitCropMode(true);
      else openCropMode();
    }

    function openCropMode() {
      const page = state.pages[state.activePageIndex];
      if (!page) return;

      if (eraserState.active) exitEraserMode(false);
      resetViewerZoom(false);
      document.getElementById('brightnessPanel').classList.add('hidden');

      cropState.active = true;
      cropState.rotationDeg = 0;
      cropState.rotating = false;
      cropState.applying = false;
      cropState.startBaseSrc = null;
      cropState.startThumbSrc = null;
      cropState.dragType = null;
      cropState.pointerId = null;
      cropState.corners = [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 }
      ];

      const stage = document.getElementById('viewerStage');
      if (stage) {
        stage.classList.remove('viewer-draggable', 'is-dragging');
        stage.classList.add('is-cropping');
      }
      const hintEl = document.getElementById('viewerDragHint');
      if (hintEl) hintEl.classList.add('hidden');
      document.getElementById('zoomEdgeLeft').classList.add('hidden');
      document.getElementById('zoomEdgeRight').classList.add('hidden');
      document.getElementById('viewerPrevBtn').classList.add('pointer-events-none', 'opacity-0');
      document.getElementById('viewerNextBtn').classList.add('pointer-events-none', 'opacity-0');

      document.getElementById('cropOverlay').classList.remove('hidden');
      document.getElementById('cropPanel').classList.remove('hidden');
      document.getElementById('cropMagnifier').classList.add('hidden');

      syncViewerFilterTemplatesVisibility();
      requestAnimationFrame(() => {
        fitViewerCanvasToStage();
        renderCropOverlay();
      });
      showToast('Drag any 4 corners or 4 middle points to crop');
    }

    function exitCropMode(shouldRerender = true) {
      const page = state.pages[state.activePageIndex];
      if (page && cropState.startBaseSrc) {
        page.baseSrc = cropState.startBaseSrc;
        page.thumbSrc = cropState.startThumbSrc;
        activeViewerImgCache = { src: null, img: null };
        updateWorkspaceUI();
      }

      cropState.active = false;
      cropState.rotationDeg = 0;
      cropState.rotating = false;
      cropState.applying = false;
      cropState.startBaseSrc = null;
      cropState.startThumbSrc = null;
      cropState.dragType = null;
      cropState.pointerId = null;
      if (cropState.dragHandleEl) {
        cropState.dragHandleEl.classList.remove('is-active');
        cropState.dragHandleEl = null;
      }

      const stage = document.getElementById('viewerStage');
      if (stage) {
        stage.classList.remove('is-cropping');
        stage.classList.add('viewer-draggable');
      }

      document.getElementById('zoomEdgeLeft').classList.remove('hidden');
      document.getElementById('zoomEdgeRight').classList.remove('hidden');
      document.getElementById('viewerPrevBtn').classList.remove('pointer-events-none', 'opacity-0');
      document.getElementById('viewerNextBtn').classList.remove('pointer-events-none', 'opacity-0');
      document.getElementById('cropOverlay').classList.add('hidden');
      document.getElementById('cropMagnifier').classList.add('hidden');
      document.getElementById('cropPanel').classList.add('hidden');

      syncViewerFilterTemplatesVisibility();
      if (shouldRerender) {
        renderActiveViewerPage(true);
      } else {
        requestAnimationFrame(fitViewerCanvasToStage);
      }
    }

    async function rotateCropPage(deg) {
      if (!cropState.active || cropState.rotating) return;
      const stepDeg = deg < 0 ? -90 : 90;
      const page = state.pages[state.activePageIndex];
      if (!page) return;

      cropState.rotating = true;
      try {
        if (!cropState.startBaseSrc) {
          cropState.startBaseSrc = page.baseSrc;
          cropState.startThumbSrc = page.thumbSrc;
        }

        const [tl, tr, br, bl] = cropState.corners;
        const nextCorners = stepDeg > 0
          ? [
              { x: 1 - bl.y, y: bl.x },
              { x: 1 - tl.y, y: tl.x },
              { x: 1 - tr.y, y: tr.x },
              { x: 1 - br.y, y: br.x }
            ]
          : [
              { x: tr.y, y: 1 - tr.x },
              { x: br.y, y: 1 - br.x },
              { x: bl.y, y: 1 - bl.x },
              { x: tl.y, y: 1 - tl.x }
            ];

        cropState.corners = isCropQuadValid(nextCorners)
          ? nextCorners
          : [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

        cropState.rotationDeg = (cropState.rotationDeg + stepDeg + 360) % 360;
        await quickRotateActivePage(stepDeg);
        renderCropOverlay();
      } finally {
        cropState.rotating = false;
      }
    }

    function cloneCropCorners(pts) {
      return pts.map(p => ({ x: p.x, y: p.y }));
    }

    function isCropQuadValid(pts) {
      if (!pts || pts.length !== 4) return false;
      for (const p of pts) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
        if (p.x < -1e-6 || p.x > 1 + 1e-6 || p.y < -1e-6 || p.y > 1 + 1e-6) return false;
      }
      // Strictly clockwise convex check + minimum edge length & area
      let area2 = 0;
      for (let i = 0; i < 4; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % 4];
        const c = pts[(i + 2) % 4];
        const edgeLen = Math.hypot(b.x - a.x, b.y - a.y);
        if (edgeLen < 0.05) return false;
        const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
        if (cross <= 0.002) return false;
        area2 += a.x * b.y - b.x * a.y;
      }
      return Math.abs(area2) * 0.5 >= 0.015;
    }

    function getCropMidpoint(a, b) {
      return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
    }

    function renderCropOverlay() {
      const overlay = document.getElementById('cropOverlay');
      if (!cropState.active || !overlay || overlay.classList.contains('hidden')) return;

      const pts = cropState.corners;
      const [tl, tr, br, bl] = pts;
      const toSvg = p => `${(p.x * 1000).toFixed(2)},${(p.y * 1000).toFixed(2)}`;

      const maskPath = document.getElementById('cropMaskPath');
      if (maskPath) {
        maskPath.setAttribute(
          'd',
          `M0,0 H1000 V1000 H0 Z M${toSvg(tl)} L${toSvg(tr)} L${toSvg(br)} L${toSvg(bl)} Z`
        );
      }

      const quadPoly = document.getElementById('cropQuadPoly');
      if (quadPoly) {
        quadPoly.setAttribute('points', `${toSvg(tl)} ${toSvg(tr)} ${toSvg(br)} ${toSvg(bl)}`);
      }

      const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      const setLine = (id, p1, p2) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.setAttribute('x1', (p1.x * 1000).toFixed(2));
        el.setAttribute('y1', (p1.y * 1000).toFixed(2));
        el.setAttribute('x2', (p2.x * 1000).toFixed(2));
        el.setAttribute('y2', (p2.y * 1000).toFixed(2));
      };
      setLine('cropGridH1', lerp(tl, bl, 1 / 3), lerp(tr, br, 1 / 3));
      setLine('cropGridH2', lerp(tl, bl, 2 / 3), lerp(tr, br, 2 / 3));
      setLine('cropGridV1', lerp(tl, tr, 1 / 3), lerp(bl, br, 1 / 3));
      setLine('cropGridV2', lerp(tl, tr, 2 / 3), lerp(bl, br, 2 / 3));

      const cornerMap = { tl, tr, br, bl };
      Object.entries(cornerMap).forEach(([key, pt]) => {
        const el = overlay.querySelector(`[data-crop-handle="${key}"]`);
        if (el) {
          el.style.left = `${(pt.x * 100).toFixed(3)}%`;
          el.style.top = `${(pt.y * 100).toFixed(3)}%`;
        }
      });

      const edgeDefs = [
        ['tm', tl, tr],
        ['rm', tr, br],
        ['bm', br, bl],
        ['lm', bl, tl]
      ];
      const canvas = document.getElementById('viewerCanvas');
      const cw = (canvas && canvas.clientWidth) || 1;
      const ch = (canvas && canvas.clientHeight) || 1;

      edgeDefs.forEach(([key, p1, p2]) => {
        const el = overlay.querySelector(`[data-crop-handle="${key}"]`);
        if (!el) return;
        const mid = getCropMidpoint(p1, p2);
        el.style.left = `${(mid.x * 100).toFixed(3)}%`;
        el.style.top = `${(mid.y * 100).toFixed(3)}%`;
        const deg = (Math.atan2((p2.y - p1.y) * ch, (p2.x - p1.x) * cw) * 180) / Math.PI;
        const pill = el.querySelector('.crop-edge-pill');
        if (pill) {
          pill.style.transform = `rotate(${deg.toFixed(1)}deg)${el.classList.contains('is-active') ? ' scale(1.2)' : ''}`;
        }
      });
    }

    function updateCropMagnifier(normPt) {
      const mag = document.getElementById('cropMagnifier');
      const canvas = document.getElementById('viewerCanvas');
      if (!mag || !canvas || !cropState.active || !cropState.dragType || cropState.dragType === 'move') {
        if (mag) mag.classList.add('hidden');
        return;
      }

      const mctx = mag.getContext('2d');
      if (!mctx) return;

      mag.classList.toggle('is-left', normPt.x > 0.55 && normPt.y < 0.45);
      mag.classList.remove('hidden');

      const sz = mag.width;
      const zoomSpan = Math.max(40, Math.round(Math.min(canvas.width, canvas.height) * 0.14));
      const cx = normPt.x * canvas.width;
      const cy = normPt.y * canvas.height;
      const sx = cx - zoomSpan * 0.5;
      const sy = cy - zoomSpan * 0.5;

      mctx.clearRect(0, 0, sz, sz);
      mctx.fillStyle = '#0f172a';
      mctx.fillRect(0, 0, sz, sz);

      // Clip source coords safely while keeping center aligned to crosshair
      const srcX = Math.max(0, sx);
      const srcY = Math.max(0, sy);
      const srcR = Math.min(canvas.width, sx + zoomSpan);
      const srcB = Math.min(canvas.height, sy + zoomSpan);
      if (srcR > srcX && srcB > srcY) {
        const dx = ((srcX - sx) / zoomSpan) * sz;
        const dy = ((srcY - sy) / zoomSpan) * sz;
        const dw = ((srcR - srcX) / zoomSpan) * sz;
        const dh = ((srcB - srcY) / zoomSpan) * sz;
        mctx.drawImage(canvas, srcX, srcY, srcR - srcX, srcB - srcY, dx, dy, dw, dh);
      }

      // Precision crosshair
      mctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
      mctx.lineWidth = 1.5;
      mctx.beginPath();
      mctx.moveTo(sz * 0.5, 8);
      mctx.lineTo(sz * 0.5, sz - 8);
      mctx.moveTo(8, sz * 0.5);
      mctx.lineTo(sz - 8, sz * 0.5);
      mctx.stroke();

      mctx.fillStyle = '#ffffff';
      mctx.beginPath();
      mctx.arc(sz * 0.5, sz * 0.5, 3, 0, Math.PI * 2);
      mctx.fill();
    }

    function applyDragToCropState(dragType, ptrNorm) {
      const start = cropState.startCorners;
      if (!start) return;
      const clamp01 = v => Math.max(0, Math.min(1, v));

      const cornerIdxMap = { tl: 0, tr: 1, br: 2, bl: 3 };
      if (dragType in cornerIdxMap) {
        const idx = cornerIdxMap[dragType];
        const nx = clamp01(ptrNorm.x);
        const ny = clamp01(ptrNorm.y);
        const tryBoth = cloneCropCorners(cropState.corners);
        tryBoth[idx] = { x: nx, y: ny };
        if (isCropQuadValid(tryBoth)) {
          cropState.corners = tryBoth;
          return;
        }
        // Binary-clamp along segment (old -> target) so fast swipes reach the exact boundary
        const oldPt = cropState.corners[idx];
        let lo = 0, hi = 1, bestPts = null;
        for (let step = 0; step < 8; step++) {
          const mid = (lo + hi) * 0.5;
          const cand = cloneCropCorners(cropState.corners);
          cand[idx] = { x: oldPt.x + (nx - oldPt.x) * mid, y: oldPt.y + (ny - oldPt.y) * mid };
          if (isCropQuadValid(cand)) {
            bestPts = cand;
            lo = mid;
          } else {
            hi = mid;
          }
        }
        if (bestPts) {
          cropState.corners = bestPts;
          return;
        }
        // Fallback: slide smoothly along single valid axis
        const tryX = cloneCropCorners(cropState.corners);
        tryX[idx] = { x: nx, y: oldPt.y };
        if (isCropQuadValid(tryX)) {
          cropState.corners = tryX;
          return;
        }
        const tryY = cloneCropCorners(cropState.corners);
        tryY[idx] = { x: oldPt.x, y: ny };
        if (isCropQuadValid(tryY)) {
          cropState.corners = tryY;
        }
        return;
      }

      const edgeIdxMap = { tm: [0, 1], rm: [1, 2], bm: [2, 3], lm: [3, 0] };
      if (dragType in edgeIdxMap) {
        const [iA, iB] = edgeIdxMap[dragType];
        const isHorizontalEdge = dragType === 'tm' || dragType === 'bm';
        const dx = isHorizontalEdge ? 0 : ptrNorm.x - cropState.startPtr.x;
        const dy = isHorizontalEdge ? ptrNorm.y - cropState.startPtr.y : 0;

        // Binary-clamp travel fraction t in [0..1] for smooth edge stop at legal bounds
        const buildCandidate = frac => {
          const cand = cloneCropCorners(start);
          cand[iA] = { x: clamp01(start[iA].x + dx * frac), y: clamp01(start[iA].y + dy * frac) };
          cand[iB] = { x: clamp01(start[iB].x + dx * frac), y: clamp01(start[iB].y + dy * frac) };
          return cand;
        };

        let cand = buildCandidate(1);
        if (isCropQuadValid(cand)) {
          cropState.corners = cand;
          return;
        }
        let lo = 0, hi = 1, best = null;
        for (let step = 0; step < 8; step++) {
          const mid = (lo + hi) * 0.5;
          const test = buildCandidate(mid);
          if (isCropQuadValid(test)) {
            best = test;
            lo = mid;
          } else {
            hi = mid;
          }
        }
        if (best) cropState.corners = best;
        return;
      }

      if (dragType === 'move') {
        let dx = ptrNorm.x - cropState.startPtr.x;
        let dy = ptrNorm.y - cropState.startPtr.y;
        const minX = Math.min(...start.map(p => p.x));
        const maxX = Math.max(...start.map(p => p.x));
        const minY = Math.min(...start.map(p => p.y));
        const maxY = Math.max(...start.map(p => p.y));
        dx = Math.max(-minX, Math.min(1 - maxX, dx));
        dy = Math.max(-minY, Math.min(1 - maxY, dy));
        const moved = start.map(p => ({ x: p.x + dx, y: p.y + dy }));
        if (isCropQuadValid(moved)) cropState.corners = moved;
      }
    }

    function pointInCropPolygon(pt, pts) {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const xi = pts[i].x, yi = pts[i].y;
        const xj = pts[j].x, yj = pts[j].y;
        const intersect = ((yi > pt.y) !== (yj > pt.y)) &&
          (pt.x < ((xj - xi) * (pt.y - yi)) / ((yj - yi) || 1e-9) + xi);
        if (intersect) inside = !inside;
      }
      return inside;
    }

    function findNearestCropHandleKey(pt) {
      const [tl, tr, br, bl] = cropState.corners;
      const candidates = [
        ['tl', tl],
        ['tr', tr],
        ['br', br],
        ['bl', bl],
        ['tm', getCropMidpoint(tl, tr)],
        ['rm', getCropMidpoint(tr, br)],
        ['bm', getCropMidpoint(br, bl)],
        ['lm', getCropMidpoint(bl, tl)]
      ];
      let bestKey = 'tl';
      let bestD2 = Infinity;
      for (const [k, c] of candidates) {
        const d2 = (pt.x - c.x) ** 2 + (pt.y - c.y) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestKey = k;
        }
      }
      return bestKey;
    }

    function initCropPointerEvents() {
      const overlay = document.getElementById('cropOverlay');
      const canvas = document.getElementById('viewerCanvas');
      if (!overlay || !canvas) return;

      const getNormPtr = e => {
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(1, rect.width);
        const h = Math.max(1, rect.height);
        return {
          x: (e.clientX - rect.left) / w,
          y: (e.clientY - rect.top) / h
        };
      };

      const startDrag = (e, dragType, handleEl) => {
        if (!cropState.active) return;
        e.preventDefault();
        e.stopPropagation();

        cropState.dragType = dragType;
        cropState.pointerId = e.pointerId;
        cropState.startPtr = getNormPtr(e);
        cropState.startCorners = cloneCropCorners(cropState.corners);

        if (cropState.dragHandleEl) cropState.dragHandleEl.classList.remove('is-active');
        cropState.dragHandleEl = handleEl || null;
        if (cropState.dragHandleEl) cropState.dragHandleEl.classList.add('is-active');

        try { overlay.setPointerCapture(e.pointerId); } catch (_) {}
        renderCropOverlay();
        if (dragType !== 'move') {
          const [tl, tr, br, bl] = cropState.corners;
          const ptMap = {
            tl, tr, br, bl,
            tm: getCropMidpoint(tl, tr),
            rm: getCropMidpoint(tr, br),
            bm: getCropMidpoint(br, bl),
            lm: getCropMidpoint(bl, tl)
          };
          updateCropMagnifier(ptMap[dragType] || cropState.startPtr);
        }
      };

      overlay.querySelectorAll('.crop-handle').forEach(handle => {
        handle.addEventListener('pointerdown', e => {
          startDrag(e, handle.dataset.cropHandle, handle);
        });
      });

      const moveZone = document.getElementById('cropMoveZone');
      if (moveZone) {
        moveZone.addEventListener('pointerdown', e => {
          const norm = getNormPtr(e);
          const dragType = pointInCropPolygon(norm, cropState.corners)
            ? 'move'
            : findNearestCropHandleKey(norm);
          const handleEl = dragType === 'move' ? null : overlay.querySelector(`[data-crop-handle="${dragType}"]`);
          startDrag(e, dragType, handleEl);
        });
      }

      overlay.addEventListener('pointermove', e => {
        if (!cropState.active || !cropState.dragType || e.pointerId !== cropState.pointerId) return;
        e.preventDefault();
        e.stopPropagation();

        const norm = getNormPtr(e);
        applyDragToCropState(cropState.dragType, norm);
        renderCropOverlay();

        if (cropState.dragType !== 'move') {
          const [tl, tr, br, bl] = cropState.corners;
          const ptMap = {
            tl, tr, br, bl,
            tm: getCropMidpoint(tl, tr),
            rm: getCropMidpoint(tr, br),
            bm: getCropMidpoint(br, bl),
            lm: getCropMidpoint(bl, tl)
          };
          updateCropMagnifier(ptMap[cropState.dragType] || norm);
        }
      });

      const endDrag = e => {
        if (!cropState.dragType || e.pointerId !== cropState.pointerId) return;
        cropState.dragType = null;
        cropState.pointerId = null;
        cropState.startCorners = null;
        if (cropState.dragHandleEl) {
          cropState.dragHandleEl.classList.remove('is-active');
          cropState.dragHandleEl = null;
        }
        renderCropOverlay();
        document.getElementById('cropMagnifier').classList.add('hidden');
        try { overlay.releasePointerCapture(e.pointerId); } catch (_) {}
      };

      overlay.addEventListener('pointerup', endDrag);
      overlay.addEventListener('pointercancel', endDrag);
    }

    function warpCropQuadToCanvas(img, srcPts, targetCanvas) {
      const [p0, p1, p2, p3] = srcPts;
      const topW = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const botW = Math.hypot(p2.x - p3.x, p2.y - p3.y);
      const leftH = Math.hypot(p3.x - p0.x, p3.y - p0.y);
      const rightH = Math.hypot(p2.x - p1.x, p2.y - p1.y);

      let outW = Math.max(32, Math.round((topW + botW) * 0.5));
      let outH = Math.max(32, Math.round((leftH + rightH) * 0.5));
      const maxDim = 2200;
      const capScale = Math.min(1, maxDim / Math.max(outW, outH));
      outW = Math.max(32, Math.round(outW * capScale));
      outH = Math.max(32, Math.round(outH * capScale));

      const srcW = img.naturalWidth;
      const srcH = img.naturalHeight;
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = srcW;
      srcCanvas.height = srcH;
      const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
      if (!sctx) throw new Error('Unable to allocate source crop buffer.');
      sctx.drawImage(img, 0, 0, srcW, srcH);
      const srcData = sctx.getImageData(0, 0, srcW, srcH).data;
      freeCanvas(srcCanvas);

      targetCanvas.width = outW;
      targetCanvas.height = outH;
      const dctx = targetCanvas.getContext('2d');
      if (!dctx) throw new Error('Unable to allocate destination crop buffer.');
      const outImg = dctx.createImageData(outW, outH);
      const dst = outImg.data;

      // Heckbert projective transform from unit square (u,v) -> quad (p0,p1,p2,p3)
      const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x;
      const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y;
      const sx = p0.x - p1.x + p2.x - p3.x;
      const sy = p0.y - p1.y + p2.y - p3.y;
      const denom = dx1 * dy2 - dx2 * dy1 || 1e-9;
      const g = (sx * dy2 - dx2 * sy) / denom;
      const h = (dx1 * sy - sx * dy1) / denom;

      const a = p1.x - p0.x + g * p1.x;
      const b = p3.x - p0.x + h * p3.x;
      const c = p0.x;
      const d = p1.y - p0.y + g * p1.y;
      const e = p3.y - p0.y + h * p3.y;
      const f = p0.y;

      const maxSrcX = srcW - 1;
      const maxSrcY = srcH - 1;

      for (let y = 0; y < outH; y++) {
        const v = (y + 0.5) / outH;
        const bvPlusC = b * v + c;
        const evPlusF = e * v + f;
        const hvPlus1 = h * v + 1;
        const rowOff = y * outW * 4;

        for (let x = 0; x < outW; x++) {
          const u = (x + 0.5) / outW;
          const w = g * u + hvPlus1 || 1e-9;
          const px = (a * u + bvPlusC) / w;
          const py = (d * u + evPlusF) / w;

          const cx = px < 0 ? 0 : px > maxSrcX ? maxSrcX : px;
          const cy = py < 0 ? 0 : py > maxSrcY ? maxSrcY : py;
          const x0 = cx | 0;
          const y0 = cy | 0;
          const x1 = x0 < maxSrcX ? x0 + 1 : x0;
          const y1 = y0 < maxSrcY ? y0 + 1 : y0;
          const fx = cx - x0;
          const fy = cy - y0;
          const ifx = 1 - fx;
          const ify = 1 - fy;

          const i00 = (y0 * srcW + x0) * 4;
          const i10 = (y0 * srcW + x1) * 4;
          const i01 = (y1 * srcW + x0) * 4;
          const i11 = (y1 * srcW + x1) * 4;
          const w00 = ifx * ify, w10 = fx * ify, w01 = ifx * fy, w11 = fx * fy;

          const outIdx = rowOff + x * 4;
          dst[outIdx]     = (srcData[i00]     * w00 + srcData[i10]     * w10 + srcData[i01]     * w01 + srcData[i11]     * w11 + 0.5) | 0;
          dst[outIdx + 1] = (srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11 + 0.5) | 0;
          dst[outIdx + 2] = (srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11 + 0.5) | 0;
          dst[outIdx + 3] = 255;
        }
      }

      dctx.putImageData(outImg, 0, 0);
    }

    async function applyCropSelection() {
      if (!cropState.active || cropState.applying || cropState.rotating) return;
      const page = state.pages[state.activePageIndex];
      if (!page) { exitCropMode(false); return; }

      cropState.applying = true;
      try {
        const [tl, tr, br, bl] = cropState.corners;
        const isFullFrame =
          tl.x < 0.002 && tl.y < 0.002 &&
          tr.x > 0.998 && tr.y < 0.002 &&
          br.x > 0.998 && br.y > 0.998 &&
          bl.x < 0.002 && bl.y > 0.998;

        if (isFullFrame) {
          const hadRotation = cropState.rotationDeg !== 0;
          cropState.startBaseSrc = null;
          cropState.startThumbSrc = null;
          exitCropMode(true);
          showToast(hadRotation ? 'Page rotated!' : 'No crop changes');
          return;
        }

        const img = await loadImage(page.baseSrc);
        const nw = img.naturalWidth;
        const nh = img.naturalHeight;
        const srcPts = cropState.corners.map(p => ({ x: p.x * nw, y: p.y * nh }));

        const isRect =
          Math.abs(srcPts[0].x - srcPts[3].x) < 1.5 &&
          Math.abs(srcPts[1].x - srcPts[2].x) < 1.5 &&
          Math.abs(srcPts[0].y - srcPts[1].y) < 1.5 &&
          Math.abs(srcPts[3].y - srcPts[2].y) < 1.5;

        const outCanvas = document.createElement('canvas');
        try {
          if (isRect) {
            const sx = Math.max(0, Math.round((srcPts[0].x + srcPts[3].x) * 0.5));
            const sy = Math.max(0, Math.round((srcPts[0].y + srcPts[1].y) * 0.5));
            const ex = Math.min(nw, Math.round((srcPts[1].x + srcPts[2].x) * 0.5));
            const ey = Math.min(nh, Math.round((srcPts[2].y + srcPts[3].y) * 0.5));
            const sw = Math.max(16, ex - sx);
            const sh = Math.max(16, ey - sy);
            const scale = Math.min(1, 2400 / Math.max(sw, sh));
            outCanvas.width = Math.max(16, Math.round(sw * scale));
            outCanvas.height = Math.max(16, Math.round(sh * scale));
            const ctx = outCanvas.getContext('2d');
            if (!ctx) throw new Error('Unable to allocate crop buffer.');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
            ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outCanvas.width, outCanvas.height);
          } else {
            warpCropQuadToCanvas(img, srcPts, outCanvas);
          }

          page.baseSrc = outCanvas.toDataURL('image/jpeg', 0.94);
          page.thumbSrc = await generateThumbnail(page.baseSrc);
          activeViewerImgCache = { src: null, img: null };

          cropState.startBaseSrc = null;
          cropState.startThumbSrc = null;
          exitCropMode(true);
          await syncExistingTemplatePagesSize();
          updateWorkspaceUI();
          showToast('Page cropped successfully!');
        } finally {
          freeCanvas(outCanvas);
        }
      } finally {
        cropState.applying = false;
      }
    }

    // =========================================================================
    // 9. EDIT PDF MODAL (STYLED TEXT + QUICK PAGE ACTIONS)
    // =========================================================================
    async function openEditPdfModal() {
      const page = state.pages[state.activePageIndex];
      if (!page) return;
      if (eraserState.active) exitEraserMode(false);
      if (cropState.active) exitCropMode(false);

      textEditState.previewImg = await loadImage(page.baseSrc);
      textEditState.x = 0.5;
      textEditState.y = 0.5;

      const reeditBtn = document.getElementById('reeditTemplateBtn');
      reeditBtn.classList.toggle('hidden', !page.templateConfig);

      document.getElementById('editPdfModal').classList.remove('hidden');
      renderEditTextPreview();
    }

    function closeEditPdfModal() {
      document.getElementById('editPdfModal').classList.add('hidden');
    }

    function drawStyledTextOnCanvas(ctx, width, height, cfg = textEditState) {
      if (!cfg.text.trim()) return;
      ctx.save();
      const scaledSize = Math.max(10, Math.round(cfg.fontSize * (width / 1000)));
      ctx.font = `${cfg.italic ? 'italic ' : ''}${cfg.bold ? 'bold ' : ''}${scaledSize}px ${cfg.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const px = cfg.x * width;
      const py = cfg.y * height;
      const textWidth = ctx.measureText(cfg.text).width;
      const textHeight = scaledSize * 1.2;
      const padX = scaledSize * 0.3;
      const padY = scaledSize * 0.16;

      if (cfg.bgEnabled) {
        ctx.fillStyle = cfg.bgColor;
        ctx.fillRect(px - textWidth / 2 - padX, py - textHeight / 2 - padY, textWidth + padX * 2, textHeight + padY * 2);
      }

      ctx.fillStyle = cfg.color;
      ctx.fillText(cfg.text, px, py);

      if (cfg.underline) {
        const uy = py + scaledSize * 0.42;
        ctx.strokeStyle = cfg.color;
        ctx.lineWidth = Math.max(2, scaledSize / 16);
        ctx.beginPath();
        ctx.moveTo(px - textWidth / 2, uy);
        ctx.lineTo(px + textWidth / 2, uy);
        ctx.stroke();
      }
      ctx.restore();
    }

    function renderEditTextPreview() {
      const img = textEditState.previewImg;
      if (!img) return;
      const canvas = document.getElementById('editTextPreviewCanvas');
      const maxDim = 1000;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      drawStyledTextOnCanvas(ctx, canvas.width, canvas.height);
    }

    async function applyStyledTextToPage() {
      if (!textEditState.text.trim()) {
        showToast('Enter some text first');
        return;
      }
      const page = state.pages[state.activePageIndex];
      if (!page) return;
      const img = await loadImage(page.baseSrc);
      const c = document.createElement('canvas');
      try {
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        if (!ctx) throw new Error('Unable to allocate text edit buffer.');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        drawStyledTextOnCanvas(ctx, c.width, c.height);

        page.baseSrc = c.toDataURL('image/jpeg', 0.94);
        page.thumbSrc = await generateThumbnail(page.baseSrc);
        activeViewerImgCache = { src: null, img: null };
      } finally {
        freeCanvas(c);
      }

      textEditState.text = '';
      document.getElementById('editTextInput').value = '';
      closeEditPdfModal();
      renderActiveViewerPage(true);
      updateWorkspaceUI();
      showToast('Styled text applied to page!');
    }

    function initEditTextControls() {
      const setBtnActive = (btn, active) => {
        btn.classList.toggle('bg-indigo-600', active);
        btn.classList.toggle('text-white', active);
      };

      document.getElementById('editTextInput').addEventListener('input', e => { textEditState.text = e.target.value; renderEditTextPreview(); });
      document.getElementById('editFontFamily').addEventListener('change', e => { textEditState.fontFamily = e.target.value; renderEditTextPreview(); });
      document.getElementById('editFontSize').addEventListener('input', e => {
        textEditState.fontSize = Math.max(12, Math.min(160, parseInt(e.target.value, 10) || 44));
        renderEditTextPreview();
      });
      document.getElementById('editTextColor').addEventListener('input', e => { textEditState.color = e.target.value; renderEditTextPreview(); });

      const btnBgToggle = document.getElementById('btnTextBgToggle');
      document.getElementById('editTextBgColor').addEventListener('input', e => {
        textEditState.bgColor = e.target.value;
        if (!textEditState.bgEnabled) {
          textEditState.bgEnabled = true;
          btnBgToggle.textContent = 'BG: On';
          setBtnActive(btnBgToggle, true);
        }
        renderEditTextPreview();
      });

      const btnBold = document.getElementById('btnTextBold');
      const btnItalic = document.getElementById('btnTextItalic');
      const btnUnderline = document.getElementById('btnTextUnderline');

      btnBold.addEventListener('click', () => { textEditState.bold = !textEditState.bold; setBtnActive(btnBold, textEditState.bold); renderEditTextPreview(); });
      btnItalic.addEventListener('click', () => { textEditState.italic = !textEditState.italic; setBtnActive(btnItalic, textEditState.italic); renderEditTextPreview(); });
      btnUnderline.addEventListener('click', () => { textEditState.underline = !textEditState.underline; setBtnActive(btnUnderline, textEditState.underline); renderEditTextPreview(); });
      btnBgToggle.addEventListener('click', () => {
        textEditState.bgEnabled = !textEditState.bgEnabled;
        btnBgToggle.textContent = textEditState.bgEnabled ? 'BG: On' : 'BG: Off';
        setBtnActive(btnBgToggle, textEditState.bgEnabled);
        renderEditTextPreview();
      });

      const nudge = (dx, dy) => {
        textEditState.x = Math.max(0.05, Math.min(0.95, textEditState.x + dx));
        textEditState.y = Math.max(0.05, Math.min(0.95, textEditState.y + dy));
        renderEditTextPreview();
      };
      document.getElementById('btnMoveLeft').addEventListener('click', () => nudge(-0.025, 0));
      document.getElementById('btnMoveRight').addEventListener('click', () => nudge(0.025, 0));
      document.getElementById('btnMoveUp').addEventListener('click', () => nudge(0, -0.025));
      document.getElementById('btnMoveDown').addEventListener('click', () => nudge(0, 0.025));

      const previewCanvas = document.getElementById('editTextPreviewCanvas');
      const placeAtPointer = e => {
        const rect = previewCanvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        textEditState.x = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
        textEditState.y = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
        renderEditTextPreview();
      };
      previewCanvas.addEventListener('pointerdown', e => { textEditState.dragging = true; placeAtPointer(e); });
      previewCanvas.addEventListener('pointermove', e => { if (textEditState.dragging) placeAtPointer(e); });
      window.addEventListener('pointerup', () => { textEditState.dragging = false; });
    }

    async function quickRotateActivePage(deg) {
      const page = state.pages[state.activePageIndex];
      if (!page) return;
      const img = await loadImage(page.baseSrc);
      const rad = (deg * Math.PI) / 180;
      const swap = Math.abs(deg) % 180 === 90;
      const c = document.createElement('canvas');
      try {
        c.width = swap ? img.naturalHeight : img.naturalWidth;
        c.height = swap ? img.naturalWidth : img.naturalHeight;
        const ctx = c.getContext('2d');
        if (!ctx) throw new Error('Unable to allocate rotate buffer.');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.translate(c.width / 2, c.height / 2);
        ctx.rotate(rad);
        ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

        page.baseSrc = c.toDataURL('image/jpeg', 0.94);
        page.thumbSrc = await generateThumbnail(page.baseSrc);
        activeViewerImgCache = { src: null, img: null };
      } finally {
        freeCanvas(c);
      }
      textEditState.previewImg = await loadImage(page.baseSrc);
      renderEditTextPreview();
      await renderActiveViewerPage(true);
      await syncExistingTemplatePagesSize();
      updateWorkspaceUI();
      showToast(`Rotated ${deg}°`);
    }

    function duplicateActivePage() {
      const page = state.pages[state.activePageIndex];
      if (!page) return;
      const clone = {
        ...page,
        id: 'pg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        title: `${page.title} (Copy)`,
        adjustments: { ...page.adjustments },
        templateConfig: page.templateConfig ? { ...page.templateConfig } : undefined
      };
      const shouldSelect = state.autoSelectNewPages || state.selectedPageIds.has(page.id);
      state.pages.splice(state.activePageIndex + 1, 0, clone);
      if (shouldSelect) state.selectedPageIds.add(clone.id);
      state.activePageIndex++;
      renderActiveViewerPage(true);
      updateWorkspaceUI();
      showToast('Page duplicated');
    }

    function deleteActivePage() {
      if (!state.pages.length) return;
      state.pages.splice(state.activePageIndex, 1);
      if (!state.pages.length) {
        closeViewer();
        showToast('Page deleted');
        return;
      }
      state.activePageIndex = Math.min(state.activePageIndex, state.pages.length - 1);
      renderActiveViewerPage(true);
      updateWorkspaceUI();
      showToast('Page deleted');
    }

    function reeditActiveTemplatePage() {
      const page = state.pages[state.activePageIndex];
      if (!page || !page.templateConfig) return;
      openTemplateModal(page.type === 'last' ? 'last' : 'front', page);
    }

    // =========================================================================
    // 10. CRYSTAL-CLEAR DOCUMENT ENHANCEMENT & A4 SHEET ENGINE
    // =========================================================================
    function enhanceDocumentCanvas(canvas, mode) {
      if (!canvas || mode === 'original') return canvas;
      const w = canvas.width;
      const h = canvas.height;
      if (w < 4 || h < 4) return canvas;

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return canvas;
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;

      // 1. Fast coarse illumination grid (block bright envelope -> removes uneven shadows & color casts)
      const gw = Math.min(84, Math.max(12, Math.round(w / 18)));
      const gh = Math.min(112, Math.max(12, Math.round(h / 18)));
      const gSize = gw * gh;
      let bgR = new Float32Array(gSize);
      let bgG = new Float32Array(gSize);
      let bgB = new Float32Array(gSize);
      const cellLums = new Float32Array(gSize);

      for (let gy = 0; gy < gh; gy++) {
        const y0 = Math.floor((gy * h) / gh);
        const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * h) / gh));
        const yStep = Math.max(1, Math.floor((y1 - y0) / 4));
        for (let gx = 0; gx < gw; gx++) {
          const x0 = Math.floor((gx * w) / gw);
          const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * w) / gw));
          const xStep = Math.max(1, Math.floor((x1 - x0) / 4));

          let bestLum = -1, br = 255, bg = 255, bb = 255;
          for (let y = y0; y < y1; y += yStep) {
            for (let x = x0; x < x1; x += xStep) {
              const i = (y * w + x) * 4;
              const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
              if (l > bestLum) {
                bestLum = l;
                br = data[i]; bg = data[i + 1]; bb = data[i + 2];
              }
            }
          }
          const gi = gy * gw + gx;
          bgR[gi] = br; bgG[gi] = bg; bgB[gi] = bb;
          cellLums[gi] = bestLum;
        }
      }

      // Estimate global paper white from 80th percentile of block luminance
      const sortedLums = Float32Array.from(cellLums).sort();
      const globalPaperLum = Math.max(110, sortedLums[Math.min(gSize - 1, Math.floor(gSize * 0.80))]);

      // Two 3x3 morphological max-dilations so dark headings/graphics adopt neighboring paper brightness
      for (let pass = 0; pass < 2; pass++) {
        const nR = new Float32Array(gSize);
        const nG = new Float32Array(gSize);
        const nB = new Float32Array(gSize);
        for (let gy = 0; gy < gh; gy++) {
          for (let gx = 0; gx < gw; gx++) {
            let maxL = -1, mr = 0, mg = 0, mb = 0;
            for (let dy = -1; dy <= 1; dy++) {
              const ny = Math.min(gh - 1, Math.max(0, gy + dy));
              for (let dx = -1; dx <= 1; dx++) {
                const nx = Math.min(gw - 1, Math.max(0, gx + dx));
                const gi = ny * gw + nx;
                const l = 0.299 * bgR[gi] + 0.587 * bgG[gi] + 0.114 * bgB[gi];
                if (l > maxL) {
                  maxL = l; mr = bgR[gi]; mg = bgG[gi]; mb = bgB[gi];
                }
              }
            }
            const outIdx = gy * gw + gx;
            nR[outIdx] = mr; nG[outIdx] = mg; nB[outIdx] = mb;
          }
        }
        bgR = nR; bgG = nG; bgB = nB;
      }

      // Two 3x3 smoothing passes on the illumination grid + paper floor guard
      const minBgFloor = globalPaperLum * 0.46;
      for (let pass = 0; pass < 2; pass++) {
        const sR = new Float32Array(gSize);
        const sG = new Float32Array(gSize);
        const sB = new Float32Array(gSize);
        for (let gy = 0; gy < gh; gy++) {
          for (let gx = 0; gx < gw; gx++) {
            let sumR = 0, sumG = 0, sumB = 0, cnt = 0;
            for (let dy = -1; dy <= 1; dy++) {
              const ny = Math.min(gh - 1, Math.max(0, gy + dy));
              for (let dx = -1; dx <= 1; dx++) {
                const nx = Math.min(gw - 1, Math.max(0, gx + dx));
                const gi = ny * gw + nx;
                sumR += bgR[gi]; sumG += bgG[gi]; sumB += bgB[gi];
                cnt++;
              }
            }
            const outIdx = gy * gw + gx;
            sR[outIdx] = Math.max(minBgFloor, sumR / cnt);
            sG[outIdx] = Math.max(minBgFloor, sumG / cnt);
            sB[outIdx] = Math.max(minBgFloor, sumB / cnt);
          }
        }
        bgR = sR; bgG = sG; bgB = sB;
      }

      const smoothstep = (e0, e1, x) => {
        const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
        return t * t * (3 - 2 * t);
      };

      const isMagic = mode === 'magic';
      const isBw = mode === 'bw';
      const contrastBoost = isMagic ? 1.44 : 1.32;
      const satBoost = isMagic ? 1.62 : 1.15;

      // 2. Illumination division + white-paper cleanup + ink contrast enhancement
      for (let y = 0; y < h; y++) {
        const gyf = ((y + 0.5) / h) * gh - 0.5;
        const gy0 = Math.max(0, Math.min(gh - 1, Math.floor(gyf)));
        const gy1 = Math.min(gh - 1, gy0 + 1);
        const fy = Math.max(0, Math.min(1, gyf - gy0));
        const ify = 1 - fy;

        for (let x = 0; x < w; x++) {
          const gxf = ((x + 0.5) / w) * gw - 0.5;
          const gx0 = Math.max(0, Math.min(gw - 1, Math.floor(gxf)));
          const gx1 = Math.min(gw - 1, gx0 + 1);
          const fx = Math.max(0, Math.min(1, gxf - gx0));
          const ifx = 1 - fx;

          const i00 = gy0 * gw + gx0;
          const i10 = gy0 * gw + gx1;
          const i01 = gy1 * gw + gx0;
          const i11 = gy1 * gw + gx1;

          const w00 = ifx * ify, w10 = fx * ify, w01 = ifx * fy, w11 = fx * fy;
          const lr = Math.max(45, bgR[i00] * w00 + bgR[i10] * w10 + bgR[i01] * w01 + bgR[i11] * w11);
          const lg = Math.max(45, bgG[i00] * w00 + bgG[i10] * w10 + bgG[i01] * w01 + bgG[i11] * w11);
          const lb = Math.max(45, bgB[i00] * w00 + bgB[i10] * w10 + bgB[i01] * w01 + bgB[i11] * w11);

          const gainR = Math.min(2.25, 255 / lr);
          const gainG = Math.min(2.25, 255 / lg);
          const gainB = Math.min(2.25, 255 / lb);

          const idx = (y * w + x) * 4;
          let nr = Math.min(255, data[idx] * gainR);
          let ng = Math.min(255, data[idx + 1] * gainG);
          let nb = Math.min(255, data[idx + 2] * gainB);

          const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;

          if (isBw) {
            // High-clarity grayscale B&W document curve
            let bw = lum;
            if (bw > 205) {
              const t = smoothstep(205, 234, bw);
              bw = bw + (255 - bw) * t;
            } else {
              bw = Math.max(0, Math.min(255, 165 + (bw - 165) * 1.48));
              if (bw < 115) bw *= 0.85;
            }
            data[idx] = bw;
            data[idx + 1] = bw;
            data[idx + 2] = bw;
          } else {
            const chroma = Math.max(nr, ng, nb) - Math.min(nr, ng, nb);

            // Clean paper noise only on near-white low-chroma background pixels
            const whiteness = smoothstep(214, 242, lum) * (1 - smoothstep(22, 56, chroma));
            if (whiteness > 0.001) {
              nr += (255 - nr) * whiteness;
              ng += (255 - ng) * whiteness;
              nb += (255 - nb) * whiteness;
            }

            // Crisp ink/text contrast without crushing colorful highlights
            const inkWeight = 1 - smoothstep(185, 238, lum);
            if (inkWeight > 0.001) {
              const pivot = 178;
              const effContrast = 1 + (contrastBoost - 1) * inkWeight;
              nr = Math.max(0, Math.min(255, pivot + (nr - pivot) * effContrast));
              ng = Math.max(0, Math.min(255, pivot + (ng - pivot) * effContrast));
              nb = Math.max(0, Math.min(255, pivot + (nb - pivot) * effContrast));
            }

            // Gentle color vibrancy on stamps, signatures, and diagrams
            if (chroma > 10 && satBoost > 1) {
              const lum2 = 0.299 * nr + 0.587 * ng + 0.114 * nb;
              nr = Math.max(0, Math.min(255, lum2 + (nr - lum2) * satBoost));
              ng = Math.max(0, Math.min(255, lum2 + (ng - lum2) * satBoost));
              nb = Math.max(0, Math.min(255, lum2 + (nb - lum2) * satBoost));
            }

            data[idx] = nr;
            data[idx + 1] = ng;
            data[idx + 2] = nb;
          }
        }
      }

      // 3. Thresholded edge-aware unsharp mask using a 2-row rolling buffer (saves >20MB on mobile)
      const rowStride = w * 4;
      let prevRow = new Uint8ClampedArray(rowStride);
      let currRow = new Uint8ClampedArray(rowStride);
      prevRow.set(data.subarray(0, rowStride));
      currRow.set(data.subarray(rowStride, rowStride * 2));

      const sharpStrength = isBw ? 0.65 : isMagic ? 0.58 : 0.55;
      const noiseGate = 4.5;

      for (let y = 1; y < h - 1; y++) {
        const nextOff = (y + 1) * rowStride;
        const outOff = y * rowStride;
        for (let x = 1; x < w - 1; x++) {
          const xi = x * 4;
          const xl = xi - 4;
          const xr = xi + 4;
          const di = outOff + xi;
          const dnC = nextOff + xi;
          const dnL = nextOff + xl;
          const dnR = nextOff + xr;

          for (let c = 0; c < 3; c++) {
            const center = currRow[xi + c];
            const blur = (
              4 * center +
              2 * (prevRow[xi + c] + data[dnC + c] + currRow[xl + c] + currRow[xr + c]) +
              prevRow[xl + c] + prevRow[xr + c] + data[dnL + c] + data[dnR + c]
            ) * 0.0625;
            const diff = center - blur;
            if (diff > noiseGate || diff < -noiseGate) {
              const v = center + diff * sharpStrength;
              data[di + c] = v < 0 ? 0 : v > 255 ? 255 : v;
            }
          }
        }
        if (y + 1 < h - 1) {
          prevRow.set(data.subarray(nextOff, nextOff + rowStride));
          const tmp = prevRow;
          prevRow = currRow;
          currRow = tmp;
        }
      }

      ctx.putImageData(imgData, 0, 0);
      return canvas;
    }

    function convertCanvasToA4Sheet(srcCanvas) {
      if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) {
        throw new Error('Source document canvas is unavailable for A4 conversion.');
      }
      const isLandscape = srcCanvas.width > srcCanvas.height * 1.12;
      // Standard 150 DPI ISO A4 sheet dimensions (210mm x 297mm)
      const a4W = isLandscape ? A4_PAGE_HEIGHT : A4_PAGE_WIDTH;
      const a4H = isLandscape ? A4_PAGE_WIDTH : A4_PAGE_HEIGHT;
      const out = document.createElement('canvas');
      out.width = a4W;
      out.height = a4H;
      const octx = out.getContext('2d');
      if (!octx) {
        freeCanvas(out);
        throw new Error('Unable to allocate A4 document canvas.');
      }
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, a4W, a4H);
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';

      const srcRatio = srcCanvas.width / Math.max(1, srcCanvas.height);
      const a4Ratio = a4W / a4H;
      if (Math.abs(srcRatio - a4Ratio) / a4Ratio <= 0.10) {
        // Fill the entire A4 sheet edge-to-edge cleanly when document proportions match portrait/landscape A4
        octx.drawImage(srcCanvas, 0, 0, srcCanvas.width, srcCanvas.height, 0, 0, a4W, a4H);
      } else {
        const scale = Math.min(a4W / srcCanvas.width, a4H / srcCanvas.height);
        const drawW = Math.round(srcCanvas.width * scale);
        const drawH = Math.round(srcCanvas.height * scale);
        const drawX = Math.round((a4W - drawW) / 2);
        const drawY = Math.round((a4H - drawH) / 2);
        octx.drawImage(srcCanvas, 0, 0, srcCanvas.width, srcCanvas.height, drawX, drawY, drawW, drawH);
      }
      return out;
    }

    // =========================================================================
    // 11. FRONT & LAST PAGE TEMPLATE MODAL (ISO A4 PAGE SIZE)
    // =========================================================================
    async function getReferenceDocumentDimensions() {
      return { width: A4_PAGE_WIDTH, height: A4_PAGE_HEIGHT };
    }

    async function syncTemplateCanvasSize() {
      const c = document.getElementById('templatePreviewCanvas');
      if (!c) return;
      const dims = await getReferenceDocumentDimensions();
      if (c.width !== dims.width || c.height !== dims.height) {
        c.width = dims.width;
        c.height = dims.height;
      }
    }

    async function syncExistingTemplatePagesSize() {
      const hasTemplates = state.pages.some(p => (p.type === 'front' || p.type === 'last') && p.templateConfig);
      if (!hasTemplates) return;

      const work = document.createElement('canvas');
      try {
        work.width = A4_PAGE_WIDTH;
        work.height = A4_PAGE_HEIGHT;
        for (const page of state.pages) {
          if ((page.type !== 'front' && page.type !== 'last') || !page.templateConfig) continue;
          const img = await loadImage(page.baseSrc);
          const alreadyA4 = img.naturalWidth === A4_PAGE_WIDTH && img.naturalHeight === A4_PAGE_HEIGHT;
          if (alreadyA4) continue;
          renderTemplateOnCanvas(work, page.templateConfig);
          page.baseSrc = work.toDataURL('image/jpeg', 0.94);
          page.thumbSrc = await generateThumbnail(page.baseSrc);
        }
      } finally {
        freeCanvas(work);
      }
    }

    async function setTemplateTarget(target) {
      state.templateTarget = target === 'last' ? 'last' : 'front';
      const isFront = state.templateTarget === 'front';

      document.getElementById('tplTargetFrontBtn').className = isFront
        ? 'py-2 px-3 rounded-xl bg-indigo-600 text-white text-xs sm:text-sm font-bold transition'
        : 'py-2 px-3 rounded-xl t-text-muted hover:t-text text-xs sm:text-sm font-bold transition';
      document.getElementById('tplTargetLastBtn').className = !isFront
        ? 'py-2 px-3 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-bold transition'
        : 'py-2 px-3 rounded-xl t-text-muted hover:t-text text-xs sm:text-sm font-bold transition';

      if (!state.editingTemplatePageId) {
        document.getElementById('templateModalTitle').textContent = isFront
          ? 'Add Front Pg — A4 Page'
          : 'Add Last Pg — A4 Page';
        document.getElementById('templateSubmitBtn').textContent = isFront ? 'Insert Front Page' : 'Insert Last Page';
        const titleEl = document.getElementById('tplTitle');
        const subEl = document.getElementById('tplSubtitle');
        if (isFront && titleEl.value === 'Thank You') {
          titleEl.value = state.pdfName.replace(/_/g, ' ');
          subEl.value = 'Official Document Portfolio';
        } else if (!isFront && titleEl.value === state.pdfName.replace(/_/g, ' ')) {
          titleEl.value = 'Thank You';
          subEl.value = 'End of Document & Summary';
        }
        await syncTemplateCanvasSize();
        if (state.templateTarget !== target) return;
        renderTemplatePreview();
      }
    }

    async function openTemplateModal(target = 'front', existingPage = null) {
      state.templateTarget = target === 'last' ? 'last' : 'front';
      state.editingTemplatePageId = existingPage ? existingPage.id : null;

      const isFront = state.templateTarget === 'front';
      document.getElementById('templatePlacementWrap').classList.toggle('hidden', Boolean(existingPage));
      document.getElementById('templateModalTitle').textContent = existingPage
        ? 'Edit Template Page — A4'
        : (isFront ? 'Add Front Pg — A4 Page' : 'Add Last Pg — A4 Page');
      document.getElementById('templateSubmitBtn').textContent = existingPage ? 'Update Page' : (isFront ? 'Insert Front Page' : 'Insert Last Page');

      const cfg = existingPage?.templateConfig || {
        style: isFront ? 'executive' : 'dark',
        title: isFront ? state.pdfName.replace(/_/g, ' ') : 'Thank You',
        subtitle: isFront ? 'Official Document Portfolio' : 'End of Document & Summary',
        author: 'DocuScan Studio',
        date: new Date().toLocaleDateString(),
        notes: isFront ? 'Prepared with DocuScan Studio' : 'For inquiries, please contact the author.',
        accent: isFront ? '#4f46e5' : '#059669'
      };

      document.getElementById('tplStyle').value = cfg.style === 'closing' ? 'dark' : cfg.style;
      document.getElementById('tplTitle').value = cfg.title;
      document.getElementById('tplSubtitle').value = cfg.subtitle;
      document.getElementById('tplAuthor').value = cfg.author;
      document.getElementById('tplDate').value = cfg.date;
      document.getElementById('tplNotes').value = cfg.notes;
      document.getElementById('tplAccent').value = cfg.accent;

      await setTemplateTarget(state.templateTarget);
      if (state.editingTemplatePageId) {
        await syncTemplateCanvasSize();
      }
      document.getElementById('templateModal').classList.remove('hidden');
      renderTemplatePreview();
    }

    function closeTemplateModal() {
      document.getElementById('templateModal').classList.add('hidden');
      state.editingTemplatePageId = null;
    }

    function getCurrentTemplateConfig() {
      return {
        style: document.getElementById('tplStyle').value,
        title: document.getElementById('tplTitle').value || 'Document Title',
        subtitle: document.getElementById('tplSubtitle').value || '',
        author: document.getElementById('tplAuthor').value || '',
        date: document.getElementById('tplDate').value || '',
        notes: document.getElementById('tplNotes').value || '',
        accent: document.getElementById('tplAccent').value || '#4f46e5'
      };
    }

    function wrapCanvasText(ctx, text, maxWidth) {
      const lines = [];
      const paragraphs = String(text || '').replace(/\r\n/g, '\n').split('\n');
      for (const para of paragraphs) {
        if (para.trim() === '') {
          lines.push('');
          continue;
        }
        const words = para.split(/\s+/);
        let current = '';
        for (const word of words) {
          const test = current ? `${current} ${word}` : word;
          if (ctx.measureText(test).width <= maxWidth) {
            current = test;
          } else {
            if (current) lines.push(current);
            if (ctx.measureText(word).width > maxWidth) {
              let chunk = '';
              for (const ch of word) {
                if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
                  lines.push(chunk);
                  chunk = ch;
                } else {
                  chunk += ch;
                }
              }
              current = chunk;
            } else {
              current = word;
            }
          }
        }
        if (current) lines.push(current);
      }
      return lines;
    }

    function renderTemplatePreview() {
      const cfg = getCurrentTemplateConfig();
      const c = document.getElementById('templatePreviewCanvas');
      if (c) renderTemplateOnCanvas(c, cfg);
    }

    function renderTemplateOnCanvas(c, cfg) {
      const ctx = c.getContext('2d');
      const W = c.width, H = c.height;
      const sx = W / 794;
      const sy = H / 1123;
      const su = Math.min(sx, sy);

      const isDark = cfg.style === 'dark';
      ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
      ctx.fillRect(0, 0, W, H);

      if (cfg.style === 'executive') {
        const barW = Math.round(56 * su);
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(0, 0, barW, H);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(barW, 0, W - barW, Math.round(200 * sy));
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(Math.round(110 * su), Math.round(260 * sy), Math.round(120 * su), Math.max(4, Math.round(8 * su)));
      } else if (cfg.style === 'minimal') {
        const pad = Math.round(48 * su);
        ctx.strokeStyle = cfg.accent;
        ctx.lineWidth = Math.max(3, Math.round(6 * su));
        ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
      } else if (cfg.style === 'academic') {
        const barH = Math.max(14, Math.round(36 * sy));
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(0, 0, W, barH);
        ctx.fillRect(0, H - barH, W, barH);
      } else {
        const barH = Math.max(12, Math.round(24 * sy));
        const pad = Math.round(54 * su);
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(0, 0, W, barH);
        ctx.fillRect(0, H - barH, W, barH);
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = Math.max(2, Math.round(3 * su));
        ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
      }

      const isExecutive = cfg.style === 'executive';
      ctx.textAlign = isExecutive ? 'left' : 'center';
      ctx.textBaseline = 'top';
      const tx = isExecutive ? Math.round(110 * su) : W / 2;
      const maxTextWidth = Math.max(120, isExecutive ? W - Math.round(170 * su) : W - Math.round(180 * su));

      const titleLen = cfg.title.length;
      const baseTitleSize = titleLen > 140 ? 32 : titleLen > 80 ? 38 : titleLen > 40 ? 44 : 52;
      const titleFontSize = Math.max(14, Math.round(baseTitleSize * su));
      const titleLineHeight = Math.round(titleFontSize * 1.24);

      ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
      ctx.font = `bold ${titleFontSize}px Inter, sans-serif`;
      const titleLines = wrapCanvasText(ctx, cfg.title, maxTextWidth);

      let cursorY = Math.round((titleLines.length > 4 ? 290 : 330) * sy);
      const maxTitleBottom = Math.round(690 * sy);
      for (const line of titleLines) {
        if (cursorY + titleLineHeight > maxTitleBottom) break;
        ctx.fillText(line, tx, cursorY);
        cursorY += titleLineHeight;
      }

      cursorY += Math.round(22 * sy);
      ctx.fillStyle = isDark ? '#cbd5e1' : '#475569';
      const subFontSize = Math.max(11, Math.round(26 * su));
      ctx.font = `${subFontSize}px Inter, sans-serif`;
      const subLines = wrapCanvasText(ctx, cfg.subtitle, maxTextWidth);
      const subLineHeight = Math.round(36 * su);
      const maxSubBottom = Math.round(790 * sy);
      for (const line of subLines) {
        if (cursorY + subLineHeight > maxSubBottom) break;
        ctx.fillText(line, tx, cursorY);
        cursorY += subLineHeight;
      }

      ctx.fillStyle = isDark ? '#e2e8f0' : '#334155';
      ctx.font = `600 ${Math.max(10, Math.round(24 * su))}px Inter, sans-serif`;
      ctx.fillText(cfg.author, tx, Math.round(825 * sy));
      ctx.font = `${Math.max(10, Math.round(22 * su))}px Inter, sans-serif`;
      ctx.fillText(cfg.date, tx, Math.round(868 * sy));

      const noteLines = wrapCanvasText(ctx, cfg.notes, maxTextWidth);
      let noteY = Math.round(922 * sy);
      const noteStep = Math.max(14, Math.round(30 * su));
      for (const line of noteLines.slice(0, 3)) {
        ctx.fillText(line, tx, noteY);
        noteY += noteStep;
      }
    }

    async function insertTemplatePage() {
      await syncTemplateCanvasSize();
      renderTemplatePreview();
      state.exportFormat = 'pdf';
      state.exportPageFit = 'a4';
      const cfg = getCurrentTemplateConfig();
      const dataUrl = document.getElementById('templatePreviewCanvas').toDataURL('image/jpeg', 0.94);
      const thumbSrc = await generateThumbnail(dataUrl);

      if (state.editingTemplatePageId) {
        const page = state.pages.find(p => p.id === state.editingTemplatePageId);
        if (page) {
          page.baseSrc = dataUrl;
          page.thumbSrc = thumbSrc;
          page.templateConfig = cfg;
        }
      } else {
        const newPage = {
          id: 'pg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          title: state.templateTarget === 'front' ? 'Front_Cover_Page' : 'Last_Closing_Page',
          type: state.templateTarget,
          baseSrc: dataUrl,
          thumbSrc,
          adjustments: createDefaultAdjustments(),
          templateConfig: cfg
        };
        if (state.templateTarget === 'front') {
          state.pages.unshift(newPage);
          state.activePageIndex = 0;
        } else {
          state.pages.push(newPage);
          state.activePageIndex = state.pages.length - 1;
        }
        if (state.autoSelectNewPages) state.selectedPageIds.add(newPage.id);
      }

      activeViewerImgCache = { src: null, img: null };
      closeTemplateModal();
      updateWorkspaceUI();
      if (!document.getElementById('viewerView').classList.contains('hidden')) {
        renderActiveViewerPage(true);
      }
      showToast('Template page saved!');
    }

    // =========================================================================
    // 12. FAST LARGE-PDF & INSTANT ZIP EXPORT ENGINE
    // =========================================================================
    let exportFileNameEdited = false;
    let exportCountsFallback = {};

    function loadExportSaveCounts() {
      try {
        const raw = localStorage.getItem('docuscan_save_counts');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') return parsed;
        }
      } catch (_) {}
      return exportCountsFallback;
    }

    function persistExportSaveCounts(counts) {
      exportCountsFallback = { ...counts };
      try { localStorage.setItem('docuscan_save_counts', JSON.stringify(counts)); } catch (_) {}
    }

    function getExportCountKey(baseName, fmt = 'pdf') {
      const clean = sanitizeFilename(baseName).toLowerCase();
      return `${fmt === 'pdf' ? 'pdf' : fmt}::${clean}`;
    }

    function getNextExportFileName(baseName, fmt = state.exportFormat) {
      const cleanBase = sanitizeFilename(baseName);
      const counts = loadExportSaveCounts();
      const count = parseInt(counts[getExportCountKey(cleanBase, fmt)], 10) || 0;
      return count > 0 ? `${cleanBase} ${count + 1}` : cleanBase;
    }

    function resolveExportBaseAndNum(inputName, currentBase, fmt) {
      const cleanInput = sanitizeFilename(inputName);
      const cleanCurrent = sanitizeFilename(currentBase);
      const escaped = cleanCurrent.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const m = cleanInput.match(new RegExp(`^${escaped}\\s+(\\d+)$`, 'i'));
      const counts = loadExportSaveCounts();
      if (m) {
        const parsed = Math.max(1, parseInt(m[1], 10) || 1);
        const existing = parseInt(counts[getExportCountKey(cleanCurrent, fmt)], 10) || 0;
        const saveNum = parsed <= existing ? existing + 1 : parsed;
        return { baseName: cleanCurrent, saveNum, fileName: `${cleanCurrent} ${saveNum}` };
      }
      const targetBase = cleanInput.toLowerCase() === cleanCurrent.toLowerCase() ? cleanCurrent : cleanInput;
      const existingCount = parseInt(counts[getExportCountKey(targetBase, fmt)], 10) || 0;
      if (existingCount > 0) {
        const nextNum = existingCount + 1;
        return { baseName: targetBase, saveNum: nextNum, fileName: `${targetBase} ${nextNum}` };
      }
      return { baseName: targetBase, saveNum: 1, fileName: targetBase };
    }

    function recordExportSaveCount(baseName, saveNum, fmt) {
      const counts = loadExportSaveCounts();
      const key = getExportCountKey(baseName, fmt);
      const prev = parseInt(counts[key], 10) || 0;
      counts[key] = Math.max(prev, saveNum);
      persistExportSaveCounts(counts);
    }

    function triggerBrowserDownload(blob, downloadName) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = downloadName;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }

    function openSaveModal(requireSelection = false) {
      if (!state.pages.length) { showToast('Add at least one page first'); return; }
      pruneSelectedPageIds();
      if (requireSelection && !state.selectedPageIds.size) {
        showToast('Select at least one page to Save PDF');
        return;
      }
      exportFileNameEdited = false;
      setExportFormat(state.exportFormat);
      document.getElementById('exportFileName').value = getNextExportFileName(state.pdfName, state.exportFormat);
      setExportPageFit(state.exportPageFit);
      updateExportHints();
      document.getElementById('saveModal').classList.remove('hidden');
    }

    function closeSaveModal() {
      document.getElementById('saveModal').classList.add('hidden');
    }

    function setExportFormat(fmt) {
      state.exportFormat = fmt;
      document.querySelectorAll('.export-fmt-btn').forEach(btn => {
        const active = btn.dataset.format === fmt;
        btn.className = active
          ? 'export-fmt-btn p-2.5 rounded-xl bg-indigo-600/15 border-2 border-indigo-500 text-left transition'
          : 'export-fmt-btn p-2.5 rounded-xl t-elevated border-2 text-left transition';
      });
      document.getElementById('exportPageFitWrap').classList.toggle('hidden', fmt !== 'pdf');
      if (!exportFileNameEdited) {
        const nameInput = document.getElementById('exportFileName');
        if (nameInput) nameInput.value = getNextExportFileName(state.pdfName, fmt);
      }
      updateExportHints();
    }

    function setExportQuality(q) {
      state.exportQuality = q;
      document.querySelectorAll('.export-qual-btn').forEach(btn => {
        const active = btn.dataset.quality === q;
        btn.className = active
          ? 'export-qual-btn py-2.5 px-2 rounded-xl bg-indigo-600 border border-indigo-500 text-white text-center transition'
          : 'export-qual-btn py-2.5 px-2 rounded-xl t-elevated border text-center transition';
      });
      updateExportHints();
    }

    function setExportPageFit(fit) {
      state.exportPageFit = fit;
      document.querySelectorAll('.export-fit-btn').forEach(btn => {
        const active = btn.dataset.fit === fit;
        btn.className = active
          ? 'export-fit-btn py-2 px-3 rounded-xl bg-indigo-600 border border-indigo-500 text-xs font-semibold text-white transition'
          : 'export-fit-btn py-2 px-3 rounded-xl t-elevated border text-xs font-semibold transition';
      });
      updateExportHints();
    }

    function getPagesToExport() {
      pruneSelectedPageIds();
      if (state.selectedPageIds.size > 0) {
        return state.pages.filter(p => state.selectedPageIds.has(p.id));
      }
      return state.pages;
    }

    function updateExportHints() {
      const exportPages = getPagesToExport();
      const count = exportPages.length;
      const isFilteredSelection = state.selectedPageIds.size > 0 && count < state.pages.length;
      const turbo = document.getElementById('exportTurboToggle')?.checked;
      document.getElementById('exportPageSummary').textContent = isFilteredSelection
        ? `${count} selected ${count === 1 ? 'page' : 'pages'} ready`
        : `${count} ${count === 1 ? 'page' : 'pages'} ready`;
      const sizeLabel = state.exportPageFit === 'a4' ? 'A4 Size • ' : '';
      document.getElementById('exportSpeedHint').textContent = state.exportFormat === 'pdf'
        ? `${sizeLabel}${turbo ? 'Turbo Fast-Path ON' : 'Standard compression'}`
        : `${state.exportFormat.toUpperCase()} ${count === 1 ? 'Image' : 'STORE ZIP'}`;
    }

    async function preparePageForExport(page, pageIdx, qCfg, turboMode, imageMime = 'image/jpeg', totalExportPages = state.pages.length) {
      const decoded = await decodeImageFast(page.baseSrc);
      try {
        const origW = decoded.width;
        const origH = decoded.height;
        const pnText = getFormattedPageNumber(pageIdx, totalExportPages);
        const hasFilters = !isDefaultAdjustments(page.adjustments);
        const isJpeg = page.baseSrc.startsWith('data:image/jpeg');
        const maxDim = Math.max(origW, origH);

        if (turboMode && imageMime === 'image/jpeg' && isJpeg && !hasFilters && !pnText && maxDim <= qCfg.maxDim) {
          return { imgData: page.baseSrc, width: origW, height: origH };
        }

        const scale = Math.min(qCfg.scale, qCfg.maxDim / Math.max(1, maxDim));
        const w = Math.max(1, Math.round(origW * scale));
        const h = Math.max(1, Math.round(origH * scale));

        if (!sharedExportCanvas) sharedExportCanvas = document.createElement('canvas');
        sharedExportCanvas.width = w;
        sharedExportCanvas.height = h;
        const ctx = sharedExportCanvas.getContext('2d', { willReadFrequently: page.adjustments.sharpness > 0 });
        if (!ctx) throw new Error('Unable to allocate export page buffer.');

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);

        if (hasFilters) {
          ctx.filter = getCssFilterString(page.adjustments);
          ctx.drawImage(decoded.drawable, 0, 0, w, h);
          ctx.filter = 'none';
          if (page.adjustments.darkness > 0) {
            ctx.fillStyle = `rgba(0, 0, 0, ${page.adjustments.darkness / 100})`;
            ctx.fillRect(0, 0, w, h);
          }
          if (page.adjustments.sharpness > 0) {
            applySharpenConvolution(ctx, w, h, page.adjustments.sharpness);
          }
        } else {
          ctx.drawImage(decoded.drawable, 0, 0, w, h);
        }

        if (pnText) {
          const pnFontSize = clampPageNumberFontSize(state.pageNumbers.fontSize);
          const fs = Math.max(8, Math.round(w * (pnFontSize / 720)));
          ctx.save();
          ctx.font = `600 ${fs}px Inter, sans-serif`;
          ctx.textAlign = state.pageNumbers.align;
          ctx.textBaseline = 'middle';
          const tx = state.pageNumbers.align === 'left' ? w * 0.05 : state.pageNumbers.align === 'right' ? w * 0.95 : w * 0.5;
          const drawPageNumText = y => {
            if (state.pageNumbers.whiteShadow !== false) {
              ctx.save();
              ctx.lineJoin = 'round';
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
              ctx.lineWidth = Math.max(2, Math.round(fs * 0.22));
              ctx.shadowColor = '#ffffff';
              ctx.shadowBlur = Math.max(3, Math.round(fs * 0.28));
              ctx.strokeText(pnText, tx, y);
              ctx.restore();
            }
            ctx.fillStyle = '#1e293b';
            ctx.fillText(pnText, tx, y);
          };
          if (state.pageNumbers.position === 'header' || state.pageNumbers.position === 'both') {
            drawPageNumText(Math.max(fs * 0.75, h * 0.04));
          }
          if (state.pageNumbers.position === 'footer' || state.pageNumbers.position === 'both') {
            drawPageNumText(Math.min(h - fs * 0.75, h * 0.96));
          }
          ctx.restore();
        }

        return {
          imgData: imageMime === 'image/png'
            ? sharedExportCanvas.toDataURL('image/png')
            : sharedExportCanvas.toDataURL('image/jpeg', qCfg.jpeg),
          width: w,
          height: h
        };
      } finally {
        if (decoded && decoded.close) {
          try { decoded.close(); } catch (_) {}
        }
      }
    }

    async function executeExport() {
      const rawInputName = sanitizeFilename(document.getElementById('exportFileName').value || state.pdfName);
      const { baseName, saveNum, fileName } = resolveExportBaseAndNum(rawInputName, state.pdfName, state.exportFormat);
      state.pdfName = baseName;
      updateWorkspaceUI();

      const exportPages = getPagesToExport();
      const turboMode = document.getElementById('exportTurboToggle').checked;
      const total = exportPages.length;
      if (!total) { showToast('Add at least one page first'); return; }
      const qualityMap = {
        sd:       { scale: 0.7,  jpeg: 0.68, maxDim: 1150 },
        standard: { scale: 1.0,  jpeg: 0.84, maxDim: 1650 },
        hd:       { scale: 1.35, jpeg: 0.92, maxDim: 2200 }
      };
      const baseQ = qualityMap[state.exportQuality] || qualityMap.standard;
      // Adapt ceiling automatically for very large multi-page PDFs (50-300+ pages) to prevent tab OOM crashes
      const q = total > 120
        ? { scale: Math.min(baseQ.scale, 0.85), jpeg: Math.min(baseQ.jpeg, 0.76), maxDim: Math.min(baseQ.maxDim, 1150) }
        : total > 45
          ? { scale: Math.min(baseQ.scale, 0.95), jpeg: Math.min(baseQ.jpeg, 0.82), maxDim: Math.min(baseQ.maxDim, 1400) }
          : baseQ;

      closeSaveModal();
      openProgressOverlay(
        state.exportFormat === 'pdf'
          ? (total > 45 ? 'Building Heavy PDF...' : 'Building PDF...')
          : `Creating ${state.exportFormat.toUpperCase()}...`,
        (turboMode || total > 45) ? 'Memory-safe Fast-Path active' : 'Processing pages...',
        true
      );

      try {
        if (state.exportFormat === 'pdf') {
          const JsPDFCtor = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
          if (!JsPDFCtor) throw new Error('jsPDF library is not available.');

          const compression = (turboMode || total > 40) ? 'FAST' : 'MEDIUM';
          const isA4 = state.exportPageFit === 'a4';
          let pdf = null;

          for (let i = 0; i < total; i++) {
            if (state.operationCancelled) break;
            updateProgressOverlay({ current: i + 1, total, subtitle: `Embedding page ${i + 1} of ${total}...` });

            const { imgData, width, height } = await preparePageForExport(exportPages[i], i, q, turboMode, 'image/jpeg', total);
            const orientation = width > height ? 'l' : 'p';

            if (isA4) {
              const a4W = orientation === 'l' ? 841.89 : 595.28;
              const a4H = orientation === 'l' ? 595.28 : 841.89;
              if (!pdf) pdf = new JsPDFCtor({ orientation, unit: 'pt', format: 'a4', compress: true });
              else pdf.addPage('a4', orientation);
              if (Math.abs((width / Math.max(1, height)) - (a4W / a4H)) < 0.01) {
                pdf.addImage(imgData, 'JPEG', 0, 0, a4W, a4H, undefined, compression);
              } else {
                const ratio = Math.min(a4W / width, a4H / height);
                const drawW = width * ratio, drawH = height * ratio;
                pdf.addImage(imgData, 'JPEG', (a4W - drawW) / 2, (a4H - drawH) / 2, drawW, drawH, undefined, compression);
              }
            } else {
              if (!pdf) pdf = new JsPDFCtor({ orientation, unit: 'px', format: [width, height], compress: true });
              else pdf.addPage([width, height], orientation);
              pdf.addImage(imgData, 'JPEG', 0, 0, width, height, undefined, compression);
            }
            if (total > 15 || i % 2 === 0) await yieldToMain();
          }

          if (!state.operationCancelled && pdf) {
            updateProgressOverlay({ subtitle: 'Finalizing PDF...', pct: 100 });
            await yieldToMain();
            try {
              const pdfBlob = pdf.output('blob');
              triggerBrowserDownload(pdfBlob, `${fileName}.pdf`);
            } catch (_) {
              pdf.save(`${fileName}.pdf`);
            }
            recordExportSaveCount(baseName, saveNum, 'pdf');
            const sec = ((performance.now() - progressStartTime) / 1000).toFixed(1);
            showToast(`Saved ${fileName}.pdf (${total} pages in ${sec}s)`);
          } else if (state.operationCancelled) {
            showToast('PDF export cancelled');
          }
        } else {
          const isPng = state.exportFormat === 'png';
          const mime = isPng ? 'image/png' : 'image/jpeg';
          const ext = isPng ? 'png' : 'jpg';

          if (total === 1) {
            updateProgressOverlay({ current: 1, total: 1, subtitle: `Preparing ${ext.toUpperCase()} image...`, pct: 70 });
            const { imgData } = await preparePageForExport(exportPages[0], 0, q, turboMode, mime, total);
            const res = await fetch(imgData);
            const blob = await res.blob();
            if (!state.operationCancelled) {
              triggerBrowserDownload(blob, `${fileName}.${ext}`);
              recordExportSaveCount(baseName, saveNum, state.exportFormat);
              showToast(`Saved ${fileName}.${ext}`);
            }
          } else {
            if (!window.JSZip) throw new Error('JSZip library is not available.');
            const zip = new window.JSZip();

            for (let i = 0; i < total; i++) {
              if (state.operationCancelled) break;
              updateProgressOverlay({ current: i + 1, total, subtitle: `Adding ${ext.toUpperCase()} ${i + 1}...`, pct: Math.round(((i + 1) / total) * 85) });
              const { imgData } = await preparePageForExport(exportPages[i], i, q, turboMode, mime, total);
              zip.file(`${fileName}_page_${String(i + 1).padStart(3, '0')}.${ext}`, imgData.split(',')[1], {
                base64: true,
                compression: 'STORE'
              });
              if (i % 4 === 0) await yieldToMain();
            }

            if (!state.operationCancelled) {
              updateProgressOverlay({ subtitle: 'Packaging ZIP...', pct: 90 });
              const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' }, meta => {
                updateProgressOverlay({ subtitle: 'Packaging ZIP...', pct: 85 + Math.round(meta.percent * 0.15) });
              });
              if (!state.operationCancelled) {
                triggerBrowserDownload(blob, `${fileName}_images.zip`);
                recordExportSaveCount(baseName, saveNum, state.exportFormat);
                const sec = ((performance.now() - progressStartTime) / 1000).toFixed(1);
                showToast(`Saved ${fileName}_images.zip (${total} ${ext.toUpperCase()} images in ${sec}s)`);
              }
            } else {
              showToast('ZIP export cancelled');
            }
          }
        }
      } catch (err) {
        console.error('Export error:', err);
        showToast(err.message || 'Export failed.');
      } finally {
        if (sharedExportCanvas) {
          freeCanvas(sharedExportCanvas);
          sharedExportCanvas = null;
        }
        closeProgressOverlay();
      }
    }

    // =========================================================================
    // 13. OUTWARD/INWARD ZOOM, SWIPE GESTURES, KEYBOARD & INITIALIZATION
    // =========================================================================
    let isPageTransitioning = false;

    async function animatePageSwitch(direction) {
      const nextIdx = state.activePageIndex + direction;
      if (nextIdx < 0 || nextIdx >= state.pages.length) return;

      const pageCard = document.getElementById('viewerPageCard');
      if (!pageCard) {
        navigatePage(direction);
        return;
      }

      isPageTransitioning = true;
      try {
        resetViewerZoom(false);
        const exitX = direction > 0 ? '-105%' : '105%';
        const enterX = direction > 0 ? '42%' : '-42%';

        pageCard.style.transition = 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease';
        pageCard.style.transform = `translateX(${exitX})`;
        pageCard.style.opacity = '0';

        await new Promise(resolve => setTimeout(resolve, 185));

        state.activePageIndex = nextIdx;
        await renderActiveViewerPage(true);

        pageCard.style.transition = 'none';
        pageCard.style.transform = `translateX(${enterX})`;
        pageCard.style.opacity = '0.2';

        void pageCard.offsetWidth;

        pageCard.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease';
        pageCard.style.transform = 'translateX(0px)';
        pageCard.style.opacity = '1';

        await new Promise(resolve => setTimeout(resolve, 230));
      } finally {
        pageCard.style.transition = '';
        pageCard.style.transform = '';
        pageCard.style.opacity = '1';
        isPageTransitioning = false;
      }
    }

    function initViewerZoomEdges() {
      const hintEl = document.getElementById('viewerDragHint');
      const bindEdge = (el, side) => {
        if (!el) return;
        let dragging = false;
        let startX = 0;
        let startScale = 1;

        el.addEventListener('pointerdown', e => {
          if (eraserState.active || cropState.active || isPageTransitioning) return;
          e.preventDefault();
          e.stopPropagation();
          dragging = true;
          startX = e.clientX;
          startScale = viewerZoomState.scale;
          el.classList.add('edge-active');
          try { el.setPointerCapture(e.pointerId); } catch (_) {}
        });

        el.addEventListener('pointermove', e => {
          if (!dragging || eraserState.active || cropState.active) return;
          e.preventDefault();
          e.stopPropagation();

          const dx = e.clientX - startX;
          // Outward drag = Zoom In (Left edge dragged left OR Right edge dragged right)
          // Inward drag  = Zoom Out (Left edge dragged right OR Right edge dragged left)
          const outwardDelta = side === 'left' ? -dx : dx;
          const nextScale = startScale + outwardDelta / 120;
          setViewerZoom(nextScale, false);

          if (hintEl) {
            const pct = Math.round(viewerZoomState.scale * 100);
            hintEl.textContent = outwardDelta >= 0 ? `Zoom In • ${pct}%` : `Zoom Out • ${pct}%`;
            hintEl.classList.remove('hidden');
          }
        });

        const endEdge = e => {
          if (!dragging) return;
          dragging = false;
          el.classList.remove('edge-active');
          try { el.releasePointerCapture(e.pointerId); } catch (_) {}
          if (hintEl) hintEl.classList.add('hidden');
        };

        el.addEventListener('pointerup', endEdge);
        el.addEventListener('pointercancel', endEdge);
      };

      bindEdge(document.getElementById('zoomEdgeLeft'), 'left');
      bindEdge(document.getElementById('zoomEdgeRight'), 'right');
    }

    function initViewerGestures() {
      const stage = document.getElementById('viewerStage');
      const pageCard = document.getElementById('viewerPageCard');
      const hintEl = document.getElementById('viewerDragHint');

      // Track multiple pointers for 2-finger outward/inward pinch-to-zoom
      const activePointers = new Map();
      let isPinching = false;
      let startPinchDist = 0;
      let startPinchScale = 1;

      let activePointerId = null;
      let startX = 0;
      let startY = 0;
      let startPanX = 0;
      let startPanY = 0;
      let startTime = 0;
      let currentDx = 0;
      let isDragging = false;
      let isPanning = false;
      let lastTapTime = 0;

      const hideHint = () => {
        if (hintEl) hintEl.classList.add('hidden');
      };

      const getPinchDistance = () => {
        const pts = Array.from(activePointers.values());
        if (pts.length < 2) return 0;
        return Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      };

      const springBack = () => {
        hideHint();
        applyViewerZoomTransform(true);
      };

      stage.addEventListener('pointerdown', e => {
        if (eraserState.active || cropState.active || isPageTransitioning) return;
        if (e.target.closest('button') || e.target.closest('.pdf-zoom-edge')) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;

        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        try { stage.setPointerCapture(e.pointerId); } catch (_) {}

        // 2-finger pinch gesture: drag outward left/right = Zoom In, inward left/right = Zoom Out
        if (activePointers.size === 2) {
          isPinching = true;
          isDragging = false;
          isPanning = false;
          stage.classList.remove('is-dragging');
          startPinchDist = Math.max(10, getPinchDistance());
          startPinchScale = viewerZoomState.scale;
          return;
        }

        if (activePointers.size > 2) return;

        // Single-pointer double-tap / double-click quick zoom toggle
        const now = performance.now();
        if (now - lastTapTime < 280) {
          lastTapTime = 0;
          if (viewerZoomState.scale > 1.05) resetViewerZoom(true);
          else setViewerZoom(2.0, true);
          return;
        }
        lastTapTime = now;

        activePointerId = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;
        startPanX = viewerZoomState.panX;
        startPanY = viewerZoomState.panY;
        startTime = now;
        currentDx = 0;

        if (viewerZoomState.scale > 1.01) {
          isPanning = true;
          isDragging = false;
          stage.classList.add('is-dragging');
        } else {
          isDragging = true;
          isPanning = false;
          stage.classList.add('is-dragging');
          pageCard.style.transition = 'none';
        }
      });

      stage.addEventListener('pointermove', e => {
        if (eraserState.active || cropState.active) return;
        if (activePointers.has(e.pointerId)) {
          activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }

        // Active 2-finger outward/inward pinch zoom
        if (isPinching && activePointers.size >= 2) {
          const dist = getPinchDistance();
          const ratio = dist / startPinchDist;
          const nextScale = startPinchScale * ratio;
          setViewerZoom(nextScale, false);
          if (hintEl) {
            const pct = Math.round(viewerZoomState.scale * 100);
            hintEl.textContent = ratio >= 1 ? `Zoom In • ${pct}%` : `Zoom Out • ${pct}%`;
            hintEl.classList.remove('hidden');
          }
          return;
        }

        // Panning when zoomed in
        if (isPanning && e.pointerId === activePointerId) {
          viewerZoomState.panX = startPanX + (e.clientX - startX);
          viewerZoomState.panY = startPanY + (e.clientY - startY);
          applyViewerZoomTransform(false);
          return;
        }

        // Single-pointer page swipe when at 100% zoom
        if (!isDragging || e.pointerId !== activePointerId) return;

        const rawDx = e.clientX - startX;
        currentDx = rawDx;

        const hasPrev = state.activePageIndex > 0;
        const hasNext = state.activePageIndex < state.pages.length - 1;
        const atBoundary = (rawDx > 0 && !hasPrev) || (rawDx < 0 && !hasNext);

        const visualDx = atBoundary ? rawDx * 0.25 : rawDx;
        const opacity = atBoundary
          ? 1 - Math.min(0.12, Math.abs(visualDx) / 500)
          : 1 - Math.min(0.35, Math.abs(visualDx) / 550);

        pageCard.style.transform = `translate3d(${visualDx}px, 0, 0) scale(1)`;
        pageCard.style.opacity = String(opacity);

        if (hintEl) {
          if (rawDx <= -40 && hasNext) {
            hintEl.textContent = 'Next Page →';
            hintEl.classList.remove('hidden');
          } else if (rawDx >= 40 && hasPrev) {
            hintEl.textContent = '← Previous Page';
            hintEl.classList.remove('hidden');
          } else {
            hintEl.classList.add('hidden');
          }
        }
      });

      const finishPointer = e => {
        activePointers.delete(e.pointerId);
        try { stage.releasePointerCapture(e.pointerId); } catch (_) {}

        if (isPinching) {
          if (activePointers.size < 2) {
            isPinching = false;
            hideHint();
          }
          return;
        }

        if (isPanning && e.pointerId === activePointerId) {
          isPanning = false;
          activePointerId = null;
          stage.classList.remove('is-dragging');
          applyViewerZoomTransform(true);
          return;
        }

        if (!isDragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;

        isDragging = false;
        stage.classList.remove('is-dragging');
        activePointerId = null;
        hideHint();

        if (eraserState.active || cropState.active) {
          springBack();
          return;
        }

        const elapsed = Math.max(1, performance.now() - startTime);
        const velocity = Math.abs(currentDx) / elapsed;
        const passedThreshold = Math.abs(currentDx) >= 55 || (Math.abs(currentDx) >= 24 && velocity >= 0.45);

        const hasPrev = state.activePageIndex > 0;
        const hasNext = state.activePageIndex < state.pages.length - 1;

        if (passedThreshold && currentDx < 0 && hasNext) {
          animatePageSwitch(1);
        } else if (passedThreshold && currentDx > 0 && hasPrev) {
          animatePageSwitch(-1);
        } else {
          springBack();
        }
      };

      stage.addEventListener('pointerup', finishPointer);
      stage.addEventListener('pointercancel', finishPointer);

      // Smooth mouse wheel / trackpad pinch zoom
      stage.addEventListener('wheel', e => {
        if (eraserState.active || cropState.active) return;
        e.preventDefault();
        const delta = -e.deltaY * (e.ctrlKey ? 0.01 : 0.0025);
        setViewerZoom(viewerZoomState.scale + delta, false);
      }, { passive: false });
    }

    function closeTopmostModal() {
      const modalOrder = [
        ['editPdfModal', closeEditPdfModal],
        ['cameraModal', closeCameraModal],
        ['renameModal', closeRenameModal],
        ['pageNumberModal', closePageNumberModal],
        ['templateModal', closeTemplateModal],
        ['saveModal', closeSaveModal]
      ];
      for (const [id, fn] of modalOrder) {
        const el = document.getElementById(id);
        if (el && !el.classList.contains('hidden')) {
          fn();
          return true;
        }
      }
      if (cropState.active) {
        exitCropMode(true);
        return true;
      }
      if (eraserState.active) {
        exitEraserMode(true);
        return true;
      }
      return false;
    }

    function initGlobalListeners() {
      document.addEventListener('click', e => {
        const menu = document.getElementById('threeDotsMenu');
        if (!menu.classList.contains('hidden') && !e.target.closest('#threeDotsMenu') && !e.target.closest('#threeDotsBtn')) {
          closeThreeDotsMenu();
        }
      });

      const ws = document.getElementById('workspaceView');
      const dropZone = document.getElementById('emptyDropZone');
      const setDropHighlight = active => {
        if (!dropZone) return;
        dropZone.classList.toggle('border-indigo-500', active);
        dropZone.classList.toggle('bg-indigo-500/10', active);
        dropZone.classList.toggle('scale-[1.01]', active);
      };
      ws.addEventListener('dragover', e => {
        if (isDraggingCard) return;
        if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          setDropHighlight(true);
        }
      });
      ws.addEventListener('dragleave', e => {
        if (e.target === ws || !ws.contains(e.relatedTarget)) {
          setDropHighlight(false);
        }
      });
      ws.addEventListener('drop', e => {
        setDropHighlight(false);
        if (isDraggingCard) return;
        const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
        if (files.length) {
          e.preventDefault();
          importFilesList(files);
        }
      });

      document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
          if (closeTopmostModal()) return;
        }
        const viewerOpen = !document.getElementById('viewerView').classList.contains('hidden');
        const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
        if (!viewerOpen || eraserState.active || cropState.active || tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key === 'ArrowRight') navigatePage(1);
        if (e.key === 'ArrowLeft') navigatePage(-1);
        if (e.key === '+' || e.key === '=') setViewerZoom(viewerZoomState.scale + 0.25, true);
        if (e.key === '-') setViewerZoom(viewerZoomState.scale - 0.25, true);
        if (e.key === '0') resetViewerZoom(true);
      });
    }

    document.addEventListener('DOMContentLoaded', () => {
      initTheme();
      initCameraControls();
      initEditTextControls();
      initEraserPointerEvents();
      initCropPointerEvents();
      initViewerZoomEdges();
      initViewerGestures();
      initViewerStageObserver();
      initGlobalListeners();
      const wsHeader = document.getElementById('workspaceHeader');
      if (wsHeader && typeof ResizeObserver === 'function') {
        new ResizeObserver(() => syncWorkspaceHeaderOffset()).observe(wsHeader);
      }
      window.addEventListener('resize', syncWorkspaceHeaderOffset);
      updateWorkspaceUI();
      requestAnimationFrame(syncWorkspaceHeaderOffset);
    });