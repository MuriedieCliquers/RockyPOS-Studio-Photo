async function safeLoadImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = (err) => { URL.revokeObjectURL(url); reject(new Error("Gagal membaca file gambar.")); };
    img.src = url;
  });
}


window.addEventListener("error", function(e) {
  alert("Error JS: " + e.message + " (baris " + e.lineno + ")");
});
document.addEventListener("DOMContentLoaded", function() {
  const btn = document.getElementById("addImageBtn");
  const inp = document.getElementById("uploadInput");
  if (btn && inp) {
    btn.onclick = function() { inp.click(); };
  }
});

  const MAX_SIDE = 2048;
  const $ = (id) => document.getElementById(id);

  // =========================================================================
  // Elemen DOM
  // =========================================================================
  const uploadInput = $("uploadInput");
  const addImageBtn = $("addImageBtn");
  const canvas = $("photoCanvas");
  const ctx = canvas.getContext("2d");
  const maskCanvas = $("maskCanvas");
  const maskCtx = maskCanvas.getContext("2d");

  const statusOverlay = $("statusOverlay");
  const statusText = $("statusText");
  const menuAutoBtn = $("menuAutoBtn");
  const menuManualBtn = $("menuManualBtn");
  const menuEraseBtn = $("menuEraseBtn");

  const mirrorBtn = $("mirrorBtn");
  const rotateBtn = $("rotateBtn");
  const compareBtn = $("compareBtn");
  const resetBtn = $("resetBtn");
  const downloadBtn = $("downloadBtn");

  const beautyBtn = $("beautyBtn");
  const trueLifeBtn = $("trueLifeBtn");
  const autoWbBtn = $("autoWbBtn");

  const brightnessInput = $("brightness");
  const contrastInput = $("contrast");
  const saturationInput = $("saturation");
  const brightnessVal = $("brightnessVal");
  const contrastVal = $("contrastVal");
  const saturationVal = $("saturationVal");

  const pathWidthInput = $("pathWidthInput");
  const pathWidthVal = $("pathWidthVal");
  const clearMaskBtn = $("clearMaskBtn");
  const applyEraseBtn = $("applyEraseBtn");

  const samModeBtn = $("samModeBtn");
  const guideModeBtn = $("guideModeBtn");
  const pointPolarityBtn = $("pointPolarityBtn");
  const eraseHint = $("eraseHint");
  const keepBrushBtn = $("keepBrushBtn");
  const removeBrushBtn = $("removeBrushBtn");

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

  const keepCanvas = document.createElement("canvas");
  const keepCtx = keepCanvas.getContext("2d");
  const removeCanvas = document.createElement("canvas");
  const removeCtx = removeCanvas.getContext("2d");
  let isDrawingBrush = false;
  let brushStrokes = false;

  let cachedMaskFill = null;
  let cachedMaskEdge = null;
  let cachedMaskW = 0;
  let cachedMaskH = 0;

  const PRESETS = {
    beauty: {
      btn: beautyBtn,
      url: "/api/beauty-aplus",
      def: "💎 Beauty Natural (A+)",
      act: "💎 Beauty (A+)",
      msg: "Menyempurnakan foto (A+)..."
    },
    truelife: {
      btn: trueLifeBtn,
      url: "/api/true-to-life",
      def: "✨ Mode Mata Nyata",
      act: "✨ Mata Nyata",
      msg: "Menerapkan Mode Mata Nyata..."
    },
    autowb: {
      btn: autoWbBtn,
      url: "/api/auto-wb",
      def: "☀️ Koreksi Lampu",
      act: "☀️ Koreksi Lampu",
      msg: "Menyeimbangkan suhu warna..."
    }
  };

  // =========================================================================
  // Helper Status, UI & Seleksi
  // =========================================================================
  const setStatus = (msg, visible = true) => {
    statusText.textContent = msg;
    statusOverlay.style.display = visible ? "flex" : "none";
  };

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
  };

  const updatePresetUI = () => {
    Object.entries(PRESETS).forEach(([key, cfg]) => {
      cfg.btn.classList.toggle("active", activePreset === key);
      cfg.btn.textContent = activePreset === key ? cfg.act : cfg.def;
    });
  };

  const setEnabled = (enabled) => {
    const active = enabled && !isBusy;
    const controls = [
      menuAutoBtn, menuManualBtn, menuEraseBtn, mirrorBtn, rotateBtn,
      compareBtn, resetBtn, downloadBtn, beautyBtn, trueLifeBtn, autoWbBtn,
      brightnessInput, contrastInput, saturationInput, pathWidthInput,
      samModeBtn, guideModeBtn, pointPolarityBtn
    ];
    controls.forEach((el) => {
      el.disabled = !active;
    });

    pathWidthInput.disabled = !(active && selectionMode === "guide");
    pointPolarityBtn.disabled = !(active && selectionMode === "sam");

    const hasMask = active && Boolean(currentMaskImage);
    clearMaskBtn.disabled = !(active && (hasGuideStroke || samPoints.length || currentMaskImage));
    applyEraseBtn.disabled = !hasMask;
    addImageBtn.disabled = isBusy;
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
    brightnessVal.textContent = `${brightnessInput.value}%`;
    contrastVal.textContent = `${contrastInput.value}%`;
    saturationVal.textContent = `${saturationInput.value}%`;
  };

  const resetSliders = () => {
    brightnessInput.value = 100;
    contrastInput.value = 100;
    saturationInput.value = 100;
    updateLabels();
  };

  const syncMask = () => {
    if (maskCanvas.width !== canvas.width || maskCanvas.height !== canvas.height) {
      maskCanvas.width = canvas.width;
      maskCanvas.height = canvas.height;
    }
  };

  const syncGuideCanvas = () => {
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
    const rot90 = curRot === 90 || curRot === 270;

    canvas.width = rot90 ? sh : sw;
    canvas.height = rot90 ? sw : sh;

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((curRot * Math.PI) / 180);
    if (curMir) ctx.scale(-1, 1);

    ctx.filter = isComparing
      ? "none"
      : `brightness(${brightnessInput.value}%) contrast(${contrastInput.value}%) saturate(${saturationInput.value}%)`;

    ctx.drawImage(img, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();

    syncMask();
    syncGuideCanvas();
  }

  function readCssHairAndPoseConfig() {
    const fallback = {
      angles: [75, 90, 105, -25, 25, 15, -15],
      reach: 6,
      step: 2,
      contrastMin: 22,
      strandAlpha: 155
    };
    try {
      if (typeof document === "undefined" || !document.body) return fallback;
      const probe = document.createElement("div");
      probe.className = "rockypos-hair-pattern-ref";
      probe.style.position = "fixed";
      probe.style.left = "-9999px";
      probe.style.top = "-9999px";
      probe.style.pointerEvents = "none";
      document.body.appendChild(probe);
      const cs = getComputedStyle(probe);
      const rawAngles = (cs.getPropertyValue("--hair-strand-angles") || "").replace(/["']/g, "").trim();
      const parsedAngles = rawAngles
        ? rawAngles.split(",").map(v => parseFloat(v.trim())).filter(n => !Number.isNaN(n))
        : fallback.angles;
      const reach = Math.max(2, Math.min(14, parseInt(cs.getPropertyValue("--hair-strand-reach"), 10) || fallback.reach));
      const step = Math.max(1, Math.min(4, parseInt(cs.getPropertyValue("--hair-strand-step"), 10) || fallback.step));
      const contrastMin = Math.max(8, Math.min(80, parseFloat(cs.getPropertyValue("--hair-edge-contrast-min")) || fallback.contrastMin));
      const strandAlpha = Math.max(60, Math.min(235, parseInt(cs.getPropertyValue("--hair-strand-alpha"), 10) || fallback.strandAlpha));
      document.body.removeChild(probe);
      return {
        angles: parsedAngles.length ? parsedAngles : fallback.angles,
        reach,
        step,
        contrastMin,
        strandAlpha
      };
    } catch (_) {
      return fallback;
    }
  }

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

    const alphaCut = 110;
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

    const minBlobArea = Math.max(16, Math.round((mw * mh) * 0.0004));
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);

    for (let start = 0; start < total; start++) {
      if (!binary[start] || visited[start]) continue;
      let head = 0, tail = 0;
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

      if (tail < minBlobArea) {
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
        if (binary[idx] && (!binary[idx - 1] || !binary[idx + 1] || !binary[idx - mw] || !binary[idx + mw])) {
          px[idx * 4 + 3] = 0;
        }
      }
    }

    if (typeof canvas !== "undefined" && canvas.width > 0 && canvas.height > 0) {
      const refC = document.createElement("canvas");
      refC.width = mw;
      refC.height = mh;
      const refCtx = refC.getContext("2d", { willReadFrequently: true });
      refCtx.imageSmoothingEnabled = true;
      refCtx.filter = "contrast(1.25) saturate(1.15)";
      refCtx.drawImage(canvas, 0, 0, mw, mh);
      const refPx = refCtx.getImageData(0, 0, mw, mh).data;

      let objR = 0, objG = 0, objB = 0, objCount = 0;
      let bgR = 0, bgG = 0, bgB = 0, bgCount = 0;

      for (let i = 0; i < total; i++) {
        const p = i * 4;
        const a = px[p + 3];
        if (a > 210) {
          objR += refPx[p];
          objG += refPx[p + 1];
          objB += refPx[p + 2];
          objCount++;
        } else if (a === 0) {
          bgR += refPx[p];
          bgG += refPx[p + 1];
          bgB += refPx[p + 2];
          bgCount++;
        }
      }

      if (objCount > 20 && bgCount > 20) {
        objR /= objCount; objG /= objCount; objB /= objCount;
        bgR /= bgCount; bgG /= bgCount; bgB /= bgCount;

        for (let y = 1; y < mh - 1; y++) {
          const row = y * mw;
          for (let x = 1; x < mw - 1; x++) {
            const idx = row + x;
            const p = idx * 4;
            const a = px[p + 3];

            const distToObj =
              Math.abs(refPx[p] - objR) +
              Math.abs(refPx[p + 1] - objG) +
              Math.abs(refPx[p + 2] - objB);
            const distToBg =
              Math.abs(refPx[p] - bgR) +
              Math.abs(refPx[p + 1] - bgG) +
              Math.abs(refPx[p + 2] - bgB);

            if (a > 0 && distToBg + 18 < distToObj) {
              px[p + 3] = 0;
              continue;
            }

            if (a === 0 && distToObj < 42 && distToObj + 25 < distToBg) {
              const hasNeighborObj =
                px[(idx - 1) * 4 + 3] > 200 ||
                px[(idx + 1) * 4 + 3] > 200 ||
                px[(idx - mw) * 4 + 3] > 200 ||
                px[(idx + mw) * 4 + 3] > 200;
              if (hasNeighborObj) {
                px[p + 3] = 200;
              }
            }
          }
        }
      }

      const hairCfg = readCssHairAndPoseConfig();
      const luma = new Float32Array(total);
      for (let i = 0; i < total; i++) {
        const p = i * 4;
        luma[i] = 0.299 * refPx[p] + 0.587 * refPx[p + 1] + 0.114 * refPx[p + 2];
      }

      for (let y = 2; y < mh - 2; y++) {
        const row = y * mw;
        for (let x = 2; x < mw - 2; x++) {
          const idx = row + x;
          if (px[idx * 4 + 3] > 0) continue;

          let nearObj = false;
          for (let dy = -2; dy <= 2 && !nearObj; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              if (!dx && !dy) continue;
              if (px[((y + dy) * mw + (x + dx)) * 4 + 3] > 180) {
                nearObj = true;
                break;
              }
            }
          }
          if (!nearObj) continue;

          const baseL = luma[idx];
          let matchedStrand = false;

          for (let aIdx = 0; aIdx < hairCfg.angles.length; aIdx++) {
            const rad = (hairCfg.angles[aIdx] * Math.PI) / 180;
            const cosA = Math.cos(rad);
            const sinA = Math.sin(rad);
            let hits = 0;

            for (let r = hairCfg.step; r <= hairCfg.reach; r += hairCfg.step) {
              const sx = Math.round(x + cosA * r);
              const sy = Math.round(y + sinA * r);
              if (sx < 1 || sx >= mw - 1 || sy < 1 || sy >= mh - 1) break;
              const sIdx = sy * mw + sx;
              if (Math.abs(luma[sIdx] - baseL) >= hairCfg.contrastMin || px[sIdx * 4 + 3] > 160) {
                hits++;
              }
            }

            if (hits >= 2) {
              matchedStrand = true;
              break;
            }
          }

          if (matchedStrand) {
            px[idx * 4 + 3] = hairCfg.strandAlpha;
          }
        }
      }
    }

    workCtx.putImageData(imgData, 0, 0);

    const outMask = document.createElement("canvas");
    outMask.width = w;
    outMask.height = h;
    const outCtx = outMask.getContext("2d");
    outCtx.imageSmoothingEnabled = true;
    outCtx.filter = "blur(1.2px)";
    outCtx.drawImage(workC, 0, 0, w, h);
    return outMask;
  }

  function buildMaskLayers(w, h) {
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
    if (!currentMaskImage) return;

    const w = maskCanvas.width;
    const h = maskCanvas.height;
    if (!cachedMaskFill || !cachedMaskEdge || cachedMaskW !== w || cachedMaskH !== h) {
      buildMaskLayers(w, h);
    }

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

  const toBlob = (el, type = "image/jpeg", quality = 0.96, fillBg = null) => new Promise((resolve, reject) => {
    let targetCanvas = el;
    if (!(el instanceof HTMLCanvasElement) || fillBg) {
      targetCanvas = document.createElement("canvas");
      targetCanvas.width = el.naturalWidth || el.width;
      targetCanvas.height = el.naturalHeight || el.height;
      const tempCtx = targetCanvas.getContext("2d");
      if (fillBg) {
        tempCtx.fillStyle = fillBg;
        tempCtx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
      }
      tempCtx.drawImage(el, 0, 0);
    }

    targetCanvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Gagal konversi"))),
      type,
      quality
    );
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
    stopAnim();
    clearMaskCache();
    currentMaskImage = null;
    samPoints = [];
    isDrawingGuide = false;
    hasGuideStroke = false;
    activeStrokePoints = [];
    isDrawingBrush = false;
    brushStrokes = false;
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
      setStatus(err.message, true);
      setTimeout(() => {
        if (baseImage && !isBusy) setStatus("", false);
      }, 2500);
    }
  }

  function canvasPoint(e) {
    const rect = maskCanvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (maskCanvas.width / rect.width),
      y: (e.clientY - rect.top) * (maskCanvas.height / rect.height)
    };
  }

  function paintGuideSegment(targetCtx, points, color, width) {
    if (points.length < 1) return;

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
    samModeBtn.classList.toggle("active", mode === "sam");
    guideModeBtn.classList.toggle("active", mode === "guide");
    keepBrushBtn.classList.toggle("active", mode === "keep");
    removeBrushBtn.classList.toggle("active", mode === "remove");

    pathWidthInput.disabled = !(
      baseImage &&
      !isBusy &&
      (mode === "guide" || mode === "keep" || mode === "remove")
    );
    pointPolarityBtn.disabled = !(baseImage && !isBusy && mode === "sam");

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

  async function runMediaPipeSegment() {
    if (!window._mpSegmenter) {
      setBusy(true, "Memuat mesin AI ringan (250KB)...");
      const pkg = ["cdn.jsdelivr.net", "npm", "@mediapipe", "tasks-vision@0.10.14"].join("/");
      const cdnBase = "https:" + "//" + pkg;
      const { FilesetResolver, ImageSegmenter } = await import(cdnBase + "/vision_bundle.mjs");
      const vision = await FilesetResolver.forVisionTasks(cdnBase + "/wasm");
      const mParts = [
        "storage.googleapis.com",
        "mediapipe-models",
        "image_segmenter",
        "selfie_segmenter",
        "float16",
        "latest",
        "selfie_segmenter.tflite"
      ];
      const modelUrl = "https:" + "//" + mParts.join("/");
      window._mpSegmenter = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: modelUrl,
          delegate: "CPU"
        },
        runningMode: "IMAGE",
        outputCategoryMask: false,
        outputConfidenceMasks: true
      });
    }

    setBusy(true, "AI sedang memisahkan objek...");
    const result = window._mpSegmenter.segment(canvas);
    const confMask = result.confidenceMasks[0];
    const maskFloats = confMask.getAsFloat32Array();
    const mw = confMask.width || canvas.width;
    const mh = confMask.height || canvas.height;
    const w = canvas.width;
    const h = canvas.height;

    const rawMaskCanvas = document.createElement("canvas");
    rawMaskCanvas.width = mw;
    rawMaskCanvas.height = mh;
    const rawCtx = rawMaskCanvas.getContext("2d");
    const rawImg = rawCtx.createImageData(mw, mh);

    // Smoothstep threshold (0.38 - 0.68) untuk tepi lebih halus & mengurangi sisa halo pinggir
    const edgeLow = 0.38;
    const edgeHigh = 0.68;
    const len = Math.min(maskFloats.length, mw * mh);

    for (let i = 0; i < len; i++) {
      const s = maskFloats[i];
      let alpha = 0;
      if (s >= edgeHigh) {
        alpha = 255;
      } else if (s > edgeLow) {
        const t = (s - edgeLow) / (edgeHigh - edgeLow);
        const smoothT = t * t * (3 - 2 * t);
        alpha = Math.round(smoothT * 255);
      }
      const idx = i * 4;
      rawImg.data[idx] = 255;
      rawImg.data[idx + 1] = 255;
      rawImg.data[idx + 2] = 255;
      rawImg.data[idx + 3] = alpha;
    }
    rawCtx.putImageData(rawImg, 0, 0);

    const mCanvas = document.createElement("canvas");
    mCanvas.width = w;
    mCanvas.height = h;
    const mCtx = mCanvas.getContext("2d");
    mCtx.imageSmoothingEnabled = true;
    mCtx.filter = "blur(1.5px)";
    const mImg = mCtx.createImageData(w, h);

    for (let i = 0; i < maskFloats.length; i++) {
      const val = maskFloats[i] > 0.45 ? 255 : 0;
      const idx = i * 4;
      mImg.data[idx] = val;
      mImg.data[idx + 1] = val;
      mImg.data[idx + 2] = val;
      mImg.data[idx + 3] = val;
    }
    mCtx.putImageData(mImg, 0, 0);
    if (confMask.close) confMask.close();
    if (result.close) result.close();
    return await loadBlob(await new Promise(r => mCanvas.toBlob(r, "image/png")));
  }

  async function requestSamMask() {
    if (!baseImage || isBusy || !samPoints.length) return;
    stopAnim();
    clearMaskCache();
    currentMaskImage = null;

    try {
      currentMaskImage = await runMediaPipeSegment();
      setBusy(false);
      drawOutline();
      setEnabled(Boolean(baseImage));
    } catch (err) {
      setBusy(false);
      console.error("MediaPipe Error:", err);
      setStatus("Gagal AI (v47): " + (err?.message || String(err)), true);
      setEnabled(Boolean(baseImage));
    }
  }

  async function requestGuidedMask() {
    if (!baseImage || isBusy || !hasGuideStroke) return;

    stopAnim();
    clearMaskCache();
    currentMaskImage = null;
    setBusy(true, "AI membaca garis petunjuk...");

    try {
      const formData = new FormData();
      formData.append("file", await toBlob(canvas, "image/png", 1), "photo.png");
      formData.append("guide", await toBlob(guideCanvas, "image/png", 1), "guide.png");

      throw new Error("Mode Coret Panduan butuh server cloud. Gunakan Pilih Objek AI atau langsung tekan Terapkan Proses AI."); const res = null;
      if (!res.ok) {
        let msg = "Mode coret panduan belum tersedia pada layanan cloud.";
        try {
          const json = await res.json();
          if (json.error) msg = json.error;
        } catch (_) {}
        throw new Error(msg);
      }

      currentMaskImage = await loadBlob(new Blob([await res.blob()], { type: "image/png" }));
      setBusy(false);
      drawOutline();
      setEnabled(Boolean(baseImage));
    } catch (err) {
      setBusy(false);
      setStatus(err.message || "Gagal memproses garis petunjuk.", true);
      setEnabled(Boolean(baseImage));
    }
  }

  async function finishGuideStroke(e) {
    if (isDrawingBrush) {
      isDrawingBrush = false;
      if (e && maskCanvas.hasPointerCapture(e.pointerId)) {
        maskCanvas.releasePointerCapture(e.pointerId);
      }
      setEnabled(Boolean(baseImage));
      return;
    }

    if (!isDrawingGuide) return;
    isDrawingGuide = false;
    activeStrokePoints = [];
    if (e && maskCanvas.hasPointerCapture(e.pointerId)) {
      maskCanvas.releasePointerCapture(e.pointerId);
    }
    await requestGuidedMask();
  }

  // =========================================================================
  // Event Listeners
  // =========================================================================
  document.querySelectorAll("[data-drawer]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      const drawerId = btn.getAttribute("data-drawer");
      const drawer = $(drawerId);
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
            const maxSide = typeof MAX_SIDE !== "undefined" ? MAX_SIDE : 2048;
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            if (Math.max(w, h) > maxSide) {
              const ratio = maxSide / Math.max(w, h);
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

      mirrorBtn.classList.remove("active-tab");
      updatePresetUI();
      resetSliders();
      setBusy(false);
      renderCanvas();
    } catch (err) {
      setBusy(false);
      setStatus(err.message, true);
    } finally {
      uploadInput.value = "";
    }
  });

  beautyBtn.addEventListener("click", () => togglePreset("beauty"));
  trueLifeBtn.addEventListener("click", () => togglePreset("truelife"));
  autoWbBtn.addEventListener("click", () => togglePreset("autowb"));

  mirrorBtn.addEventListener("click", () => {
    if (!baseImage || isBusy) return;
    isMirrored = !isMirrored;
    mirrorBtn.classList.toggle("active-tab", isMirrored);
    clearSelection();
    renderCanvas();
  });

  rotateBtn.addEventListener("click", () => {
    if (!baseImage || isBusy) return;
    rotationDeg = (rotationDeg + 90) % 360;
    clearSelection();
    renderCanvas();
  });

  samModeBtn.addEventListener("click", () => {
    if (baseImage && !isBusy) setSelectionMode("sam");
  });

  guideModeBtn.addEventListener("click", () => {
    if (baseImage && !isBusy) setSelectionMode("guide");
  });

  keepBrushBtn.addEventListener("click", () => {
    if (baseImage && !isBusy) setSelectionMode("keep");
  });

  removeBrushBtn.addEventListener("click", () => {
    if (baseImage && !isBusy) setSelectionMode("remove");
  });

  pointPolarityBtn.addEventListener("click", () => {
    if (!baseImage || isBusy) return;
    pointPolarity = pointPolarity === "positive" ? "negative" : "positive";
    pointPolarityBtn.textContent = pointPolarity === "positive" ? "＋ Titik Objek" : "－ Titik Tolak";
    pointPolarityBtn.classList.toggle("active", pointPolarity === "negative");
  });

  maskCanvas.addEventListener("pointerdown", (e) => {
    if (!baseImage || isBusy || !maskCanvas.classList.contains("tap-select-active")) return;
    e.preventDefault();

    const pt = canvasPoint(e);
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
    const width = Number(pathWidthInput.value);

    if (selectionMode === "keep" || selectionMode === "remove") {
      isDrawingBrush = true;
      brushStrokes = true;
      currentMaskImage = null;
      stopAnim();
      clearMaskCache();

      const targetCtx = selectionMode === "keep" ? keepCtx : removeCtx;
      const strokeColor = selectionMode === "keep" ? "#22c55e" : "#ef4444";
      paintGuideSegment(targetCtx, [pt], "#ffffff", width);
      paintGuideSegment(maskCtx, [pt], strokeColor, width);
      setEnabled(Boolean(baseImage));
      return;
    }

    isDrawingGuide = true;
    activeStrokePoints = [pt];
    currentMaskImage = null;
    stopAnim();
    clearMaskCache();

    paintGuideSegment(guideCtx, activeStrokePoints, "#ffffff", width);
    paintGuideSegment(maskCtx, activeStrokePoints, "#ff3b5c", width);

    hasGuideStroke = true;
    clearMaskBtn.disabled = false;
    applyEraseBtn.disabled = !Boolean(baseImage);
  });

  maskCanvas.addEventListener("pointermove", (e) => {
    const width = Number(pathWidthInput.value);

    if (isDrawingBrush) {
      e.preventDefault();
      const pt = canvasPoint(e);
      const targetCtx = selectionMode === "keep" ? keepCtx : removeCtx;
      const strokeColor = selectionMode === "keep" ? "#22c55e" : "#ef4444";
      paintGuideSegment(targetCtx, [pt], "#ffffff", width);
      paintGuideSegment(maskCtx, [pt], strokeColor, width);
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

  maskCanvas.addEventListener("pointerup", finishGuideStroke);
  maskCanvas.addEventListener("pointercancel", finishGuideStroke);

  pathWidthInput.addEventListener("input", () => {
    pathWidthVal.textContent = `${pathWidthInput.value} px`;
  });

  clearMaskBtn.addEventListener("click", () => {
    clearSelection();
    syncGuideCanvas();
    setSelectionMode(selectionMode);
    setEnabled(Boolean(baseImage));
  });

  applyEraseBtn.addEventListener("click", async () => {
    if (!baseImage || isBusy) return;

    setBusy(
      true,
      brushStrokes
        ? "Memperbaiki seleksi dengan Smart Brush..."
        : "Menghapus background menjadi transparan..."
    );

    try {
      let outBlob;
      const rawMask = currentMaskImage || (await runMediaPipeSegment());
      const finalMask = buildCleanedMaskCanvas(rawMask, canvas.width, canvas.height);
      const outC = document.createElement("canvas");
      outC.width = canvas.width;
      outC.height = canvas.height;
      const oCtx = outC.getContext("2d");
      oCtx.drawImage(canvas, 0, 0);
      oCtx.globalCompositeOperation = "destination-in";
      oCtx.drawImage(finalMask, 0, 0, canvas.width, canvas.height);
      outBlob = await new Promise(r => outC.toBlob(r, "image/png"));
      baseImage = await loadBlob(new Blob([outBlob], { type: "image/png" }));
      pristineRotationDeg = rotationDeg;
      pristineMirrored = isMirrored;
      presetCache = { beauty: null, truelife: null, autowb: null };
      activePreset = null;
      rotationDeg = 0;
      isMirrored = false;
      isTransparentMode = true;

      mirrorBtn.classList.remove("active-tab");
      clearSelection();
      updatePresetUI();
      resetSliders();
      closeDrawers();
      setBusy(false);
      renderCanvas();
    } catch (err) {
      setBusy(false);
      setStatus(err.message, true);
      setTimeout(() => {
        if (baseImage && !isBusy) setStatus("", false);
      }, 3500);
    }
  });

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

  compareBtn.addEventListener("pointerdown", startCompare);
  compareBtn.addEventListener("pointerup", endCompare);
  compareBtn.addEventListener("pointerleave", endCompare);
  compareBtn.addEventListener("pointercancel", endCompare);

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

    mirrorBtn.classList.remove("active-tab");
    clearSelection();
    updatePresetUI();
    resetSliders();
    closeDrawers();
    renderCanvas();
    setStatus("", false);
  });

  [brightnessInput, contrastInput, saturationInput].forEach((slider) => {
    slider.addEventListener("input", () => {
      updateLabels();
      renderCanvas();
    });
  });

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

  // =========================================================================
  // Inisialisasi Awal
  // =========================================================================
  updateLabels();
  pathWidthVal.textContent = `${pathWidthInput.value} px`;
  setEnabled(false);
