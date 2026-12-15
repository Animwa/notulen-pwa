/**
 * Modul komunikasi HTTP dengan Google Apps Script Web App.
 */
const ApiService = (() => {
  /**
   * Mengirim satu item payload notulensi ke GAS menggunakan text/plain;charset=utf-8
   * untuk menghindari preflight CORS OPTIONS pada Google Apps Script.
   */
  async function sendToSpreadsheet(recordData) {
    const settings = StorageManager.getSettings();

    if (!settings.gasUrl || !settings.pin) {
      return {
        success: false,
        requiresConfig: true,
        message: 'Web App URL GAS dan PIN Keamanan belum diatur di Pengaturan.'
      };
    }

    if (!navigator.onLine) {
      return {
        success: false,
        offline: true,
        message: 'Perangkat sedang offline.'
      };
    }

    const requestBody = JSON.stringify({
      token: settings.pin,
      sessionId: recordData.sessionId,
      date: recordData.date,
      title: recordData.title,
      notulis: recordData.notulis,
      transcript: recordData.transcript,
      duration: recordData.duration
    });

    try {
      const response = await fetch(settings.gasUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8'
        },
        body: requestBody
      });

      if (!response.ok) {
        return {
          success: false,
          message: `Server merespons dengan status HTTP ${response.status}.`
        };
      }

      const result = await response.json();
      return {
        success: Boolean(result.success),
        message: result.message || (result.success ? 'Berhasil dikirim.' : 'Gagal menyimpan data.')
      };
    } catch (err) {
      return {
        success: false,
        networkError: true,
        message: 'Gagal terhubung ke server Google Apps Script: ' + err.message
      };
    }
  }

  /**
   * Mengirim ulang seluruh antrean offline secara berurutan (FIFO).
   */
  async function syncOfflineQueue(onProgress) {
    const queue = StorageManager.getOfflineQueue();
    if (queue.length === 0) {
      return { synced: 0, failed: 0, remaining: 0 };
    }

    if (!navigator.onLine) {
      return { synced: 0, failed: queue.length, remaining: queue.length };
    }

    let syncedCount = 0;
    let failedCount = 0;

    for (const item of queue) {
      const res = await sendToSpreadsheet(item);
      if (res.success) {
        const remaining = StorageManager.removeOfflineItem(item.sessionId);
        syncedCount++;
        if (typeof onProgress === 'function') {
          onProgress({ synced: syncedCount, remaining });
        }
      } else {
        failedCount++;
        // Hentikan loop sementara jika koneksi terputus atau token salah
        if (res.offline || res.networkError || res.requiresConfig) {
          break;
        }
      }
    }

    return {
      synced: syncedCount,
      failed: failedCount,
      remaining: StorageManager.getOfflineQueue().length
    };
  }

  return {
    sendToSpreadsheet,
    syncOfflineQueue
  };
})();