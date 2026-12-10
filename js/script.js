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
  let keepStrokeCount = 0;
  let removeStrokeCount = 0;
  let lastHairActive = false;
  // Cache confidence MagicTouch per titik positif ("x,y") supaya titik lama tidak diinferensi ulang.
  const pointConfCache = new Map();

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

    const hasMask = active && hasAnySelection();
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
    pointConfCache.clear();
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
    // Serpihan, lubang, titik tolak, dan penempelan tepi sudah dikerjakan di
    // mlRefineSelection() pada resolusi kerja. Di sini mask hanya digambar pada
    // resolusi PENUH (tanpa downscale 480px, tanpa erosi, tanpa blur) agar tepi
    // tidak menyusut dan tidak buram, lalu halo setengah-transparan dipersempit.
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const octx = out.getContext("2d", { willReadFrequently: true });
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = "high";
    octx.drawImage(maskSource, 0, 0, w, h);

    const img = octx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 3; i < d.length; i += 4) {
      const a = d[i];
      if (a === 0 || a === 255) continue;
      const t = (a - 20) / (235 - 20);
      d[i] = t <= 0 ? 0 : t >= 1 ? 255 : Math.round(t * t * (3 - 2 * t) * 255);
    }
    octx.putImageData(img, 0, 0);
    return out;
  }

  // Mask efektif = mask AI (dibersihkan) + goresan Keep - goresan Remove.
  // Dipakai bersama oleh tampilan outline dan proses hapus background.
  function composeEffectiveMask(w, h) {
    if (!hasAnySelection()) return null;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const cx = c.getContext("2d");
    if (currentMaskImage) cx.drawImage(buildCleanedMaskCanvas(currentMaskImage, w, h), 0, 0, w, h);
    cx.globalCompositeOperation = "source-over";
    if (keepStrokeCount > 0) cx.drawImage(keepCanvas, 0, 0, w, h);
    if (removeStrokeCount > 0) {
      cx.globalCompositeOperation = "destination-out";
      cx.drawImage(removeCanvas, 0, 0, w, h);
    }
    cx.globalCompositeOperation = "source-over";
    return c;
  }

  /* <<< BLOCK: rockypos-mask-refinement */

  function buildMaskLayers(w, h) {
    if (!hasAnySelection() || !w || !h) return;
    const cleanMask = composeEffectiveMask(w, h);
    if (!cleanMask) return;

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
    if (!hasAnySelection() || isMovingOutline) return;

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
    keepStrokeCount = 0;
    removeStrokeCount = 0;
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
      // Coba mirror HuggingFace dulu, lalu URL resmi MediaPipe bila gagal.
      const modelUrls = [
        "https://huggingface.co/litert-community/MediaPipe-InteractiveSegmenter-MagicTouch/resolve/main/interactive_segmentation.task",
        "https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite"
      ];
      let instance = null;
      let lastModelErr = null;
      for (const modelUrl of modelUrls) {
        try {
          instance = await InteractiveSegmenter.createFromOptions(vision, {
            baseOptions: { modelAssetPath: modelUrl, delegate: "CPU" },
            outputConfidenceMasks: true,
            outputCategoryMask: false
          });
          break;
        } catch (modelErr) {
          lastModelErr = modelErr;
          console.warn("Model MagicTouch gagal dimuat dari", modelUrl, modelErr);
        }
      }
      if (!instance) throw lastModelErr || new Error("Model MagicTouch tidak dapat dimuat.");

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

  /* >>> BLOCK: rockypos-fuse-mask */
  // >>> MASKLIB (fungsi murni, tanpa DOM, bisa diuji di Node)
  function mlBoxMean(src, w, h, r) {
    const tmp = new Float32Array(w * h);
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = 0;
      for (let x = 0; x <= Math.min(r, w - 1); x++) sum += src[row + x];
      for (let x = 0; x < w; x++) {
        const lo = Math.max(0, x - r);
        const hi = Math.min(w - 1, x + r);
        tmp[row + x] = sum / (hi - lo + 1);
        const addIdx = x + r + 1;
        const remIdx = x - r;
        if (addIdx < w) sum += src[row + addIdx];
        if (remIdx >= 0) sum -= src[row + remIdx];
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = 0; y <= Math.min(r, h - 1); y++) sum += tmp[y * w + x];
      for (let y = 0; y < h; y++) {
        const lo = Math.max(0, y - r);
        const hi = Math.min(h - 1, y + r);
        out[y * w + x] = sum / (hi - lo + 1);
        const addIdx = y + r + 1;
        const remIdx = y - r;
        if (addIdx < h) sum += tmp[addIdx * w + x];
        if (remIdx >= 0) sum -= tmp[remIdx * w + x];
      }
    }
    return out;
  }

  // Guided filter (He et al.) dengan panduan grayscale: menarik tepi mask
  // beresolusi rendah agar menempel pada tepi objek yang sebenarnya di foto.
  function mlGuidedFilter(guide, p, w, h, r, eps) {
    const n = w * h;
    const meanI = mlBoxMean(guide, w, h, r);
    const meanP = mlBoxMean(p, w, h, r);
    const tmp = new Float32Array(n);
    for (let i = 0; i < n; i++) tmp[i] = guide[i] * p[i];
    const meanIp = mlBoxMean(tmp, w, h, r);
    for (let i = 0; i < n; i++) tmp[i] = guide[i] * guide[i];
    const meanII = mlBoxMean(tmp, w, h, r);
    const a = new Float32Array(n);
    const b = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const cov = meanIp[i] - meanI[i] * meanP[i];
      const variance = meanII[i] - meanI[i] * meanI[i];
      a[i] = cov / (variance + eps);
      b[i] = meanP[i] - a[i] * meanI[i];
    }
    const meanA = mlBoxMean(a, w, h, r);
    const meanB = mlBoxMean(b, w, h, r);
    const q = new Float32Array(n);
    for (let i = 0; i < n; i++) q[i] = meanA[i] * guide[i] + meanB[i];
    return q;
  }

  function mlSmoothStep(value, low, high) {
    const t = Math.max(0, Math.min(1, (value - low) / Math.max(0.001, high - low)));
    return t * t * (3 - 2 * t);
  }

  // Sampel bilinear dari peta confidence berukuran (sw x sh) ke koordinat (x,y) di (w x h).
  function mlSampleBilinear(values, sw, sh, x, y, w, h) {
    const fx = Math.max(0, Math.min(sw - 1, (x + 0.5) * sw / w - 0.5));
    const fy = Math.max(0, Math.min(sh - 1, (y + 0.5) * sh / h - 0.5));
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = Math.min(sw - 1, x0 + 1);
    const y1 = Math.min(sh - 1, y0 + 1);
    const tx = fx - x0;
    const ty = fy - y0;
    const v00 = values[y0 * sw + x0] || 0;
    const v10 = values[y0 * sw + x1] || 0;
    const v01 = values[y1 * sw + x0] || 0;
    const v11 = values[y1 * sw + x1] || 0;
    return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
  }

  // Area warna seragam di sekitar titik tolak, dibatasi hanya di dalam mask.
  // Jauh lebih akurat daripada lingkaran tetap: hanya bagian yang benar-benar
  // "sewarna dan bersambung" dengan titik tolak yang dibuang.
  function mlFloodExclude(rgba, alpha, w, h, sx, sy, tol, stepTol, maxArea) {
    const region = new Uint8Array(w * h);
    let sr = 0, sg = 0, sb = 0, cnt = 0;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const x = Math.max(0, Math.min(w - 1, sx + dx));
        const y = Math.max(0, Math.min(h - 1, sy + dy));
        const i = (y * w + x) * 4;
        sr += rgba[i]; sg += rgba[i + 1]; sb += rgba[i + 2]; cnt++;
      }
    }
    sr /= cnt; sg /= cnt; sb /= cnt;
    const queue = new Int32Array(w * h);
    let head = 0, tail = 0;
    const start = sy * w + sx;
    queue[tail++] = start;
    region[start] = 1;
    const tolSq = tol * tol;
    const stepSq = stepTol * stepTol;
    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % w;
      const cy = (cur - cx) / w;
      const ci = cur * 4;
      const neighbors = [
        cx > 0 ? cur - 1 : -1,
        cx + 1 < w ? cur + 1 : -1,
        cy > 0 ? cur - w : -1,
        cy + 1 < h ? cur + w : -1
      ];
      for (let k = 0; k < 4; k++) {
        const nb = neighbors[k];
        if (nb < 0 || region[nb]) continue;
        if (alpha[nb] < 0.1) continue;
        const ni = nb * 4;
        const dr = rgba[ni] - sr, dg = rgba[ni + 1] - sg, db = rgba[ni + 2] - sb;
        if (dr * dr + dg * dg + db * db > tolSq) continue;
        const er = rgba[ni] - rgba[ci], eg = rgba[ni + 1] - rgba[ci + 1], eb = rgba[ni + 2] - rgba[ci + 2];
        if (er * er + eg * eg + eb * eb > stepSq) continue;
        region[nb] = 1;
        queue[tail++] = nb;
        if (tail > maxArea) return null; // terlalu luas: kemungkinan warna objek sama dengan background
      }
    }
    return region;
  }

  function mlDilateBinary(bin, w, h, r) {
    const f = new Float32Array(w * h);
    for (let i = 0; i < f.length; i++) f[i] = bin[i] ? 1 : 0;
    const mean = mlBoxMean(f, w, h, r);
    const win = (2 * r + 1) * (2 * r + 1);
    const thr = 0.4 / win;
    const out = new Uint8Array(w * h);
    for (let i = 0; i < out.length; i++) out[i] = mean[i] > thr ? 1 : 0;
    return out;
  }

  // Label komponen 4-arah. mode 1 = foreground (bin==1), mode 0 = background (bin==0).
  function mlLabelComponents(bin, w, h, target) {
    const total = w * h;
    const labels = new Int32Array(total);
    const queue = new Int32Array(total);
    const comps = [];
    let next = 1;
    for (let s = 0; s < total; s++) {
      if (bin[s] !== target || labels[s]) continue;
      let head = 0, tail = 0;
      queue[tail++] = s;
      labels[s] = next;
      let touchesBorder = false;
      const members = [];
      while (head < tail) {
        const cur = queue[head++];
        members.push(cur);
        const cx = cur % w;
        const cy = (cur - cx) / w;
        if (cx === 0 || cy === 0 || cx === w - 1 || cy === h - 1) touchesBorder = true;
        if (cx > 0 && bin[cur - 1] === target && !labels[cur - 1]) { labels[cur - 1] = next; queue[tail++] = cur - 1; }
        if (cx + 1 < w && bin[cur + 1] === target && !labels[cur + 1]) { labels[cur + 1] = next; queue[tail++] = cur + 1; }
        if (cy > 0 && bin[cur - w] === target && !labels[cur - w]) { labels[cur - w] = next; queue[tail++] = cur - w; }
        if (cy + 1 < h && bin[cur + w] === target && !labels[cur + w]) { labels[cur + w] = next; queue[tail++] = cur + w; }
      }
      comps.push({ id: next, members, touchesBorder });
      next++;
    }
    return comps;
  }

  /**
   * Jalur utama penyempurnaan mask.
   * input:
   *  - confs: [{values,width,height}] confidence per titik positif (sudah diambil dari model)
   *  - hair: {values,width,height} | null
   *  - rgba: Uint8ClampedArray (w*h*4) foto pada resolusi kerja
   *  - positives / negatives: [{x,y}] pada resolusi kerja
   *  - cfg: konfigurasi rambut (hairLow, hairHigh, hairStrength, headZone)
   * output: { alpha: Uint8ClampedArray(w*h), hairActive }
   */
  function mlRefineSelection(opts) {
    const { confs, hair, rgba, w, h, positives, negatives, cfg } = opts;
    const n = w * h;
    const minDim = Math.min(w, h);

    // 1) Gabungkan semua titik positif (union = nilai maksimum).
    const alpha = new Float32Array(n);
    for (const c of confs) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const v = mlSampleBilinear(c.values, c.width, c.height, x, y, w, h);
          const s = mlSmoothStep(Math.max(0, Math.min(1, v)), 0.32, 0.62);
          const i = y * w + x;
          if (s > alpha[i]) alpha[i] = s;
        }
      }
    }

    // 2) Rambut hanya boleh menempel pada objek terpilih, bukan di zona kepala mana pun.
    let hairActive = false;
    if (hair && hair.values) {
      const core = new Uint8Array(n);
      for (let i = 0; i < n; i++) core[i] = alpha[i] > 0.5 ? 1 : 0;
      const hairBin = new Uint8Array(n);
      const hairAlpha = new Float32Array(n);
      let hairArea = 0, overlap = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const hv = Math.max(0, Math.min(1, mlSampleBilinear(hair.values, hair.width, hair.height, x, y, w, h)));
          hairAlpha[i] = mlSmoothStep(hv, cfg.hairLow, cfg.hairHigh) * cfg.hairStrength;
          if (hv > 0.5) {
            hairBin[i] = 1;
            hairArea++;
            if (core[i]) overlap++;
          }
        }
      }
      hairActive = hairArea > n * 0.0005 && overlap / Math.max(1, hairArea) >= 0.25;
      if (hairActive) {
        const reach = Math.max(2, Math.round(minDim * 0.03));
        const near = mlDilateBinary(core, w, h, reach);
        for (let i = 0; i < n; i++) {
          if (near[i] && hairAlpha[i] > alpha[i]) alpha[i] = hairAlpha[i];
        }
      }
    }

    // 3) Titik tolak: buang area sewarna yang bersambung dengan titik, plus lingkaran kecil.
    //    Titik positif melindungi lingkaran kecil di sekitarnya.
    const excluded = new Uint8Array(n);
    const protect = new Uint8Array(n);
    const protectR = Math.max(2, Math.round(minDim * 0.012));
    for (const p of positives) {
      for (let dy = -protectR; dy <= protectR; dy++) {
        for (let dx = -protectR; dx <= protectR; dx++) {
          if (dx * dx + dy * dy > protectR * protectR) continue;
          const x = p.x + dx, y = p.y + dy;
          if (x >= 0 && y >= 0 && x < w && y < h) protect[y * w + x] = 1;
        }
      }
    }
    let maskArea = 0;
    for (let i = 0; i < n; i++) if (alpha[i] > 0.5) maskArea++;
    const circleR = Math.max(2, Math.round(minDim * 0.015));
    for (const neg of negatives) {
      const region = mlFloodExclude(rgba, alpha, w, h, neg.x, neg.y, 42, 20, Math.max(50, Math.round(maskArea * 0.6)));
      if (region) {
        for (let i = 0; i < n; i++) if (region[i]) excluded[i] = 1;
      }
      for (let dy = -circleR; dy <= circleR; dy++) {
        for (let dx = -circleR; dx <= circleR; dx++) {
          if (dx * dx + dy * dy > circleR * circleR) continue;
          const x = neg.x + dx, y = neg.y + dy;
          if (x >= 0 && y >= 0 && x < w && y < h) excluded[y * w + x] = 1;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      if (excluded[i] && !protect[i]) alpha[i] = 0;
      else excluded[i] = 0;
    }

    // 4) Bersihkan: buang serpihan kecil (kecuali yang memuat titik positif / rambut aktif),
    //    isi lubang kecil di dalam objek.
    const bin = new Uint8Array(n);
    for (let i = 0; i < n; i++) bin[i] = alpha[i] >= 0.5 ? 1 : 0;
    const minBlob = Math.max(24, Math.round(n * 0.0004));
    const zone = cfg.headZone || { x1: 0.18, y1: 0.05, x2: 0.82, y2: 0.55 };
    const posIdx = new Set(positives.map((p) => p.y * w + p.x));
    const fgComps = mlLabelComponents(bin, w, h, 1);
    const dropped = new Uint8Array(n);
    for (const comp of fgComps) {
      if (comp.members.length >= minBlob) continue;
      let keep = false;
      for (const idx of comp.members) {
        if (posIdx.has(idx)) { keep = true; break; }
        if (hairActive) {
          const x = idx % w, y = (idx - x) / w;
          const nx = x / Math.max(1, w - 1), ny = y / Math.max(1, h - 1);
          if (nx >= zone.x1 && nx <= zone.x2 && ny >= zone.y1 && ny <= zone.y2) { keep = true; break; }
        }
      }
      if (!keep) for (const idx of comp.members) dropped[idx] = 1;
    }
    const droppedGrow = mlDilateBinary(dropped, w, h, 1);
    for (let i = 0; i < n; i++) if (droppedGrow[i] && alpha[i] < 0.95) alpha[i] = 0;
    for (let i = 0; i < n; i++) if (dropped[i]) alpha[i] = 0;

    const holeMax = Math.max(12, Math.round(n * 0.0008));
    const bgComps = mlLabelComponents(bin, w, h, 0);
    const negIdx = new Set(negatives.map((p) => p.y * w + p.x));
    for (const comp of bgComps) {
      if (comp.touchesBorder || comp.members.length > holeMax) continue;
      let hasNeg = false;
      for (const idx of comp.members) {
        if (negIdx.has(idx) || excluded[idx]) { hasNeg = true; break; }
      }
      if (hasNeg) continue;
      for (const idx of comp.members) alpha[idx] = 1;
    }

    // 5) Tempelkan tepi ke foto asli dengan guided filter, hanya di pita sekitar tepi.
    const guide = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      guide[i] = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255;
    }
    const gfR = Math.max(2, Math.round(Math.max(w, h) * 0.004));
    const filtered = mlGuidedFilter(guide, alpha, w, h, gfR, 0.002);
    const bandMean = mlBoxMean(alpha, w, h, gfR * 3);
    const out = new Uint8ClampedArray(n);
    for (let i = 0; i < n; i++) {
      let v;
      if (bandMean[i] > 0.999) v = 1;
      else if (bandMean[i] < 0.001) v = 0;
      else v = mlSmoothStep(filtered[i], 0.2, 0.8);
      if (excluded[i]) v = 0;
      out[i] = Math.round(Math.max(0, Math.min(1, v)) * 255);
    }
    return { alpha: out, hairActive };
  }
  // <<< MASKLIB

  function hasAnySelection() {
    return Boolean(currentMaskImage) || keepStrokeCount > 0;
  }

  // Mask efektif = mask AI (dirapikan) + goresan Keep - goresan Remove.
  // Dipakai bersama oleh tampilan outline dan proses hapus background.
  function composeEffectiveMask(w, h) {
    if (!hasAnySelection()) return null;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const cx = c.getContext("2d");
    if (currentMaskImage) cx.drawImage(buildCleanedMaskCanvas(currentMaskImage, w, h), 0, 0, w, h);
    cx.globalCompositeOperation = "source-over";
    if (keepStrokeCount > 0) cx.drawImage(keepCanvas, 0, 0, w, h);
    if (removeStrokeCount > 0) {
      cx.globalCompositeOperation = "destination-out";
      cx.drawImage(removeCanvas, 0, 0, w, h);
    }
    cx.globalCompositeOperation = "source-over";
    return c;
  }

