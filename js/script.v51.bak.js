async function safeLoadImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Gagal membaca file gambar."));
    };
    img.src = url;
  });
}

window.addEventListener("error", function (e) {
  console.error("Error JS:", e.message, "baris", e.lineno);
});

window.addEventListener("unhandledrejection", function (e) {
  console.error("Unhandled Promise:", e.reason);
});

document.addEventListener("DOMContentLoaded", function () {
  const MAX_SIDE = 2048;

  // =========================================================================
  // Fast Node Injector & Safe DOM Registry
  // =========================================================================
  const NodeInjector = (() => {
    const cache = new Map();

    function get(idOrSelector, root = document) {
      if (!idOrSelector) return null;
      const isId =
        typeof idOrSelector === "string" &&
        !idOrSelector.includes(" ") &&
        !idOrSelector.startsWith(".") &&
        !idOrSelector.startsWith("#") &&
        !idOrSelector.startsWith("[");
      const selector = isId ? `#${CSS.escape(idOrSelector)}` : idOrSelector;
      const key = `${root === document ? "doc" : "sub"}::${selector}`;

      const cached = cache.get(key);
      if (cached && cached.isConnected) return cached;

      const found = isId ? document.getElementById(idOrSelector) : root.querySelector(selector);
      if (found) {
        cache.set(key, found);
      } else {
        cache.delete(key);
      }
      return found;
    }

    function inject(
      target,
      {
        key,
        tag = "div",
        className = "",
        text = null,
        html = null,
        attrs = {},
        position = "beforeend",
        replace = false
      } = {}
    ) {
      const parent = typeof target === "string" ? get(target) : target;
      if (!parent || !parent.isConnected) return null;

      if (key) {
        const searchRoot =
          position === "afterend" || position === "beforebegin"
            ? parent.parentElement || document
            : parent;
        const existing = searchRoot.querySelector(`[data-rocky-node="${CSS.escape(key)}"]`);
        if (existing) {
          if (replace) {
            existing.remove();
          } else {
            if (typeof text === "string" && existing.textContent !== text) existing.textContent = text;
            if (typeof html === "string" && existing.innerHTML !== html) existing.innerHTML = html;
            return existing;
          }
        }
      }

      const el = document.createElement(tag);
      if (key) el.dataset.rockyNode = key;
      if (className) el.className = className;

      for (const [k, v] of Object.entries(attrs)) {
        if (v === false || v === null || v === undefined) continue;
        el.setAttribute(k, v === true ? "" : String(v));
      }

      if (typeof text === "string") el.textContent = text;
      else if (typeof html === "string") el.innerHTML = html;

      parent.insertAdjacentElement(position, el);
      if (key) cache.set(`sub::[data-rocky-node="${key}"]`, el);
      return el;
    }

    function remove(key, root = document) {
      if (!key) return;
      const el = root.querySelector(`[data-rocky-node="${CSS.escape(key)}"]`);
      if (el) el.remove();
    }

    return { get, inject, remove, clear: () => cache.clear() };
  })();

  // =========================================================================
  // Elemen DOM
  // =========================================================================
  const uploadInput = NodeInjector.get("uploadInput");
  const addImageBtn = NodeInjector.get("addImageBtn");
  const canvas = NodeInjector.get("photoCanvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  const maskCanvas = NodeInjector.get("maskCanvas");
  const maskCtx = maskCanvas ? maskCanvas.getContext("2d") : null;

  const statusOverlay = NodeInjector.get("statusOverlay");
  const statusText = NodeInjector.get("statusText");
  const menuAutoBtn = NodeInjector.get("menuAutoBtn");
  const menuManualBtn = NodeInjector.get("menuManualBtn");
  const menuEraseBtn = NodeInjector.get("menuEraseBtn");

  const mirrorBtn = NodeInjector.get("mirrorBtn");
  const rotateBtn = NodeInjector.get("rotateBtn");
  const compareBtn = NodeInjector.get("compareBtn");
  const resetBtn = NodeInjector.get("resetBtn");
  const downloadBtn = NodeInjector.get("downloadBtn");

  const beautyBtn = NodeInjector.get("beautyBtn");
  const trueLifeBtn = NodeInjector.get("trueLifeBtn");
  const autoWbBtn = NodeInjector.get("autoWbBtn");

  const brightnessInput = NodeInjector.get("brightness");
  const contrastInput = NodeInjector.get("contrast");
  const saturationInput = NodeInjector.get("saturation");
  const brightnessVal = NodeInjector.get("brightnessVal");
  const contrastVal = NodeInjector.get("contrastVal");
  const saturationVal = NodeInjector.get("saturationVal");

  const pathWidthInput = NodeInjector.get("pathWidthInput");
  const pathWidthVal = NodeInjector.get("pathWidthVal");
  const clearMaskBtn = NodeInjector.get("clearMaskBtn");
  const applyEraseBtn = NodeInjector.get("applyEraseBtn");

  const samModeBtn = NodeInjector.get("samModeBtn");
  const guideModeBtn = NodeInjector.get("guideModeBtn");
  const pointPolarityBtn = NodeInjector.get("pointPolarityBtn");
  const eraseHint = NodeInjector.get("eraseHint");
  const keepBrushBtn = NodeInjector.get("keepBrushBtn");
  const removeBrushBtn = NodeInjector.get("removeBrushBtn");
  const studioWrapper = document.querySelector(".studio-wrapper");
  const topBar = document.querySelector(".top-bar");

  if (!canvas || !ctx || !maskCanvas || !maskCtx) {
    console.error("Elemen kanvas utama tidak ditemukan.");
    return;
  }

  // =========================================================================
  // State Aplikasi
  // =========================================================================
  let baseImage = null;
  let pristineImage = null;
  let presetCache = { beauty: null, truelife: null, autowb: null };
  let activePreset = null;

  let rotationDeg = 0;
  let isMirrored = false;
  let isComparing = false;
  let isTransparentMode = false;
  let initialTransparentMode = false;

  let pristineRotationDeg = 0;
  let pristineMirrored = false;
  let originalFileName = "hasil-edit";
  let isBusy = false;
  let statusTimer = null;

  let currentMaskImage = null;
  let outlineAnimId = null;
  let dashOffset = 0;

  const guideCanvas = document.createElement("canvas");
  let guideCtx = guideCanvas.getContext("2d");
  let isDrawingGuide = false;
  let hasGuideStroke = false;
  let activeStrokePoints = [];

  let selectionMode = "sam";
  let pointPolarity = "positive";
  let samPoints = [];

  let isMovingOutline = false;
  let outlineDragOrigin = null;
  let outlineDragRadius = 0;
  let outlineDragPointerId = null;
  let outlineDragMaskImage = null;

  let interactiveSegmenter = null;
  let interactiveSegmenterPromise = null;
  let interactiveImageDirty = true;

  let hairSegmenter = null;
  let hairSegmenterPromise = null;
  let hairMaskCache = null;
  let hairMaskCacheWidth = 0;
  let hairMaskCacheHeight = 0;
  let hairImageDirty = true;

  let samRequestToken = 0;

  const keepCanvas = document.createElement("canvas");
  const keepCtx = keepCanvas.getContext("2d");
  const removeCanvas = document.createElement("canvas");
  const removeCtx = removeCanvas.getContext("2d");
  let isDrawingBrush = false;
  let lastBrushPoint = null;
  let brushStrokes = false;

  let cachedMaskFill = null;
  let cachedMaskEdge = null;
  let cachedMaskW = 0;
  let cachedMaskH = 0;

  const PRESETS = {
    beauty: {
      btn: beautyBtn,
      def: "💎 Beauty Natural (A+)",
      act: "💎 Beauty (A+)",
      msg: "Menyempurnakan foto (A+)..."
    },
    truelife: {
      btn: trueLifeBtn,
      def: "✨ Mode Mata Nyata",
      act: "✨ Mata Nyata",
      msg: "Menerapkan Mode Mata Nyata..."
    },
    autowb: {
      btn: autoWbBtn,
      def: "☀️ Koreksi Lampu",
      act: "☀️ Koreksi Lampu",
      msg: "Menyeimbangkan suhu warna..."
    }
  };

  // =========================================================================
  // Helper Status, UI & Seleksi
  // =========================================================================
  const clearStatusTimer = () => {
    if (statusTimer) {
      clearTimeout(statusTimer);
      statusTimer = null;
    }
  };

  const setStatus = (msg, visible = true, autoHideMs = 0) => {
    clearStatusTimer();
    if (statusText) statusText.textContent = msg;
    if (statusOverlay) statusOverlay.style.display = visible ? "flex" : "none";
    if (visible && autoHideMs > 0) {
      statusTimer = setTimeout(() => {
        if (baseImage && !isBusy && !isMovingOutline) {
          setStatus("", false);
        }
      }, autoHideMs);
    }
  };

  /* >>> BLOCK: rockypos-sam-badge */
  const syncSamBadge = () => {
    if (!studioWrapper || selectionMode !== "sam" || !samPoints.length || !baseImage) {
      NodeInjector.remove("sam-points-badge", studioWrapper || document);
      return;
    }
    const posCount = samPoints.filter((p) => p.label !== "negative").length;
    const negCount = samPoints.filter((p) => p.label === "negative").length;
    NodeInjector.inject(topBar || studioWrapper, {
      key: "sam-points-badge",
      className: "sam-point-badge",
      text: `Titik SAM: +${posCount} / -${negCount}`,
      position: topBar ? "afterend" : "beforeend"
    });
  };
  /* <<< BLOCK: rockypos-sam-badge */

  const stopAnim = () => {
    if (outlineAnimId) {
      cancelAnimationFrame(outlineAnimId);
      outlineAnimId = null;
    }
  };

  const clearMaskCache = () => {
    cachedMaskFill = null;
    cachedMaskEdge = null;
    cachedMaskW = 0;
    cachedMaskH = 0;
  };

  const closeDrawers = () => {
    document.querySelectorAll(".floating-drawer").forEach((d) => d.classList.add("hidden"));
    document.querySelectorAll("[data-drawer]").forEach((b) => b.classList.remove("active-tab"));
    maskCanvas.classList.remove("tap-select-active");
    NodeInjector.remove("sam-points-badge", studioWrapper || document);
  };

  const updatePresetUI = () => {
    Object.entries(PRESETS).forEach(([key, cfg]) => {
      if (!cfg.btn) return;
      cfg.btn.classList.toggle("active", activePreset === key);
      cfg.btn.textContent = activePreset === key ? cfg.act : cfg.def;
    });
  };

  const setEnabled = (enabled) => {
    const active = Boolean(enabled) && !isBusy;
    const controls = [
      menuAutoBtn, menuManualBtn, menuEraseBtn, mirrorBtn, rotateBtn,
      compareBtn, resetBtn, downloadBtn, beautyBtn, trueLifeBtn, autoWbBtn,
      brightnessInput, contrastInput, saturationInput, pathWidthInput,
      samModeBtn, guideModeBtn, pointPolarityBtn, keepBrushBtn, removeBrushBtn
    ];
    controls.forEach((el) => {
      if (el) el.disabled = !active;
    });

    if (pathWidthInput) {
      pathWidthInput.disabled = !(
        active &&
        (selectionMode === "guide" || selectionMode === "keep" || selectionMode === "remove")
      );
    }
    if (pointPolarityBtn) {
      pointPolarityBtn.disabled = !(active && selectionMode === "sam");
    }

    const hasMask = active && Boolean(currentMaskImage);
    if (clearMaskBtn) {
      clearMaskBtn.disabled = !(active && (hasGuideStroke || samPoints.length || currentMaskImage || brushStrokes));
    }
    if (applyEraseBtn) {
      applyEraseBtn.disabled = !hasMask;
    }
    if (addImageBtn) {
      addImageBtn.disabled = isBusy;
    }
  };

  const setBusy = (busy, message = "") => {
    isBusy = busy;
    setEnabled(Boolean(baseImage));
    if (busy) {
      setStatus(message || "Memproses...", true);
    } else if (baseImage) {
      setStatus("", false);
    }
  };

  const updateLabels = () => {
    if (brightnessVal && brightnessInput) brightnessVal.textContent = `${brightnessInput.value}%`;
    if (contrastVal && contrastInput) contrastVal.textContent = `${contrastInput.value}%`;
    if (saturationVal && saturationInput) saturationVal.textContent = `${saturationInput.value}%`;
  };

  const resetSliders = () => {
    if (brightnessInput) brightnessInput.value = 100;
    if (contrastInput) contrastInput.value = 100;
    if (saturationInput) saturationInput.value = 100;
    updateLabels();
  };

  const syncMask = () => {
    const w = canvas.width;
    const h = canvas.height;
    if (!w || !h) return;

    if (maskCanvas.width !== w || maskCanvas.height !== h) {
      maskCanvas.width = w;
      maskCanvas.height = h;
    }
    if (keepCanvas.width !== w || keepCanvas.height !== h) {
      keepCanvas.width = w;
      keepCanvas.height = h;
    }
    if (removeCanvas.width !== w || removeCanvas.height !== h) {
      removeCanvas.width = w;
      removeCanvas.height = h;
    }
  };

  const syncGuideCanvas = () => {
    if (!canvas.width || !canvas.height) return;
    if (guideCanvas.width !== canvas.width || guideCanvas.height !== canvas.height) {
      guideCanvas.width = canvas.width;
      guideCanvas.height = canvas.height;
      guideCtx = guideCanvas.getContext("2d");
      hasGuideStroke = false;
    }
  };

  // =========================================================================
  // Render Canvas & Outline Masker
  // =========================================================================
  function renderCanvas() {
    if (!baseImage) return;

    const img = isComparing
      ? pristineImage
      : (activePreset && presetCache[activePreset] ? presetCache[activePreset] : baseImage);
    const curRot = isComparing ? pristineRotationDeg : rotationDeg;
    const curMir = isComparing ? pristineMirrored : isMirrored;

    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;
    if (!sw || !sh) return;

    const rot90 = curRot === 90 || curRot === 270;
    canvas.width = rot90 ? sh : sw;
    canvas.height = rot90 ? sw : sh;

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((curRot * Math.PI) / 180);
    if (curMir) ctx.scale(-1, 1);

    const b = brightnessInput ? brightnessInput.value : 100;
    const c = contrastInput ? contrastInput.value : 100;
    const s = saturationInput ? saturationInput.value : 100;

    ctx.filter = isComparing
      ? "none"
      : `brightness(${b}%) contrast(${c}%) saturate(${s}%)`;

    ctx.drawImage(img, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();

    syncMask();
    syncGuideCanvas();
    interactiveImageDirty = true;
    hairImageDirty = true;
    hairMaskCache = null;
  }

  function readCssHairAndPoseConfig() {
    const fallback = {
      angles: [75, 90, 105, -25, 25, 15, -15],
      reach: 6,
      step: 2,
      contrastMin: 22,
      strandAlpha: 155,
      hairLow: 0.18,
      hairHigh: 0.62,
      hairStrength: 0.92,
      negativeRadius: 0.035,
      headZone: { x1: 0.18, y1: 0.05, x2: 0.82, y2: 0.55 },
      edgeTolerance: 1
    };

    try {
      if (typeof document === "undefined" || !document.body) return fallback;
      const probe = NodeInjector.inject(document.body, {
        key: "hair-pattern-probe",
        className: "rockypos-hair-pattern-ref",
        attrs: {
          style: "position:fixed;left:-9999px;top:-9999px;pointer-events:none;"
        }
      });
      if (!probe) return fallback;

      const cs = getComputedStyle(probe);
      const rawAngles = (cs.getPropertyValue("--hair-strand-angles") || "").replace(/["']/g, "").trim();
      const parsedAngles = rawAngles
        ? rawAngles.split(",").map((v) => parseFloat(v.trim())).filter((n) => !Number.isNaN(n))
        : fallback.angles;
      const reach = Math.max(2, Math.min(14, parseInt(cs.getPropertyValue("--hair-strand-reach"), 10) || fallback.reach));
      const step = Math.max(1, Math.min(4, parseInt(cs.getPropertyValue("--hair-strand-step"), 10) || fallback.step));
      const contrastMin = Math.max(8, Math.min(80, parseFloat(cs.getPropertyValue("--hair-edge-contrast-min")) || fallback.contrastMin));
      const strandAlpha = Math.max(60, Math.min(235, parseInt(cs.getPropertyValue("--hair-strand-alpha"), 10) || fallback.strandAlpha));
      const hairLow = Math.max(0.05, Math.min(0.55, Number.parseFloat(cs.getPropertyValue("--hair-confidence-low")) || fallback.hairLow));
      const hairHigh = Math.max(hairLow + 0.05, Math.min(0.95, Number.parseFloat(cs.getPropertyValue("--hair-confidence-high")) || fallback.hairHigh));
      const hairStrength = Math.max(0.2, Math.min(1, Number.parseFloat(cs.getPropertyValue("--hair-mask-strength")) || fallback.hairStrength));
      const negativeRadius = Math.max(0.01, Math.min(0.12, Number.parseFloat(cs.getPropertyValue("--hair-negative-radius")) || fallback.negativeRadius));

      const parseZone = (raw, defaultZone) => {
        const values = (raw || "").replace(/["']/g, "").split(",")
          .map((v) => Number.parseFloat(v.trim()));
        if (values.length !== 4 || values.some((v) => !Number.isFinite(v))) return defaultZone;
        const x1 = Math.max(0, Math.min(1, values[0]));
        const y1 = Math.max(0, Math.min(1, values[1]));
        const x2 = Math.max(0, Math.min(1, values[2]));
        const y2 = Math.max(0, Math.min(1, values[3]));
        if (x2 <= x1 || y2 <= y1) return defaultZone;
        return { x1, y1, x2, y2 };
      };

      const headZone = parseZone(cs.getPropertyValue("--pose-head-zone"), fallback.headZone);
      const edgeTolerance = Math.max(0, Math.min(4,
        Number.parseFloat(cs.getPropertyValue("--pose-edge-tolerance")) || fallback.edgeTolerance
      ));

      NodeInjector.remove("hair-pattern-probe", document.body);
      return {
        angles: parsedAngles.length ? parsedAngles : fallback.angles,
        reach,
        step,
        contrastMin,
        strandAlpha,
        hairLow,
        hairHigh,
        hairStrength,
        negativeRadius,
        headZone,
        edgeTolerance
      };
    } catch (_) {
      NodeInjector.remove("hair-pattern-probe", document.body);
      return fallback;
    }
  }

  /* >>> BLOCK: rockypos-mask-refinement */
  function buildCleanedMaskCanvas(maskSource, w, h) {
    const maxWorkDim = 480;
    const scale = Math.min(1, maxWorkDim / Math.max(w, h, 1));
    const mw = Math.max(16, Math.round(w * scale));
    const mh = Math.max(16, Math.round(h * scale));

    const workC = document.createElement("canvas");
    workC.width = mw;
    workC.height = mh;
    const workCtx = workC.getContext("2d", { willReadFrequently: true });
    workCtx.imageSmoothingEnabled = true;
    workCtx.clearRect(0, 0, mw, mh);
    workCtx.drawImage(maskSource, 0, 0, mw, mh);

    const imgData = workCtx.getImageData(0, 0, mw, mh);
    const px = imgData.data;
    const total = mw * mh;

    const alphaCut = 120;
    const binary = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      const a = px[i * 4 + 3];
      if (a < alphaCut) {
        px[i * 4 + 3] = 0;
        binary[i] = 0;
      } else {
        px[i * 4 + 3] = a >= 185 ? 255 : Math.round(((a - alphaCut) / (185 - alphaCut)) * 255);
        binary[i] = 1;
      }
    }

    const hairCfg = readCssHairAndPoseConfig();
    const headZone = hairCfg.headZone;
    const headPadX = hairCfg.edgeTolerance;
    const headPadY = hairCfg.edgeTolerance;
    const isInHeadZone = (x, y) => {
      const nx = x / Math.max(1, mw - 1);
      const ny = y / Math.max(1, mh - 1);
      return nx >= headZone.x1 - headPadX / mw &&
        nx <= headZone.x2 + headPadX / mw &&
        ny >= headZone.y1 - headPadY / mh &&
        ny <= headZone.y2 + headPadY / mh;
    };

    const minBlobArea = Math.max(16, Math.round(mw * mh * 0.0004));
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);

    for (let start = 0; start < total; start++) {
      if (!binary[start] || visited[start]) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;

      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % mw;
        const cy = (cur - cx) / mw;
        if (cx > 0 && binary[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; queue[tail++] = cur - 1; }
        if (cx + 1 < mw && binary[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; queue[tail++] = cur + 1; }
        if (cy > 0 && binary[cur - mw] && !visited[cur - mw]) { visited[cur - mw] = 1; queue[tail++] = cur - mw; }
        if (cy + 1 < mh && binary[cur + mw] && !visited[cur + mw]) { visited[cur + mw] = 1; queue[tail++] = cur + mw; }
      }

      let touchesHeadZone = false;
      if (tail < minBlobArea) {
        for (let k = 0; k < tail; k++) {
          const idx = queue[k];
          const x = idx % mw;
          const y = (idx - x) / mw;
          if (isInHeadZone(x, y)) {
            touchesHeadZone = true;
            break;
          }
        }
      }

      if (tail < minBlobArea && !touchesHeadZone) {
        for (let k = 0; k < tail; k++) {
          const idx = queue[k];
          binary[idx] = 0;
          px[idx * 4 + 3] = 0;
        }
      }
    }

    for (let y = 1; y < mh - 1; y++) {
      const row = y * mw;
      for (let x = 1; x < mw - 1; x++) {
        const idx = row + x;
        if (binary[idx] && !isInHeadZone(x, y) &&
            (!binary[idx - 1] || !binary[idx + 1] || !binary[idx - mw] || !binary[idx + mw])) {
          px[idx * 4 + 3] = 0;
        }
      }
    }

    workCtx.putImageData(imgData, 0, 0);

    const outMask = document.createElement("canvas");
    outMask.width = w;
    outMask.height = h;
    const outCtx = outMask.getContext("2d");
    outCtx.imageSmoothingEnabled = true;
    outCtx.filter = "blur(1.4px)";
    outCtx.drawImage(workC, 0, 0, w, h);
    return outMask;
  }
  /* <<< BLOCK: rockypos-mask-refinement */

  function buildMaskLayers(w, h) {
    if (!currentMaskImage || !w || !h) return;
    const cleanMask = buildCleanedMaskCanvas(currentMaskImage, w, h);

    const fillLayer = document.createElement("canvas");
    fillLayer.width = w;
    fillLayer.height = h;
    const fillCtx = fillLayer.getContext("2d");
    fillCtx.drawImage(cleanMask, 0, 0, w, h);
    fillCtx.globalCompositeOperation = "source-in";
    fillCtx.fillStyle = "rgba(16, 185, 129, 0.18)";
    fillCtx.fillRect(0, 0, w, h);

    const thickness = Math.max(2, Math.round(Math.max(w, h) / 420));
    const edgeLayer = document.createElement("canvas");
    edgeLayer.width = w;
    edgeLayer.height = h;
    const edgeCtx = edgeLayer.getContext("2d");

    edgeCtx.drawImage(cleanMask, -thickness, 0, w, h);
    edgeCtx.drawImage(cleanMask, thickness, 0, w, h);
    edgeCtx.drawImage(cleanMask, 0, -thickness, w, h);
    edgeCtx.drawImage(cleanMask, 0, thickness, w, h);
    edgeCtx.globalCompositeOperation = "destination-out";
    edgeCtx.drawImage(cleanMask, 0, 0, w, h);
    edgeCtx.globalCompositeOperation = "source-in";
    edgeCtx.fillStyle = "rgba(10, 15, 28, 0.9)";
    edgeCtx.fillRect(0, 0, w, h);

    const topEdge = document.createElement("canvas");
    topEdge.width = w;
    topEdge.height = h;
    const topCtx = topEdge.getContext("2d");
    topCtx.drawImage(cleanMask, -thickness, 0, w, h);
    topCtx.drawImage(cleanMask, thickness, 0, w, h);
    topCtx.drawImage(cleanMask, 0, -thickness, w, h);
    topCtx.drawImage(cleanMask, 0, thickness, w, h);
    topCtx.globalCompositeOperation = "destination-out";
    topCtx.drawImage(cleanMask, 0, 0, w, h);
    topCtx.globalCompositeOperation = "source-in";
    topCtx.fillStyle = "rgb(250, 204, 21)";
    topCtx.fillRect(0, 0, w, h);

    edgeCtx.globalCompositeOperation = "source-over";
    edgeCtx.drawImage(topEdge, 0, 0, w, h);

    cachedMaskFill = fillLayer;
    cachedMaskEdge = edgeLayer;
    cachedMaskW = w;
    cachedMaskH = h;
  }

  function drawOutline() {
    stopAnim();
    if (!currentMaskImage || isMovingOutline) return;

    const w = maskCanvas.width;
    const h = maskCanvas.height;
    if (!w || !h) return;

    if (!cachedMaskFill || !cachedMaskEdge || cachedMaskW !== w || cachedMaskH !== h) {
      buildMaskLayers(w, h);
    }
    if (!cachedMaskFill || !cachedMaskEdge) return;

    maskCtx.clearRect(0, 0, w, h);
    maskCtx.drawImage(cachedMaskFill, 0, 0);

    maskCtx.save();
    maskCtx.globalAlpha = Number((0.75 + 0.25 * Math.sin(dashOffset * 0.12)).toFixed(2));
    maskCtx.shadowColor = "rgba(0, 0, 0, 0.9)";
    maskCtx.shadowBlur = 4;
    maskCtx.drawImage(cachedMaskEdge, 0, 0);
    maskCtx.restore();

    dashOffset++;
    outlineAnimId = requestAnimationFrame(drawOutline);
  }

  // =========================================================================
  // Utilitas Gambar & Konversi Blob
  // =========================================================================
  const loadBlob = (blob, name) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(url);
      let tw = img.naturalWidth;
      let th = img.naturalHeight;
      const maxDim = Math.max(tw, th);
      const outType = blob.type === "image/png" ? "image/png" : "image/jpeg";
      const quality = outType === "image/png" ? undefined : 0.96;

      if (maxDim > MAX_SIDE) {
        const ratio = MAX_SIDE / maxDim;
        tw = Math.round(tw * ratio);
        th = Math.round(th * ratio);
      }

      if (tw !== img.naturalWidth || outType === "image/png") {
        const tempCanvas = document.createElement("canvas");
        tempCanvas.width = tw;
        tempCanvas.height = th;
        tempCanvas.getContext("2d").drawImage(img, 0, 0, tw, th);

        const resizedImg = new Image();
        resizedImg.onload = () => resolve(resizedImg);
        resizedImg.onerror = reject;
        resizedImg.src = tempCanvas.toDataURL(outType, quality);
      } else {
        resolve(img);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Gagal baca gambar"));
    };

    if (name) originalFileName = name;
    img.src = url;
  });

  const applyAlphaFromBase = (enhancedImg, alphaSource) => new Promise((resolve, reject) => {
    const w = enhancedImg.naturalWidth || enhancedImg.width;
    const h = enhancedImg.naturalHeight || enhancedImg.height;
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = w;
    tempCanvas.height = h;
    const tempCtx = tempCanvas.getContext("2d");

    tempCtx.drawImage(enhancedImg, 0, 0, w, h);
    tempCtx.globalCompositeOperation = "destination-in";
    tempCtx.drawImage(alphaSource, 0, 0, w, h);

    const outImg = new Image();
    outImg.onload = () => resolve(outImg);
    outImg.onerror = reject;
    outImg.src = tempCanvas.toDataURL("image/png");
  });

  const clearSelection = () => {
    samRequestToken++;
    isMovingOutline = false;
    outlineDragPointerId = null;
    outlineDragOrigin = null;
    outlineDragMaskImage = null;
    stopAnim();
    clearMaskCache();
    currentMaskImage = null;
    hairImageDirty = true;
    hairMaskCache = null;
    samPoints = [];
    isDrawingGuide = false;
    hasGuideStroke = false;
    activeStrokePoints = [];
    isDrawingBrush = false;
    lastBrushPoint = null;
    brushStrokes = false;
    NodeInjector.remove("sam-points-badge", studioWrapper || document);
    if (maskCanvas.width && maskCanvas.height) maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
    if (guideCanvas.width && guideCanvas.height) guideCtx.clearRect(0, 0, guideCanvas.width, guideCanvas.height);
    if (keepCanvas.width && keepCanvas.height) keepCtx.clearRect(0, 0, keepCanvas.width, keepCanvas.height);
    if (removeCanvas.width && removeCanvas.height) removeCtx.clearRect(0, 0, removeCanvas.width, removeCanvas.height);
  };

  // =========================================================================
  // Preset & Seleksi AI
  // =========================================================================
  async function togglePreset(key) {
    if (!baseImage || isBusy) return;

    if (activePreset === key) {
      activePreset = null;
      updatePresetUI();
      renderCanvas();
      return;
    }

    if (presetCache[key]) {
      activePreset = key;
      updatePresetUI();
      renderCanvas();
      return;
    }

    const cfg = PRESETS[key];
    setBusy(true, cfg.msg);

    try {
      const w = baseImage.naturalWidth || baseImage.width;
      const h = baseImage.naturalHeight || baseImage.height;
      const pCanvas = document.createElement("canvas");
      pCanvas.width = w;
      pCanvas.height = h;
      const pCtx = pCanvas.getContext("2d");

      if (key === "beauty") {
        pCtx.filter = "brightness(106%) contrast(104%) saturate(112%)";
      } else if (key === "truelife") {
        pCtx.filter = "brightness(103%) contrast(116%) saturate(122%)";
      } else if (key === "autowb") {
        pCtx.filter = "brightness(108%) contrast(106%) saturate(105%) sepia(8%)";
      }
      pCtx.drawImage(baseImage, 0, 0, w, h);

      let processedImg = await new Promise((resolve, reject) => {
        const out = new Image();
        out.onload = () => resolve(out);
        out.onerror = () => reject(new Error("Gagal menerapkan filter preset."));
        out.src = pCanvas.toDataURL("image/png");
      });

      if (isTransparentMode) {
        processedImg = await applyAlphaFromBase(processedImg, baseImage);
      }

      presetCache[key] = processedImg;
      activePreset = key;
      updatePresetUI();
      setBusy(false);
      renderCanvas();
    } catch (err) {
      setBusy(false);
      setStatus(err.message, true, 2500);
    }
  }

  function getMaskBoundaryData() {
    if (!currentMaskImage || !canvas.width || !canvas.height) return null;
    const off = document.createElement("canvas");
    off.width = canvas.width;
    off.height = canvas.height;
    const offCtx = off.getContext("2d", { willReadFrequently: true });
    offCtx.drawImage(currentMaskImage, 0, 0, off.width, off.height);
    const image = offCtx.getImageData(0, 0, off.width, off.height);
    const alpha = new Uint8Array(off.width * off.height);
    const boundary = new Uint8Array(off.width * off.height);

    for (let y = 1; y < off.height - 1; y++) {
      for (let x = 1; x < off.width - 1; x++) {
        const i = y * off.width + x;
        alpha[i] = image.data[i * 4 + 3] >= 96 ? 1 : 0;
      }
    }

    for (let y = 1; y < off.height - 1; y++) {
      for (let x = 1; x < off.width - 1; x++) {
        const i = y * off.width + x;
        if (alpha[i] && (!alpha[i - 1] || !alpha[i + 1] || !alpha[i - off.width] || !alpha[i + off.width])) {
          boundary[i] = 1;
        }
      }
    }
    return { alpha, boundary, width: off.width, height: off.height };
  }

  function findNearestOutlinePoint(point, hitRadius) {
    const data = getMaskBoundaryData();
    if (!data) return null;
    const radius = Math.max(1, Math.ceil(hitRadius));
    const minX = Math.max(1, Math.floor(point.x - radius));
    const maxX = Math.min(data.width - 2, Math.ceil(point.x + radius));
    const minY = Math.max(1, Math.floor(point.y - radius));
    const maxY = Math.min(data.height - 2, Math.ceil(point.y + radius));
    let best = null;
    let bestSq = radius * radius;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (!data.boundary[y * data.width + x]) continue;
        const dx = x - point.x;
        const dy = y - point.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestSq) {
          bestSq = d2;
          best = { x, y, distance: Math.sqrt(d2) };
        }
      }
    }
    return best;
  }

  function sampleImageGradient(x, y) {
    const ix = Math.max(1, Math.min(canvas.width - 2, Math.round(x)));
    const iy = Math.max(1, Math.min(canvas.height - 2, Math.round(y)));
    const data = ctx.getImageData(ix - 1, iy - 1, 3, 3).data;
    const lum = new Float32Array(9);
    for (let i = 0; i < 9; i++) {
      const p = i * 4;
      lum[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    }
    const gx = ((lum[2] + 2 * lum[5] + lum[8]) - (lum[0] + 2 * lum[3] + lum[6])) / 4;
    const gy = ((lum[6] + 2 * lum[7] + lum[8]) - (lum[0] + 2 * lum[1] + lum[2])) / 4;
    return Math.hypot(gx, gy);
  }

  function magneticSnapPoint(point, origin) {
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    if (Math.hypot(dx, dy) < 1) return point;

    const search = Math.max(2, Math.min(8, Math.round(Math.min(canvas.width, canvas.height) * 0.004)));
    let best = { x: point.x, y: point.y };
    let bestScore = -Infinity;

    for (let oy = -search; oy <= search; oy++) {
      for (let ox = -search; ox <= search; ox++) {
        if (ox * ox + oy * oy > search * search) continue;
        const x = Math.max(1, Math.min(canvas.width - 2, point.x + ox));
        const y = Math.max(1, Math.min(canvas.height - 2, point.y + oy));
        const gradient = sampleImageGradient(x, y);
        const score = gradient - Math.hypot(ox, oy) * 2.2;
        if (score > bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
    }
    return best;
  }

  async function applyLocalOutlineMove(from, to, radius) {
    if (!currentMaskImage) return;
    const w = canvas.width;
    const h = canvas.height;
    const source = document.createElement("canvas");
    source.width = w;
    source.height = h;
    const sourceCtx = source.getContext("2d", { willReadFrequently: true });
    sourceCtx.drawImage(currentMaskImage, 0, 0, w, h);
    const src = sourceCtx.getImageData(0, 0, w, h);
    const out = sourceCtx.createImageData(w, h);

    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const invTwoSigmaSq = 1 / (2 * radius * radius);
    const pad = Math.ceil(radius * 2.5);
    const minX = Math.max(0, Math.floor(from.x - pad));
    const maxX = Math.min(w - 1, Math.ceil(from.x + pad));
    const minY = Math.max(0, Math.floor(from.y - pad));
    const maxY = Math.min(h - 1, Math.ceil(from.y + pad));

    out.data.set(src.data);

    for (let y = minY; y <= maxY; y++) {
      const oy = y - from.y;
      const oy2 = oy * oy;
      for (let x = minX; x <= maxX; x++) {
        const ox = x - from.x;
        const d2 = ox * ox + oy2;
        const weight = Math.exp(-d2 * invTwoSigmaSq);
        if (weight < 0.002) continue;
        const sx = Math.max(0, Math.min(w - 1, Math.round(x - dx * weight)));
        const sy = Math.max(0, Math.min(h - 1, Math.round(y - dy * weight)));
        const si = (sy * w + sx) * 4;
        const di = (y * w + x) * 4;
        out.data[di] = src.data[si];
        out.data[di + 1] = src.data[si + 1];
        out.data[di + 2] = src.data[si + 2];
        out.data[di + 3] = src.data[si + 3];
      }
    }

    const outCanvas = document.createElement("canvas");
    outCanvas.width = w;
    outCanvas.height = h;
    outCanvas.getContext("2d").putImageData(out, 0, 0);
    const blob = await new Promise((resolve) => outCanvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Gagal menyimpan koreksi outline lokal.");
    currentMaskImage = await loadBlob(blob);
    clearMaskCache();
    drawOutline();
  }

  function canvasPoint(e) {
    const rect = maskCanvas.getBoundingClientRect();
    const safeW = Math.max(1, rect.width);
    const safeH = Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * (maskCanvas.width / safeW),
      y: (e.clientY - rect.top) * (maskCanvas.height / safeH)
    };
  }

  function paintGuideSegment(targetCtx, points, color, width) {
    if (!points.length || !targetCtx) return;

    targetCtx.save();
    targetCtx.lineCap = "round";
    targetCtx.lineJoin = "round";
    targetCtx.strokeStyle = color;
    targetCtx.fillStyle = color;
    targetCtx.lineWidth = width;

    if (points.length === 1) {
      targetCtx.beginPath();
      targetCtx.arc(points[0].x, points[0].y, width / 2, 0, Math.PI * 2);
      targetCtx.fill();
    } else {
      targetCtx.beginPath();
      targetCtx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        targetCtx.lineTo(points[i].x, points[i].y);
      }
      targetCtx.stroke();
    }

    targetCtx.restore();
  }

  function setSelectionMode(mode) {
    selectionMode = mode;
    if (samModeBtn) samModeBtn.classList.toggle("active", mode === "sam");
    if (guideModeBtn) guideModeBtn.classList.toggle("active", mode === "guide");
    if (keepBrushBtn) keepBrushBtn.classList.toggle("active", mode === "keep");
    if (removeBrushBtn) removeBrushBtn.classList.toggle("active", mode === "remove");

    if (pathWidthInput) {
      pathWidthInput.disabled = !(
        baseImage &&
        !isBusy &&
        (mode === "guide" || mode === "keep" || mode === "remove")
      );
    }
    if (pointPolarityBtn) {
      pointPolarityBtn.disabled = !(baseImage && !isBusy && mode === "sam");
    }

    if (eraseHint) {
      if (mode === "sam") {
        eraseHint.textContent = "Ketuk bagian objek yang ingin dipertahankan. Gunakan Titik Tolak untuk area yang keliru ikut terpilih.";
      } else if (mode === "keep") {
        eraseHint.textContent = "Warnai bagian objek yang harus dipertahankan, lalu tekan Terapkan Proses AI.";
      } else if (mode === "remove") {
        eraseHint.textContent = "Warnai bagian yang harus dihapus, lalu tekan Terapkan Proses AI.";
      } else {
        eraseHint.textContent = "Tarik garis pada area background sebagai petunjuk AI.";
      }
    }
    syncSamBadge();
  }

  async function getInteractiveSegmenter() {
    if (interactiveSegmenter) return interactiveSegmenter;
    if (interactiveSegmenterPromise) return interactiveSegmenterPromise;

    interactiveSegmenterPromise = (async () => {
      const cdnBase = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest";
      const { FilesetResolver, InteractiveSegmenter } =
        await import(`${cdnBase}/vision_bundle.mjs`);

      const vision = await FilesetResolver.forVisionTasks(`${cdnBase}/wasm`);
      const modelUrl =
        "https://huggingface.co/litert-community/MediaPipe-InteractiveSegmenter-MagicTouch/resolve/main/interactive_segmentation.task";

      const instance = await InteractiveSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: modelUrl,
          delegate: "CPU"
        }
      });

      interactiveSegmenter = instance;
      return instance;
    })();

    try {
      return await interactiveSegmenterPromise;
    } catch (err) {
      interactiveSegmenterPromise = null;
      throw err;
    }
  }

  async function getHairSegmenter() {
    if (hairSegmenter) return hairSegmenter;
    if (!hairSegmenterPromise) {
      hairSegmenterPromise = (async () => {
        const cdnBase = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest";
        const { FilesetResolver, ImageSegmenter } =
          await import(`${cdnBase}/vision_bundle.mjs`);
        const vision = await FilesetResolver.forVisionTasks(`${cdnBase}/wasm`);
        const modelUrl =
          "https://storage.googleapis.com/mediapipe-models/image_segmenter/hair_segmenter/float32/latest/hair_segmenter.tflite";

        const instance = await ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: modelUrl,
            delegate: "CPU"
          },
          runningMode: "IMAGE",
          outputCategoryMask: false,
          outputConfidenceMasks: true
        });

        hairSegmenter = instance;
        return instance;
      })();
    }

    try {
      return await hairSegmenterPromise;
    } catch (err) {
      hairSegmenterPromise = null;
      throw err;
    }
  }

  async function getHairConfidenceMask() {
    if (!hairImageDirty && hairMaskCache) {
      return {
        values: hairMaskCache,
        width: hairMaskCacheWidth,
        height: hairMaskCacheHeight
      };
    }

    const segmenter = await getHairSegmenter();
    const result = segmenter.segment(canvas);
    const masks = result && result.confidenceMasks;

    const hairMask = masks && masks[1];
    if (!hairMask || typeof hairMask.getAsFloat32Array !== "function") {
      if (masks) {
        for (const item of masks) {
          if (item && typeof item.close === "function") item.close();
        }
      }
      throw new Error("Hair Segmenter tidak mengembalikan confidence mask rambut.");
    }

    const values = new Float32Array(hairMask.getAsFloat32Array());
    const width = hairMask.width || canvas.width;
    const height = hairMask.height || canvas.height;

    if (masks) {
      for (const item of masks) {
        if (item && typeof item.close === "function") item.close();
      }
    }

    if (values.length < width * height) {
      throw new Error("Confidence mask rambut tidak lengkap.");
    }

    hairMaskCache = values;
    hairMaskCacheWidth = width;
    hairMaskCacheHeight = height;
    hairImageDirty = false;

    return { values, width, height };
  }

  function smoothConfidence(value, low, high) {
    const t = Math.max(0, Math.min(1, (value - low) / Math.max(0.001, high - low)));
    return t * t * (3 - 2 * t);
  }

  function isNegativePointVeto(x, y, cfg) {
    const radius = Math.max(1, Math.round(Math.min(canvas.width, canvas.height) * cfg.negativeRadius));
    const radiusSq = radius * radius;
    for (const point of samPoints) {
      if (point.label !== "negative") continue;
      const dx = x - point.x;
      const dy = y - point.y;
      if (dx * dx + dy * dy <= radiusSq) return true;
    }
    return false;
  }

  /* >>> BLOCK: rockypos-fuse-mask */
  function fuseMagicTouchAndHairMask(magicValues, magicWidth, magicHeight, hairData) {
    const out = new Uint8ClampedArray(canvas.width * canvas.height * 4);
    const cfg = readCssHairAndPoseConfig();
    const zone = cfg.headZone;

    for (let y = 0; y < canvas.height; y++) {
      const ny = y / Math.max(1, canvas.height - 1);
      const my = Math.min(magicHeight - 1, Math.floor((y * magicHeight) / canvas.height));
      const hy = Math.min(hairData.height - 1, Math.floor((y * hairData.height) / canvas.height));

      for (let x = 0; x < canvas.width; x++) {
        const nx = x / Math.max(1, canvas.width - 1);
        const mx = Math.min(magicWidth - 1, Math.floor((x * magicWidth) / canvas.width));
        const hx = Math.min(hairData.width - 1, Math.floor((x * hairData.width) / canvas.width));
        const magicIndex = my * magicWidth + mx;
        const hairIndex = hy * hairData.width + hx;
        const outIndex = (y * canvas.width + x) * 4;

        const magicConfidence = Math.max(0, Math.min(1, magicValues[magicIndex] || 0));
        let alpha = smoothConfidence(magicConfidence, 0.30, 0.62);

        const inHeadZone =
          nx >= zone.x1 - cfg.edgeTolerance / canvas.width &&
          nx <= zone.x2 + cfg.edgeTolerance / canvas.width &&
          ny >= zone.y1 - cfg.edgeTolerance / canvas.height &&
          ny <= zone.y2 + cfg.edgeTolerance / canvas.height;

        const negativeVeto = isNegativePointVeto(x, y, cfg);
        if (inHeadZone && !negativeVeto) {
          const hairConfidence = Math.max(0, Math.min(1, hairData.values[hairIndex] || 0));
          const hairAlpha =
            smoothConfidence(hairConfidence, cfg.hairLow, cfg.hairHigh) * (cfg.hairStrength * 0.45);
          alpha = Math.max(alpha, hairAlpha);
        }

        if (negativeVeto) alpha = 0;

        out[outIndex] = 255;
        out[outIndex + 1] = 255;
        out[outIndex + 2] = 255;
        out[outIndex + 3] = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
      }
    }

    return out;
  }
