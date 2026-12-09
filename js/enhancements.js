document.addEventListener("DOMContentLoaded", () => {
  
  // =========================================================
  // 1. FUNGSI DASAR (Auto Rotate)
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
  // 2. INJEKSI TOMBOL "FX" KE DOCK BAWAH & DRAWER BARU
  // =========================================================
  const bottomDock = document.querySelector(".bottom-dock");
  const studioWrapper = document.querySelector(".studio-wrapper");

  if (bottomDock && studioWrapper && !document.getElementById("fxDrawerInjected")) {
    
    // A. Buat Drawer Baru (Panel FX)
    const fxDrawer = document.createElement("section");
    fxDrawer.id = "fxDrawerInjected";
    fxDrawer.className = "floating-drawer glass-panel hidden";
    fxDrawer.innerHTML = `
      <div class="drawer-header">
        <span>🎨 Quick FX (Efek Instan)</span>
        <button type="button" class="btn-close-drawer" id="closeFxDrawer">✕</button>
      </div>
      <div class="drawer-grid">
        <button type="button" class="btn-preset" id="fxPolaroid">🖼️ Polaroid</button>
        <button type="button" class="btn-preset" id="fxCyberpunk">🌆 Cyberpunk</button>
        <button type="button" class="btn-preset" id="fxCinema">🎬 Cinema</button>
        <button type="button" class="btn-preset" id="fxBokeh">🌫️ Bokeh</button>
      </div>
    `;
    studioWrapper.appendChild(fxDrawer);

    // B. Buat Tombol "FX" di Bottom Dock
    const dockBtnFX = document.createElement("button");
    dockBtnFX.type = "button";
    dockBtnFX.id = "menuFxBtn";
    dockBtnFX.className = "dock-btn highlight-gold";
    dockBtnFX.innerHTML = `<span class="ico">🎨</span><span class="lbl">FX</span>`;
    
    // Sisipkan sebelum tombol "Manual" atau di tengah
    const manualBtn = document.getElementById("menuManualBtn");
    if (manualBtn) {
      bottomDock.insertBefore(dockBtnFX, manualBtn);
    } else {
      bottomDock.appendChild(dockBtnFX);
    }

    // C. Logika Buka/Tutup Drawer
    const closeDrawers = () => {
      document.querySelectorAll(".floating-drawer").forEach(d => d.classList.add("hidden"));
      document.querySelectorAll("[data-drawer]").forEach(b => b.classList.remove("active-tab"));
      dockBtnFX.classList.remove("active-tab");
    };

    dockBtnFX.addEventListener("click", () => {
      const isHidden = fxDrawer.classList.contains("hidden");
      closeDrawers(); // Tutup menu lain dulu
      if (isHidden) {
        fxDrawer.classList.remove("hidden");
        dockBtnFX.classList.add("active-tab");
      }
    });

    document.getElementById("closeFxDrawer").addEventListener("click", closeDrawers);

    // =========================================================
    // 3. LOGIKA EFEK FX (Preview & Download)
    // =========================================================
    
    // Fungsi untuk menampilkan preview hasil FX
  // Fungsi untuk menampilkan preview hasil FX
  function showPreview(img) {
    let overlayCanvas = document.getElementById("fxPreviewCanvas");
    if (!overlayCanvas) {
      overlayCanvas = document.createElement("canvas");
      overlayCanvas.id = "fxPreviewCanvas";
      overlayCanvas.style.cssText = "position: absolute; top: 0; left: 0; width: 100%; height: 100%; z-index: 90; border-radius: 10px;";
      document.querySelector(".canvas-stack").appendChild(overlayCanvas);
    }
    overlayCanvas.width = canvas.width;
    overlayCanvas.height = canvas.height;
    overlayCanvas.getContext("2d").drawImage(img, 0, 0);
    overlayCanvas.style.display = "block";
  
    canvas.style.opacity = "0"; // Sembunyikan canvas asli

    // Tutup Drawer FX agar user bisa melihat fotonya
    const fxDrawer = document.getElementById("fxDrawerInjected");
    const dockBtnFX = document.getElementById("menuFxBtn");
    if (fxDrawer) fxDrawer.classList.add("hidden");
    if (dockBtnFX) dockBtnFX.classList.remove("active-tab");

    // Tampilkan tombol Unduh & Batal di pojok kanan bawah (tidak menutupi wajah)
    let actionWrap = document.getElementById("fxActionWrap");
    if (!actionWrap) {
      actionWrap = document.createElement("div");
      actionWrap.id = "fxActionWrap";
      actionWrap.style.cssText = "position: absolute; bottom: 100px; right: 20px; display: flex; flex-direction: column; gap: 8px; z-index: 100;";
      
      const btnDownload = document.createElement("button");
      btnDownload.innerHTML = "💾<br>Unduh";
      btnDownload.style.cssText = "background: #22c55e; color: white; border: none; width: 60px; height: 60px; border-radius: 50%; font-weight: bold; font-size: 11px; cursor: pointer; box-shadow: 0 4px 12px rgba(0,0,0,0.5); display: flex; flex-direction: column; align-items: center; justify-content: center;";
      btnDownload.onclick = () => {
        const link = document.createElement("a");
        link.download = "RockyPOS-FX.png";
        link.href = document.getElementById("fxPreviewCanvas").toDataURL("image/png");
        link.click();
      };
 
      const btnCancel = document.createElement("button");
      btnCancel.innerHTML = "✕<br>Batal";
      btnCancel.style.cssText = "background: #ef4444; color: white; border: none; width: 60px; height: 60px; border-radius: 50%; font-weight: bold; font-size: 11px; cursor: pointer; box-shadow: 0 4px 12px rgba(0,0,0,0.5); display: flex; flex-direction: column; align-items: center; justify-content: center;";
      btnCancel.onclick = () => {
        document.getElementById("fxPreviewCanvas").style.display = "none";
        canvas.style.opacity = "1";
        actionWrap.style.display = "none";
      };

      actionWrap.appendChild(btnDownload);
      actionWrap.appendChild(btnCancel);
      document.querySelector(".canvas-stack").appendChild(actionWrap);
    }
    actionWrap.style.display = "flex";
  }

    const applyCanvasToPreview = (tempCanvas) => {
      const img = new Image();
      img.onload = () => showPreview(img);
      img.src = tempCanvas.toDataURL("image/png");
    };

    // A. Polaroid
    document.getElementById("fxPolaroid").addEventListener("click", () => {
      if (!canvas || !canvas.width) return;
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = canvas.width;
      tempCanvas.height = canvas.height;
      tempCanvas.getContext("2d").drawImage(canvas, 0, 0);

      const borderSize = Math.round(canvas.width * 0.05);
      const bottomBorder = Math.round(canvas.width * 0.15);
      const totalWidth = canvas.width + (borderSize * 2);
      const totalHeight = canvas.height + borderSize + bottomBorder;

      const frameCanvas = document.createElement("canvas");
      frameCanvas.width = totalWidth;
      frameCanvas.height = totalHeight;
      const fCtx = frameCanvas.getContext("2d");

      fCtx.fillStyle = "#ffffff";
      fCtx.fillRect(0, 0, totalWidth, totalHeight);
      fCtx.drawImage(tempCanvas, borderSize, borderSize);

      applyCanvasToPreview(frameCanvas);
    });

    // B. Color Grading
    const applyColorGrading = (type) => {
      if (!canvas || !canvas.width) return;
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = canvas.width;
      tempCanvas.height = canvas.height;
      const ctx = tempCanvas.getContext("2d");

      ctx.drawImage(canvas, 0, 0);

      if (type === "cyberpunk") {
        ctx.globalCompositeOperation = "overlay";
        ctx.fillStyle = "rgba(150, 0, 255, 0.35)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "rgba(0, 255, 255, 0.15)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else if (type === "cinema") {
        ctx.globalCompositeOperation = "hard-light";
        ctx.fillStyle = "rgba(255, 120, 0, 0.25)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "rgba(0, 150, 200, 0.2)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      applyCanvasToPreview(tempCanvas);
    };

    document.getElementById("fxCyberpunk").addEventListener("click", () => applyColorGrading("cyberpunk"));
    document.getElementById("fxCinema").addEventListener("click", () => applyColorGrading("cinema"));

    // C. Bokeh (Blur)
    document.getElementById("fxBokeh").addEventListener("click", () => {
      if (!canvas || !canvas.width) return;
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = canvas.width;
      tempCanvas.height = canvas.height;
      const ctx = tempCanvas.getContext("2d");

      ctx.filter = "blur(6px)";
      ctx.drawImage(canvas, 0, 0);
      ctx.filter = "none";

      applyCanvasToPreview(tempCanvas);
    });
  }
});
