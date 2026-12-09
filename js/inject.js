[38;2;248;248;242mdocument.addEventListener("DOMContentLoaded", function () {[0m
[38;2;248;248;242m  // =========================================================[0m
[38;2;248;248;242m  // 1. INJECT TOMBOL "UNDO" KE TOP BAR[0m
[38;2;248;248;242m  // =========================================================[0m
[38;2;248;248;242m  const topBar = document.querySelector(".top-bar");[0m
[38;2;248;248;242m  const resetBtn = document.getElementById("resetBtn");[0m
[38;2;248;248;242m  [0m
[38;2;248;248;242m  if (topBar && resetBtn && !document.getElementById("btnUndoInjected")) {[0m
[38;2;248;248;242m    // Buat elemen tombol baru[0m
[38;2;248;248;242m    const undoBtn = document.createElement("button");[0m
[38;2;248;248;242m    undoBtn.id = "btnUndoInjected";[0m
[38;2;248;248;242m    undoBtn.className = "btn-mini";[0m
[38;2;248;248;242m    undoBtn.style.marginRight = "8px";[0m
[38;2;248;248;242m    undoBtn.style.display = "none"; // Sembunyikan dulu[0m
[38;2;248;248;242m    undoBtn.innerHTML = "↶ Undo";[0m
[38;2;248;248;242m    undoBtn.disabled = true;[0m

[38;2;248;248;242m    // Sisipkan SEBELUM tombol Reset[0m
[38;2;248;248;242m    resetBtn.parentNode.insertBefore(undoBtn, resetBtn);[0m

[38;2;248;248;242m    // Pasang aksi klik (memanggil klik Reset yang asli, lalu menyembunyikan diri)[0m
[38;2;248;248;242m    undoBtn.addEventListener("click", function () {[0m
[38;2;248;248;242m      if (resetBtn && !resetBtn.disabled) {[0m
[38;2;248;248;242m        resetBtn.click(); // Panggil fungsi reset asli[0m
[38;2;248;248;242m        undoBtn.style.display = "none"; // Sembunyikan lagi setelah undo[0m
[38;2;248;248;242m      }[0m
[38;2;248;248;242m    });[0m

[38;2;248;248;242m    // Pantau tombol Download (karena dia aktif setelah AI selesai)[0m
[38;2;248;248;242m    const downloadBtn = document.getElementById("downloadBtn");[0m
[38;2;248;248;242m    if (downloadBtn) {[0m
[38;2;248;248;242m      const observer = new MutationObserver(() => {[0m
[38;2;248;248;242m        // Jika download aktif (berarti AI selesai), munculkan tombol Undo[0m
[38;2;248;248;242m        if (!downloadBtn.disabled && downloadBtn.hasAttribute("href") === false) {[0m
[38;2;248;248;242m           // (Logika asli script.js: download aktif jika baseImage ada)[0m
[38;2;248;248;242m        }[0m
[38;2;248;248;242m      });[0m
[38;2;248;248;242m      [0m
[38;2;248;248;242m      // Cara yang lebih sederhana: cek setiap 500ms[0m
[38;2;248;248;242m      setInterval(() => {[0m
[38;2;248;248;242m        // Jika tombol Undo terlihat di UI (artinya ada gambar aktif) atau tombol download aktif[0m
[38;2;248;248;242m        const hasImage = document.getElementById("addImageBtn") && !document.getElementById("addImageBtn").disabled;[0m
[38;2;248;248;242m        const maskCanvas = document.getElementById("maskCanvas");[0m
[38;2;248;248;242m        const hasMask = maskCanvas && maskCanvas.width > 0;[0m
[38;2;248;248;242m        [0m
[38;2;248;248;242m        // Jika canvas sudah ada gambar tapi resetBtn aktif, tunjukkan Undo[0m
[38;2;248;248;242m        if (downloadBtn.disabled === false) {[0m
[38;2;248;248;242m           undoBtn.style.display = "inline-block";[0m
[38;2;248;248;242m           undoBtn.disabled = false;[0m
[38;2;248;248;242m        }[0m
[38;2;248;248;242m      }, 500);[0m
[38;2;248;248;242m    }[0m
[38;2;248;248;242m  }[0m

[38;2;248;248;242m  // =========================================================[0m
[38;2;248;248;242m  // 2. INJECT BADGE STATUS AI KE CANVAS[0m
[38;2;248;248;242m  // =========================================================[0m
[38;2;248;248;242m  const canvasStage = document.querySelector(".canvas-stage");[0m
[38;2;248;248;242m  if (canvasStage && !document.getElementById("injectedAiStatus")) {[0m
[38;2;248;248;242m    const statusDiv = document.createElement("div");[0m
[38;2;248;248;242m    statusDiv.id = "injectedAiStatus";[0m
[38;2;248;248;242m    statusDiv.style.cssText = `[0m
[38;2;248;248;242m      position: absolute;[0m
[38;2;248;248;242m      bottom: 100px;[0m
[38;2;248;248;242m      left: 50%;[0m
[38;2;248;248;242m      transform: translateX(-50%);[0m
[38;2;248;248;242m      background: rgba(10, 18, 36, 0.85);[0m
[38;2;248;248;242m      color: #22d3ee;[0m
[38;2;248;248;242m      padding: 8px 16px;[0m
[38;2;248;248;242m      border-radius: 20px;[0m
[38;2;248;248;242m      font-size: 12px;[0m
[38;2;248;248;242m      font-weight: bold;[0m
[38;2;248;248;242m      pointer-events: none;[0m
[38;2;248;248;242m      opacity: 0;[0m
[38;2;248;248;242m      transition: opacity 0.3s;[0m
[38;2;248;248;242m      border: 1px solid #22d3ee;[0m
[38;2;248;248;242m      z-index: 99;[0m
[38;2;248;248;242m    `;[0m
[38;2;248;248;242m    statusDiv.innerText = "AI sedang bekerja...";[0m
[38;2;248;248;242m    canvasStage.appendChild(statusDiv);[0m

[38;2;248;248;242m    // Pantau status overlay asli[0m
[38;2;248;248;242m    const statusText = document.getElementById("statusText");[0m
[38;2;248;248;242m    if (statusText) {[0m
[38;2;248;248;242m      const observer = new MutationObserver(() => {[0m
[38;2;248;248;242m        const txt = statusText.innerText;[0m
[38;2;248;248;242m        if (txt.includes("Mendeteksi") || txt.includes("MagicTouch") || txt.includes("Memproses")) {[0m
[38;2;248;248;242m          statusDiv.innerText = txt;[0m
[38;2;248;248;242m          statusDiv.style.opacity = "1";[0m
[38;2;248;248;242m        } else if (txt === "" || txt.includes("Pilih foto")) {[0m
[38;2;248;248;242m          statusDiv.style.opacity = "0";[0m
[38;2;248;248;242m        }[0m
[38;2;248;248;242m      });[0m
[38;2;248;248;242m      observer.observe(statusText, { childList: true, characterData: true, subtree: true });[0m
[38;2;248;248;242m    }[0m
[38;2;248;248;242m  }[0m
[38;2;248;248;242m});[0m