/* <<< BLOCK: rockypos-fuse-mask */

  async function runMagicTouchSegment() {
    const segmenter = await getInteractiveSegmenter();

    if (interactiveImageDirty) {
      if (!canvas.width || !canvas.height) {
        throw new Error("Foto belum siap untuk diproses AI.");
      }
      setStatus("MagicTouch sedang membaca foto...", true);
      segmenter.setImage(canvas);
      interactiveImageDirty = false;
    }

    if (!samPoints.length) {
      throw new Error("Tambahkan minimal satu titik objek atau titik tolak.");
    }

    const strokes = samPoints.map((item) => ({
      brushMode: item.label === "negative" ? 2 : 1,
      point: [{
        x: Math.max(0, Math.min(1, item.x / Math.max(1, canvas.width))),
        y: Math.max(0, Math.min(1, item.y / Math.max(1, canvas.height)))
      }],
      isCompleted: true
    }));

    setStatus("MagicTouch sedang memahami titik pilihan...", true);
    const mask = segmenter.segment(strokes);

    if (!mask || typeof mask.getAsFloat32Array !== "function") {
      if (mask && typeof mask.close === "function") mask.close();
      throw new Error("MagicTouch tidak menghasilkan confidence mask yang valid.");
    }

    const maskWidth = mask.width || canvas.width;
    const maskHeight = mask.height || canvas.height;
    const maskValues = new Float32Array(mask.getAsFloat32Array());

    if (typeof mask.close === "function") mask.close();

    if (!maskValues || maskValues.length < maskWidth * maskHeight) {
      throw new Error("Data mask MagicTouch tidak lengkap.");
    }

    setStatus("MagicTouch + Hair Refinement sedang menggabungkan mask...", true);
    const hairData = await getHairConfidenceMask();
    const fusedPixels = fuseMagicTouchAndHairMask(maskValues, maskWidth, maskHeight, hairData);

    const outputCanvas = document.createElement("canvas");
    outputCanvas.width = canvas.width;
    outputCanvas.height = canvas.height;
    const outputCtx = outputCanvas.getContext("2d");
    if (!outputCtx) {
      throw new Error("Gagal membuat kanvas keluaran MagicTouch.");
    }

    const rawImg = outputCtx.createImageData(canvas.width, canvas.height);
    rawImg.data.set(fusedPixels);
    outputCtx.putImageData(rawImg, 0, 0);

    const maskBlob = await new Promise((resolve) => {
      outputCanvas.toBlob(resolve, "image/png");
    });

    if (!maskBlob) {
      throw new Error("Gagal mengubah mask MagicTouch menjadi PNG.");
    }

    return await loadBlob(maskBlob);
  }

  async function requestSamMask() {
    if (!baseImage || isBusy || !samPoints.length) return;

    const requestId = ++samRequestToken;
    stopAnim();
    clearMaskCache();
    currentMaskImage = null;
    setBusy(true, "Menyiapkan MagicTouch...");

    try {
      const resultMask = await runMagicTouchSegment();
      if (requestId !== samRequestToken) return;

      currentMaskImage = resultMask;
      setBusy(false);
      syncSamBadge();
      drawOutline();
      setEnabled(Boolean(baseImage));
    } catch (err) {
      if (requestId !== samRequestToken) return;
      setBusy(false);
      console.error("MagicTouch Error:", err);
      setStatus("Gagal MagicTouch: " + (err?.message || String(err)), true, 3500);
      setEnabled(Boolean(baseImage));
    }
  }

  async function requestGuidedMask() {
    if (!baseImage || isBusy || !hasGuideStroke) return;
    setStatus("Mode Coret Panduan butuh server cloud. Gunakan Pilih Objek AI atau Keep/Remove Brush.", true, 3000);
    setEnabled(Boolean(baseImage));
  }

  // =========================================================================
  // Event Listeners
  // =========================================================================
  document.querySelectorAll("[data-drawer]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      const drawerId = btn.getAttribute("data-drawer");
      const drawer = NodeInjector.get(drawerId);
      if (!drawer) return;
      const isOpen = !drawer.classList.contains("hidden");

      closeDrawers();
      if (!isOpen) {
        drawer.classList.remove("hidden");
        btn.classList.add("active-tab");
        if (drawerId === "eraseDrawer") {
          syncMask();
          syncGuideCanvas();
          maskCanvas.classList.add("tap-select-active");
          setSelectionMode("sam");
        }
      }
    });
  });

  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", closeDrawers);
  });

  if (addImageBtn && uploadInput) {
    addImageBtn.addEventListener("click", () => {
      if (!isBusy) uploadInput.click();
    });

    uploadInput.addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;

      closeDrawers();
      clearSelection();
      setBusy(true, "Memuat foto...");

      try {
        const cleanName = file.name
          .replace(/\.[^/.]+$/, "")
          .replace(/(-rockypos)+$/i, "") || "hasil-edit";
        originalFileName = cleanName;

        const loadedImg = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (ev) => {
            const img = new Image();
            img.onload = () => {
              let w = img.naturalWidth || img.width;
              let h = img.naturalHeight || img.height;
              if (Math.max(w, h) > MAX_SIDE) {
                const ratio = MAX_SIDE / Math.max(w, h);
                w = Math.round(w * ratio);
                h = Math.round(h * ratio);
              }
              const c = document.createElement("canvas");
              c.width = w;
              c.height = h;
              c.getContext("2d").drawImage(img, 0, 0, w, h);
              const resized = new Image();
              resized.onload = () => resolve(resized);
              resized.onerror = () => reject(new Error("Gagal memproses kanvas foto."));
              resized.src = c.toDataURL("image/png");
            };
            img.onerror = () => reject(new Error("Format foto tidak didukung browser."));
            img.src = ev.target.result;
          };
          reader.onerror = () => reject(new Error("Gagal membaca file dari galeri."));
          reader.readAsDataURL(file);
        });

        pristineImage = loadedImg;
        baseImage = loadedImg;
        presetCache = { beauty: null, truelife: null, autowb: null };
        activePreset = null;
        rotationDeg = 0;
        isMirrored = false;
        pristineRotationDeg = 0;
        pristineMirrored = false;
        initialTransparentMode = file.type === "image/png";
        isTransparentMode = initialTransparentMode;

        if (mirrorBtn) mirrorBtn.classList.remove("active-tab");
        updatePresetUI();
        resetSliders();
        setBusy(false);
        renderCanvas();
      } catch (err) {
        setBusy(false);
        setStatus(err.message, true, 3000);
      } finally {
        uploadInput.value = "";
      }
    });
  }

  if (beautyBtn) beautyBtn.addEventListener("click", () => togglePreset("beauty"));
  if (trueLifeBtn) trueLifeBtn.addEventListener("click", () => togglePreset("truelife"));
  if (autoWbBtn) autoWbBtn.addEventListener("click", () => togglePreset("autowb"));

  if (mirrorBtn) {
    mirrorBtn.addEventListener("click", () => {
      if (!baseImage || isBusy) return;
      isMirrored = !isMirrored;
      mirrorBtn.classList.toggle("active-tab", isMirrored);
      clearSelection();
      renderCanvas();
    });
  }

  if (rotateBtn) {
    rotateBtn.addEventListener("click", () => {
      if (!baseImage || isBusy) return;
      rotationDeg = (rotationDeg + 90) % 360;
      clearSelection();
      renderCanvas();
    });
  }

  if (samModeBtn) samModeBtn.addEventListener("click", () => baseImage && !isBusy && setSelectionMode("sam"));
  if (guideModeBtn) guideModeBtn.addEventListener("click", () => baseImage && !isBusy && setSelectionMode("guide"));
  if (keepBrushBtn) keepBrushBtn.addEventListener("click", () => baseImage && !isBusy && setSelectionMode("keep"));
  if (removeBrushBtn) removeBrushBtn.addEventListener("click", () => baseImage && !isBusy && setSelectionMode("remove"));

  if (pointPolarityBtn) {
    pointPolarityBtn.addEventListener("click", () => {
      if (!baseImage || isBusy) return;
      pointPolarity = pointPolarity === "positive" ? "negative" : "positive";
      pointPolarityBtn.textContent = pointPolarity === "positive" ? "＋ Titik Objek" : "－ Titik Tolak";
      pointPolarityBtn.classList.toggle("active", pointPolarity === "negative");
    });
  }

  maskCanvas.addEventListener("pointerdown", (e) => {
    if (!baseImage || isBusy || !maskCanvas.classList.contains("tap-select-active")) return;
    e.preventDefault();

    const pt = canvasPoint(e);
    if (selectionMode === "sam" && currentMaskImage) {
      const rect = maskCanvas.getBoundingClientRect();
      const hitRadius = 30 * (canvas.width / Math.max(1, rect.width));
      const hit = findNearestOutlinePoint(pt, hitRadius);
      if (hit) {
        stopAnim();
        isMovingOutline = true;
        outlineDragPointerId = e.pointerId;
        outlineDragOrigin = { x: hit.x, y: hit.y };
        outlineDragRadius = Math.max(18, 42 * (canvas.width / Math.max(1, rect.width)));
        outlineDragMaskImage = currentMaskImage;
        maskCanvas.setPointerCapture(e.pointerId);
        setStatus("Geser outline. Area di luar zona koreksi dipertahankan.", true);
        return;
      }
    }

    if (selectionMode === "sam") {
      samPoints.push({
        x: Math.max(0, Math.min(canvas.width - 1, Math.round(pt.x))),
        y: Math.max(0, Math.min(canvas.height - 1, Math.round(pt.y))),
        label: pointPolarity
      });
      requestSamMask();
      return;
    }

    maskCanvas.setPointerCapture(e.pointerId);
    const width = Number(pathWidthInput ? pathWidthInput.value : 28);

    if (selectionMode === "keep" || selectionMode === "remove") {
      isDrawingBrush = true;
      brushStrokes = true;
      stopAnim();
      clearMaskCache();

      const targetCtx = selectionMode === "keep" ? keepCtx : removeCtx;
      const strokeColor = selectionMode === "keep" ? "#22c55e" : "#ef4444";
      paintGuideSegment(targetCtx, [pt], "#ffffff", width);
      paintGuideSegment(maskCtx, [pt], strokeColor, width);
      lastBrushPoint = pt;
      setEnabled(Boolean(baseImage));
      return;
    }

    isDrawingGuide = true;
    activeStrokePoints = [pt];
    stopAnim();
    clearMaskCache();

    paintGuideSegment(guideCtx, activeStrokePoints, "#ffffff", width);
    paintGuideSegment(maskCtx, activeStrokePoints, "#ff3b5c", width);

    hasGuideStroke = true;
    if (clearMaskBtn) clearMaskBtn.disabled = false;
    if (applyEraseBtn) applyEraseBtn.disabled = !Boolean(currentMaskImage);
  });

  maskCanvas.addEventListener("pointermove", (e) => {
    const width = Number(pathWidthInput ? pathWidthInput.value : 28);

    if (isMovingOutline && outlineDragPointerId === e.pointerId && outlineDragOrigin) {
      e.preventDefault();
      const pt = canvasPoint(e);
      const snapped = magneticSnapPoint(pt, outlineDragOrigin);
      const previewDeltaX = snapped.x - outlineDragOrigin.x;
      const previewDeltaY = snapped.y - outlineDragOrigin.y;

      maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
      if (outlineDragMaskImage) {
        if (!cachedMaskFill || !cachedMaskEdge) {
          buildMaskLayers(maskCanvas.width, maskCanvas.height);
        }
        if (cachedMaskFill && cachedMaskEdge) {
          maskCtx.drawImage(cachedMaskFill, 0, 0);
          maskCtx.drawImage(cachedMaskEdge, 0, 0);

          maskCtx.save();
          maskCtx.beginPath();
          maskCtx.arc(
            outlineDragOrigin.x,
            outlineDragOrigin.y,
            outlineDragRadius * 1.5,
            0,
            Math.PI * 2
          );
          maskCtx.clip();
          maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
          maskCtx.drawImage(cachedMaskFill, 0, 0);
          maskCtx.drawImage(cachedMaskEdge, previewDeltaX, previewDeltaY);
          maskCtx.restore();
        }
      }
      return;
    }

    if (isDrawingBrush) {
      e.preventDefault();
      const pt = canvasPoint(e);
      const targetCtx = selectionMode === "keep" ? keepCtx : removeCtx;
      const strokeColor = selectionMode === "keep" ? "#22c55e" : "#ef4444";
      const previous = lastBrushPoint || pt;
      paintGuideSegment(targetCtx, [previous, pt], "#ffffff", width);
      paintGuideSegment(maskCtx, [previous, pt], strokeColor, width);
      lastBrushPoint = pt;
      return;
    }

    if (!isDrawingGuide) return;
    e.preventDefault();
    const pt = canvasPoint(e);
    const prev = activeStrokePoints[activeStrokePoints.length - 1];
    if (Math.hypot(pt.x - prev.x, pt.y - prev.y) < 1.5) return;

    activeStrokePoints.push(pt);
    paintGuideSegment(guideCtx, [prev, pt], "#ffffff", width);
    paintGuideSegment(maskCtx, [prev, pt], "#ff3b5c", width);
  });

  async function handlePointerFinish(e) {
    if (isMovingOutline && outlineDragPointerId === e.pointerId && outlineDragOrigin) {
      e.preventDefault();
      const from = { ...outlineDragOrigin };
      const pt = canvasPoint(e);
      const to = magneticSnapPoint(pt, from);
      const radius = outlineDragRadius;

      isMovingOutline = false;
      outlineDragPointerId = null;
      outlineDragOrigin = null;
      outlineDragMaskImage = null;

      if (maskCanvas.hasPointerCapture(e.pointerId)) {
        maskCanvas.releasePointerCapture(e.pointerId);
      }

      if (Math.hypot(to.x - from.x, to.y - from.y) < 1.5) {
        setStatus("", false);
        drawOutline();
        return;
      }

      setBusy(true, "Memperbaiki segmen outline lokal...");
      try {
        await applyLocalOutlineMove(from, to, radius);
        setBusy(false);
        setStatus("Koreksi outline lokal selesai.", true, 2000);
      } catch (err) {
        setBusy(false);
        setStatus(err.message || "Gagal menggeser outline.", true, 3000);
        drawOutline();
      }
      return;
    }

    if (isDrawingBrush) {
      isDrawingBrush = false;
      lastBrushPoint = null;
      if (e && maskCanvas.hasPointerCapture(e.pointerId)) {
        maskCanvas.releasePointerCapture(e.pointerId);
      }
      setEnabled(Boolean(baseImage));
      return;
    }

    if (isDrawingGuide) {
      isDrawingGuide = false;
      activeStrokePoints = [];
      if (e && maskCanvas.hasPointerCapture(e.pointerId)) {
        maskCanvas.releasePointerCapture(e.pointerId);
      }
      await requestGuidedMask();
    }
  }

  maskCanvas.addEventListener("pointerup", handlePointerFinish);
  maskCanvas.addEventListener("pointercancel", handlePointerFinish);

  if (pathWidthInput && pathWidthVal) {
    pathWidthInput.addEventListener("input", () => {
      pathWidthVal.textContent = `${pathWidthInput.value} px`;
    });
  }

  if (clearMaskBtn) {
    clearMaskBtn.addEventListener("click", () => {
      clearSelection();
      syncGuideCanvas();
      setSelectionMode(selectionMode);
      setEnabled(Boolean(baseImage));
    });
  }

  if (applyEraseBtn) {
    applyEraseBtn.addEventListener("click", async () => {
      if (!baseImage || isBusy) return;

      setBusy(
        true,
        brushStrokes
          ? "Memperbaiki seleksi dengan Smart Brush..."
          : "Menghapus background menjadi transparan..."
      );

      try {
        if (!currentMaskImage) {
          throw new Error("Pilih objek dengan MagicTouch terlebih dahulu sebelum menerapkan proses AI.");
        }

        const cleanedMask = buildCleanedMaskCanvas(currentMaskImage, canvas.width, canvas.height);

        const finalMaskCanvas = document.createElement("canvas");
        finalMaskCanvas.width = canvas.width;
        finalMaskCanvas.height = canvas.height;

        const maskComposeCtx = finalMaskCanvas.getContext("2d");
        if (!maskComposeCtx) {
          throw new Error("Gagal membuat kanvas penggabungan mask.");
        }

        maskComposeCtx.drawImage(cleanedMask, 0, 0, canvas.width, canvas.height);

        maskComposeCtx.globalCompositeOperation = "source-over";
        maskComposeCtx.drawImage(keepCanvas, 0, 0);

        maskComposeCtx.globalCompositeOperation = "destination-out";
        maskComposeCtx.drawImage(removeCanvas, 0, 0);
        maskComposeCtx.globalCompositeOperation = "source-over";

        const outC = document.createElement("canvas");
        outC.width = canvas.width;
        outC.height = canvas.height;

        const oCtx = outC.getContext("2d");
        if (!oCtx) {
          throw new Error("Gagal membuat kanvas hasil.");
        }

        oCtx.drawImage(canvas, 0, 0);
        oCtx.globalCompositeOperation = "destination-in";
        oCtx.drawImage(finalMaskCanvas, 0, 0);

        const outBlob = await new Promise((r) => outC.toBlob(r, "image/png"));
        if (!outBlob) {
          throw new Error("Gagal membuat file PNG hasil.");
        }

        baseImage = await loadBlob(outBlob);
        pristineRotationDeg = rotationDeg;
        pristineMirrored = isMirrored;
        presetCache = { beauty: null, truelife: null, autowb: null };
        activePreset = null;
        rotationDeg = 0;
        isMirrored = false;
        isTransparentMode = true;

        if (mirrorBtn) mirrorBtn.classList.remove("active-tab");
        clearSelection();
        updatePresetUI();
        resetSliders();
        closeDrawers();
        setBusy(false);
        renderCanvas();
      } catch (err) {
        setBusy(false);
        setStatus(err.message, true, 3500);
      }
    });
  }

  const startCompare = () => {
    if (!pristineImage || isBusy) return;
    isComparing = true;
    maskCanvas.style.opacity = "0";
    renderCanvas();
  };

  const endCompare = () => {
    if (!isComparing) return;
    isComparing = false;
    maskCanvas.style.opacity = "1";
    renderCanvas();
  };

  if (compareBtn) {
    compareBtn.addEventListener("pointerdown", startCompare);
    compareBtn.addEventListener("pointerup", endCompare);
    compareBtn.addEventListener("pointerleave", endCompare);
    compareBtn.addEventListener("pointercancel", endCompare);
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      if (!pristineImage || isBusy) return;

      baseImage = pristineImage;
      presetCache = { beauty: null, truelife: null, autowb: null };
      activePreset = null;
      rotationDeg = 0;
      isMirrored = false;
      pristineRotationDeg = 0;
      pristineMirrored = false;
      isTransparentMode = initialTransparentMode;

      if (mirrorBtn) mirrorBtn.classList.remove("active-tab");
      clearSelection();
      updatePresetUI();
      resetSliders();
      closeDrawers();
      renderCanvas();
      setStatus("", false);
    });
  }

  [brightnessInput, contrastInput, saturationInput].forEach((slider) => {
    if (!slider) return;
    slider.addEventListener("input", () => {
      updateLabels();
      renderCanvas();
    });
  });

  if (downloadBtn) {
    downloadBtn.addEventListener("click", () => {
      if (!baseImage || isBusy) return;

      isComparing = false;
      renderCanvas();

      const link = document.createElement("a");
      if (isTransparentMode) {
        link.download = `${originalFileName}-rockypos.png`;
        link.href = canvas.toDataURL("image/png");
      } else {
        link.download = `${originalFileName}-rockypos.jpg`;
        link.href = canvas.toDataURL("image/jpeg", 0.95);
      }
      link.click();
    });
  }

  // =========================================================================
  // Inisialisasi Awal
  // =========================================================================
  updateLabels();
  if (pathWidthVal && pathWidthInput) {
    pathWidthVal.textContent = `${pathWidthInput.value} px`;
  }
  setEnabled(false);
});