/* <<< BLOCK: rockypos-fuse-mask */

  function closeMaskList(list) {
    if (!list) return;
    for (const item of list) {
      if (item && typeof item.close === "function") item.close();
    }
  }

  function mpMaskToConfidence(mask) {
    if (!mask || typeof mask.getAsFloat32Array !== "function") return null;
    const width = mask.width || canvas.width;
    const height = mask.height || canvas.height;
    const values = new Float32Array(mask.getAsFloat32Array());
    if (values.length < width * height) return null;
    return { values, width, height };
  }

  // Terima hasil API resmi ({confidenceMasks:[...]}) maupun objek mask langsung (jalur lama).
  function extractConfidence(result) {
    if (!result) return null;
    const list = result.confidenceMasks;
    if (Array.isArray(list) && list.length) {
      // Model 2 kelas: indeks terakhir = foreground. Model 1 kelas: indeks 0.
      const conf = mpMaskToConfidence(list[list.length - 1]);
      closeMaskList(list);
      return conf;
    }
    if (typeof result.getAsFloat32Array === "function") {
      const conf = mpMaskToConfidence(result);
      if (typeof result.close === "function") result.close();
      return conf;
    }
    return null;
  }

  // Satu titik positif -> satu confidence mask. Pakai API resmi
  // segment(image, {keypoint}, callback); jika gagal, jatuh ke jalur lama.
  function segmentOnePoint(segmenter, point) {
    const nx = Math.max(0, Math.min(1, point.x / Math.max(1, canvas.width)));
    const ny = Math.max(0, Math.min(1, point.y / Math.max(1, canvas.height)));
    let captured = null;
    let firstErr = null;

    try {
      const ret = segmenter.segment(canvas, { keypoint: { x: nx, y: ny } }, (res) => {
        captured = extractConfidence(res);
      });
      if (!captured) captured = extractConfidence(ret);
    } catch (err) {
      firstErr = err;
    }
    if (captured) return captured;

    try {
      if (interactiveImageDirty && typeof segmenter.setImage === "function") {
        segmenter.setImage(canvas);
        interactiveImageDirty = false;
      }
      const legacy = extractConfidence(segmenter.segment([{
        brushMode: 1,
        point: [{ x: nx, y: ny }],
        isCompleted: true
      }]));
      if (legacy) return legacy;
    } catch (legacyErr) {
      if (!firstErr) firstErr = legacyErr;
    }
    throw firstErr || new Error("MagicTouch tidak menghasilkan confidence mask yang valid.");
  }

  const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 0));

  async function runMagicTouchSegment() {
    if (!canvas.width || !canvas.height) {
      throw new Error("Foto belum siap untuk diproses AI.");
    }
    if (!samPoints.length) {
      throw new Error("Tambahkan minimal satu titik objek atau titik tolak.");
    }
    const positives = samPoints.filter((p) => p.label !== "negative");
    const negatives = samPoints.filter((p) => p.label === "negative");
    if (!positives.length) {
      throw new Error("Ketuk dulu bagian objek (＋ Titik Objek). Titik tolak hanya mengoreksi hasilnya.");
    }

    const segmenter = await getInteractiveSegmenter();

    // Setiap titik positif diinferensi sendiri lalu digabung (union); titik lama dipakai ulang dari cache.
    const confs = [];
    for (const p of positives) {
      const key = p.x + "," + p.y;
      let conf = pointConfCache.get(key);
      if (!conf) {
        setStatus("MagicTouch sedang membaca objek...", true);
        await nextFrame();
        conf = segmentOnePoint(segmenter, p);
        pointConfCache.set(key, conf);
      }
      confs.push(conf);
    }

    // Hair Segmenter hanya pelengkap: jika gagal dimuat, seleksi tetap jalan tanpa rambut.
    let hairData = null;
    try {
      setStatus("Memeriksa detail rambut...", true);
      await nextFrame();
      hairData = await getHairConfidenceMask();
    } catch (hairErr) {
      console.warn("Hair Segmenter dilewati:", hairErr);
    }

    // Seluruh penyempurnaan dikerjakan pada resolusi kerja maks. 1024px.
    const scale = Math.min(1, 1024 / Math.max(canvas.width, canvas.height));
    const ww = Math.max(16, Math.round(canvas.width * scale));
    const wh = Math.max(16, Math.round(canvas.height * scale));
    const work = document.createElement("canvas");
    work.width = ww;
    work.height = wh;
    const wctx = work.getContext("2d", { willReadFrequently: true });
    wctx.imageSmoothingQuality = "high";
    wctx.drawImage(canvas, 0, 0, ww, wh);
    const rgba = wctx.getImageData(0, 0, ww, wh).data;
    const toWork = (p) => ({
      x: Math.max(0, Math.min(ww - 1, Math.round(p.x * scale))),
      y: Math.max(0, Math.min(wh - 1, Math.round(p.y * scale)))
    });

    setStatus("Merapikan tepi objek...", true);
    await nextFrame();
    const refined = mlRefineSelection({
      confs,
      hair: hairData,
      rgba,
      w: ww,
      h: wh,
      positives: positives.map(toWork),
      negatives: negatives.map(toWork),
      cfg: (() => { const c = readCssHairAndPoseConfig(); return { ...c, hairStrength: c.hairStrength * 0.45 }; })()
    });
    lastHairActive = refined.hairActive;

    const small = document.createElement("canvas");
    small.width = ww;
    small.height = wh;
    const sctx = small.getContext("2d");
    const maskImg = sctx.createImageData(ww, wh);
    for (let i = 0; i < ww * wh; i++) {
      maskImg.data[i * 4] = 255;
      maskImg.data[i * 4 + 1] = 255;
      maskImg.data[i * 4 + 2] = 255;
      maskImg.data[i * 4 + 3] = refined.alpha[i];
    }
    sctx.putImageData(maskImg, 0, 0);

    const outputCanvas = document.createElement("canvas");
    outputCanvas.width = canvas.width;
    outputCanvas.height = canvas.height;
    const outputCtx = outputCanvas.getContext("2d");
    if (!outputCtx) {
      throw new Error("Gagal membuat kanvas keluaran MagicTouch.");
    }
    outputCtx.imageSmoothingEnabled = true;
    outputCtx.imageSmoothingQuality = "high";
    outputCtx.drawImage(small, 0, 0, outputCanvas.width, outputCanvas.height);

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

    setStatus("Mengubah coretan menjadi Titik AI...", true);
  
    // Ambil data piksel dari maskCanvas (tempat coretan merah berada)
    const w = maskCanvas.width;
    const h = maskCanvas.height;
    const imgData = maskCtx.getImageData(0, 0, w, h).data;

    const points = [];
    const step = 25; // Resolusi pencarian titik
  
    // Cari warna merah (coretan user)
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const i = (y * w + x) * 4;
        // Warna merah coretan: R tinggi, G rendah, B rendah
        if (imgData[i] > 200 && imgData[i+1] < 100 && imgData[i+2] < 120) {
          points.push({ x: x, y: y });
        }
      }
    }

    if (points.length === 0) {
      setStatus("Coretan tidak terdeteksi. Coba coret lebih tebal.", true, 2000);
      return;
    }

    // Ambil sampel maksimal 3 titik yang jaraknya berjauhan
    const selectedPoints = [];
    const minDist = 40;
    for (const p of points) {
      if (selectedPoints.every(sp => Math.hypot(sp.x - p.x, sp.y - p.y) > minDist)) {
        selectedPoints.push(p);
        if (selectedPoints.length >= 3) break;
      }
    }

    // Bersihkan coretan merah
    maskCtx.clearRect(0, 0, w, h);
    hasGuideStroke = false;
    activeStrokePoints = [];

    // Pindah ke mode SAM agar AI memproses
    if (samModeBtn) samModeBtn.click();

   // Masukkan titik-titik yang ditemukan ke array samPoints
    selectedPoints.forEach(p => {
    samPoints.push({
        x: p.x,
        y: p.y,
        label: "positive"
      });
    });

    // Panggil AI untuk memproses titik-titik tersebut!
    await requestSamMask();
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
      if (selectionMode === "keep") keepStrokeCount++; else removeStrokeCount++;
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
      // Tampilkan ulang outline dari mask efektif (AI + Keep - Remove).
      clearMaskCache();
      if (hasAnySelection()) drawOutline();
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
        // Mask efektif = mask AI yang sudah dirapikan + Keep - Remove (sama persis dengan yang terlihat di layar).
        const finalMaskCanvas = composeEffectiveMask(canvas.width, canvas.height);
        if (!finalMaskCanvas) {
          throw new Error("Pilih objek dengan MagicTouch (atau warnai area Keep) terlebih dahulu sebelum menerapkan proses AI.");
        }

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
  window.requestGuidedMask = requestGuidedMask;
// === JEMBATAN UNTUK FITUR BARU (AI TOOLS) ===
  window.__rocky = {
    get baseImage() { return baseImage; },
    get canvas() { return canvas; },
    get ctx() { return ctx; },
    get currentMaskImage() { return currentMaskImage; },
    set currentMaskImage(v) { currentMaskImage = v; },
    renderCanvas: () => renderCanvas(),
    loadBlob: (blob, name) => loadBlob(blob, name),
    setBusy: (busy, msg) => setBusy(busy, msg),
    setStatus: (msg, visible, autoHideMs) => setStatus(msg, visible, autoHideMs)
  };
});
