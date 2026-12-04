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

    const state = {
      pdfName: 'Untitled_Document',
      layoutMode: 'grid',
      pages: [],
      activePageIndex: 0,
      activeFilterKey: 'brightness',
      exportFormat: 'pdf',
      exportQuality: 'standard',
      exportPageFit: 'fit',
      operationCancelled: false,
      templateTarget: 'front',
      editingTemplatePageId: null,
      cameraStream: null,
      cameraFacing: 'environment',
      pageNumbers: {
        enabled: false,
        position: 'footer',
        align: 'center',
        start: 1,
        format: 'simple',
        skipFront: false,
        skipLast: false
      },
      crop: {
        sourceImg: null,
        rotation: 0,
        ratioKey: 'original',
        aspectRatio: null,
        box: { x: 0, y: 0, w: 1, h: 1 },
        activeHandle: null,
        isMovingBox: false,
        moveStartPtr: null,
        moveStartBox: null,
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
      let saved = 'dark';
      try { saved = localStorage.getItem('docuscan_theme') || 'dark'; } catch (_) {}
      applyTheme(saved);
    }

    function toggleTheme() {
      const current = document.documentElement.getAttribute('data-theme') || 'dark';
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
      return (name || 'Untitled_Document').trim().replace(/[<>:"/\\|?*]+/g, '_') || 'Untitled_Document';
    }

    function yieldToMain() {
      return new Promise(resolve => setTimeout(resolve, 0));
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
    // 4. CAMERA MODAL & RENAME MODAL
    // =========================================================================
    async function openCameraModal() {
      document.getElementById('cameraModal').classList.remove('hidden');
      await startCameraStream();
    }

    async function startCameraStream() {
      stopCameraStream();
      const video = document.getElementById('cameraVideo');
      const errBox = document.getElementById('cameraErrorBox');
      errBox.classList.add('hidden');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        document.getElementById('cameraErrorMsg').textContent = 'Camera API is not supported in this browser.';
        errBox.classList.remove('hidden');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: state.cameraFacing, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false
        });
        state.cameraStream = stream;
        video.srcObject = stream;
      } catch (_) {
        document.getElementById('cameraErrorMsg').textContent = 'Camera access was denied or unavailable.';
        errBox.classList.remove('hidden');
      }
    }

    function stopCameraStream() {
      if (state.cameraStream) {
        state.cameraStream.getTracks().forEach(t => t.stop());
        state.cameraStream = null;
      }
      const video = document.getElementById('cameraVideo');
      if (video) video.srcObject = null;
    }

    function closeCameraModal() {
      stopCameraStream();
      document.getElementById('cameraModal').classList.add('hidden');
    }

    async function switchCameraFacing() {
      state.cameraFacing = state.cameraFacing === 'environment' ? 'user' : 'environment';
      await startCameraStream();
    }

    async function captureCameraPhoto() {
      const video = document.getElementById('cameraVideo');
      if (!video || !video.videoWidth) {
        showToast('Camera is not ready yet');
        return;
      }
      const c = document.createElement('canvas');
      c.width = video.videoWidth;
      c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
      const dataUrl = c.toDataURL('image/jpeg', 0.92);
      const thumbSrc = await generateThumbnail(dataUrl);

      state.pages.push({
        id: 'pg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        title: `Camera_Scan_${state.pages.length + 1}.jpg`,
        type: 'camera',
        baseSrc: dataUrl,
        thumbSrc,
        adjustments: createDefaultAdjustments()
      });

      closeCameraModal();
      updateWorkspaceUI();
      showToast('Photo captured!');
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

    function openPageNumberModal() {
      const pn = state.pageNumbers;
      document.getElementById('pnEnabled').checked = pn.enabled;
      document.getElementById('pnPosition').value = pn.position;
      document.getElementById('pnAlign').value = pn.align;
      document.getElementById('pnStart').value = pn.start;
      document.getElementById('pnFormat').value = pn.format;
      document.getElementById('pnSkipFront').checked = pn.skipFront;
      document.getElementById('pnSkipLast').checked = pn.skipLast;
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
    function triggerFileImport() {
      document.getElementById('fileImportInput').click();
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

    async function handleFileImport(event) {
      const inputEl = event.target;
      const files = Array.from(inputEl.files || []);
      try {
        await importFilesList(files);
      } finally {
        inputEl.value = '';
      }
    }

    async function importFilesList(files) {
      if (!files || !files.length) return;

      openProgressOverlay('Importing Files...', `Processing ${files.length} file(s)...`, true);
      let addedCount = 0;
      let singlePdfSummary = null;

      try {
        for (let i = 0; i < files.length; i++) {
          if (state.operationCancelled) break;
          const file = files[i];
          const lowerName = (file.name || '').toLowerCase();
          const ext = lowerName.split('.').pop() || '';
          const mime = (file.type || '').toLowerCase();

          try {
            let isPdf = lowerName.endsWith('.pdf') || mime.includes('pdf');
            let preBuffer = null;

            if (!isPdf && !mime.startsWith('image/') && ext !== 'docx' && ext !== 'txt') {
              try {
                preBuffer = await readFileAsArrayBuffer(file);
                if (hasPdfMagicBytes(preBuffer)) isPdf = true;
              } catch (_) {}
            }

            if (isPdf) {
              const pdfPages = await importPdfFile(file, preBuffer);
              addedCount += pdfPages;
              if (files.length === 1 && pdfPages > 0) {
                singlePdfSummary = `Imported ${pdfPages} page${pdfPages > 1 ? 's' : ''} from ${file.name}`;
              }
            } else if (mime.startsWith('image/')) {
              updateProgressOverlay({ title: 'Importing Images...', subtitle: file.name, current: i + 1, total: files.length });
              const dataUrl = await readFileAsDataURL(file);
              const thumbSrc = await generateThumbnail(dataUrl);
              state.pages.push({
                id: 'pg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
                title: file.name,
                type: 'image',
                baseSrc: dataUrl,
                thumbSrc,
                adjustments: createDefaultAdjustments()
              });
              addedCount++;
              if (i % 3 === 0) await yieldToMain();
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
              showToast(`Failed to import ${file.name}`);
            }
          }
        }
      } finally {
        closeProgressOverlay();
      }

      updateWorkspaceUI();
      if (state.operationCancelled) {
        showToast(`Import cancelled (${addedCount} page${addedCount === 1 ? '' : 's'} kept)`);
      } else if (singlePdfSummary) {
        showToast(singlePdfSummary);
      } else if (addedCount > 0) {
        showToast(`Imported ${addedCount} page${addedCount > 1 ? 's' : ''}!`);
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
      if (eraserState.active) exitEraserMode(false);
      resetViewerZoom(false);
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
        img = await loadImage(page.baseSrc);
        activeViewerImgCache = { src: page.baseSrc, img };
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

      if (pnText && (state.pageNumbers.position === 'header' || state.pageNumbers.position === 'both')) {
        headerEl.textContent = pnText;
        headerEl.className = `absolute top-2 inset-x-4 text-xs sm:text-sm font-semibold text-slate-800 pointer-events-none ${alignCls}`;
      } else {
        headerEl.className = 'hidden';
      }

      if (pnText && (state.pageNumbers.position === 'footer' || state.pageNumbers.position === 'both')) {
        footerEl.textContent = pnText;
        footerEl.className = `absolute bottom-2 inset-x-4 text-xs sm:text-sm font-semibold text-slate-800 pointer-events-none ${alignCls}`;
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
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate(rad);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

      page.baseSrc = c.toDataURL('image/jpeg', 0.94);
      page.thumbSrc = await generateThumbnail(page.baseSrc);
      activeViewerImgCache = { src: null, img: null };
      textEditState.previewImg = await loadImage(page.baseSrc);
      renderEditTextPreview();
      await renderActiveViewerPage(true);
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
    // 10. INTERACTIVE 8-POINT CROP MODE WITH ASPECT RATIO OPTIONS
    // =========================================================================
    async function openCropMode() {
      const page = state.pages[state.activePageIndex];
      if (!page) return;
      if (eraserState.active) exitEraserMode(false);
      state.crop.sourceImg = await loadImage(page.baseSrc);
      state.crop.rotation = 0;
      state.crop.ratioKey = 'original';
      state.crop.aspectRatio = null;
      state.crop.box = { x: 0, y: 0, w: 1, h: 1 };
      document.getElementById('cropView').classList.remove('hidden');
      syncViewerFilterTemplatesVisibility();
      renderCropCanvas();
      syncCropRatioButtons();
      updateCropOverlayUI();
    }

    function closeCropMode() {
      document.getElementById('cropView').classList.add('hidden');
      syncViewerFilterTemplatesVisibility();
    }

    function syncCropRatioButtons() {
      document.querySelectorAll('.crop-ratio-btn').forEach(btn => {
        const active = btn.dataset.ratio === state.crop.ratioKey;
        btn.className = active
          ? 'crop-ratio-btn shrink-0 px-3 py-1.5 rounded-xl bg-indigo-600 text-white border border-indigo-500 text-xs font-bold transition'
          : 'crop-ratio-btn shrink-0 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-semibold transition';
      });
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
      state.crop.box = {
        x: Math.max(0, (1 - w) / 2),
        y: Math.max(0, (1 - h) / 2),
        w: Math.min(1, w),
        h: Math.min(1, h)
      };
      updateCropOverlayUI();
    }

    function setCropRatio(key, forceDetect = false) {
      if (!(key in CROP_RATIOS)) key = 'original';
      state.crop.ratioKey = key;
      state.crop.aspectRatio = CROP_RATIOS[key];
      syncCropRatioButtons();

      if (key === 'original') {
        if (forceDetect) {
          autoDetectCropBox();
          showToast('Auto-detected page borders');
        } else {
          state.crop.box = { x: 0, y: 0, w: 1, h: 1 };
          updateCropOverlayUI();
        }
      } else {
        applyAspectRatioBox(state.crop.aspectRatio);
      }
    }

    function renderCropCanvas() {
      const img = state.crop.sourceImg;
      if (!img) return;
      const deg = ((state.crop.rotation % 360) + 360) % 360;
      const swap = deg === 90 || deg === 270;
      const c = document.getElementById('cropCanvas');
      c.width = swap ? img.naturalHeight : img.naturalWidth;
      c.height = swap ? img.naturalWidth : img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate((deg * Math.PI) / 180);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      ctx.restore();
      updateCropOverlayUI();
    }

    function rotateCropCanvas(deltaDeg) {
      state.crop.rotation = (state.crop.rotation + deltaDeg + 360) % 360;
      renderCropCanvas();
      if (state.crop.aspectRatio) {
        applyAspectRatioBox(state.crop.aspectRatio);
      } else {
        state.crop.box = { x: 0, y: 0, w: 1, h: 1 };
        updateCropOverlayUI();
      }
    }

    function autoDetectCropBox() {
      const c = document.getElementById('cropCanvas');
      if (!c || !c.width || !c.height) return;
      try {
        const sample = document.createElement('canvas');
        const sw = 120;
        const sh = Math.max(40, Math.round((c.height / c.width) * sw));
        sample.width = sw;
        sample.height = sh;
        const sctx = sample.getContext('2d', { willReadFrequently: true });
        sctx.drawImage(c, 0, 0, sw, sh);
        const data = sctx.getImageData(0, 0, sw, sh).data;

        const lum = (x, y) => {
          const i = (y * sw + x) * 4;
          return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        };
        const cornerAvg = (lum(0, 0) + lum(sw - 1, 0) + lum(0, sh - 1) + lum(sw - 1, sh - 1)) / 4;
        let minX = sw, minY = sh, maxX = 0, maxY = 0;

        for (let y = 1; y < sh - 1; y++) {
          for (let x = 1; x < sw - 1; x++) {
            if (Math.abs(lum(x, y) - cornerAvg) > 22) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        const bw = (maxX - minX) / sw;
        const bh = (maxY - minY) / sh;
        if (bw > 0.35 && bh > 0.35 && bw < 0.98 && bh < 0.98) {
          state.crop.box = {
            x: Math.max(0.01, minX / sw),
            y: Math.max(0.01, minY / sh),
            w: Math.min(0.98, bw),
            h: Math.min(0.98, bh)
          };
        } else {
          state.crop.box = { x: 0, y: 0, w: 1, h: 1 };
        }
      } catch (_) {
        state.crop.box = { x: 0, y: 0, w: 1, h: 1 };
      }
      updateCropOverlayUI();
    }

    function updateCropOverlayUI() {
      const b = state.crop.box;
      const boxEl = document.getElementById('cropSelectionBox');
      boxEl.style.left = `${b.x * 100}%`;
      boxEl.style.top = `${b.y * 100}%`;
      boxEl.style.width = `${b.w * 100}%`;
      boxEl.style.height = `${b.h * 100}%`;

      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const r = b.x + b.w, bt = b.y + b.h;
      const coords = {
        nw: [b.x, b.y], n: [cx, b.y], ne: [r, b.y],
        e: [r, cy], se: [r, bt], s: [cx, bt],
        sw: [b.x, bt], w: [b.x, cy]
      };
      document.querySelectorAll('.crop-handle').forEach(el => {
        const pt = coords[el.dataset.handle];
        if (pt) {
          el.style.left = `${pt[0] * 100}%`;
          el.style.top = `${pt[1] * 100}%`;
        }
      });
    }

    function initCropHandles() {
      // 1. Drag inside the crop selection box to reposition cleanly
      const boxEl = document.getElementById('cropSelectionBox');
      boxEl.addEventListener('pointerdown', e => {
        e.preventDefault();
        boxEl.setPointerCapture(e.pointerId);
        state.crop.isMovingBox = true;
        state.crop.startRect = document.getElementById('cropCanvas').getBoundingClientRect();
        state.crop.moveStartPtr = { x: e.clientX, y: e.clientY };
        state.crop.moveStartBox = { ...state.crop.box };
      });

      boxEl.addEventListener('pointermove', e => {
        if (!state.crop.isMovingBox) return;
        const rect = state.crop.startRect;
        if (!rect || !rect.width || !rect.height) return;
        const dx = (e.clientX - state.crop.moveStartPtr.x) / rect.width;
        const dy = (e.clientY - state.crop.moveStartPtr.y) / rect.height;
        const sb = state.crop.moveStartBox;
        state.crop.box = {
          x: Math.max(0, Math.min(1 - sb.w, sb.x + dx)),
          y: Math.max(0, Math.min(1 - sb.h, sb.y + dy)),
          w: sb.w,
          h: sb.h
        };
        updateCropOverlayUI();
      });

      const endBoxMove = e => {
        if (!state.crop.isMovingBox) return;
        state.crop.isMovingBox = false;
        try { boxEl.releasePointerCapture(e.pointerId); } catch (_) {}
      };
      boxEl.addEventListener('pointerup', endBoxMove);
      boxEl.addEventListener('pointercancel', endBoxMove);

      // 2. Drag any of the 8 handles (freeform when Original, ratio-locked otherwise)
      document.querySelectorAll('.crop-handle').forEach(handle => {
        handle.addEventListener('pointerdown', e => {
          e.preventDefault();
          e.stopPropagation();
          handle.setPointerCapture(e.pointerId);
          state.crop.activeHandle = handle.dataset.handle;
          state.crop.startRect = document.getElementById('cropCanvas').getBoundingClientRect();
        });

        handle.addEventListener('pointermove', e => {
          if (!state.crop.activeHandle || state.crop.activeHandle !== handle.dataset.handle) return;
          const rect = state.crop.startRect;
          if (!rect || !rect.width || !rect.height) return;

          const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
          const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
          const minSize = 0.10;
          const b = state.crop.box;
          let left = b.x, top = b.y, right = b.x + b.w, bottom = b.y + b.h;
          const h = state.crop.activeHandle;
          const normRatio = getNormalizedAspectRatio();

          if (!normRatio) {
            if (h.includes('w')) left = Math.min(nx, right - minSize);
            if (h.includes('e')) right = Math.max(nx, left + minSize);
            if (h.includes('n')) top = Math.min(ny, bottom - minSize);
            if (h.includes('s')) bottom = Math.max(ny, top + minSize);
            state.crop.box = { x: left, y: top, w: right - left, h: bottom - top };
          } else {
            const isCorner = h.length === 2;
            const minW = Math.max(minSize, minSize * normRatio);
            const minH = minW / normRatio;

            if (isCorner) {
              const anchorX = h.includes('w') ? right : left;
              const anchorY = h.includes('n') ? bottom : top;
              const maxW = h.includes('w') ? anchorX : (1 - anchorX);
              const maxH = h.includes('n') ? anchorY : (1 - anchorY);

              let desiredW = Math.abs(nx - anchorX);
              let desiredH = desiredW / normRatio;

              if (desiredW < minW) { desiredW = minW; desiredH = minH; }
              if (desiredW > maxW) { desiredW = maxW; desiredH = desiredW / normRatio; }
              if (desiredH > maxH) { desiredH = maxH; desiredW = desiredH * normRatio; }

              left = h.includes('w') ? anchorX - desiredW : anchorX;
              top = h.includes('n') ? anchorY - desiredH : anchorY;
              state.crop.box = {
                x: Math.max(0, left),
                y: Math.max(0, top),
                w: Math.min(1, desiredW),
                h: Math.min(1, desiredH)
              };
            } else if (h === 'e' || h === 'w') {
              const anchorX = h === 'w' ? right : left;
              const centerY = (top + bottom) / 2;
              const maxW = h === 'w' ? anchorX : (1 - anchorX);
              const maxHalfH = Math.min(centerY, 1 - centerY);
              const maxH = maxHalfH * 2;

              let desiredW = Math.abs(nx - anchorX);
              let desiredH = desiredW / normRatio;
              if (desiredW < minW) { desiredW = minW; desiredH = minH; }
              if (desiredW > maxW) { desiredW = maxW; desiredH = desiredW / normRatio; }
              if (desiredH > maxH) { desiredH = maxH; desiredW = desiredH * normRatio; }

              left = h === 'w' ? anchorX - desiredW : anchorX;
              top = Math.max(0, Math.min(1 - desiredH, centerY - desiredH / 2));
              state.crop.box = { x: Math.max(0, left), y: top, w: desiredW, h: desiredH };
            } else if (h === 'n' || h === 's') {
              const anchorY = h === 'n' ? bottom : top;
              const centerX = (left + right) / 2;
              const maxH = h === 'n' ? anchorY : (1 - anchorY);
              const maxHalfW = Math.min(centerX, 1 - centerX);
              const maxW = maxHalfW * 2;

              let desiredH = Math.abs(ny - anchorY);
              let desiredW = desiredH * normRatio;
              if (desiredH < minH) { desiredH = minH; desiredW = minW; }
              if (desiredH > maxH) { desiredH = maxH; desiredW = desiredH * normRatio; }
              if (desiredW > maxW) { desiredW = maxW; desiredH = desiredW / normRatio; }

              top = h === 'n' ? anchorY - desiredH : anchorY;
              left = Math.max(0, Math.min(1 - desiredW, centerX - desiredW / 2));
              state.crop.box = { x: left, y: Math.max(0, top), w: desiredW, h: desiredH };
            }
          }

          updateCropOverlayUI();
        });

        const endHandle = e => {
          if (state.crop.activeHandle === handle.dataset.handle) {
            state.crop.activeHandle = null;
            try { handle.releasePointerCapture(e.pointerId); } catch (_) {}
          }
        };
        handle.addEventListener('pointerup', endHandle);
        handle.addEventListener('pointercancel', endHandle);
      });
    }

    async function applyCropAndProceed() {
      const b = state.crop.box;
      const isUnchangedCrop = b.x <= 0.001 && b.y <= 0.001 && b.w >= 0.999 && b.h >= 0.999;
      const isUnchangedRotation = ((state.crop.rotation % 360) + 360) % 360 === 0;

      if (isUnchangedCrop && isUnchangedRotation) {
        closeCropMode();
        showToast('Original image kept without crop changes');
        return;
      }

      const srcCanvas = document.getElementById('cropCanvas');
      const sx = Math.round(b.x * srcCanvas.width);
      const sy = Math.round(b.y * srcCanvas.height);
      const sw = Math.max(20, Math.round(b.w * srcCanvas.width));
      const sh = Math.max(20, Math.round(b.h * srcCanvas.height));

      const out = document.createElement('canvas');
      out.width = sw;
      out.height = sh;
      out.getContext('2d').drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

      const newBase = out.toDataURL('image/jpeg', 0.94);
      const page = state.pages[state.activePageIndex];
      page.baseSrc = newBase;
      page.thumbSrc = await generateThumbnail(newBase);
      activeViewerImgCache = { src: null, img: null };
      closeCropMode();
      renderActiveViewerPage(true);
      showToast('Crop & rotation applied');
    }

    // =========================================================================
    // 11. MERGED "ADD FRONT PG" TEMPLATE MODAL (UNLIMITED WRAPPED TITLE TEXT)
    // =========================================================================
    function setTemplateTarget(target) {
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
        renderTemplatePreview();
      }
    }

    function openTemplateModal(target = 'front', existingPage = null) {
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

      setTemplateTarget(state.templateTarget);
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
      const ctx = c.getContext('2d');
      const W = c.width, H = c.height;

      const isDark = cfg.style === 'dark';
      ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
      ctx.fillRect(0, 0, W, H);

      if (cfg.style === 'executive') {
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(0, 0, 56, H);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(56, 0, W - 56, 200);
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(110, 260, 120, 8);
      } else if (cfg.style === 'minimal') {
        ctx.strokeStyle = cfg.accent;
        ctx.lineWidth = 6;
        ctx.strokeRect(48, 48, W - 96, H - 96);
      } else if (cfg.style === 'academic') {
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(0, 0, W, 36);
        ctx.fillRect(0, H - 36, W, 36);
      } else {
        ctx.fillStyle = cfg.accent;
        ctx.fillRect(0, 0, W, 24);
        ctx.fillRect(0, H - 24, W, 24);
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 3;
        ctx.strokeRect(54, 54, W - 108, H - 108);
      }

      const isExecutive = cfg.style === 'executive';
      ctx.textAlign = isExecutive ? 'left' : 'center';
      ctx.textBaseline = 'top';
      const tx = isExecutive ? 110 : W / 2;
      const maxTextWidth = isExecutive ? W - 170 : W - 180;

      const titleLen = cfg.title.length;
      const titleFontSize = titleLen > 140 ? 32 : titleLen > 80 ? 38 : titleLen > 40 ? 44 : 52;
      const titleLineHeight = Math.round(titleFontSize * 1.24);

      ctx.fillStyle = isDark ? '#f8fafc' : '#0f172a';
      ctx.font = `bold ${titleFontSize}px Inter, sans-serif`;
      const titleLines = wrapCanvasText(ctx, cfg.title, maxTextWidth);

      let cursorY = titleLines.length > 4 ? 290 : 330;
      const maxTitleBottom = 690;
      for (const line of titleLines) {
        if (cursorY + titleLineHeight > maxTitleBottom) break;
        ctx.fillText(line, tx, cursorY);
        cursorY += titleLineHeight;
      }

      cursorY += 22;
      ctx.fillStyle = isDark ? '#cbd5e1' : '#475569';
      ctx.font = '26px Inter, sans-serif';
      const subLines = wrapCanvasText(ctx, cfg.subtitle, maxTextWidth);
      const subLineHeight = 36;
      for (const line of subLines) {
        if (cursorY + subLineHeight > 790) break;
        ctx.fillText(line, tx, cursorY);
        cursorY += subLineHeight;
      }

      ctx.fillStyle = isDark ? '#e2e8f0' : '#334155';
      ctx.font = '600 24px Inter, sans-serif';
      ctx.fillText(cfg.author, tx, 825);
      ctx.font = '22px Inter, sans-serif';
      ctx.fillText(cfg.date, tx, 868);

      const noteLines = wrapCanvasText(ctx, cfg.notes, maxTextWidth);
      let noteY = 922;
      for (const line of noteLines.slice(0, 3)) {
        ctx.fillText(line, tx, noteY);
        noteY += 30;
      }
    }

    async function insertTemplatePage() {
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
    function openSaveModal() {
      if (!state.pages.length) { showToast('Add at least one page first'); return; }
      document.getElementById('exportFileName').value = state.pdfName;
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
    }

    function updateExportHints() {
      const count = state.pages.length;
      const turbo = document.getElementById('exportTurboToggle')?.checked;
      document.getElementById('exportPageSummary').textContent = `${count} ${count === 1 ? 'page' : 'pages'} ready`;
      document.getElementById('exportSpeedHint').textContent = state.exportFormat === 'zip'
        ? 'Instant STORE ZIP'
        : (turbo ? 'Turbo Fast-Path ON' : 'Standard compression');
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
        const fs = Math.max(14, Math.round(w * 0.022));
        ctx.font = `600 ${fs}px Inter, sans-serif`;
        ctx.fillStyle = '#1e293b';
        ctx.textAlign = state.pageNumbers.align;
        const tx = state.pageNumbers.align === 'left' ? w * 0.05 : state.pageNumbers.align === 'right' ? w * 0.95 : w * 0.5;
        if (state.pageNumbers.position === 'header' || state.pageNumbers.position === 'both') {
          ctx.fillText(pnText, tx, h * 0.045);
        }
        if (state.pageNumbers.position === 'footer' || state.pageNumbers.position === 'both') {
          ctx.fillText(pnText, tx, h * 0.965);
        }
      }

      return { imgData: sharedExportCanvas.toDataURL('image/jpeg', qCfg.jpeg), width: w, height: h };
    }

    async function executeExport() {
      const fileName = sanitizeFilename(document.getElementById('exportFileName').value || state.pdfName);
      state.pdfName = fileName;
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
            pdf.save(`${fileName}.pdf`);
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
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `${fileName}_images.zip`;
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1500);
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

      setTimeout(() => {
        pageCard.style.transition = '';
        isPageTransitioning = false;
      }, 230);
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
      initEditTextControls();
      initEraserPointerEvents();
      initViewerZoomEdges();
      initViewerGestures();
      initViewerStageObserver();
      initGlobalListeners();
      updateWorkspaceUI();
    });