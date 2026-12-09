document.addEventListener("DOMContentLoaded", () => {
  // =========================================================
  // 1. HACK: CORE PANTAU MENJADI TITIK SAM
  // =========================================================
  // Tunggu sampai script.js selesai inisialisasi
  setTimeout(() => {
    if (window.requestGuidedMask) {
      // Kita timpa fungsi aslinya!
      window.requestGuidedMask = async function() {
        const guideCanvas = document.getElementById("maskCanvas"); // coretan ada di maskCanvas
        const ctx = guideCanvas.getContext("2d");
        const imgData = ctx.getImageData(0, 0, guideCanvas.width, guideCanvas.height).data;
        
        const points = [];
        const step = 25; 
        
        // Cari titik-titik merah dari coretan
        for (let y = 0; y < guideCanvas.height; y += step) {
          for (let x = 0; x < guideCanvas.width; x += step) {
            const i = (y * guideCanvas.width + x) * 4;
            // Deteksi warna merah (R: 255, G: 59, B: 92)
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
        const minDist = 50;
        for (const p of points) {
          if (selectedPoints.every(sp => Math.hypot(sp.x - p.x, sp.y - p.y) > minDist)) {
            selectedPoints.push(p);
            if (selectedPoints.length >= 3) break;
          }
        }

        setStatus("Menghitung outline dari coretan...", true);

        // Bersihkan coretan lama
        ctx.clearRect(0, 0, guideCanvas.width, guideCanvas.height);

        // Pindah ke mode SAM agar titik bisa diproses
        const samModeBtn = document.getElementById("samModeBtn");
        if (samModeBtn) samModeBtn.click();

        // Suntikkan titik-titik ke dalam array samPoints (trik memanipulasi UI)
        // Karena kita tidak bisa akses samPoints langsung, kita simulasikan klik pada canvas
        setTimeout(() => {
          const rect = guideCanvas.getBoundingClientRect();
          const scaleX = guideCanvas.width / rect.width;
          const scaleY = guideCanvas.height / rect.height;

          selectedPoints.forEach(p => {
            const clientX = rect.left + (p.x / scaleX);
            const clientY = rect.top + (p.y / scaleY);
            
            // Simulasi klik pada canvas (akan memicu pointerdown di script.js)
            const downEvt = new MouseEvent("pointerdown", {
              clientX: clientX,
              clientY: clientY,
              bubbles: true,
              cancelable: true,
              view: window
            });
            guideCanvas.dispatchEvent(downEvt);
          });
        }, 300);
      };
      console.log("✅ Fungsi requestGuidedMask berhasil dibajak!");
    } else {
      console.warn("❌ Gagal membajak: window.requestGuidedMask tidak ditemukan.");
    }
  }, 500); // Jeda 0.5 detik agar script.js siap

  // =========================================================
  // 2. TOMBOL UNDO & PREVIEW (Samping Reset)
  // =========================================================
  const topBar = document.querySelector(".top-bar");
  const resetBtn = document.getElementById("resetBtn");
  const downloadBtn = document.getElementById("downloadBtn");
  
  if (topBar && resetBtn && !document.getElementById("btnUndoInjected")) {
    const btnGroup = document.createElement("div");
    btnGroup.style.display = "flex";
    btnGroup.style.gap = "8px";
    
    const previewBtn = document.createElement("button");
    previewBtn.id = "btnPreviewInjected";
    previewBtn.className = "btn-mini";
    previewBtn.innerHTML = "👁️ Asli";
    previewBtn.disabled = true;
    
    const undoBtn = document.createElement("button");
    undoBtn.id = "btnUndoInjected";
    undoBtn.className = "btn-mini";
    undoBtn.innerHTML = "↶ Undo";
    undoBtn.disabled = true;
    undoBtn.style.color = "#22c55e";
    undoBtn.style.borderColor = "rgba(34, 197, 94, 0.35)";

    btnGroup.appendChild(previewBtn);
    btnGroup.appendChild(undoBtn);
    resetBtn.parentNode.insertBefore(btnGroup, resetBtn);
    
    // Logika Undo (Bertahap)
    undoBtn.addEventListener("click", () => {
      const clearMaskBtn = document.getElementById("clearMaskBtn");
      if (clearMaskBtn && !clearMaskBtn.disabled) {
        clearMaskBtn.click(); // Hapus seleksi AI
      } else if (resetBtn && !resetBtn.disabled) {
        resetBtn.click(); // Reset ke foto asli
      }
    });

    setInterval(() => {
      if (downloadBtn) {
        const active = !downloadBtn.disabled;
        undoBtn.disabled = !active;
        previewBtn.disabled = !active;
      }
    }, 500);
  }

  // =========================================================
  // 3. FITUR AUTO-ROTATE (EXIF)
  // =========================================================
  const uploadInput = document.getElementById("uploadInput");
  const canvas = document.getElementById("photoCanvas");
  if (uploadInput) {
    uploadInput.addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
        if (bmp.width > bmp.height) {
          setTimeout(() => {
            const rotateBtn = document.getElementById("rotateBtn");
            if (canvas && canvas.height < canvas.width) rotateBtn.click();
          }, 500);
        }
      } catch (err) { console.warn("Auto-rotate gagal:", err); }
    }, { capture: true });
  }

  // =========================================================
  // 4. TOMBOL AUTO BG DI DRAWER
  // =========================================================
  const eraseActions = document.querySelector("#eraseDrawer .erase-actions");
  const applyBtn = document.getElementById("applyEraseBtn");
  
  if (eraseActions && applyBtn && !document.getElementById("autoBgInjected")) {
    const autoBtn = document.createElement("button");
    autoBtn.id = "autoBgInjected";
    autoBtn.type = "button";
    autoBtn.className = "btn-apply-erase";
    autoBtn.style.cssText = "background: linear-gradient(135deg, #22d3ee, #10b981); margin-bottom: 8px; font-weight: 800; width: 100%;";
    autoBtn.innerHTML = "🪄 Auto Hapus Background";
    
    eraseActions.parentNode.insertBefore(autoBtn, eraseActions);
    
    autoBtn.addEventListener("click", () => {
      if (applyBtn.disabled) return;
      autoBtn.disabled = true;
      autoBtn.innerHTML = "⏳ Mencari Objek...";
      applyBtn.click();
      setTimeout(() => {
        autoBtn.disabled = false;
        autoBtn.innerHTML = "🪄 Auto Hapus Background";
      }, 5000);
    });
  }

  // =========================================================
  // 5. BADGE STATUS AI
  // =========================================================
  const canvasStage = document.querySelector(".canvas-stage");
  if (canvasStage && !document.getElementById("aiStatusInjected")) {
    const badge = document.createElement("div");
    badge.id = "aiStatusInjected";
    badge.style.cssText = `
      position: absolute; bottom: 100px; left: 50%; transform: translateX(-50%);
      background: rgba(10, 18, 36, 0.9); color: #facc15;
      padding: 8px 16px; border-radius: 20px; font-size: 13px;
      font-weight: bold; border: 1px solid #facc15;
      box-shadow: 0 4px 12px rgba(0,0,0,0.5); z-index: 999;
      display: none; align-items: center; gap: 8px;
    `;
    badge.innerHTML = `<span class="spinner" style="display:inline-block; animation: spin 1s linear infinite;">🔄</span> <span id="aiStatusText">Memproses...</span>`;
    canvasStage.appendChild(badge);

    const style = document.createElement('style');
    style.innerHTML = `@keyframes spin { 100% { transform: rotate(360deg); } }`;
    document.head.appendChild(style);

    const originalStatusText = document.getElementById("statusText");
    if (originalStatusText) {
      const observer = new MutationObserver(() => {
        const txt = originalStatusText.innerText;
        if (txt.includes("MagicTouch") || txt.includes("Mendeteksi") || txt.includes("Memproses") || txt.includes("Menghapus")) {
          badge.style.display = "flex";
          document.getElementById("aiStatusText").innerText = txt;
        } else {
          badge.style.display = "none";
        }
      });
      observer.observe(originalStatusText, { childList: true, characterData: true, subtree: true });
    }
  }
});
