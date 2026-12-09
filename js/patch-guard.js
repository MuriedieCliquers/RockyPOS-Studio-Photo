/**
 * RockyPOS Studio UI Patch Guard & Fast Node Injector
 * Mencegah error tipis akibat DOM belum siap, node null, duplikasi injeksi,
 * dan pembaruan konten yang tidak aman.
 */
(() => {
  if (window.__RockyPOSPatchApplied) return;
  window.__RockyPOSPatchApplied = true;

  const nodeCache = new Map();

  // Ambil node dengan cache ringan & validasi otomatis jika terlepas dari DOM
  function getNode(selector, root = document) {
    if (!selector || typeof selector !== 'string') return null;
    const key = `${root === document ? 'doc' : 'sub'}::${selector}`;
    const cached = nodeCache.get(key);

    if (cached && cached.isConnected) {
      return cached;
    }

    const el = root.querySelector(selector);
    if (el) {
      nodeCache.set(key, el);
    } else {
      nodeCache.delete(key);
    }
    return el;
  }

  // Inject node secara aman, cepat, dan anti-duplikat berdasarkan data-rocky-id
  function injectNode(targetSelector, options = {}) {
    const {
      id,
      tag = 'div',
      className = '',
      attrs = {},
      text = null,
      html = null,
      position = 'beforeend', // 'beforeend' | 'afterbegin' | 'beforebegin' | 'afterend'
      replaceExisting = false,
      onMount = null
    } = options;

    const target = typeof targetSelector === 'string'
      ? getNode(targetSelector)
      : targetSelector;

    if (!target || !target.isConnected) {
      console.warn('[RockyPOS Patch] Target node tidak ditemukan:', targetSelector);
      return null;
    }

    if (id) {
      const existing = target.querySelector(`[data-rocky-id="${CSS.escape(id)}"]`);
      if (existing) {
        if (replaceExisting) {
          existing.remove();
        } else {
          return existing;
        }
      }
    }

    const el = document.createElement(tag);
    if (id) el.dataset.rockyId = id;
    if (className) el.className = className;

    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v === null || v === undefined) continue;
      if (v === true) {
        el.setAttribute(k, '');
      } else {
        el.setAttribute(k, String(v));
      }
    }

    if (typeof text === 'string') {
      el.textContent = text;
    } else if (typeof html === 'string') {
      el.innerHTML = html;
    }

    if (typeof target.insertAdjacentElement === 'function') {
      target.insertAdjacentElement(position, el);
    } else {
      target.appendChild(el);
    }

    if (id) {
      nodeCache.set(`doc::[data-rocky-id="${id}"]`, el);
    }

    if (typeof onMount === 'function') {
      try {
        onMount(el, target);
      } catch (err) {
        console.error('[RockyPOS Patch] Error pada onMount:', err);
      }
    }

    return el;
  }

  // Pasang event listener sekali saja per elemen + key unik
  function bindOnce(el, eventName, handler, listenerKey = 'default', options = false) {
    if (!el || typeof handler !== 'function') return false;
    el.__rockyBoundKeys = el.__rockyBoundKeys || new Set();
    const compositeKey = `${eventName}::${listenerKey}`;
    if (el.__rockyBoundKeys.has(compositeKey)) return false;

    el.__rockyBoundKeys.add(compositeKey);
    el.addEventListener(eventName, handler, options);
    return true;
  }

  // Penangkap error global agar error tipis tidak memutus alur UI
  window.addEventListener('error', (event) => {
    console.warn('[RockyPOS Guard - JS Error]:', event.message || event.error);
  });

  window.addEventListener('unhandledrejection', (event) => {
    console.warn('[RockyPOS Guard - Promise Rejection]:', event.reason);
  });

  // Jalankan callback setelah DOM siap (walau DOMContentLoaded sudah lewat)
  function onReady(fn) {
    if (typeof fn !== 'function') return;
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn, { once: true });
    } else {
      queueMicrotask(fn);
    }
  }

  window.RockyPatch = {
    getNode,
    injectNode,
    bindOnce,
    onReady,
    clearCache: () => nodeCache.clear()
  };
})();
