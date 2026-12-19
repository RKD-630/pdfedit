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

    const CROP_RATIOS = {
      original: null,
      a4: 210 / 297,
      letter: 8.5 / 11,
      '1:1': 1,
      '4:3': 4 / 3,
      '3:4': 3 / 4,
      '16:9': 16 / 9,
      '9:16': 9 / 16,
      idcard: 85.6 / 53.98
    };

    const DEFAULT_PDF_NAME = 'RK pdf file';

    const state = {
      pdfName: DEFAULT_PDF_NAME,
      layoutMode: 'grid',
      pages: [],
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
      cameraTorchOn: false,
      cameraGridVisible: false,
      cameraRatio: 'full',
      cameraZoom: 0.9,
      cameraDigitalZoom: 0.9,
      cameraFocusMode: 'auto',
      cameraFocusLevel: 0.5,
      cameraFocusHwSupported: false,
      cameraMaxClarityFilter: '',
      pageNumbers: {
        enabled: false,
        position: 'footer',
        align: 'center',
        start: 1,
        format: 'simple',
        fontSize: 16,
        skipFront: false,
        skipLast: false
      },
      crop: {
        sourceImg: null,
        rawCanvas: null,
        previewRawCanvas: null,
        previewCache: {},
        fromCamera: false,
        rotation: 0,
        ratioKey: 'original',
        aspectRatio: null,
        enhanceMode: 'crystal',
        corners: {
          tl: { x: 0, y: 0 },
          tr: { x: 1, y: 0 },
          br: { x: 1, y: 1 },
          bl: { x: 0, y: 1 }
        },
        activeHandle: null,
        isMovingBox: false,
        moveStartPtr: null,
        moveStartCorners: null,
        startRect: null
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
      if (!state.notificationsEnabled) {
        clearTimeout(toastTimer);
        if (toast) {
          toast.classList.add('hidden');
          toast.classList.remove('flex');
        }
        return;
      }
      document.getElementById('toastMsg').textContent = msg;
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
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsArrayBuffer(file);
      });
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

    const MIN_CAMERA_ZOOM = 0.05;
    const MAX_CAMERA_ZOOM = 3.0;
    const DEFAULT_CAMERA_ZOOM = 0.9;
    const CAMERA_ZOOM_STEPS = [0.9, 1.0, 1.5, 2.0, 3.0, 0.05, 0.25, 0.6];
    const CAMERA_RATIO_OPTIONS = [
      { key: 'full', label: 'Full Screen', cssAspect: 'auto', ratio: null },
      { key: 'a4', label: 'A4 Scanner', cssAspect: '210 / 297', ratio: 210 / 297 },
      { key: '9:16', label: '9:16 Scanner', cssAspect: '9 / 16', ratio: 9 / 16 },
      { key: '9:18', label: '9:18 Scanner', cssAspect: '9 / 18', ratio: 9 / 18 },
      { key: '9:20', label: '9:20 Scanner', cssAspect: '9 / 20', ratio: 9 / 20 },
      { key: '9:21', label: '9:21 Scanner', cssAspect: '9 / 21', ratio: 9 / 21 }
    ];
    let cameraZoomHwBusy = false;
    let cameraZoomHwPending = null;
    let cameraZoomSuppressClick = false;
    let cameraFocusHwBusy = false;
    let cameraFocusHwPending = null;
    let cameraFocusReticleTimer = null;
    let cameraFocusMaxSettleTimer = null;
    let cameraScanHintTimer = null;

    function getCameraIdleHint() {
      if (state.cameraRatio === 'full') return 'Full Screen Scanner • 2× tap max focus';
      return state.cameraRatio === 'a4'
        ? 'Ready to scan A4 • 2× tap max focus'
        : 'Ready to scan document';
    }

    function resetCameraScanHint() {
      clearTimeout(cameraScanHintTimer);
      cameraScanHintTimer = null;
      const hintEl = document.getElementById('cameraScanHint');
      if (hintEl && !isCapturingCamera) hintEl.textContent = getCameraIdleHint();
    }

    function flashCameraScanHint(text, ms = 1200) {
      const hintEl = document.getElementById('cameraScanHint');
      if (!hintEl || isCapturingCamera) return;
      hintEl.textContent = text;
      clearTimeout(cameraScanHintTimer);
      cameraScanHintTimer = setTimeout(() => {
        cameraScanHintTimer = null;
        if (!isCapturingCamera) hintEl.textContent = getCameraIdleHint();
      }, ms);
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
      if (pctEl) pctEl.textContent = isMax ? 'Max' : isManual ? `${pct}%` : 'Auto';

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
              if (modes.includes('single-shot')) adv.focusMode = 'single-shot';
              else if (modes.includes('continuous')) adv.focusMode = 'continuous';
              if (poi) adv.pointsOfInterest = poi;
              if (Object.keys(adv).length) {
                await track.applyConstraints({ advanced: [adv] });
              }
            } else if (req.mode === 'max') {
              // Force optical lens AF re-sweep & lock on target point for maximum clarity
              if (modes.includes('single-shot')) {
                const adv = { focusMode: 'single-shot' };
                if (poi) adv.pointsOfInterest = poi;
                await track.applyConstraints({ advanced: [adv] });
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
      flashCameraScanHint('Auto Focus Active', 1200);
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

    function getActiveCameraRatioOption() {
      return CAMERA_RATIO_OPTIONS.find(o => o.key === state.cameraRatio) || CAMERA_RATIO_OPTIONS[0];
    }

    function syncCameraRatioUI() {
      const opt = getActiveCameraRatioOption();
      const labelEl = document.getElementById('cameraRatioLabel');
      if (labelEl) labelEl.textContent = opt.label;

      const modal = document.getElementById('cameraModal');
      const shell = document.getElementById('cameraShell');
      const stage = document.getElementById('cameraScannerStage');
      const box = document.getElementById('cameraScannerBox');
      const topBar = document.getElementById('cameraTopBar');
      const bottomDock = document.getElementById('cameraBottomDock');
      const isFullScreenMode = opt.key === 'full';

      if (modal) {
        modal.style.padding = isFullScreenMode ? '0' : '';
      }

      if (shell) {
        if (isFullScreenMode) {
          shell.style.width = '100%';
          shell.style.height = '100%';
          shell.style.maxWidth = 'none';
          shell.style.maxHeight = 'none';
          shell.style.borderRadius = '0';
          shell.style.borderWidth = '0';
          shell.style.aspectRatio = '';
        } else {
          shell.style.width = '';
          shell.style.height = '';
          shell.style.maxWidth = '';
          shell.style.maxHeight = '';
          shell.style.borderRadius = '';
          shell.style.borderWidth = '';
          const isDesktopViewport = window.innerWidth >= 768 && window.innerHeight >= 620;
          shell.style.aspectRatio = isDesktopViewport ? opt.cssAspect : '';
        }
      }

      if (stage && box) {
        if (opt.key === 'a4' && shell) {
          const shellRect = shell.getBoundingClientRect();
          if (shellRect.height > 0) {
            const topRect = topBar && topBar.getBoundingClientRect();
            const botRect = bottomDock && bottomDock.getBoundingClientRect();
            const topInset = topRect && topRect.height ? Math.max(10, topRect.bottom - shellRect.top + 6) : 60;
            const botInset = botRect && botRect.height ? Math.max(10, shellRect.bottom - botRect.top + 6) : 148;
            stage.style.top = `${Math.round(topInset)}px`;
            stage.style.bottom = `${Math.round(botInset)}px`;
          }
          box.style.boxShadow = '';
        } else {
          stage.style.top = '';
          stage.style.bottom = '';
          box.style.boxShadow = '';
        }

        if (isFullScreenMode || !opt.ratio) {
          box.style.width = '100%';
          box.style.height = '100%';
        } else {
          const sRect = stage.getBoundingClientRect();
          if (sRect.width > 0 && sRect.height > 0) {
            const boxW = Math.min(sRect.width, sRect.height * opt.ratio);
            const boxH = Math.min(sRect.height, boxW / opt.ratio);
            box.style.width = `${Math.round(boxW)}px`;
            box.style.height = `${Math.round(boxH)}px`;
          }
        }
      }
      resetCameraScanHint();
      syncCameraZoomUI();
    }

    function cycleCameraRatio() {
      const idx = CAMERA_RATIO_OPTIONS.findIndex(o => o.key === state.cameraRatio);
      const next = CAMERA_RATIO_OPTIONS[(idx + 1) % CAMERA_RATIO_OPTIONS.length];
      state.cameraRatio = next.key;
      syncCameraRatioUI();
    }

    function clampCameraZoom(val) {
      const n = Number(val);
      if (!Number.isFinite(n)) return DEFAULT_CAMERA_ZOOM;
      const clamped = Math.max(MIN_CAMERA_ZOOM, Math.min(MAX_CAMERA_ZOOM, n));
      return Math.round(clamped * 100) / 100;
    }

    function computeDigitalZoomForRender(targetZoom, track) {
      let hwActual = 1;
      if (track && typeof track.getCapabilities === 'function' && typeof track.getSettings === 'function') {
        try {
          const caps = track.getCapabilities();
          const settings = track.getSettings();
          if (caps && caps.zoom && typeof settings.zoom === 'number' && settings.zoom > 0) {
            hwActual = settings.zoom;
          }
        } catch (_) {}
      }
      return Math.max(MIN_CAMERA_ZOOM, targetZoom / hwActual);
    }

    function syncCameraZoomUI() {
      const zoom = clampCameraZoom(state.cameraZoom ?? DEFAULT_CAMERA_ZOOM);
      const pct = Math.round(zoom * 100);
      const btn = document.getElementById('cameraZoomBtn');
      if (btn) {
        btn.textContent = `${pct}%`;
        btn.className = pct !== 100
          ? 'px-3 py-1.5 rounded-xl bg-emerald-500/25 border border-emerald-400/60 text-emerald-200 text-xs font-bold whitespace-nowrap shrink-0 backdrop-blur-sm transition'
          : 'px-3 py-1.5 rounded-xl bg-black/55 hover:bg-black/75 border border-white/20 text-slate-200 text-xs font-semibold whitespace-nowrap shrink-0 backdrop-blur-sm transition';
      }

      const dragLabel = document.getElementById('cameraZoomDragLabel');
      const dragSlider = document.getElementById('cameraZoomDragBtn');
      const trackFill = document.getElementById('cameraZoomTrackFill');
      if (dragLabel) dragLabel.textContent = `${pct}%`;
      if (dragSlider) dragSlider.setAttribute('aria-valuenow', String(pct));
      if (trackFill) {
        const normPct = Math.max(0, Math.min(100, ((zoom - MIN_CAMERA_ZOOM) / (MAX_CAMERA_ZOOM - MIN_CAMERA_ZOOM)) * 100));
        trackFill.style.left = `${(50 - normPct / 2).toFixed(2)}%`;
        trackFill.style.width = `${normPct.toFixed(1)}%`;
      }

      const video = document.getElementById('cameraVideo');
      const shell = document.getElementById('cameraShell');
      if (video) {
        const dz = state.cameraDigitalZoom || 1;
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const rect = shell && shell.getBoundingClientRect();
        if (vw && vh && rect && rect.width && rect.height) {
          const coverScale = Math.max(rect.width / vw, rect.height / vh);
          // Keep full mobile portrait width covered even when zoomed out (< 100%)
          const isPortraitStream = vw <= vh;
          const minScale = isPortraitStream ? (rect.width / vw) : coverScale;
          const previewScaleRatio = dz < 1
            ? Math.max(minScale / coverScale, dz)
            : dz;
          video.style.width = `${(vw * coverScale).toFixed(2)}px`;
          video.style.height = `${(vh * coverScale).toFixed(2)}px`;
          video.style.maxWidth = 'none';
          video.style.maxHeight = 'none';
          video.style.left = '50%';
          video.style.top = '50%';
          video.style.right = 'auto';
          video.style.bottom = 'auto';
          video.style.objectFit = 'fill';
          video.style.transformOrigin = 'center center';
          video.style.transform = `translate(-50%, -50%) scale(${previewScaleRatio.toFixed(4)})`;
        } else {
          video.style.width = '';
          video.style.height = '';
          video.style.maxWidth = '';
          video.style.maxHeight = '';
          video.style.left = '';
          video.style.top = '';
          video.style.right = '';
          video.style.bottom = '';
          video.style.objectFit = '';
          video.style.transformOrigin = 'center center';
          video.style.transform = Math.abs(dz - 1) > 0.005 ? `scale(${dz})` : '';
        }
      }
    }

    async function flushPendingHardwareCameraZoom() {
      if (cameraZoomHwBusy) return;
      cameraZoomHwBusy = true;
      try {
        while (cameraZoomHwPending !== null) {
          const z = cameraZoomHwPending;
          cameraZoomHwPending = null;
          const track = state.cameraStream && state.cameraStream.getVideoTracks()[0];
          if (!track || typeof track.getCapabilities !== 'function' || typeof track.applyConstraints !== 'function' || typeof track.getSettings !== 'function') {
            continue;
          }
          try {
            const caps = track.getCapabilities();
            const before = track.getSettings();
            if (caps && caps.zoom && typeof before.zoom === 'number') {
              const hwTarget = Math.min(caps.zoom.max, Math.max(caps.zoom.min, z));
              await track.applyConstraints({ advanced: [{ zoom: hwTarget }] });
              if (state.cameraStream?.getVideoTracks()[0] === track) {
                state.cameraDigitalZoom = computeDigitalZoomForRender(state.cameraZoom, track);
                syncCameraZoomUI();
              }
            }
          } catch (_) {
            state.cameraDigitalZoom = clampCameraZoom(state.cameraZoom);
            syncCameraZoomUI();
          }
        }
      } finally {
        cameraZoomHwBusy = false;
      }
    }

    function setCameraZoom(targetZoom = DEFAULT_CAMERA_ZOOM) {
      const z = clampCameraZoom(targetZoom);
      state.cameraZoom = z;
      const track = state.cameraStream && state.cameraStream.getVideoTracks()[0];
      state.cameraDigitalZoom = computeDigitalZoomForRender(z, track);
      syncCameraZoomUI();
      if (track) {
        cameraZoomHwPending = z;
        flushPendingHardwareCameraZoom();
      }
    }

    async function applyCameraZoom(targetZoom = DEFAULT_CAMERA_ZOOM) {
      setCameraZoom(targetZoom);
    }

    function nudgeCameraZoom(delta) {
      setCameraZoom((state.cameraZoom ?? DEFAULT_CAMERA_ZOOM) + delta);
    }

    function onCameraZoomStepClick(delta) {
      if (cameraZoomSuppressClick) return;
      nudgeCameraZoom(delta);
    }

    async function cycleCameraZoom() {
      const cur = state.cameraZoom ?? DEFAULT_CAMERA_ZOOM;
      const idx = CAMERA_ZOOM_STEPS.findIndex(v => Math.abs(v - cur) < 0.05);
      const next = CAMERA_ZOOM_STEPS[(idx + 1) % CAMERA_ZOOM_STEPS.length];
      await applyCameraZoom(next);
    }

    function initCameraZoomControls() {
      const ctrl = document.getElementById('cameraZoomControl');
      const dragBtn = document.getElementById('cameraZoomDragBtn');
      const dragLabel = document.getElementById('cameraZoomDragLabel');
      const shell = document.getElementById('cameraShell');
      const hintEl = document.getElementById('cameraScanHint');

      const updateZoomFeedback = (nextZoom, outwardDelta) => {
        const pct = Math.round(nextZoom * 100);
        const dirText = outwardDelta < 0 ? `Zoom Out • ${pct}%` : `Zoom In • ${pct}%`;
        if (dragLabel) dragLabel.textContent = outwardDelta < 0 ? `Out ${pct}%` : `In ${pct}%`;
        if (hintEl) hintEl.textContent = dirText;
      };
      const resetZoomFeedback = () => {
        syncCameraZoomUI();
        resetCameraScanHint();
      };

      // 1. On-screen Zoom Control: symmetric inward toward center = Zoom Out, outward = Zoom In + 2-finger pinch
      if (ctrl) {
        const ctrlPointers = new Map();
        let dragging = false;
        let moved = false;
        let isPinching = false;
        let startX = 0;
        let startSide = 'right';
        let startZoom = DEFAULT_CAMERA_ZOOM;
        let startPinchDist = 0;
        let activePtrId = null;

        ctrl.addEventListener('pointerdown', e => {
          ctrlPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (ctrlPointers.size >= 2) {
            isPinching = true;
            dragging = false;
            moved = true;
            const pts = Array.from(ctrlPointers.values());
            startPinchDist = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
            startZoom = state.cameraZoom ?? DEFAULT_CAMERA_ZOOM;
            return;
          }
          dragging = true;
          moved = false;
          startX = e.clientX;
          startZoom = state.cameraZoom ?? DEFAULT_CAMERA_ZOOM;
          activePtrId = e.pointerId;
          const refRect = (dragBtn || ctrl).getBoundingClientRect();
          const centerX = refRect.left + refRect.width / 2;
          startSide = e.clientX < centerX ? 'left' : 'right';
        });

        window.addEventListener('pointermove', e => {
          if (ctrlPointers.has(e.pointerId)) {
            ctrlPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }
          if (isPinching && ctrlPointers.size >= 2) {
            if (e.cancelable) e.preventDefault();
            const pts = Array.from(ctrlPointers.values());
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            const delta = dist - startPinchDist;
            const nextZoom = clampCameraZoom(startZoom + delta / 90);
            setCameraZoom(nextZoom);
            updateZoomFeedback(nextZoom, delta);
            return;
          }
          if (!dragging || e.pointerId !== activePtrId) return;
          const dx = e.clientX - startX;
          if (!moved && Math.abs(dx) <= 4) return;
          moved = true;
          if (e.cancelable) e.preventDefault();
          // Both sides: drag inward toward center = Zoom Out (5%), drag outward = Zoom In (300%)
          const outwardDelta = startSide === 'left' ? -dx : dx;
          const nextZoom = clampCameraZoom(startZoom + outwardDelta / 75);
          setCameraZoom(nextZoom);
          updateZoomFeedback(nextZoom, outwardDelta);
        });

        const endCtrlPtr = e => {
          ctrlPointers.delete(e.pointerId);
          if (isPinching && ctrlPointers.size < 2) {
            isPinching = false;
            cameraZoomSuppressClick = true;
            setTimeout(() => { cameraZoomSuppressClick = false; }, 60);
            resetZoomFeedback();
          }
          if (!dragging || (activePtrId !== null && e.pointerId !== activePtrId)) return;
          dragging = false;
          activePtrId = null;
          if (moved) {
            cameraZoomSuppressClick = true;
            setTimeout(() => { cameraZoomSuppressClick = false; }, 60);
            resetZoomFeedback();
          }
        };

        window.addEventListener('pointerup', endCtrlPtr);
        window.addEventListener('pointercancel', endCtrlPtr);

        if (dragBtn) {
          dragBtn.addEventListener('dblclick', e => {
            e.preventDefault();
            setCameraZoom(DEFAULT_CAMERA_ZOOM);
          });
        }
      }

      // 2. Left & Right Edge Zoom Drag Handles on Camera Viewfinder
      const bindEdgeZoom = (el, side) => {
        if (!el) return;
        let dragging = false;
        let startX = 0;
        let startZoom = DEFAULT_CAMERA_ZOOM;

        el.addEventListener('pointerdown', e => {
          e.preventDefault();
          e.stopPropagation();
          dragging = true;
          startX = e.clientX;
          startZoom = state.cameraZoom ?? DEFAULT_CAMERA_ZOOM;
          el.classList.add('edge-active');
          try { el.setPointerCapture(e.pointerId); } catch (_) {}
        });

        el.addEventListener('pointermove', e => {
          if (!dragging) return;
          if (e.cancelable) e.preventDefault();
          e.stopPropagation();
          const dx = e.clientX - startX;
          const outwardDelta = side === 'left' ? -dx : dx;
          const nextZoom = clampCameraZoom(startZoom + outwardDelta / 90);
          setCameraZoom(nextZoom);
          updateZoomFeedback(nextZoom, outwardDelta);
        });

        const endEdge = e => {
          if (!dragging) return;
          dragging = false;
          el.classList.remove('edge-active');
          try { el.releasePointerCapture(e.pointerId); } catch (_) {}
          resetZoomFeedback();
        };

        el.addEventListener('pointerup', endEdge);
        el.addEventListener('pointercancel', endEdge);
      };
      bindEdgeZoom(document.getElementById('cameraZoomEdgeLeft'), 'left');
      bindEdgeZoom(document.getElementById('cameraZoomEdgeRight'), 'right');

      // 3. Vertical Focus Drag Slider + Viewfinder 1-Finger Drag Up/Down Focus + 2-Finger Pinch Zoom
      const focusTrack = document.getElementById('cameraFocusTrack');
      const updateFocusHint = level => {
        const pct = Math.round(clampCameraFocusLevel(level) * 100);
        if (hintEl) hintEl.textContent = `Focus • ${pct}%`;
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
          // Also allow jumping smoothly to touched track ratio or dragging vertically from current level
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
          // Drag up (dy < 0) increases focus; drag down (dy > 0) decreases focus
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
        const shellPointers = new Map();
        let pinchActive = false;
        let pinchStartDist = 0;
        let pinchStartZoom = DEFAULT_CAMERA_ZOOM;
        let focusDrag = null;
        let lastTap = { time: 0, x: 0, y: 0 };
        let lastMaxFocusAt = 0;

        shell.addEventListener('pointerdown', e => {
          if (e.target.closest('button, label, #cameraTopBar, #cameraZoomControl, #cameraFocusControl, #cameraErrorBox, .pdf-zoom-edge')) return;
          shellPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (shellPointers.size >= 2) {
            pinchActive = true;
            focusDrag = null;
            const pts = Array.from(shellPointers.values());
            pinchStartDist = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
            pinchStartZoom = state.cameraZoom ?? DEFAULT_CAMERA_ZOOM;
            return;
          }
          focusDrag = {
            ptrId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            startFocus: clampCameraFocusLevel(state.cameraFocusLevel ?? 0.5),
            moved: false
          };
        });

        shell.addEventListener('pointermove', e => {
          if (!shellPointers.has(e.pointerId)) return;
          shellPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pinchActive && shellPointers.size >= 2) {
            if (e.cancelable) e.preventDefault();
            const pts = Array.from(shellPointers.values());
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            const delta = dist - pinchStartDist;
            const nextZoom = clampCameraZoom(pinchStartZoom + delta / 90);
            setCameraZoom(nextZoom);
            updateZoomFeedback(nextZoom, delta);
            return;
          }
          if (focusDrag && e.pointerId === focusDrag.ptrId && shellPointers.size === 1) {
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
              // Drag up (dy < 0) = increase focus; Drag down (dy > 0) = decrease focus
              const nextFocus = clampCameraFocusLevel(focusDrag.startFocus - dy / 170);
              setCameraManualFocus(nextFocus);
              updateFocusHint(nextFocus);
            }
          }
        });

        const endShellPtr = e => {
          const wasFocusTap = focusDrag && e.pointerId === focusDrag.ptrId && !focusDrag.moved && !pinchActive && e.type === 'pointerup';
          const wasFocusDrag = focusDrag && e.pointerId === focusDrag.ptrId && focusDrag.moved;
          if (focusDrag && e.pointerId === focusDrag.ptrId) {
            focusDrag = null;
          }
          shellPointers.delete(e.pointerId);
          if (pinchActive && shellPointers.size < 2) {
            pinchActive = false;
            resetZoomFeedback();
          } else if (wasFocusDrag) {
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
          if (e.target.closest('button, label, #cameraTopBar, #cameraZoomControl, #cameraFocusControl, #cameraErrorBox, .pdf-zoom-edge')) return;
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
        if (modal && !modal.classList.contains('hidden')) syncCameraRatioUI();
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
        const modal = document.getElementById('cameraModal');
        if (!modal || modal.classList.contains('hidden') || isCapturingCamera) return;
        const track = state.cameraStream && state.cameraStream.getVideoTracks()[0];
        if (!track || track.readyState !== 'live') {
          startCameraStream();
        } else {
          syncCameraIfOpen();
        }
      });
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
      state.cameraTorchOn = false;
      state.cameraZoom = DEFAULT_CAMERA_ZOOM;
      state.cameraDigitalZoom = DEFAULT_CAMERA_ZOOM;
      state.cameraFocusMode = 'auto';
      state.cameraFocusLevel = 0.5;
      state.cameraFocusHwSupported = false;
      state.cameraMaxClarityFilter = '';
      clearTimeout(cameraFocusMaxSettleTimer);
      cameraFocusMaxSettleTimer = null;
      isCapturingCamera = false;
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
      syncCameraRatioUI();
      syncCameraFocusUI();
      requestAnimationFrame(() => syncCameraRatioUI());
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
      const isPortrait = window.innerHeight >= window.innerWidth;
      const stdW = isPortrait ? 1080 : 1920;
      const stdH = isPortrait ? 1920 : 1080;

      // Mobile-compatible rear camera constraints cascade (auto-adapts to device sensor & WebViews)
      const attempts = [
        { video: { facingMode: { exact: 'environment' }, width: { ideal: stdW }, height: { ideal: stdH } }, audio: false },
        { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false },
        { video: { facingMode: { exact: 'environment' } }, audio: false },
        { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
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
            if (state.cameraFocusMode === 'auto' && caps.focusMode.includes('continuous')) {
              track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
            }
          }
          if (caps && Array.isArray(caps.exposureMode) && caps.exposureMode.includes('continuous')) {
            track.applyConstraints({ advanced: [{ exposureMode: 'continuous' }] }).catch(() => {});
          }
          if (caps && Array.isArray(caps.whiteBalanceMode) && caps.whiteBalanceMode.includes('continuous')) {
            track.applyConstraints({ advanced: [{ whiteBalanceMode: 'continuous' }] }).catch(() => {});
          }
        } catch (_) {}
      }
      syncCameraFocusUI();
      await applyCameraZoom(state.cameraZoom || DEFAULT_CAMERA_ZOOM);
      syncCameraRatioUI();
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
          video.style.width = '';
          video.style.height = '';
          video.style.maxWidth = '';
          video.style.maxHeight = '';
          video.style.left = '';
          video.style.top = '';
          video.style.right = '';
          video.style.bottom = '';
          video.style.objectFit = '';
          video.style.transform = '';
          video.style.transformOrigin = '';
          video.style.filter = '';
        }
        cameraZoomHwPending = null;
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
    }

    function closeCameraModalForGallery() {
      const req = ++cameraStreamReqId;
      stopCameraStream();
      setTimeout(() => {
        if (req !== cameraStreamReqId) return;
        const modal = document.getElementById('cameraModal');
        if (modal) modal.classList.add('hidden');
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

    function drawCoveredCameraCrop(drawable, srcW, srcH, viewRatio, digitalZoom = 1, focusFilter = '') {
      if (!drawable || !srcW || !srcH) {
        throw new Error('Camera frame is not available.');
      }
      const srcRatio = srcW / Math.max(1, srcH);
      let coverW = srcW;
      let coverH = srcH;
      if (viewRatio > 0.1 && Math.abs(srcRatio - viewRatio) > 0.01) {
        if (srcRatio > viewRatio) {
          coverW = srcH * viewRatio;
        } else {
          coverH = srcW / viewRatio;
        }
      }

      const z = Math.max(MIN_CAMERA_ZOOM, Number(digitalZoom) || 1);
      const sw = Math.min(srcW, Math.max(1, Math.round(coverW / z)));
      // At <=100% zoom (except A4 scanner frame), preserve full sensor vertical height
      const preserveFullHeight = z <= 1.005 && state.cameraRatio !== 'a4';
      const sh = preserveFullHeight ? srcH : Math.min(srcH, Math.max(1, Math.round(coverH / z)));
      const sx = Math.max(0, Math.round((srcW - sw) / 2));
      const sy = preserveFullHeight ? 0 : Math.max(0, Math.round((srcH - sh) / 2));

      return encodeCameraCropCanvas(drawable, sx, sy, sw, sh, focusFilter);
    }

    function captureVisibleScannerRegion(video, box, viewRatio, digitalZoom = 1, focusFilter = '') {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) throw new Error('Camera frame is not available.');

      let vRect = video.getBoundingClientRect();
      if (vRect && Math.abs((vRect.width / Math.max(1, vRect.height)) - (vw / vh)) >= 0.03) {
        syncCameraZoomUI();
        vRect = video.getBoundingClientRect();
      }
      const bRect = box && box.getBoundingClientRect();
      if (
        vRect && bRect &&
        vRect.width > 20 && vRect.height > 20 &&
        bRect.width > 20 && bRect.height > 20 &&
        Math.abs((vRect.width / vRect.height) - (vw / vh)) < 0.03
      ) {
        const interLeft = Math.max(vRect.left, bRect.left);
        const interRight = Math.min(vRect.right, bRect.right);
        const interTop = Math.max(vRect.top, bRect.top);
        const interBottom = Math.min(vRect.bottom, bRect.bottom);
        const interW = interRight - interLeft;
        const interH = interBottom - interTop;
        if (interW > 16 && interH > 16) {
          const sx = Math.max(0, Math.round(((interLeft - vRect.left) / vRect.width) * vw));
          const sy = Math.max(0, Math.round(((interTop - vRect.top) / vRect.height) * vh));
          const sw = Math.min(vw - sx, Math.max(1, Math.round((interW / vRect.width) * vw)));
          const sh = Math.min(vh - sy, Math.max(1, Math.round((interH / vRect.height) * vh)));
          return encodeCameraCropCanvas(video, sx, sy, sw, sh, focusFilter);
        }
      }
      return drawCoveredCameraCrop(video, vw, vh, viewRatio, digitalZoom, focusFilter);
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
      const hint = document.getElementById('cameraScanHint');
      if (captureBtn) captureBtn.disabled = true;
      if (beam) beam.classList.add('is-capturing');
      if (flash) flash.classList.remove('hidden');
      if (hint) hint.textContent = 'Scanning document...';

      const box = document.getElementById('cameraScannerBox');
      const ratioOpt = getActiveCameraRatioOption();
      const targetEl = (state.cameraRatio === 'full' && shell) ? shell : (box || shell || video);
      const boxRect = targetEl && targetEl.getBoundingClientRect();
      const rect = (boxRect && boxRect.width > 20 && boxRect.height > 20) ? boxRect : (shell || video).getBoundingClientRect();
      const fallbackRatio = (shell && shell.clientHeight) ? (shell.clientWidth / shell.clientHeight) : (9 / 16);
      const viewRatio = (rect.width && rect.height) ? (rect.width / rect.height) : (ratioOpt.ratio || fallbackRatio);

      try {
        const ready = await waitForVideoReady(video, myReqId, 600);
        if (myReqId !== cameraStreamReqId || (modal && modal.classList.contains('hidden'))) return;
        const activeTrack = state.cameraStream && state.cameraStream.getVideoTracks()[0];
        if (!ready || !video.videoWidth || !video.videoHeight || (activeTrack && activeTrack.readyState !== 'live')) {
          throw new Error('Camera is not ready or was closed. Tap Retry Camera.');
        }

        const digitalZoom = state.cameraDigitalZoom || 1;
        const focusFilter = getCameraFocusCssFilter();
        // Capture full screen of camera (or selected scanner ratio bounds) with zoom & focus clarity
        const dataUrl = captureVisibleScannerRegion(video, targetEl, viewRatio, digitalZoom, focusFilter);
        try { video.pause(); } catch (_) {}

        await new Promise(r => setTimeout(r, 180));
        if (myReqId !== cameraStreamReqId || (modal && modal.classList.contains('hidden'))) return;

        // Free heavy live stream buffers before opening cropper canvases, keeping modal as fallback until cropView renders
        stopCameraStream();
        await openCropModeForCapture(dataUrl);
        if (modal) modal.classList.add('hidden');
      } catch (err) {
        console.error('captureCameraPhoto error:', err);
        stopCameraStream();
        if (document.getElementById('cropView') && !document.getElementById('cropView').classList.contains('hidden')) {
          closeCropMode();
        }
        showCameraError((err && err.message) ? err.message : 'Scan failed. Tap Retry Camera or import a photo instead.');
      } finally {
        isCapturingCamera = false;
        if (captureBtn) captureBtn.disabled = false;
        if (beam) beam.classList.remove('is-capturing');
        if (flash) flash.classList.add('hidden');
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

    function getFormattedPageNumber(pageIdx) {
      const pn = state.pageNumbers;
      if (!pn.enabled) return '';
      const total = state.pages.length;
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
      if (!Number.isFinite(n)) return 16;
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
        const fmt = document.getElementById('pnFormat')?.value || 'simple';
        const total = Math.max(startNum, state.pages.length || 5);
        let sample = String(startNum);
        if (fmt === 'page') sample = `Page ${startNum}`;
        else if (fmt === 'slash') sample = `${startNum} / ${total}`;
        else if (fmt === 'pageOf') sample = `Page ${startNum} of ${total}`;
        else if (fmt === 'dash') sample = `- ${startNum} -`;
        else if (fmt === 'roman') sample = toRoman(startNum);
        prevEl.textContent = sample;
        prevEl.style.fontSize = `${fs}px`;
      }
    }

    function nudgePageNumberFontSize(delta) {
      const slider = document.getElementById('pnFontSize');
      if (!slider) return;
      const next = clampPageNumberFontSize((parseInt(slider.value, 10) || 16) + delta);
      syncPageNumberFontSizeUI(next);
    }

    function openPageNumberModal() {
      const pn = state.pageNumbers;
      document.getElementById('pnEnabled').checked = pn.enabled;
      document.getElementById('pnPosition').value = pn.position;
      document.getElementById('pnAlign').value = pn.align;
      document.getElementById('pnStart').value = pn.start;
      document.getElementById('pnFormat').value = pn.format;
      document.getElementById('pnSkipFront').checked = pn.skipFront;
      document.getElementById('pnSkipLast').checked = pn.skipLast;
      syncPageNumberFontSizeUI(pn.fontSize || 16);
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
        await openCropModeForCapture(dataUrl);
      } catch (err) {
        console.error('Native camera capture error:', err);
        showToast('Unable to read captured camera photo');
      }
    }

    function triggerFileImport() {
      const el = document.getElementById('fileImportInput');
      if (el) {
        el.value = '';
        el.click();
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

      openProgressOverlay(
        fromGallery ? 'Importing Gallery Photos...' : 'Importing Files...',
        fromGallery
          ? `Preparing ${files.length} photo${files.length === 1 ? '' : 's'}...`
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
            let isPdf = !fromGallery && (lowerName.endsWith('.pdf') || mime.includes('pdf'));
            let isMagicImage = false;
            let preBuffer = null;

            if (!isPdf && !mime.startsWith('image/') && !isImageExt && ext !== 'docx' && ext !== 'txt') {
              try {
                preBuffer = await readFileAsArrayBuffer(file);
                if (!fromGallery && hasPdfMagicBytes(preBuffer)) isPdf = true;
                else if (hasImageMagicBytes(preBuffer)) isMagicImage = true;
              } catch (_) {}
            }

            if (isPdf) {
              const pdfPages = await importPdfFile(file, preBuffer);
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
              state.pages.push({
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
              addedCount += await importDocxFile(file);
            } else if (ext === 'txt') {
              updateProgressOverlay({ title: 'Paginating Text File...', subtitle: file.name, current: i + 1, total: files.length });
              const text = await file.text();
              addedCount += await paginateTextToPages(text, file.name, 'word');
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

      await syncExistingTemplatePagesSize();
      updateWorkspaceUI();
      if (state.operationCancelled) {
        showToast(`Import cancelled (${addedCount} page${addedCount === 1 ? '' : 's'} kept)`);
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

    async function importPdfFile(file, preBuffer = null) {
      const pdfjsLib = await ensurePdfJsLoaded();
      const arrayBuffer = preBuffer || (await readFileAsArrayBuffer(file));

      let pdfDoc;
      try {
        pdfDoc = await pdfjsLib.getDocument({
          data: new Uint8Array(arrayBuffer.slice(0)),
          isEvalSupported: false,
          useSystemFonts: true
        }).promise;
      } catch (firstErr) {
        if (firstErr && firstErr.name === 'PasswordException') throw firstErr;
        pdfDoc = await pdfjsLib.getDocument({
          data: new Uint8Array(arrayBuffer.slice(0)),
          disableWorker: true,
          isEvalSupported: false
        }).promise;
      }

      const totalPages = pdfDoc.numPages;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      let imported = 0;

      for (let p = 1; p <= totalPages; p++) {
        if (state.operationCancelled) break;
        updateProgressOverlay({
          title: 'Importing PDF...',
          subtitle: `Importing PDF: Page ${p} of ${totalPages}...`,
          current: p,
          total: totalPages
        });

        const pdfPage = await pdfDoc.getPage(p);
        const baseVp = pdfPage.getViewport({ scale: 1 });
        const maxSide = Math.max(baseVp.width, baseVp.height) || 1;
        const safeScale = Math.min(1.8, 1800 / maxSide);
        const vp = pdfPage.getViewport({ scale: safeScale });

        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        const thumbSrc = await generateThumbnail(dataUrl);

        state.pages.push({
          id: 'pg_' + Date.now() + '_' + p + '_' + Math.random().toString(36).slice(2, 6),
          title: totalPages > 1 ? `${file.name} (p.${p})` : file.name,
          type: 'pdf',
          baseSrc: dataUrl,
          thumbSrc,
          adjustments: createDefaultAdjustments()
        });
        imported++;
        if (p % 2 === 0) await yieldToMain();
      }
      return imported;
    }

    async function importDocxFile(file) {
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
      return paginateTextToPages(text || '(Empty Word Document)', file.name, 'word');
    }

    async function paginateTextToPages(rawText, fileName, type) {
      const pageW = 1240, pageH = 1754;
      const marginX = 95, marginTop = 105, marginBottom = 105;
      const maxWidth = pageW - marginX * 2;
      const fontSize = 26, lineHeight = 40;

      const c = document.createElement('canvas');
      c.width = pageW;
      c.height = pageH;
      const ctx = c.getContext('2d');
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
        state.pages.push({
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
    }

    async function loadSamplePages() {
      const samples = [
        { title: 'Invoice_Scan_01.jpg', bg: '#f8fafc', accent: '#4f46e5', heading: 'INVOICE #2026-084', sub: 'DocuScan Enterprise Services', lines: ['Client: Horizon Digital Labs', 'Date: December 4, 2026', 'Amount Due: $2,450.00', 'Status: Approved for Processing'] },
        { title: 'Project_Brief.docx', bg: '#ffffff', accent: '#059669', heading: 'Q4 Product Roadmap', sub: 'Executive Summary & Milestones', lines: ['1. Mobile-first PDF scanning engine', '2. Real-time 8-point border auto-detection', '3. Outward/Inward Zoom In & Zoom Out controls', '4. Fast large-PDF & ZIP export pipeline'] },
        { title: 'Meeting_Notes.jpg', bg: '#fffbeb', accent: '#d97706', heading: 'Design Review Notes', sub: 'Sprint 14 Action Items', lines: ['• Finalize volume-style filter slider UI', '• Verify touch swipe navigation on mobile', '• Add Roman numeral page number formats', '• Complete QA pass before release'] }
      ];

      for (const s of samples) {
        const c = document.createElement('canvas');
        c.width = 794;
        c.height = 1123;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = s.bg;
        ctx.fillRect(36, 36, c.width - 72, c.height - 72);
        ctx.fillStyle = s.accent;
        ctx.fillRect(36, 36, c.width - 72, 18);

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 42px Inter, sans-serif';
        ctx.fillText(s.heading, 86, 150);
        ctx.fillStyle = '#475569';
        ctx.font = '24px Inter, sans-serif';
        ctx.fillText(s.sub, 86, 195);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(86, 225); ctx.lineTo(708, 225); ctx.stroke();

        ctx.fillStyle = '#1e293b';
        ctx.font = '24px Inter, sans-serif';
        s.lines.forEach((line, idx) => ctx.fillText(line, 86, 290 + idx * 62));

        const dataUrl = c.toDataURL('image/jpeg', 0.92);
        const thumbSrc = await generateThumbnail(dataUrl);
        state.pages.push({
          id: 'pg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
          title: s.title,
          type: 'image',
          baseSrc: dataUrl,
          thumbSrc,
          adjustments: createDefaultAdjustments()
        });
      }
      await syncExistingTemplatePagesSize();
      updateWorkspaceUI();
      showToast('3 sample pages loaded!');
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

        if (state.layoutMode === 'grid') {
          card.className = 'group relative t-surface border hover:border-indigo-500/70 rounded-2xl overflow-hidden shadow-md cursor-pointer transition-all';
          card.innerHTML = `
            <div onclick="if(!isDraggingCard) openViewerById('${page.id}')" class="relative aspect-[1/1.414] bg-slate-900/10 overflow-hidden flex items-center justify-center p-2">
              <img src="${previewSrc}" loading="lazy" decoding="async" class="max-w-full max-h-full object-contain rounded shadow pointer-events-none" style="filter:${filterCss}" />
              <div class="absolute inset-0 bg-black pointer-events-none" style="opacity:${darkOpacity}"></div>
              <span class="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-slate-900/85 text-white text-[11px] font-bold">${idx + 1}</span>
            </div>
            <div class="px-2.5 py-2 flex items-center justify-between gap-1 t-surface border-t">
              <span class="text-xs t-text-sec truncate font-medium">${escapeHtml(page.title)}</span>
              <div class="flex items-center gap-0.5 shrink-0">
                <button onclick="event.stopPropagation(); movePage(${idx}, -1)" class="p-1 rounded-lg t-text-muted hover:text-indigo-400 transition" title="Move Back">◀</button>
                <button onclick="event.stopPropagation(); movePage(${idx}, 1)" class="p-1 rounded-lg t-text-muted hover:text-indigo-400 transition" title="Move Forward">▶</button>
                <button onclick="event.stopPropagation(); deletePageById('${page.id}')" class="p-1 rounded-lg t-text-muted hover:text-rose-400 transition" title="Delete">✕</button>
              </div>
            </div>
          `;
        } else {
          card.className = 'group t-surface border hover:border-indigo-500/70 rounded-2xl p-2.5 flex items-center justify-between gap-3 shadow-sm cursor-pointer transition-all';
          card.innerHTML = `
            <div onclick="if(!isDraggingCard) openViewerById('${page.id}')" class="flex items-center gap-3 min-w-0 flex-1">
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
              <button onclick="event.stopPropagation(); deletePageById('${page.id}')" class="px-2 py-1.5 rounded-lg t-elevated border hover:text-rose-400 text-xs" title="Delete">✕</button>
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
      const cropOpen = !document.getElementById('cropView').classList.contains('hidden');

      const shouldShow = viewerOpen && state.pages.length > 0 && !brightnessOpen && !eraserOpen && !cropOpen;
      bar.classList.toggle('hidden', !shouldShow);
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
      state.activePageIndex = idx;
      resetViewerZoom(false);
      document.getElementById('viewerView').classList.remove('hidden');
      document.getElementById('brightnessPanel').classList.add('hidden');
      document.getElementById('viewerPdfName').textContent = state.pdfName;
      syncViewerFilterTemplatesVisibility();
      renderActiveViewerPage(true);
    }

    function closeViewer() {
      isPageTransitioning = false;
      if (eraserState.active) exitEraserMode(false);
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
      if (eraserState.active) return;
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

      if (pnText && (state.pageNumbers.position === 'header' || state.pageNumbers.position === 'both')) {
        headerEl.textContent = pnText;
        headerEl.className = `absolute top-2 inset-x-4 font-semibold text-slate-800 pointer-events-none leading-tight ${alignCls}`;
        headerEl.style.fontSize = `${overlayFs}px`;
      } else {
        headerEl.className = 'hidden';
      }

      if (pnText && (state.pageNumbers.position === 'footer' || state.pageNumbers.position === 'both')) {
        footerEl.textContent = pnText;
        footerEl.className = `absolute bottom-2 inset-x-4 font-semibold text-slate-800 pointer-events-none leading-tight ${alignCls}`;
        footerEl.style.fontSize = `${overlayFs}px`;
      } else {
        footerEl.className = 'hidden';
      }
    }

    function applySharpenConvolution(ctx, w, h, amount) {
      const strength = (amount / 100) * 0.85;
      if (strength <= 0) return;
      const srcData = ctx.getImageData(0, 0, w, h);
      const src = srcData.data;
      const out = ctx.createImageData(w, h);
      const dst = out.data;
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

    function applyFiltersToAllPages() {
      const page = state.pages[state.activePageIndex];
      if (!page) return;
      const snapshot = { ...page.adjustments };
      state.pages.forEach(p => { p.adjustments = { ...snapshot }; });
      updateWorkspaceUI();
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
      offscreen.width = img.naturalWidth;
      offscreen.height = img.naturalHeight;
      const ctx = offscreen.getContext('2d');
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
    // 9. EDIT PDF MODAL (STYLED TEXT + QUICK PAGE ACTIONS)
    // =========================================================================
    async function openEditPdfModal() {
      const page = state.pages[state.activePageIndex];
      if (!page) return;
      if (eraserState.active) exitEraserMode(false);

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
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      drawStyledTextOnCanvas(ctx, c.width, c.height);

      page.baseSrc = c.toDataURL('image/jpeg', 0.94);
      page.thumbSrc = await generateThumbnail(page.baseSrc);
      activeViewerImgCache = { src: null, img: null };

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
      c.width = swap ? img.naturalHeight : img.naturalWidth;
      c.height = swap ? img.naturalWidth : img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate(rad);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

      page.baseSrc = c.toDataURL('image/jpeg', 0.94);
      page.thumbSrc = await generateThumbnail(page.baseSrc);
      activeViewerImgCache = { src: null, img: null };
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
      state.pages.splice(state.activePageIndex + 1, 0, clone);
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
    // 10. FREE-CORNER PERSPECTIVE CROP & CRYSTAL-CLEAR DOCUMENT ENGINE
    // =========================================================================
    function createFullCorners() {
      return {
        tl: { x: 0, y: 0 },
        tr: { x: 1, y: 0 },
        br: { x: 1, y: 1 },
        bl: { x: 0, y: 1 }
      };
    }

    function cloneCorners(c) {
      return {
        tl: { x: c.tl.x, y: c.tl.y },
        tr: { x: c.tr.x, y: c.tr.y },
        br: { x: c.br.x, y: c.br.y },
        bl: { x: c.bl.x, y: c.bl.y }
      };
    }

    function cornersFromRect(x, y, w, h) {
      return {
        tl: { x, y },
        tr: { x: x + w, y },
        br: { x: x + w, y: y + h },
        bl: { x, y: y + h }
      };
    }

    function getCornerBoundingBox(c = state.crop.corners) {
      const minX = Math.min(c.tl.x, c.tr.x, c.br.x, c.bl.x);
      const maxX = Math.max(c.tl.x, c.tr.x, c.br.x, c.bl.x);
      const minY = Math.min(c.tl.y, c.tr.y, c.br.y, c.bl.y);
      const maxY = Math.max(c.tl.y, c.tr.y, c.br.y, c.bl.y);
      return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }

    function isValidConvexQuad(c) {
      const pts = [c.tl, c.tr, c.br, c.bl];
      for (const p of pts) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
        if (p.x < -0.0001 || p.x > 1.0001 || p.y < -0.0001 || p.y > 1.0001) return false;
      }
      const cross = (a, b, d) => (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
      for (let i = 0; i < 4; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % 4];
        const d = pts[(i + 2) % 4];
        if (cross(a, b, d) <= 0.008) return false;
        if (Math.hypot(b.x - a.x, b.y - a.y) < 0.08) return false;
      }
      return true;
    }

    function pointInQuad(px, py, c = state.crop.corners) {
      const pts = [c.tl, c.tr, c.br, c.bl];
      for (let i = 0; i < 4; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % 4];
        const cr = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
        if (cr < 0) return false;
      }
      return true;
    }

    function showCropError(msg) {
      const banner = document.getElementById('cropErrorBanner');
      const msgEl = document.getElementById('cropErrorMsg');
      if (msgEl && msg) msgEl.textContent = msg;
      if (banner) banner.classList.remove('hidden');
    }

    function hideCropError() {
      const banner = document.getElementById('cropErrorBanner');
      if (banner) banner.classList.add('hidden');
    }

    function clearCropPreviewCache() {
      if (state.crop.previewCache && typeof state.crop.previewCache === 'object') {
        Object.values(state.crop.previewCache).forEach(freeCanvas);
      }
      state.crop.previewCache = {};
    }

    async function initCropSession(src, fromCamera, defaultEnhance, autoDetectOnOpen) {
      if (!src) throw new Error('Captured photo is empty.');
      const img = await loadImage(src);
      if (!img || !img.naturalWidth || !img.naturalHeight) {
        throw new Error('Captured image could not be decoded.');
      }
      hideCropError();
      clearCropPreviewCache();
      freeCanvas(state.crop.rawCanvas);
      freeCanvas(state.crop.previewRawCanvas);

      state.crop.sourceImg = img;
      state.crop.rawCanvas = null;
      state.crop.previewRawCanvas = null;
      state.crop.previewCache = {};
      state.crop.fromCamera = fromCamera;
      state.crop.rotation = 0;
      state.crop.ratioKey = 'original';
      state.crop.aspectRatio = null;
      state.crop.enhanceMode = defaultEnhance;
      state.crop.corners = createFullCorners();
      state.crop.activeHandle = null;
      state.crop.isMovingBox = false;
      state.crop.moveStartPtr = null;
      state.crop.moveStartCorners = null;
      state.crop.startRect = null;

      const backLbl = document.getElementById('cropBackLabel');
      const titleEl = document.getElementById('cropViewTitle');
      const applyLbl = document.getElementById('applyCropBtnLabel');
      if (backLbl) backLbl.textContent = fromCamera ? 'Retake' : 'Back';
      if (titleEl) titleEl.textContent = fromCamera ? (state.cameraRatio === 'a4' ? 'Adjust A4 Corners' : 'Adjust Corners') : 'Crop & Enhance';
      if (applyLbl) applyLbl.textContent = fromCamera ? (state.cameraRatio === 'a4' ? 'Add A4 to PDF' : 'Add to PDF') : 'Crop';

      document.getElementById('cropView').classList.remove('hidden');
      syncViewerFilterTemplatesVisibility();
      renderCropCanvas();
      syncCropRatioButtons();
      syncCropEnhanceButtons();

      if (autoDetectOnOpen) {
        autoDetectDocumentQuad(false);
      }
      fitCropCanvasToStage();
      requestAnimationFrame(fitCropCanvasToStage);
      updateCropOverlayUI();
    }

    async function openCropModeForCapture(dataUrl) {
      if (eraserState.active) exitEraserMode(false);
      await initCropSession(dataUrl, true, 'crystal', true);
    }

    async function openCropMode() {
      const page = state.pages[state.activePageIndex];
      if (!page) return;
      if (eraserState.active) exitEraserMode(false);
      const defaultEnhance = (!page.cropEnhanced && (page.type === 'camera' || page.type === 'image'))
        ? 'crystal'
        : 'original';
      try {
        await initCropSession(page.baseSrc, false, defaultEnhance, false);
      } catch (err) {
        console.error('openCropMode error:', err);
      }
    }

    function closeCropMode() {
      document.getElementById('cropView').classList.add('hidden');
      hideCropLoupe();
      hideCropError();
      state.crop.fromCamera = false;
      state.crop.sourceImg = null;
      clearCropPreviewCache();
      freeCanvas(state.crop.rawCanvas);
      freeCanvas(state.crop.previewRawCanvas);
      state.crop.rawCanvas = null;
      state.crop.previewRawCanvas = null;
      const cropCanvas = document.getElementById('cropCanvas');
      if (cropCanvas) freeCanvas(cropCanvas);
      syncViewerFilterTemplatesVisibility();
    }

    async function handleCropBack() {
      const wasCamera = state.crop.fromCamera;
      closeCropMode();
      if (wasCamera) {
        await openCameraModal();
      }
    }

    function setCropEnhanceMode(mode) {
      if (!['crystal', 'original', 'magic', 'bw'].includes(mode)) mode = 'crystal';
      state.crop.enhanceMode = mode;
      syncCropEnhanceButtons();
      renderCropPreview();
    }

    function syncCropEnhanceButtons() {
      document.querySelectorAll('.crop-enhance-btn').forEach(btn => {
        const active = btn.dataset.enhance === state.crop.enhanceMode;
        btn.className = active
          ? 'crop-enhance-btn shrink-0 px-3 py-1 rounded-xl bg-emerald-600 text-white border border-emerald-500 text-xs font-bold transition'
          : 'crop-enhance-btn shrink-0 px-3 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-semibold transition';
      });
    }

    function syncCropRatioButtons() {
      document.querySelectorAll('.crop-ratio-btn').forEach(btn => {
        const active = btn.dataset.ratio === state.crop.ratioKey;
        btn.className = active
          ? 'crop-ratio-btn shrink-0 px-3 py-1 rounded-xl bg-indigo-600 text-white border border-indigo-500 text-xs font-bold transition'
          : 'crop-ratio-btn shrink-0 px-3 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-semibold transition';
      });
    }

    function resetCropCorners() {
      state.crop.ratioKey = 'original';
      state.crop.aspectRatio = null;
      state.crop.corners = createFullCorners();
      syncCropRatioButtons();
      updateCropOverlayUI();
      showToast('Full image corners restored');
    }

    function getNormalizedAspectRatio() {
      const targetRatio = state.crop.aspectRatio;
      if (!targetRatio) return null;
      const c = document.getElementById('cropCanvas');
      if (!c || !c.width || !c.height) return null;
      return targetRatio * (c.height / c.width);
    }

    function applyAspectRatioBox(targetRatio) {
      const c = document.getElementById('cropCanvas');
      if (!c || !c.width || !c.height || !targetRatio) return;
      const normRatio = targetRatio * (c.height / c.width);
      const maxSpan = 0.90;
      let w, h;
      if (normRatio >= 1) {
        w = maxSpan;
        h = w / normRatio;
        if (h > maxSpan) {
          h = maxSpan;
          w = h * normRatio;
        }
      } else {
        h = maxSpan;
        w = h * normRatio;
        if (w > maxSpan) {
          w = maxSpan;
          h = w / normRatio;
        }
      }
      const x = Math.max(0, (1 - w) / 2);
      const y = Math.max(0, (1 - h) / 2);
      state.crop.corners = cornersFromRect(x, y, Math.min(1, w), Math.min(1, h));
      updateCropOverlayUI();
    }

    function setCropRatio(key, forceDetect = false) {
      if (!(key in CROP_RATIOS)) key = 'original';
      state.crop.ratioKey = key;
      state.crop.aspectRatio = CROP_RATIOS[key];
      syncCropRatioButtons();

      if (key === 'original') {
        if (forceDetect) {
          autoDetectDocumentQuad(true);
        } else {
          state.crop.corners = createFullCorners();
          updateCropOverlayUI();
        }
      } else {
        applyAspectRatioBox(state.crop.aspectRatio);
      }
    }

    function renderCropCanvas() {
      const img = state.crop.sourceImg;
      if (!img || !img.naturalWidth || !img.naturalHeight) return;
      const deg = ((state.crop.rotation % 360) + 360) % 360;
      const swap = deg === 90 || deg === 270;
      const rawW = swap ? img.naturalHeight : img.naturalWidth;
      const rawH = swap ? img.naturalWidth : img.naturalHeight;
      const maxWorkingDim = 2200;
      const scale = Math.min(1, maxWorkingDim / Math.max(rawW, rawH, 1));

      clearCropPreviewCache();
      freeCanvas(state.crop.rawCanvas);
      freeCanvas(state.crop.previewRawCanvas);

      const rawCanvas = document.createElement('canvas');
      rawCanvas.width = Math.max(1, Math.round(rawW * scale));
      rawCanvas.height = Math.max(1, Math.round(rawH * scale));
      const rctx = rawCanvas.getContext('2d');
      if (!rctx) throw new Error('Unable to allocate crop working canvas.');
      rctx.save();
      rctx.fillStyle = '#ffffff';
      rctx.fillRect(0, 0, rawCanvas.width, rawCanvas.height);
      rctx.imageSmoothingEnabled = true;
      rctx.imageSmoothingQuality = 'high';
      rctx.translate(rawCanvas.width / 2, rawCanvas.height / 2);
      rctx.rotate((deg * Math.PI) / 180);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      rctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      rctx.restore();
      state.crop.rawCanvas = rawCanvas;

      const maxPreviewDim = 1200;
      const prevScale = Math.min(1, maxPreviewDim / Math.max(rawCanvas.width, rawCanvas.height, 1));
      const prevCanvas = document.createElement('canvas');
      prevCanvas.width = Math.max(1, Math.round(rawCanvas.width * prevScale));
      prevCanvas.height = Math.max(1, Math.round(rawCanvas.height * prevScale));
      const pctx = prevCanvas.getContext('2d');
      if (!pctx) throw new Error('Unable to allocate crop preview canvas.');
      pctx.imageSmoothingEnabled = true;
      pctx.imageSmoothingQuality = 'high';
      pctx.drawImage(rawCanvas, 0, 0, prevCanvas.width, prevCanvas.height);
      state.crop.previewRawCanvas = prevCanvas;

      const c = document.getElementById('cropCanvas');
      c.width = prevCanvas.width;
      c.height = prevCanvas.height;
      renderCropPreview();
    }

    function renderCropPreview() {
      const prevRaw = state.crop.previewRawCanvas;
      const c = document.getElementById('cropCanvas');
      if (!prevRaw || !c) return;
      if (c.width !== prevRaw.width || c.height !== prevRaw.height) {
        c.width = prevRaw.width;
        c.height = prevRaw.height;
      }

      const ctx = c.getContext('2d');
      if (!ctx) return;
      const mode = state.crop.enhanceMode || 'original';
      const cacheKey = `${((state.crop.rotation % 360) + 360) % 360}_${mode}`;

      if (mode === 'original') {
        ctx.drawImage(prevRaw, 0, 0);
      } else if (state.crop.previewCache && state.crop.previewCache[cacheKey]) {
        ctx.drawImage(state.crop.previewCache[cacheKey], 0, 0);
      } else {
        if (!state.crop.previewCache) state.crop.previewCache = {};
        const keys = Object.keys(state.crop.previewCache);
        if (keys.length >= 2) {
          freeCanvas(state.crop.previewCache[keys[0]]);
          delete state.crop.previewCache[keys[0]];
        }
        const cached = document.createElement('canvas');
        cached.width = prevRaw.width;
        cached.height = prevRaw.height;
        const cctx = cached.getContext('2d');
        if (cctx) {
          cctx.drawImage(prevRaw, 0, 0);
          enhanceDocumentCanvas(cached, mode);
          state.crop.previewCache[cacheKey] = cached;
          ctx.drawImage(cached, 0, 0);
        } else {
          ctx.drawImage(prevRaw, 0, 0);
        }
      }

      fitCropCanvasToStage();
      updateCropOverlayUI();
    }

    function fitCropCanvasToStage() {
      const view = document.getElementById('cropView');
      if (!view || view.classList.contains('hidden')) return;
      const stage = document.getElementById('cropStage');
      const canvas = document.getElementById('cropCanvas');
      if (!stage || !canvas || !canvas.width || !canvas.height) return;

      const styles = window.getComputedStyle(stage);
      const padX = (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0);
      const padY = (parseFloat(styles.paddingTop) || 0) + (parseFloat(styles.paddingBottom) || 0);
      const availW = Math.max(80, stage.clientWidth - padX);
      const availH = Math.max(80, stage.clientHeight - padY);
      const scale = Math.min(availW / canvas.width, availH / canvas.height);

      canvas.style.width = `${Math.max(40, Math.floor(canvas.width * scale))}px`;
      canvas.style.height = `${Math.max(40, Math.floor(canvas.height * scale))}px`;
      updateCropOverlayUI();
    }

    function rotateCropCanvas(deltaDeg) {
      const prev = cloneCorners(state.crop.corners);
      state.crop.rotation = (state.crop.rotation + deltaDeg + 360) % 360;
      renderCropCanvas();

      if (state.crop.aspectRatio) {
        applyAspectRatioBox(state.crop.aspectRatio);
        return;
      }

      const normDelta = ((deltaDeg % 360) + 360) % 360;
      if (normDelta === 90) {
        state.crop.corners = {
          tl: { x: 1 - prev.bl.y, y: prev.bl.x },
          tr: { x: 1 - prev.tl.y, y: prev.tl.x },
          br: { x: 1 - prev.tr.y, y: prev.tr.x },
          bl: { x: 1 - prev.br.y, y: prev.br.x }
        };
      } else if (normDelta === 270) {
        state.crop.corners = {
          tl: { x: prev.tr.y, y: 1 - prev.tr.x },
          tr: { x: prev.br.y, y: 1 - prev.br.x },
          br: { x: prev.bl.y, y: 1 - prev.bl.x },
          bl: { x: prev.tl.y, y: 1 - prev.tl.x }
        };
      } else {
        state.crop.corners = createFullCorners();
      }
      if (!isValidConvexQuad(state.crop.corners)) {
        state.crop.corners = createFullCorners();
      }
      updateCropOverlayUI();
    }

    function fitLineRansac(pts, horizontal) {
      if (!pts || pts.length < 10) return null;
      let bestInliers = [];
      const n = pts.length;
      const step = Math.max(1, Math.floor(n / 18));

      for (let i = 0; i < n; i += step) {
        for (let j = i + Math.max(2, Math.floor(n / 6)); j < n; j += step) {
          const p1 = pts[i], p2 = pts[j];
          const dx = p2.x - p1.x;
          const dy = p2.y - p1.y;
          const len = Math.hypot(dx, dy);
          if (len < 12) continue;

          if (horizontal) {
            if (Math.abs(dx) < 1e-3 || Math.abs(dy / dx) > 0.65) continue;
          } else {
            if (Math.abs(dy) < 1e-3 || Math.abs(dx / dy) > 0.65) continue;
          }

          const nx = -dy / len;
          const ny = dx / len;
          const c = -(nx * p1.x + ny * p1.y);
          const inliers = [];
          for (let k = 0; k < n; k++) {
            const dist = Math.abs(nx * pts[k].x + ny * pts[k].y + c);
            if (dist <= 2.6) inliers.push(pts[k]);
          }
          if (inliers.length > bestInliers.length) {
            bestInliers = inliers;
          }
        }
      }

      if (bestInliers.length < Math.max(8, Math.floor(n * 0.35))) return null;

      // Least-squares fit over best inliers (y = m*x + b if horizontal, x = m*y + b if vertical)
      let s1 = 0, s2 = 0, s11 = 0, s12 = 0;
      const mCount = bestInliers.length;
      for (const p of bestInliers) {
        const u = horizontal ? p.x : p.y;
        const v = horizontal ? p.y : p.x;
        s1 += u;
        s2 += v;
        s11 += u * u;
        s12 += u * v;
      }
      const denom = mCount * s11 - s1 * s1;
      if (Math.abs(denom) < 1e-6) return null;
      const slope = (mCount * s12 - s1 * s2) / denom;
      const intercept = (s2 - slope * s1) / mCount;
      if (Math.abs(slope) > 0.65) return null;

      return horizontal
        ? { a: slope, b: -1, c: intercept }
        : { a: -1, b: slope, c: intercept };
    }

    function intersectLines(L1, L2) {
      if (!L1 || !L2) return null;
      const det = L1.a * L2.b - L2.a * L1.b;
      if (Math.abs(det) < 1e-6) return null;
      return {
        x: (L1.b * L2.c - L2.b * L1.c) / det,
        y: (L2.a * L1.c - L1.a * L2.c) / det
      };
    }

    function autoDetectDocumentQuad(showFeedback = true) {
      const c = state.crop.rawCanvas || document.getElementById('cropCanvas');
      if (!c || !c.width || !c.height) return false;
      let detected = null;

      try {
        const sw = 180;
        const sh = Math.max(60, Math.round((c.height / c.width) * sw));
        const sample = document.createElement('canvas');
        sample.width = sw;
        sample.height = sh;
        const sctx = sample.getContext('2d', { willReadFrequently: true });
        sctx.drawImage(c, 0, 0, sw, sh);
        const rgba = sctx.getImageData(0, 0, sw, sh).data;

        const lum = new Float32Array(sw * sh);
        for (let i = 0; i < sw * sh; i++) {
          const idx = i * 4;
          lum[i] = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
        }

        // Light 3x3 smoothing to suppress paper text noise
        const smooth = new Float32Array(sw * sh);
        for (let y = 0; y < sh; y++) {
          for (let x = 0; x < sw; x++) {
            const x0 = Math.max(0, x - 1), x1 = Math.min(sw - 1, x + 1);
            const y0 = Math.max(0, y - 1), y1 = Math.min(sh - 1, y + 1);
            const val = (
              lum[y0 * sw + x0] + 2 * lum[y0 * sw + x] + lum[y0 * sw + x1] +
              2 * lum[y * sw + x0] + 4 * lum[y * sw + x] + 2 * lum[y * sw + x1] +
              lum[y1 * sw + x0] + 2 * lum[y1 * sw + x] + lum[y1 * sw + x1]
            ) / 16;
            smooth[y * sw + x] = val;
          }
        }

        const grad = new Float32Array(sw * sh);
        for (let y = 1; y < sh - 1; y++) {
          for (let x = 1; x < sw - 1; x++) {
            const gx = smooth[y * sw + (x + 1)] - smooth[y * sw + (x - 1)];
            const gy = smooth[(y + 1) * sw + x] - smooth[(y - 1) * sw + x];
            grad[y * sw + x] = Math.hypot(gx, gy);
          }
        }

        const topPts = [], botPts = [], leftPts = [], rightPts = [];
        const xStart = Math.floor(sw * 0.14), xEnd = Math.ceil(sw * 0.86);
        const yStart = Math.floor(sh * 0.14), yEnd = Math.ceil(sh * 0.86);
        const maxScanY = Math.floor(sh * 0.45);
        const maxScanX = Math.floor(sw * 0.45);

        for (let x = xStart; x <= xEnd; x += 2) {
          let bestTopY = -1, bestTopScore = 18;
          for (let y = 3; y < maxScanY; y++) {
            const g = grad[y * sw + x];
            const stepDiff = Math.abs(smooth[Math.min(sh - 1, y + 3) * sw + x] - smooth[Math.max(0, y - 3) * sw + x]);
            if (g > bestTopScore && stepDiff > 16) {
              bestTopScore = g;
              bestTopY = y;
              if (g > 38) break;
            }
          }
          if (bestTopY > 2) topPts.push({ x, y: bestTopY });

          let bestBotY = -1, bestBotScore = 18;
          for (let y = sh - 4; y > sh - maxScanY; y--) {
            const g = grad[y * sw + x];
            const stepDiff = Math.abs(smooth[Math.min(sh - 1, y + 3) * sw + x] - smooth[Math.max(0, y - 3) * sw + x]);
            if (g > bestBotScore && stepDiff > 16) {
              bestBotScore = g;
              bestBotY = y;
              if (g > 38) break;
            }
          }
          if (bestBotY > 0) botPts.push({ x, y: bestBotY });
        }

        for (let y = yStart; y <= yEnd; y += 2) {
          let bestLeftX = -1, bestLeftScore = 18;
          for (let x = 3; x < maxScanX; x++) {
            const g = grad[y * sw + x];
            const stepDiff = Math.abs(smooth[y * sw + Math.min(sw - 1, x + 3)] - smooth[y * sw + Math.max(0, x - 3)]);
            if (g > bestLeftScore && stepDiff > 16) {
              bestLeftScore = g;
              bestLeftX = x;
              if (g > 38) break;
            }
          }
          if (bestLeftX > 2) leftPts.push({ x: bestLeftX, y });

          let bestRightX = -1, bestRightScore = 18;
          for (let x = sw - 4; x > sw - maxScanX; x--) {
            const g = grad[y * sw + x];
            const stepDiff = Math.abs(smooth[y * sw + Math.min(sw - 1, x + 3)] - smooth[y * sw + Math.max(0, x - 3)]);
            if (g > bestRightScore && stepDiff > 16) {
              bestRightScore = g;
              bestRightX = x;
              if (g > 38) break;
            }
          }
          if (bestRightX > 0) rightPts.push({ x: bestRightX, y });
        }

        const Ltop = fitLineRansac(topPts, true);
        const Lbot = fitLineRansac(botPts, true);
        const Lleft = fitLineRansac(leftPts, false);
        const Lright = fitLineRansac(rightPts, false);

        if (Ltop && Lbot && Lleft && Lright) {
          const tlPx = intersectLines(Ltop, Lleft);
          const trPx = intersectLines(Ltop, Lright);
          const brPx = intersectLines(Lbot, Lright);
          const blPx = intersectLines(Lbot, Lleft);
          if (tlPx && trPx && brPx && blPx) {
            const clamp01 = v => Math.min(1, Math.max(0, v));
            const cand = {
              tl: { x: clamp01(tlPx.x / sw), y: clamp01(tlPx.y / sh) },
              tr: { x: clamp01(trPx.x / sw), y: clamp01(trPx.y / sh) },
              br: { x: clamp01(brPx.x / sw), y: clamp01(brPx.y / sh) },
              bl: { x: clamp01(blPx.x / sw), y: clamp01(blPx.y / sh) }
            };
            const area = 0.5 * Math.abs(
              (cand.tl.x * cand.tr.y - cand.tr.x * cand.tl.y) +
              (cand.tr.x * cand.br.y - cand.br.x * cand.tr.y) +
              (cand.br.x * cand.bl.y - cand.bl.x * cand.br.y) +
              (cand.bl.x * cand.tl.y - cand.tl.x * cand.bl.y)
            );
            if (area > 0.16 && area < 0.96 && isValidConvexQuad(cand)) {
              detected = cand;
            }
          }
        }

        // Secondary fallback only when outer corners clearly show a darker desk/background
        if (!detected) {
          const cornerAvg = (lum[0] + lum[sw - 1] + lum[(sh - 1) * sw] + lum[sh * sw - 1]) / 4;
          if (cornerAvg < 165) {
            let minX = sw, minY = sh, maxX = 0, maxY = 0;
            for (let y = 1; y < sh - 1; y++) {
              for (let x = 1; x < sw - 1; x++) {
                if (Math.abs(lum[y * sw + x] - cornerAvg) > 22) {
                  if (x < minX) minX = x;
                  if (x > maxX) maxX = x;
                  if (y < minY) minY = y;
                  if (y > maxY) maxY = y;
                }
              }
            }
            const bw = (maxX - minX) / sw;
            const bh = (maxY - minY) / sh;
            if (bw > 0.35 && bh > 0.35 && bw < 0.97 && bh < 0.97) {
              const cand = cornersFromRect(
                Math.max(0.01, minX / sw),
                Math.max(0.01, minY / sh),
                Math.min(0.98, bw),
                Math.min(0.98, bh)
              );
              if (isValidConvexQuad(cand)) detected = cand;
            }
          }
        }
      } catch (_) {}

      if (detected) {
        state.crop.corners = detected;
        updateCropOverlayUI();
        if (showFeedback) showToast('Document corners auto-detected');
        return true;
      }

      if (showFeedback) {
        state.crop.corners = createFullCorners();
        updateCropOverlayUI();
        showToast('No inner border detected — drag corners freely');
      }
      return false;
    }

    function updateCropOverlayUI() {
      const c = state.crop.corners;
      const toSvg = p => `${(p.x * 1000).toFixed(2)},${(p.y * 1000).toFixed(2)}`;
      const polyStr = `${toSvg(c.tl)} ${toSvg(c.tr)} ${toSvg(c.br)} ${toSvg(c.bl)}`;

      const maskPath = document.getElementById('cropMaskPath');
      const quadFill = document.getElementById('cropQuadFill');
      const quadOutline = document.getElementById('cropQuadOutline');
      if (maskPath) {
        const x0 = (c.tl.x * 1000).toFixed(2), y0 = (c.tl.y * 1000).toFixed(2);
        const x1 = (c.tr.x * 1000).toFixed(2), y1 = (c.tr.y * 1000).toFixed(2);
        const x2 = (c.br.x * 1000).toFixed(2), y2 = (c.br.y * 1000).toFixed(2);
        const x3 = (c.bl.x * 1000).toFixed(2), y3 = (c.bl.y * 1000).toFixed(2);
        maskPath.setAttribute('d', `M0,0 H1000 V1000 H0 Z M${x0},${y0} L${x1},${y1} L${x2},${y2} L${x3},${y3} Z`);
      }
      if (quadFill) quadFill.setAttribute('points', polyStr);
      if (quadOutline) quadOutline.setAttribute('points', polyStr);

      const lerpPt = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      const setLine = (id, p1, p2) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.setAttribute('x1', (p1.x * 1000).toFixed(2));
        el.setAttribute('y1', (p1.y * 1000).toFixed(2));
        el.setAttribute('x2', (p2.x * 1000).toFixed(2));
        el.setAttribute('y2', (p2.y * 1000).toFixed(2));
      };
      setLine('cropGridH1', lerpPt(c.tl, c.bl, 1 / 3), lerpPt(c.tr, c.br, 1 / 3));
      setLine('cropGridH2', lerpPt(c.tl, c.bl, 2 / 3), lerpPt(c.tr, c.br, 2 / 3));
      setLine('cropGridV1', lerpPt(c.tl, c.tr, 1 / 3), lerpPt(c.bl, c.br, 1 / 3));
      setLine('cropGridV2', lerpPt(c.tl, c.tr, 2 / 3), lerpPt(c.bl, c.br, 2 / 3));

      const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      const handleCoords = {
        tl: c.tl,
        t: mid(c.tl, c.tr),
        tr: c.tr,
        r: mid(c.tr, c.br),
        br: c.br,
        b: mid(c.br, c.bl),
        bl: c.bl,
        l: mid(c.bl, c.tl)
      };

      document.querySelectorAll('.crop-handle').forEach(el => {
        const pt = handleCoords[el.dataset.handle];
        if (pt) {
          el.style.left = `${pt.x * 100}%`;
          el.style.top = `${pt.y * 100}%`;
        }
      });
    }

    function updateCropLoupe(normPt, clientX) {
      const loupe = document.getElementById('cropLoupe');
      const src = document.getElementById('cropCanvas');
      const stage = document.getElementById('cropStage');
      if (!loupe || !src || !stage || !src.width || !src.height) return;

      const stageRect = stage.getBoundingClientRect();
      const loupeSize = loupe.offsetWidth || 112;
      const placeRight = clientX < stageRect.left + stageRect.width / 2;
      loupe.style.top = `${Math.round(stageRect.top + 12)}px`;
      loupe.style.left = placeRight
        ? `${Math.round(stageRect.right - loupeSize - 12)}px`
        : `${Math.round(stageRect.left + 12)}px`;
      loupe.classList.remove('hidden');

      const lw = loupe.width;
      const lh = loupe.height;
      const lctx = loupe.getContext('2d');
      lctx.fillStyle = '#0f172a';
      lctx.fillRect(0, 0, lw, lh);

      const sampleSpan = Math.max(48, Math.round(Math.min(src.width, src.height) * 0.14));
      const cx = normPt.x * src.width;
      const cy = normPt.y * src.height;
      const rawSx = cx - sampleSpan / 2;
      const rawSy = cy - sampleSpan / 2;
      const csx = Math.max(0, rawSx);
      const csy = Math.max(0, rawSy);
      const cex = Math.min(src.width, rawSx + sampleSpan);
      const cey = Math.min(src.height, rawSy + sampleSpan);
      const csw = cex - csx;
      const csh = cey - csy;
      if (csw > 0 && csh > 0) {
        const dx = ((csx - rawSx) / sampleSpan) * lw;
        const dy = ((csy - rawSy) / sampleSpan) * lh;
        const dw = (csw / sampleSpan) * lw;
        const dh = (csh / sampleSpan) * lh;
        lctx.imageSmoothingEnabled = true;
        lctx.imageSmoothingQuality = 'high';
        lctx.drawImage(src, csx, csy, csw, csh, dx, dy, dw, dh);
      }

      // Precision crosshair
      lctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
      lctx.lineWidth = 2;
      lctx.beginPath();
      lctx.moveTo(lw / 2 - 14, lh / 2);
      lctx.lineTo(lw / 2 + 14, lh / 2);
      lctx.moveTo(lw / 2, lh / 2 - 14);
      lctx.lineTo(lw / 2, lh / 2 + 14);
      lctx.stroke();

      lctx.fillStyle = '#ffffff';
      lctx.beginPath();
      lctx.arc(lw / 2, lh / 2, 3, 0, Math.PI * 2);
      lctx.fill();
    }

    function hideCropLoupe() {
      const loupe = document.getElementById('cropLoupe');
      if (loupe) loupe.classList.add('hidden');
    }

    function moveCornerSafely(key, nx, ny) {
      const clampedX = Math.min(1, Math.max(0, nx));
      const clampedY = Math.min(1, Math.max(0, ny));
      const old = state.crop.corners[key];

      const test = candidate => {
        const next = cloneCorners(state.crop.corners);
        next[key] = candidate;
        return isValidConvexQuad(next) ? next : null;
      };

      let valid = test({ x: clampedX, y: clampedY });
      if (valid) { state.crop.corners = valid; return; }

      valid = test({ x: clampedX, y: old.y });
      if (valid) { state.crop.corners = valid; return; }

      valid = test({ x: old.x, y: clampedY });
      if (valid) { state.crop.corners = valid; return; }

      let lo = 0, hi = 1, best = null;
      for (let i = 0; i < 8; i++) {
        const midT = (lo + hi) / 2;
        const cand = test({
          x: old.x + (clampedX - old.x) * midT,
          y: old.y + (clampedY - old.y) * midT
        });
        if (cand) { best = cand; lo = midT; }
        else { hi = midT; }
      }
      if (best) state.crop.corners = best;
    }

    function moveEdgeSafely(edgeKey, dx, dy) {
      const base = state.crop.moveStartCorners;
      if (!base) return;
      const pairMap = { t: ['tl', 'tr'], r: ['tr', 'br'], b: ['br', 'bl'], l: ['bl', 'tl'] };
      const pair = pairMap[edgeKey];
      if (!pair) return;

      const tryScale = t => {
        const next = cloneCorners(base);
        for (const k of pair) {
          next[k] = {
            x: Math.min(1, Math.max(0, base[k].x + dx * t)),
            y: Math.min(1, Math.max(0, base[k].y + dy * t))
          };
        }
        return isValidConvexQuad(next) ? next : null;
      };

      let valid = tryScale(1);
      if (valid) { state.crop.corners = valid; return; }

      let lo = 0, hi = 1, best = null;
      for (let i = 0; i < 8; i++) {
        const m = (lo + hi) / 2;
        const cand = tryScale(m);
        if (cand) { best = cand; lo = m; }
        else { hi = m; }
      }
      if (best) state.crop.corners = best;
    }

    function initCropHandles() {
      const stage = document.getElementById('cropStage');
      if (stage && typeof ResizeObserver === 'function') {
        const ro = new ResizeObserver(() => fitCropCanvasToStage());
        ro.observe(stage);
      }
      window.addEventListener('resize', fitCropCanvasToStage);

      const overlaySvg = document.getElementById('cropOverlaySvg');

      const startBoxMove = e => {
        e.preventDefault();
        try { overlaySvg.setPointerCapture(e.pointerId); } catch (_) {}
        state.crop.isMovingBox = true;
        state.crop.activeHandle = null;
        state.crop.startRect = document.getElementById('cropCanvas').getBoundingClientRect();
        state.crop.moveStartPtr = { x: e.clientX, y: e.clientY };
        state.crop.moveStartCorners = cloneCorners(state.crop.corners);
      };

      // Mobile-friendly proximity grab: corners get priority before whole-quad move
      if (overlaySvg) {
        overlaySvg.addEventListener('pointerdown', e => {
          if (state.crop.activeHandle || state.crop.isMovingBox) return;
          const rect = document.getElementById('cropCanvas').getBoundingClientRect();
          if (!rect || !rect.width || !rect.height) return;
          const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
          const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));

          const c = state.crop.corners;
          let bestKey = null, bestPxDist = 32;
          for (const k of ['tl', 'tr', 'br', 'bl']) {
            const pxDist = Math.hypot((c[k].x - nx) * rect.width, (c[k].y - ny) * rect.height);
            if (pxDist < bestPxDist) {
              bestPxDist = pxDist;
              bestKey = k;
            }
          }
          if (bestKey) {
            e.preventDefault();
            try { overlaySvg.setPointerCapture(e.pointerId); } catch (_) {}
            state.crop.activeHandle = bestKey;
            state.crop.startRect = rect;
            state.crop.moveStartPtr = { x: e.clientX, y: e.clientY };
            state.crop.moveStartCorners = cloneCorners(state.crop.corners);
            updateCropLoupe(state.crop.corners[bestKey], e.clientX);
          } else if (pointInQuad(nx, ny)) {
            startBoxMove(e);
          }
        });

        overlaySvg.addEventListener('pointermove', e => {
          if (state.crop.isMovingBox) {
            const rect = state.crop.startRect;
            if (!rect || !rect.width || !rect.height) return;
            const sc = state.crop.moveStartCorners;
            const bb = getCornerBoundingBox(sc);
            let dx = (e.clientX - state.crop.moveStartPtr.x) / rect.width;
            let dy = (e.clientY - state.crop.moveStartPtr.y) / rect.height;
            dx = Math.max(-bb.x, Math.min(1 - (bb.x + bb.w), dx));
            dy = Math.max(-bb.y, Math.min(1 - (bb.y + bb.h), dy));
            state.crop.corners = {
              tl: { x: sc.tl.x + dx, y: sc.tl.y + dy },
              tr: { x: sc.tr.x + dx, y: sc.tr.y + dy },
              br: { x: sc.br.x + dx, y: sc.br.y + dy },
              bl: { x: sc.bl.x + dx, y: sc.bl.y + dy }
            };
            updateCropOverlayUI();
          } else if (state.crop.activeHandle) {
            applyHandlePointerMove(e, state.crop.activeHandle);
          }
        });

        const endOverlayDrag = e => {
          if (state.crop.isMovingBox) {
            state.crop.isMovingBox = false;
          }
          if (state.crop.activeHandle) {
            state.crop.activeHandle = null;
            hideCropLoupe();
          }
          try { overlaySvg.releasePointerCapture(e.pointerId); } catch (_) {}
        };
        overlaySvg.addEventListener('pointerup', endOverlayDrag);
        overlaySvg.addEventListener('pointercancel', endOverlayDrag);
      }

      function applyHandlePointerMove(e, h) {
        const rect = state.crop.startRect;
        if (!rect || !rect.width || !rect.height) return;

        const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
        const normRatio = getNormalizedAspectRatio();

        if (!normRatio) {
          if (h === 'tl' || h === 'tr' || h === 'br' || h === 'bl') {
            moveCornerSafely(h, nx, ny);
            updateCropLoupe(state.crop.corners[h], e.clientX);
          } else {
            const dx = (e.clientX - state.crop.moveStartPtr.x) / rect.width;
            const dy = (e.clientY - state.crop.moveStartPtr.y) / rect.height;
            moveEdgeSafely(h, dx, dy);
          }
          updateCropOverlayUI();
          return;
        }

        // Aspect-ratio locked rectangle mode
        const minSize = 0.10;
        const b = getCornerBoundingBox(state.crop.corners);
        let left = b.x, top = b.y, right = b.x + b.w, bottom = b.y + b.h;
        const minW = Math.max(minSize, minSize * normRatio);
        const minH = minW / normRatio;

        if (h.length === 2) {
          const isW = h.includes('l');
          const isN = h.includes('t');
          const anchorX = isW ? right : left;
          const anchorY = isN ? bottom : top;
          const maxW = isW ? anchorX : (1 - anchorX);
          const maxH = isN ? anchorY : (1 - anchorY);

          let desiredW = Math.max(0, isW ? (anchorX - nx) : (nx - anchorX));
          let desiredH = desiredW / normRatio;
          if (desiredW < minW) { desiredW = minW; desiredH = minH; }
          if (desiredW > maxW) { desiredW = maxW; desiredH = desiredW / normRatio; }
          if (desiredH > maxH) { desiredH = maxH; desiredW = desiredH * normRatio; }

          if (desiredW > 0.04 && desiredH > 0.04) {
            left = isW ? anchorX - desiredW : anchorX;
            top = isN ? anchorY - desiredH : anchorY;
            state.crop.corners = cornersFromRect(Math.max(0, left), Math.max(0, top), Math.min(1, desiredW), Math.min(1, desiredH));
            updateCropLoupe(state.crop.corners[h], e.clientX);
          }
        } else if (h === 'r' || h === 'l') {
          const anchorX = h === 'l' ? right : left;
          const centerY = (top + bottom) / 2;
          const maxW = h === 'l' ? anchorX : (1 - anchorX);
          const maxH = Math.min(centerY, 1 - centerY) * 2;

          let desiredW = Math.max(0, h === 'l' ? (anchorX - nx) : (nx - anchorX));
          let desiredH = desiredW / normRatio;
          if (desiredW < minW) { desiredW = minW; desiredH = minH; }
          if (desiredW > maxW) { desiredW = maxW; desiredH = desiredW / normRatio; }
          if (desiredH > maxH) { desiredH = maxH; desiredW = desiredH * normRatio; }

          if (desiredW > 0.04 && desiredH > 0.04) {
            left = h === 'l' ? anchorX - desiredW : anchorX;
            top = Math.max(0, Math.min(1 - desiredH, centerY - desiredH / 2));
            state.crop.corners = cornersFromRect(Math.max(0, left), top, desiredW, desiredH);
          }
        } else if (h === 't' || h === 'b') {
          const anchorY = h === 't' ? bottom : top;
          const centerX = (left + right) / 2;
          const maxH = h === 't' ? anchorY : (1 - anchorY);
          const maxW = Math.min(centerX, 1 - centerX) * 2;

          let desiredH = Math.max(0, h === 't' ? (anchorY - ny) : (ny - anchorY));
          let desiredW = desiredH * normRatio;
          if (desiredH < minH) { desiredH = minH; desiredW = minW; }
          if (desiredH > maxH) { desiredH = maxH; desiredW = desiredH * normRatio; }
          if (desiredW > maxW) { desiredW = maxW; desiredH = desiredW / normRatio; }

          if (desiredW > 0.04 && desiredH > 0.04) {
            top = h === 't' ? anchorY - desiredH : anchorY;
            left = Math.max(0, Math.min(1 - desiredW, centerX - desiredW / 2));
            state.crop.corners = cornersFromRect(left, Math.max(0, top), desiredW, desiredH);
          }
        }
        updateCropOverlayUI();
      }

      document.querySelectorAll('.crop-handle').forEach(handle => {
        handle.addEventListener('pointerdown', e => {
          e.preventDefault();
          e.stopPropagation();
          try { handle.setPointerCapture(e.pointerId); } catch (_) {}
          state.crop.activeHandle = handle.dataset.handle;
          state.crop.isMovingBox = false;
          state.crop.startRect = document.getElementById('cropCanvas').getBoundingClientRect();
          state.crop.moveStartPtr = { x: e.clientX, y: e.clientY };
          state.crop.moveStartCorners = cloneCorners(state.crop.corners);
          if (['tl', 'tr', 'br', 'bl'].includes(state.crop.activeHandle)) {
            updateCropLoupe(state.crop.corners[state.crop.activeHandle], e.clientX);
          }
        });

        handle.addEventListener('pointermove', e => {
          if (!state.crop.activeHandle || state.crop.activeHandle !== handle.dataset.handle) return;
          applyHandlePointerMove(e, handle.dataset.handle);
        });

        const endHandle = e => {
          if (state.crop.activeHandle === handle.dataset.handle) {
            state.crop.activeHandle = null;
            hideCropLoupe();
            try { handle.releasePointerCapture(e.pointerId); } catch (_) {}
          }
        };
        handle.addEventListener('pointerup', endHandle);
        handle.addEventListener('pointercancel', endHandle);
      });
    }

    function perspectiveWarpCanvas(srcCanvas, corners, targetRatio = null) {
      if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) {
        throw new Error('Source image buffer is unavailable.');
      }
      const srcW = srcCanvas.width;
      const srcH = srcCanvas.height;
      const p0 = { x: corners.tl.x * srcW, y: corners.tl.y * srcH };
      const p1 = { x: corners.tr.x * srcW, y: corners.tr.y * srcH };
      const p2 = { x: corners.br.x * srcW, y: corners.br.y * srcH };
      const p3 = { x: corners.bl.x * srcW, y: corners.bl.y * srcH };

      const isAxisRect =
        Math.abs(p0.x - p3.x) < 1.5 &&
        Math.abs(p1.x - p2.x) < 1.5 &&
        Math.abs(p0.y - p1.y) < 1.5 &&
        Math.abs(p3.y - p2.y) < 1.5;

      const maxOutDim = 2200;

      if (isAxisRect) {
        const sx = Math.max(0, Math.round(Math.min(p0.x, p3.x)));
        const sy = Math.max(0, Math.round(Math.min(p0.y, p1.y)));
        const sw = Math.max(20, Math.min(srcW - sx, Math.round(Math.max(p1.x, p2.x) - sx)));
        const sh = Math.max(20, Math.min(srcH - sy, Math.round(Math.max(p3.y, p2.y) - sy)));
        const scale = Math.min(1, maxOutDim / Math.max(sw, sh, 1));
        const outW = Math.max(20, Math.round(sw * scale));
        const outH = Math.max(20, Math.round(sh * scale));

        const out = document.createElement('canvas');
        out.width = outW;
        out.height = outH;
        const octx = out.getContext('2d');
        if (!octx) {
          freeCanvas(out);
          throw new Error('Unable to allocate crop output buffer.');
        }
        octx.fillStyle = '#ffffff';
        octx.fillRect(0, 0, outW, outH);
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, outW, outH);
        return out;
      }

      const wTop = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const wBot = Math.hypot(p2.x - p3.x, p2.y - p3.y);
      const hLeft = Math.hypot(p3.x - p0.x, p3.y - p0.y);
      const hRight = Math.hypot(p2.x - p1.x, p2.y - p1.y);

      let rawW = Math.max(20, Math.max(wTop, wBot));
      let rawH = Math.max(20, Math.max(hLeft, hRight));
      if (targetRatio) {
        rawH = Math.max(20, rawW / targetRatio);
      }

      const outScale = Math.min(1, maxOutDim / Math.max(rawW, rawH, 1));
      const outW = Math.max(20, Math.round(rawW * outScale));
      const outH = Math.max(20, Math.round(rawH * outScale));

      // Heckbert projective mapping from unit square [0,1]^2 -> quad (p0,p1,p2,p3)
      const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, sumX = p0.x - p1.x + p2.x - p3.x;
      const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, sumY = p0.y - p1.y + p2.y - p3.y;
      const denom = dx1 * dy2 - dx2 * dy1;
      let g = 0, h = 0;
      if (Math.abs(denom) > 1e-7 && (Math.abs(sumX) > 1e-6 || Math.abs(sumY) > 1e-6)) {
        g = (sumX * dy2 - sumY * dx2) / denom;
        h = (dx1 * sumY - dy1 * sumX) / denom;
      }
      const a = p1.x - p0.x + g * p1.x;
      const b = p3.x - p0.x + h * p3.x;
      const c = p0.x;
      const d = p1.y - p0.y + g * p1.y;
      const e = p3.y - p0.y + h * p3.y;
      const f = p0.y;

      const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
      if (!sctx) throw new Error('Unable to read source crop canvas.');
      const srcData = sctx.getImageData(0, 0, srcW, srcH).data;
      const out = document.createElement('canvas');
      out.width = outW;
      out.height = outH;
      const octx = out.getContext('2d');
      if (!octx) {
        freeCanvas(out);
        throw new Error('Unable to allocate crop output buffer.');
      }
      const outImg = octx.createImageData(outW, outH);
      const dst = outImg.data;

      const maxSX = srcW - 1;
      const maxSY = srcH - 1;
      const invW = outW > 1 ? 1 / (outW - 1) : 0;
      const invH = outH > 1 ? 1 / (outH - 1) : 0;

      for (let oy = 0; oy < outH; oy++) {
        const v = oy * invH;
        const bv = b * v + c;
        const ev = e * v + f;
        const hv = h * v + 1;
        const rowOffset = oy * outW * 4;

        for (let ox = 0; ox < outW; ox++) {
          const u = ox * invW;
          const wDen = g * u + hv;
          const invDen = wDen > 1e-6 ? 1 / wDen : 1;
          let sx = (a * u + bv) * invDen;
          let sy = (d * u + ev) * invDen;

          if (sx < 0) sx = 0; else if (sx > maxSX) sx = maxSX;
          if (sy < 0) sy = 0; else if (sy > maxSY) sy = maxSY;

          const x0 = sx | 0;
          const y0 = sy | 0;
          const x1 = x0 < maxSX ? x0 + 1 : maxSX;
          const y1 = y0 < maxSY ? y0 + 1 : maxSY;
          const fx = sx - x0;
          const fy = sy - y0;
          const ifx = 1 - fx;
          const ify = 1 - fy;

          const i00 = (y0 * srcW + x0) * 4;
          const i10 = (y0 * srcW + x1) * 4;
          const i01 = (y1 * srcW + x0) * 4;
          const i11 = (y1 * srcW + x1) * 4;

          const w00 = ifx * ify;
          const w10 = fx * ify;
          const w01 = ifx * fy;
          const w11 = fx * fy;

          const di = rowOffset + ox * 4;
          dst[di]     = srcData[i00]     * w00 + srcData[i10]     * w10 + srcData[i01]     * w01 + srcData[i11]     * w11;
          dst[di + 1] = srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11;
          dst[di + 2] = srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11;
          dst[di + 3] = 255;
        }
      }

      octx.putImageData(outImg, 0, 0);
      return out;
    }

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

    async function applyCropAndProceed() {
      hideCropError();
      const c = state.crop.corners;
      const eps = 0.002;
      const isFullRect =
        c.tl.x <= eps && c.tl.y <= eps &&
        c.tr.x >= 1 - eps && c.tr.y <= eps &&
        c.br.x >= 1 - eps && c.br.y >= 1 - eps &&
        c.bl.x <= eps && c.bl.y >= 1 - eps;
      const isUnchangedRotation = ((state.crop.rotation % 360) + 360) % 360 === 0;
      const isOriginalEnhance = state.crop.enhanceMode === 'original';

      if (!state.crop.fromCamera && isFullRect && isUnchangedRotation && isOriginalEnhance) {
        closeCropMode();
        showToast('Original image kept without crop changes');
        return;
      }

      const applyBtn = document.getElementById('applyCropBtn');
      if (applyBtn) applyBtn.disabled = true;

      let out = null;
      try {
        clearCropPreviewCache();
        const srcCanvas = state.crop.rawCanvas || document.getElementById('cropCanvas');
        let targetRatio = state.crop.aspectRatio;
        if (!targetRatio && state.crop.fromCamera && state.cameraRatio === 'a4') {
          const quadW = Math.max(
            Math.hypot((c.tr.x - c.tl.x) * srcCanvas.width, (c.tr.y - c.tl.y) * srcCanvas.height),
            Math.hypot((c.br.x - c.bl.x) * srcCanvas.width, (c.br.y - c.bl.y) * srcCanvas.height)
          );
          const quadH = Math.max(
            Math.hypot((c.bl.x - c.tl.x) * srcCanvas.width, (c.bl.y - c.tl.y) * srcCanvas.height),
            Math.hypot((c.br.x - c.tr.x) * srcCanvas.width, (c.br.y - c.tr.y) * srcCanvas.height)
          );
          const rawRatio = quadW / Math.max(1, quadH);
          if (rawRatio >= 0.45 && rawRatio <= 2.2) {
            targetRatio = rawRatio > 1.05 ? (297 / 210) : (210 / 297);
          }
        }
        out = perspectiveWarpCanvas(srcCanvas, c, targetRatio);
        enhanceDocumentCanvas(out, state.crop.enhanceMode);

        const newBase = out.toDataURL('image/jpeg', 0.94);
        if (!isValidImageDataUrl(newBase)) {
          throw new Error('Unable to encode cropped document image.');
        }
        freeCanvas(out);
        out = null;

        const thumbSrc = await generateThumbnail(newBase);
        const enhanceApplied = state.crop.enhanceMode !== 'original';

        if (state.crop.fromCamera) {
          const newPage = {
            id: 'pg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            title: `Camera_Scan_${state.pages.length + 1}.jpg`,
            type: 'camera',
            baseSrc: newBase,
            thumbSrc,
            cropEnhanced: enhanceApplied,
            adjustments: createDefaultAdjustments()
          };
          state.pages.push(newPage);
          closeCropMode();
          await syncExistingTemplatePagesSize();
          updateWorkspaceUI();
          openViewerById(newPage.id);
          showToast(
            state.cameraRatio === 'a4'
              ? 'A4 document added to PDF!'
              : (enhanceApplied ? 'Crystal-clear document captured!' : 'Photo cropped & saved!')
          );
        } else {
          const page = state.pages[state.activePageIndex];
          if (page) {
            page.baseSrc = newBase;
            page.thumbSrc = thumbSrc;
            if (enhanceApplied) {
              page.cropEnhanced = true;
              page.adjustments = createDefaultAdjustments();
            }
          }
          activeViewerImgCache = { src: null, img: null };
          closeCropMode();
          renderActiveViewerPage(true);
          await syncExistingTemplatePagesSize();
          updateWorkspaceUI();
          showToast(enhanceApplied ? 'Crystal-clear crop applied!' : 'Crop & rotation applied');
        }
      } catch (err) {
        console.error('applyCropAndProceed error:', err);
        showCropError((err && err.message) ? err.message : 'Unable to apply crop. Please try again.');
      } finally {
        if (out) freeCanvas(out);
        if (applyBtn) applyBtn.disabled = false;
      }
    }

    // =========================================================================
    // 11. MERGED "ADD FRONT PG" TEMPLATE MODAL (MATCHES IMPORTED DOCUMENT SIZE)
    // =========================================================================
    async function getReferenceDocumentDimensions(target = 'front') {
      const docPages = state.pages.filter(p => p.type !== 'front' && p.type !== 'last');
      let refPage = null;
      if (docPages.length) {
        refPage = target === 'last' ? docPages[docPages.length - 1] : docPages[0];
      } else if (state.pages.length) {
        refPage = state.pages[0];
      }
      if (!refPage) return { width: 794, height: 1123 };
      try {
        const decoded = await decodeImageFast(refPage.baseSrc);
        const w = Math.max(200, Math.round(decoded.width));
        const h = Math.max(200, Math.round(decoded.height));
        if (decoded.close) decoded.close();
        return { width: w, height: h };
      } catch (_) {
        return { width: 794, height: 1123 };
      }
    }

    async function syncTemplateCanvasSize(target = state.templateTarget) {
      const c = document.getElementById('templatePreviewCanvas');
      if (!c) return;
      const dims = await getReferenceDocumentDimensions(target);
      if (c.width !== dims.width || c.height !== dims.height) {
        c.width = dims.width;
        c.height = dims.height;
      }
    }

    async function syncExistingTemplatePagesSize() {
      const hasTemplates = state.pages.some(p => (p.type === 'front' || p.type === 'last') && p.templateConfig);
      if (!hasTemplates) return;
      const docPages = state.pages.filter(p => p.type !== 'front' && p.type !== 'last');
      if (!docPages.length) return;

      const work = document.createElement('canvas');
      for (const page of state.pages) {
        if ((page.type !== 'front' && page.type !== 'last') || !page.templateConfig) continue;
        const dims = await getReferenceDocumentDimensions(page.type);
        work.width = dims.width;
        work.height = dims.height;
        renderTemplateOnCanvas(work, page.templateConfig);
        page.baseSrc = work.toDataURL('image/jpeg', 0.94);
        page.thumbSrc = await generateThumbnail(page.baseSrc);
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
        await syncTemplateCanvasSize(state.templateTarget);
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
        ? 'Edit Template Page'
        : 'Add Front Pg — Page Template';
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
        await syncTemplateCanvasSize(state.templateTarget);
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
      await syncTemplateCanvasSize(state.templateTarget);
      renderTemplatePreview();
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
      return `${fmt === 'zip' ? 'zip' : 'pdf'}::${clean}`;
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
      if (m) {
        return { baseName: cleanCurrent, saveNum: Math.max(1, parseInt(m[1], 10) || 1) };
      }
      if (cleanInput.toLowerCase() === cleanCurrent.toLowerCase()) {
        return { baseName: cleanCurrent, saveNum: 1 };
      }
      return { baseName: cleanInput, saveNum: 1 };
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

    function openSaveModal() {
      if (!state.pages.length) { showToast('Add at least one page first'); return; }
      exportFileNameEdited = false;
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
          ? 'export-fmt-btn p-3 rounded-xl bg-indigo-600/15 border-2 border-indigo-500 text-left transition'
          : 'export-fmt-btn p-3 rounded-xl t-elevated border-2 text-left transition';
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

    function updateExportHints() {
      const count = state.pages.length;
      const turbo = document.getElementById('exportTurboToggle')?.checked;
      document.getElementById('exportPageSummary').textContent = `${count} ${count === 1 ? 'page' : 'pages'} ready`;
      const sizeLabel = state.exportPageFit === 'a4' ? 'A4 Size • ' : '';
      document.getElementById('exportSpeedHint').textContent = state.exportFormat === 'zip'
        ? 'Instant STORE ZIP'
        : `${sizeLabel}${turbo ? 'Turbo Fast-Path ON' : 'Standard compression'}`;
    }

    async function preparePageForExport(page, pageIdx, qCfg, turboMode) {
      const decoded = await decodeImageFast(page.baseSrc);
      const origW = decoded.width;
      const origH = decoded.height;
      const pnText = getFormattedPageNumber(pageIdx);
      const hasFilters = !isDefaultAdjustments(page.adjustments);
      const isJpeg = page.baseSrc.startsWith('data:image/jpeg');
      const maxDim = Math.max(origW, origH);

      if (turboMode && isJpeg && !hasFilters && !pnText && maxDim <= qCfg.maxDim) {
        if (decoded.close) decoded.close();
        return { imgData: page.baseSrc, width: origW, height: origH };
      }

      const scale = Math.min(qCfg.scale, qCfg.maxDim / Math.max(1, maxDim));
      const w = Math.max(1, Math.round(origW * scale));
      const h = Math.max(1, Math.round(origH * scale));

      if (!sharedExportCanvas) sharedExportCanvas = document.createElement('canvas');
      sharedExportCanvas.width = w;
      sharedExportCanvas.height = h;
      const ctx = sharedExportCanvas.getContext('2d', { willReadFrequently: page.adjustments.sharpness > 0 });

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
      if (decoded.close) decoded.close();

      if (pnText) {
        const pnFontSize = clampPageNumberFontSize(state.pageNumbers.fontSize);
        const fs = Math.max(8, Math.round(w * (pnFontSize / 720)));
        ctx.save();
        ctx.font = `600 ${fs}px Inter, sans-serif`;
        ctx.fillStyle = '#1e293b';
        ctx.textAlign = state.pageNumbers.align;
        ctx.textBaseline = 'middle';
        const tx = state.pageNumbers.align === 'left' ? w * 0.05 : state.pageNumbers.align === 'right' ? w * 0.95 : w * 0.5;
        if (state.pageNumbers.position === 'header' || state.pageNumbers.position === 'both') {
          ctx.fillText(pnText, tx, Math.max(fs * 0.75, h * 0.04));
        }
        if (state.pageNumbers.position === 'footer' || state.pageNumbers.position === 'both') {
          ctx.fillText(pnText, tx, Math.min(h - fs * 0.75, h * 0.96));
        }
        ctx.restore();
      }

      return { imgData: sharedExportCanvas.toDataURL('image/jpeg', qCfg.jpeg), width: w, height: h };
    }

    async function executeExport() {
      const rawInputName = sanitizeFilename(document.getElementById('exportFileName').value || state.pdfName);
      const { baseName, saveNum } = resolveExportBaseAndNum(rawInputName, state.pdfName, state.exportFormat);
      const fileName = rawInputName;
      state.pdfName = baseName;
      updateWorkspaceUI();

      const turboMode = document.getElementById('exportTurboToggle').checked;
      const qualityMap = {
        sd:       { scale: 0.7,  jpeg: 0.68, maxDim: 1150 },
        standard: { scale: 1.0,  jpeg: 0.85, maxDim: 1750 },
        hd:       { scale: 1.35, jpeg: 0.94, maxDim: 2400 }
      };
      const q = qualityMap[state.exportQuality];
      const total = state.pages.length;

      closeSaveModal();
      openProgressOverlay(
        state.exportFormat === 'pdf' ? 'Building PDF...' : 'Creating Image ZIP...',
        turboMode ? 'Turbo Fast-Path active' : 'Processing pages...',
        true
      );

      try {
        if (state.exportFormat === 'pdf') {
          const JsPDFCtor = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
          if (!JsPDFCtor) throw new Error('jsPDF library is not available.');

          const compression = turboMode ? 'FAST' : 'MEDIUM';
          const isA4 = state.exportPageFit === 'a4';
          let pdf = null;

          for (let i = 0; i < total; i++) {
            if (state.operationCancelled) break;
            updateProgressOverlay({ current: i + 1, total, subtitle: `Embedding page ${i + 1}...` });

            const { imgData, width, height } = await preparePageForExport(state.pages[i], i, q, turboMode);
            const orientation = width > height ? 'l' : 'p';

            if (isA4) {
              const a4W = orientation === 'l' ? 841.89 : 595.28;
              const a4H = orientation === 'l' ? 595.28 : 841.89;
              if (!pdf) pdf = new JsPDFCtor({ orientation, unit: 'pt', format: 'a4', compress: true });
              else pdf.addPage('a4', orientation);
              const ratio = Math.min(a4W / width, a4H / height);
              const drawW = width * ratio, drawH = height * ratio;
              pdf.addImage(imgData, 'JPEG', (a4W - drawW) / 2, (a4H - drawH) / 2, drawW, drawH, undefined, compression);
            } else {
              if (!pdf) pdf = new JsPDFCtor({ orientation, unit: 'px', format: [width, height], compress: true });
              else pdf.addPage([width, height], orientation);
              pdf.addImage(imgData, 'JPEG', 0, 0, width, height, undefined, compression);
            }
            if (i % 3 === 0) await yieldToMain();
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
          if (!window.JSZip) throw new Error('JSZip library is not available.');
          const zip = new window.JSZip();

          for (let i = 0; i < total; i++) {
            if (state.operationCancelled) break;
            updateProgressOverlay({ current: i + 1, total, subtitle: `Adding image ${i + 1}...`, pct: Math.round(((i + 1) / total) * 85) });
            const { imgData } = await preparePageForExport(state.pages[i], i, q, turboMode);
            zip.file(`${fileName}_page_${String(i + 1).padStart(3, '0')}.jpg`, imgData.split(',')[1], {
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
              recordExportSaveCount(baseName, saveNum, 'zip');
              const sec = ((performance.now() - progressStartTime) / 1000).toFixed(1);
              showToast(`Saved ${fileName}_images.zip (${total} images in ${sec}s)`);
            }
          } else {
            showToast('ZIP export cancelled');
          }
        }
      } catch (err) {
        console.error('Export error:', err);
        showToast(err.message || 'Export failed.');
      } finally {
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
          if (eraserState.active || isPageTransitioning) return;
          e.preventDefault();
          e.stopPropagation();
          dragging = true;
          startX = e.clientX;
          startScale = viewerZoomState.scale;
          el.classList.add('edge-active');
          try { el.setPointerCapture(e.pointerId); } catch (_) {}
        });

        el.addEventListener('pointermove', e => {
          if (!dragging || eraserState.active) return;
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
        if (eraserState.active || isPageTransitioning) return;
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
        if (eraserState.active) return;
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

        if (eraserState.active) {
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
        if (eraserState.active) return;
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
        ['saveModal', closeSaveModal],
        ['cropView', closeCropMode]
      ];
      for (const [id, fn] of modalOrder) {
        const el = document.getElementById(id);
        if (el && !el.classList.contains('hidden')) {
          fn();
          return true;
        }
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
      ws.addEventListener('dragover', e => {
        if (isDraggingCard) return;
        if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      });
      ws.addEventListener('drop', e => {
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
        const cropOpen = !document.getElementById('cropView').classList.contains('hidden');
        const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
        if (!viewerOpen || cropOpen || eraserState.active || tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if (e.key === 'ArrowRight') navigatePage(1);
        if (e.key === 'ArrowLeft') navigatePage(-1);
        if (e.key === '+' || e.key === '=') setViewerZoom(viewerZoomState.scale + 0.25, true);
        if (e.key === '-') setViewerZoom(viewerZoomState.scale - 0.25, true);
        if (e.key === '0') resetViewerZoom(true);
      });
    }

    document.addEventListener('DOMContentLoaded', () => {
      initTheme();
      initCropHandles();
      initCameraZoomControls();
      initEditTextControls();
      initEraserPointerEvents();
      initViewerZoomEdges();
      initViewerGestures();
      initViewerStageObserver();
      initGlobalListeners();
      updateWorkspaceUI();
    });