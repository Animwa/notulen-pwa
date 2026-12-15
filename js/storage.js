/**
 * Manajemen penyimpanan lokal (pengaturan, auto-save draf, dan antrean offline).
 */
const StorageManager = (() => {
  const { SETTINGS, DRAFT, OFFLINE_QUEUE } = APP_CONFIG.STORAGE_KEYS;

  // --- Pengaturan Koneksi (URL GAS & PIN) ---
  function getSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS);
      if (!raw) return { gasUrl: '', pin: '' };
      const parsed = JSON.parse(raw);
      return {
        gasUrl: parsed.gasUrl || '',
        pin: parsed.pin || ''
      };
    } catch (err) {
      console.error('Gagal membaca pengaturan:', err);
      return { gasUrl: '', pin: '' };
    }
  }

  function saveSettings({ gasUrl, pin }) {
    const cleanData = {
      gasUrl: String(gasUrl || '').trim(),
      pin: String(pin || '').trim()
    };
    localStorage.setItem(SETTINGS, JSON.stringify(cleanData));
    return cleanData;
  }

  // --- Auto-save Draf Notulensi ---
  function getDraft() {
    try {
      const raw = localStorage.getItem(DRAFT);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      console.error('Gagal membaca draf:', err);
      return null;
    }
  }

  function saveDraft(draftData) {
    try {
      const payload = Object.assign({}, draftData, {
        updatedAt: new Date().toISOString()
      });
      localStorage.setItem(DRAFT, JSON.stringify(payload));
      return true;
    } catch (err) {
      console.error('Gagal menyimpan draf:', err);
      return false;
    }
  }

  function clearDraft() {
    localStorage.removeItem(DRAFT);
  }

  // --- Antrean Sinkronisasi Offline ---
  function getOfflineQueue() {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (err) {
      console.error('Gagal membaca antrean offline:', err);
      return [];
    }
  }

  function enqueueOfflineItem(item) {
    const queue = getOfflineQueue();
    // Hindari duplikasi ID Sesi yang sama di antrean
    const existingIndex = queue.findIndex((entry) => entry.sessionId === item.sessionId);
    if (existingIndex >= 0) {
      queue[existingIndex] = item;
    } else {
      queue.push(item);
    }
    localStorage.setItem(OFFLINE_QUEUE, JSON.stringify(queue));
    return queue.length;
  }

  function removeOfflineItem(sessionId) {
    const queue = getOfflineQueue().filter((entry) => entry.sessionId !== sessionId);
    localStorage.setItem(OFFLINE_QUEUE, JSON.stringify(queue));
    return queue.length;
  }

  return {
    getSettings,
    saveSettings,
    getDraft,
    saveDraft,
    clearDraft,
    getOfflineQueue,
    enqueueOfflineItem,
    removeOfflineItem
  };
})();