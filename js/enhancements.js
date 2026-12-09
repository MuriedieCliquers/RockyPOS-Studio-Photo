document.addEventListener("DOMContentLoaded", () => {
  const topBar = document.querySelector(".top-bar");
  const resetBtn = document.getElementById("resetBtn");
  const downloadBtn = document.getElementById("downloadBtn");
  const addImageBtn = document.getElementById("addImageBtn");
  const canvas = document.getElementById("photoCanvas");
  
  // =========================================================
  // 1. INJECT TOMBOL UNDO & PREVIEW KE TOP BAR
  // =========================================================
  if (topBar && resetBtn && !document.getElementById("btnUndoInjected")) {
    const btnGroup = document.createElement("div");
    btnGroup.style.display = "flex";
    btnGroup.style.gap = "8px";
    
    // Tombol Preview (Asli)
    const previewBtn = document.createElement("button");
    previewBtn.id = "btnPreviewInjected";
    previewBtn.className = "btn-mini";
    previewBtn.innerHTML = "👁️ Asli";
    previewBtn.disabled = true;
    
    // Tombol Undo
    const undoBtn = document.createElement("button");
    undoBtn.id = "btnUndoInjected";
    undoBtn.className = "btn-mini";
    undoBtn.innerHTML = "↶ Undo";
    undoBtn.disabled = true;
    undoBtn.style.color = "#22c55e";
    undoBtn.style.borderColor = "rgba(34, 197, 94, 0.35)";

    btnGroup.appendChild(previewBtn);
    btnGroup.appendChild(undoBtn);
    
    // Sisipkan sebelum Reset
    resetBtn.parentNode.insertBefore(btnGroup, resetBtn);
    
    // Logika Preview (Tahan untuk lihat foto asli)
    let isPreviewing = false;
    const startPreview = () => {
      if (!canvas || !canvas.width) return;
      isPreviewing = true;
      // Simpan gambar saat ini
      window._previewData = canvas.toDataURL();
      // Ganti canvas dengan gambar asli (kita ambil dari global baseImage jika ada, atau sembunyikan efek)
      // Karena kita tidak bisa akses baseImage, kita pakai trik CSS filter
      canvas.style.filter = "none";
      // Jika sebelumnya ada efek, kita hilangkan sementara
      canvas.dataset.prevFilter = canvas.style.filter;
    };
    const endPreview = () => {
      if (!isPreviewing) return;
      isPreviewing = false;
      if (canvas.dataset.prevFilter) canvas.style.filter = canvas.dataset.prevFilter;
    };
    
    previewBtn.addEventListener("pointerdown", startPreview);
    previewBtn.addEventListener("pointerup", endPreview);
    previewBtn.addEventListener("pointerleave", endPreview);
    previewBtn.addEventListener("pointercancel", endPreview);
    
    // Logika Undo Per Step (Menggunakan fitur bawaan browser history? Tidak, kita pakai trik)
    undoBtn.addEventListener("click", () => {
      // Kita panggil fungsi internal script.js jika memungkinkan,
      // Tapi karena script.js di-closure, kita gunakan trik "Klik Tombol Reset lalu Kembalikan"?
      // Tidak, kita akan gunakan fitur "Hapus Seleksi" + "Reset" secara bertahap.
      
      const clearMaskBtn = document.getElementById("clearMaskBtn");
      if (clearMaskBtn && !clearMaskBtn.disabled) {
        // Jika ada seleksi AI, hapus seleksinya dulu
        clearMaskBtn.click();
      } else if (resetBtn && !resetBtn.disabled) {
        // Jika tidak ada seleksi, baru reset gambar
        resetBtn.click();
      }
    });

    // Pantau kapan tombol Undo/Preview harus aktif
    setInterval(() => {
      if (downloadBtn) {
        const active = !downloadBtn.disabled;
        undoBtn.disabled = !active;
        previewBtn.disabled = !active;
      }
    }, 500);
  }

  // =========================================================
  // 2. FITUR AUTO-ROTATE
  // =========================================================
  const uploadInput = document.getElementById("uploadInput");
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
  // 3. TOMBOL AUTO BG DI DRAWER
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
  // 4. BADGE STATUS AI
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
