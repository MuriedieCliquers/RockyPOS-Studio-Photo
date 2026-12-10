/**
 * RockyPOS Studio — Selective Adjustment Patch (v3 UI FIX)
 */
(function () {
  "use strict";

  const LOG  = (...a) => console.log("%c[sel-adj]", "color:#22d3ee;font-weight:bold", ...a);

  let selectiveMode = false;
  let initialized = false;
  let photoCanvasRef = null;
  let hasMaskDetected = false;

  // === Badge visual =========================================================
  function setBadge(msg, color = "#f59e0b") {
    let b = document.getElementById("selAdjBadge");
    if (!b) {
      b = document.createElement("div");
      b.id = "selAdjBadge";
      b.style.cssText = `position: fixed; top: 8px; right: 8px; z-index: 99999;
        background: rgba(15,23,42,0.9); padding: 6px 10px; border-radius: 8px;
        font: bold 11px/1.2 system-ui; pointer-events: none; border: 1px solid ${color};`;
      document.body.appendChild(b);
    }
    b.style.color = color;
    b.style.borderColor = color;
    b.textContent = "sel-adj: " + msg;
  }

  // === Cache mask ===========================================================
  const maskCache = { canvas: null, w: 0, h: 0, invalid: true, lastBuild: 0 };
  function invalidateMaskCache() { maskCache.invalid = true; }

  function buildBinaryMask() {
    const maskEl = document.getElementById("maskCanvas");
    if (!maskEl || !maskEl.width || !maskEl.height) return null;
    
    if (!maskCache.invalid && maskCache.canvas && maskCache.w === maskEl.width && maskCache.h === maskEl.height) {
      return maskCache.canvas;
    }

    let mctx;
    try { mctx = maskEl.getContext("2d", { willReadFrequently: true }); } catch (e) { return null; }
    let src;
    try { src = mctx.getImageData(0, 0, maskEl.width, maskEl.height).data; } catch (e) { return null; }

    const out = document.createElement("canvas");
    out.width = maskEl.width; out.height = maskEl.height;
    const octx = out.getContext("2d");
    const img = octx.createImageData(out.width, out.height);
    const dst = img.data;
    let anyMask = false;
    
    // Threshold alpha > 10 (karena mask hijau transparan alpha-nya ~46)
    for (let i = 3; i < src.length; i += 4) {
      if (src[i] > 10) {
        dst[i - 3] = 255; dst[i - 2] = 255; dst[i - 1] = 255; dst[i] = 255;
        anyMask = true;
      }
    }
    if (!anyMask) return null;
    
    octx.putImageData(img, 0, 0);
    maskCache.canvas = out; maskCache.w = out.width; maskCache.h = out.height;
    maskCache.invalid = false;
    LOG("Mask valid dideteksi:", out.width, "x", out.height);
    return out;
  }

  // === Patch prototype =====================================================
  function patchCanvasProto(photoCanvas) {
    photoCanvasRef = photoCanvas;
    const proto = CanvasRenderingContext2D.prototype;
    if (proto.__selAdjPatched) return true;

    const origFilterDesc = Object.getOwnPropertyDescriptor(proto, "filter");
    const origDrawImage = proto.drawImage;

    Object.defineProperty(proto, "filter", {
      configurable: true,
      get() { return origFilterDesc.get.call(this); },
      set(value) {
        const isMain = this.canvas === photoCanvas;
        const wants = typeof value === "string" && value !== "" && value !== "none";
        if (isMain && selectiveMode && wants) {
          this.__selAdjPending = value;
          origFilterDesc.set.call(this, "none");
          return;
        }
        origFilterDesc.set.call(this, value);
      },
    });

    proto.drawImage = function (...args) {
      const result = origDrawImage.apply(this, args);
      if (this.__selAdjPending && this.canvas === photoCanvas) {
        const fs = this.__selAdjPending;
        this.__selAdjPending = null;
        try { compositeSelective(this, args, fs, origDrawImage); }
        catch (e) { console.error("Composite Error:", e); }
      }
      return result;
    };

    proto.__selAdjPatched = true;
    return true;
  }

  function compositeSelective(ctx, drawArgs, filterStr, origDrawImage) {
    const maskBin = buildBinaryMask();
    if (!maskBin) {
      // Jika mask kosong (tiba-tiba hilang), matikan selective mode
      return; 
    }
    const w = ctx.canvas.width, h = ctx.canvas.height;
    const temp = document.createElement("canvas");
    temp.width = w; temp.height = h;
    const tctx = temp.getContext("2d");
    
    const t = ctx.getTransform();
    tctx.setTransform(t.a, t.b, t.c, t.d, t.e, t.f);
    tctx.filter = filterStr;
    origDrawImage.apply(tctx, drawArgs);
    
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.filter = "none";
    tctx.globalCompositeOperation = "destination-in";
    origDrawImage.call(tctx, maskBin, 0, 0);
    
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    origDrawImage.call(ctx, temp, 0, 0);
  }

  // === UI ==================================================================
  function injectUI() {
    const drawer = document.getElementById("manualDrawer");
    if (!drawer) return false;
    
    // Cegah duplikasi
    if (document.getElementById("selectiveAdjustToggle")) return true;

    // Cari container slider (biasanya div.sliders-compact)
    const sliders = drawer.querySelector(".sliders-compact");
    if (!sliders) return false;

    // Buat elemen pembungkus
    const wrapper = document.createElement("div");
    wrapper.style.cssText = `
      display: flex; align-items: center; gap: 10px;
      padding: 12px 8px; margin-top: 8px;
      border-top: 1px solid rgba(255,255,255,0.15);
      font-size: 13px; color: #e2e8f0;
    `;
    
    wrapper.innerHTML = `
      <input type="checkbox" id="selectiveAdjustToggle" disabled
             style="width:18px;height:18px;accent-color:#22d3ee; cursor:pointer;">
      <label for="selectiveAdjustToggle" style="cursor:pointer; flex:1;">
        🎯 Hanya Objek Terpilih
      </label>
    `;
    
    sliders.appendChild(wrapper);
    LOG("UI Toggle berhasil disuntikkan.");
    return true;
  }

  function wireEvents() {
    const btn = document.getElementById("selectiveAdjustToggle");
    if (!btn || btn.__wired) return;
    
    btn.addEventListener("change", (e) => {
      selectiveMode = e.target.checked;
      invalidateMaskCache();
      triggerRender();
      setBadge(selectiveMode ? "MODE: OBJEK" : "MODE: GLOBAL", selectiveMode ? "#22c55e" : "#f59e0b");
    });
    btn.__wired = true;
  }

  let throttle = 0;
  function triggerRender() {
    const now = Date.now();
    if (now - throttle < 30) return;
    throttle = now;
    const b = document.getElementById("brightness");
    if (b) b.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function startWatcher() {
    setInterval(() => {
      const btn = document.getElementById("selectiveAdjustToggle");
      if (!btn) return;

      // Cek keberadaan mask di layar
      const maskEl = document.getElementById("maskCanvas");
      let hasMask = false;
      if (maskEl && maskEl.width && maskEl.height) {
        try {
          const mctx = maskEl.getContext("2d", { willReadFrequently: true });
          const data = mctx.getImageData(0, 0, Math.min(maskEl.width, 64), Math.min(maskEl.height, 64)).data;
          for (let i = 3; i < data.length; i += 4) {
            if (data[i] > 10) { hasMask = true; break; }
          }
        } catch (e) {}
      }

      hasMaskDetected = hasMask;
      
      // Update status tombol
      const prevDisabled = btn.disabled;
      btn.disabled = !hasMask;
      
      if (prevDisabled !== btn.disabled) {
        LOG("Status Toggle Berubah. Disabled:", btn.disabled);
      }

      // Jika mask hilang saat mode selektif aktif, matikan paksa
      if (!hasMask && btn.checked) {
        btn.checked = false;
        selectiveMode = false;
        triggerRender();
        setBadge("SELEKSI HILANG", "#ef4444");
      } else if (!selectiveMode) {
        setBadge(hasMask ? "SIAP (Centang Toggle)" : "BELUM ADA SELEKSI", hasMask ? "#22c55e" : "#f59e0b");
      }
    }, 800);

    ["pointerup", "touchend", "mouseup"].forEach((ev) =>
      document.addEventListener(ev, invalidateMaskCache, { passive: true })
    );
  }

  function init() {
    if (initialized) return;
    const photoCanvas = document.getElementById("photoCanvas");
    if (!photoCanvas) { setTimeout(init, 150); return; }
    
    if (injectUI()) {
      patchCanvasProto(photoCanvas);
      wireEvents();
      startWatcher();
      initialized = true;
      setBadge("AKTIF - Menunggu Seleksi", "#f59e0b");
      LOG("🚀 Modul v3 aktif");
    } else {
      setTimeout(init, 200);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
