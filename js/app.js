/**
 * Pengendali utama UI, Wake Lock API, Timer Durasi, Penyisipan Tag, dan Sinkronisasi.
 */
document.addEventListener('DOMContentLoaded', () => {
  // Referensi Elemen DOM
  const els = {
    networkStatus: document.getElementById('networkStatus'),
    queueBadge: document.getElementById('queueBadge'),
    queueCount: document.getElementById('queueCount'),
    btnOpenSettings: document.getElementById('btnOpenSettings'),
    toastBanner: document.getElementById('toastBanner'),

    meetingTitle: document.getElementById('meetingTitle'),
    notulisName: document.getElementById('notulisName'),
    meetingDate: document.getElementById('meetingDate'),

    recDot: document.getElementById('recDot'),
    recStateLabel: document.getElementById('recStateLabel'),
    recTimer: document.getElementById('recTimer'),
    langSelect: document.getElementById('langSelect'),
    languageDetectionStatus: document.getElementById('languageDetectionStatus'),
    btnToggleRecord: document.getElementById('btnToggleRecord'),

    draftSavedIndicator: document.getElementById('draftSavedIndicator'),
    interimTranscript: document.getElementById('interimTranscript'),
    transcriptEditor: document.getElementById('transcriptEditor'),
    quickTagButtons: document.querySelectorAll('.btn-chip'),

    btnSendSheet: document.getElementById('btnSendSheet'),
    btnDownloadTxt: document.getElementById('btnDownloadTxt'),
    btnClearDraft: document.getElementById('btnClearDraft'),

    settingsModal: document.getElementById('settingsModal'),
    btnCloseSettings: document.getElementById('btnCloseSettings'),
    settingsForm: document.getElementById('settingsForm'),
    inputGasUrl: document.getElementById('inputGasUrl'),
    inputPin: document.getElementById('inputPin'),
    btnSyncNow: document.getElementById('btnSyncNow')
  };

  // State Aplikasi
  let currentSessionId = generateSessionId();
  let elapsedSeconds = 0;
  let timerInterval = null;
  let wakeLockSentinel = null;
  let toastTimeout = null;
  let isSyncing = false;
  let languageDetectionTimer = null;
  let languageDetectionRequestId = 0;

  // --- Inisialisasi ---
  registerServiceWorker();
  populateLanguages();
  restoreDraftOrDefaults();
  updateNetworkUI();
  updateQueueBadge();

  // --- Service Worker ---
  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Registrasi Service Worker gagal:', err);
      });
    }
  }

  // --- Helper Utilitas ---
  function generateSessionId() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const randPart = Math.random().toString(36).substring(2, 7).toUpperCase();
    return `NOTULEN-${datePart}-${randPart}`;
  }

  function getTodayIsoDate() {
    const now = new Date();
    const offsetMs = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offsetMs).toISOString().split('T')[0];
  }

  function formatDuration(totalSec) {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }

  function getCurrentTime24h() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `[${pad(now.getHours())}:${pad(now.getMinutes())}] `;
  }

  function showToast(message, type = 'info', durationMs = 4500) {
    clearTimeout(toastTimeout);
    els.toastBanner.textContent = message;
    els.toastBanner.className = `toast ${type}`;
    toastTimeout = setTimeout(() => {
      els.toastBanner.classList.add('hidden');
    }, durationMs);
  }

  function getLanguageLabel(langCode) {
    const language = APP_CONFIG.SUPPORTED_LANGUAGES.find((item) => item.code === langCode);
    return language ? language.label.replace(/\s*\([^)]*\)$/, '') : langCode;
  }

  function scheduleLanguageDetection(text) {
    clearTimeout(languageDetectionTimer);
    const requestId = ++languageDetectionRequestId;
    const sample = String(text || '').trim();
    const selectedLanguage = els.langSelect.value || APP_CONFIG.DEFAULT_LANG;
    const selectedLabel = getLanguageLabel(selectedLanguage);

    if (sample.length < APP_CONFIG.LANGUAGE_DETECTION.MIN_TEXT_LENGTH) {
      els.languageDetectionStatus.dataset.state = 'fallback';
      els.languageDetectionStatus.textContent =
        `Teks belum cukup untuk dideteksi; memakai bahasa pilihan: ${selectedLabel}.`;
      return;
    }

    els.languageDetectionStatus.textContent = 'Mendeteksi bahasa teks...';
    languageDetectionTimer = setTimeout(async () => {
      const result = await languageDetectionService.detect(sample, selectedLanguage);
      if (requestId !== languageDetectionRequestId) return;

      if (result.detected) {
        const detectedLabel = getLanguageLabel(result.languageCode);
        const confidence = result.source === 'browser'
          ? ` (${Math.round(result.confidence * 100)}%)`
          : ' (perkiraan lokal)';
        els.languageDetectionStatus.dataset.state = 'detected';
        els.languageDetectionStatus.textContent =
          `Terdeteksi: ${detectedLabel}${confidence} untuk teks ini. Pilihan rekam tetap ${selectedLabel}.`;
      } else {
        els.languageDetectionStatus.dataset.state = 'fallback';
        els.languageDetectionStatus.textContent =
          `Bahasa belum dapat dipastikan; memakai bahasa pilihan: ${selectedLabel}.`;
      }
    }, APP_CONFIG.LANGUAGE_DETECTION.DEBOUNCE_MS);
  }

  // --- Pengisian Pilihan Bahasa ---
  function populateLanguages() {
    APP_CONFIG.SUPPORTED_LANGUAGES.forEach((lang) => {
      const opt = document.createElement('option');
      opt.value = lang.code;
      opt.textContent = lang.label;
      if (lang.code === APP_CONFIG.DEFAULT_LANG) {
        opt.selected = true;
      }
      els.langSelect.appendChild(opt);
    });
  }

  // --- Draf & Auto-Save ---
  function restoreDraftOrDefaults() {
    const draft = StorageManager.getDraft();
    if (draft) {
      currentSessionId = draft.sessionId || generateSessionId();
      els.meetingTitle.value = draft.title || '';
      els.notulisName.value = draft.notulis || '';
      els.meetingDate.value = draft.date || getTodayIsoDate();
      els.transcriptEditor.value = draft.transcript || '';
      elapsedSeconds = Number(draft.elapsedSeconds) || 0;
      els.recTimer.textContent = formatDuration(elapsedSeconds);
      if (draft.lang) {
        els.langSelect.value = draft.lang;
      }
    } else {
      els.meetingDate.value = getTodayIsoDate();
    }
  }

  function persistCurrentDraft() {
    const saved = StorageManager.saveDraft({
      sessionId: currentSessionId,
      title: els.meetingTitle.value,
      notulis: els.notulisName.value,
      date: els.meetingDate.value,
      transcript: els.transcriptEditor.value,
      elapsedSeconds: elapsedSeconds,
      lang: els.langSelect.value
    });

    if (saved) {
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      els.draftSavedIndicator.textContent = `Draf tersimpan (${timeStr})`;
    }
  }

  // --- Screen Wake Lock API ---
  async function requestWakeLock() {
    if ('wakeLock' in navigator) {
      try {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
        wakeLockSentinel.addEventListener('release', () => {
          wakeLockSentinel = null;
        });
      } catch (err) {
        console.warn('Wake Lock tidak dapat diaktifkan:', err.message);
      }
    }
  }

  async function releaseWakeLock() {
    if (wakeLockSentinel) {
      try {
        await wakeLockSentinel.release();
        wakeLockSentinel = null;
      } catch (err) {
        console.warn('Gagal melepas Wake Lock:', err.message);
      }
    }
  }

  // Aktifkan ulang Wake Lock jika tab kembali aktif saat merekam
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && speechService.isRecording) {
      requestWakeLock();
    }
  });

  // --- Timer Durasi ---
  function startTimer() {
    clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      elapsedSeconds++;
      els.recTimer.textContent = formatDuration(elapsedSeconds);
      if (elapsedSeconds % 10 === 0) {
        persistCurrentDraft();
      }
    }, 1000);
  }

  function stopTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
  }

  // --- Penyisipan Teks ke Editor ---
  function insertTextAtCursor(textToInsert) {
    const editor = els.transcriptEditor;
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const currentText = editor.value;

    // Tambahkan baris baru jika kursor berada di akhir teks yang tidak kosong
    let prefix = '';
    if (start > 0 && currentText[start - 1] !== '\n' && currentText[start - 1] !== ' ') {
      prefix = '\n';
    }

    const insertion = prefix + textToInsert;
    editor.value = currentText.substring(0, start) + insertion + currentText.substring(end);
    const newCursorPos = start + insertion.length;
    editor.setSelectionRange(newCursorPos, newCursorPos);
    editor.focus();
    persistCurrentDraft();
  }

  function appendFinalSpeech(finalSentence) {
    const editor = els.transcriptEditor;
    const current = editor.value;
    const formattedSentence = finalSentence.charAt(0).toUpperCase() + finalSentence.slice(1);

    if (!current.trim()) {
      editor.value = formattedSentence + '. ';
    } else if (current.endsWith('\n') || current.endsWith(' ')) {
      editor.value = current + formattedSentence + '. ';
    } else {
      editor.value = current + ' ' + formattedSentence + '. ';
    }

    editor.scrollTop = editor.scrollHeight;
    persistCurrentDraft();
  }

  // --- Inisialisasi Speech Recognizer ---
  const speechService = new SpeechRecognizerService({
    onInterim: (text) => {
      els.interimTranscript.textContent = text || 'Mendengarkan suara...';
      if (text.trim()) {
        scheduleLanguageDetection(text);
      }
    },
    onFinal: (text) => {
      appendFinalSpeech(text);
      scheduleLanguageDetection(text);
    },
    onStateChange: (active) => {
      if (active) {
        els.recDot.classList.add('active');
        els.recStateLabel.textContent = 'Merekam';
        els.btnToggleRecord.textContent = '⏸️ Jeda Rekam';
        els.btnToggleRecord.classList.remove('btn-primary');
        els.btnToggleRecord.classList.add('btn-recording-active');
        startTimer();
        requestWakeLock();
      } else {
        els.recDot.classList.remove('active');
        els.recStateLabel.textContent = 'Dijeda';
        els.btnToggleRecord.textContent = '🎙️ Mulai Rekam';
        els.btnToggleRecord.classList.remove('btn-recording-active');
        els.btnToggleRecord.classList.add('btn-primary');
        els.interimTranscript.textContent = 'Rekaman dijeda.';
        stopTimer();
        releaseWakeLock();
        persistCurrentDraft();
      }
    },
    onError: (friendlyMsg, code) => {
      const level = code === 'no-speech' ? 'info' : 'warning';
      showToast(friendlyMsg, level, 4000);
    }
  });
  const languageDetectionService = new LanguageDetectionService();

  if (speechService.isSupported) {
    speechService.setLanguage(els.langSelect.value);
  }

  // --- Event Listeners UI ---
  els.btnToggleRecord.addEventListener('click', () => {
    if (speechService.isRecording) {
      speechService.stop();
    } else {
      speechService.setLanguage(els.langSelect.value);
      speechService.start();
    }
  });

  els.langSelect.addEventListener('change', (e) => {
    speechService.setLanguage(e.target.value);
    persistCurrentDraft();
    if (els.transcriptEditor.value.trim()) {
      scheduleLanguageDetection(els.transcriptEditor.value);
    }
  });

  // Auto-save saat mengetik metadata atau isi notulensi
  [els.meetingTitle, els.notulisName, els.meetingDate].forEach((inputEl) => {
    inputEl.addEventListener('input', persistCurrentDraft);
  });
  els.transcriptEditor.addEventListener('input', () => {
    persistCurrentDraft();
    scheduleLanguageDetection(els.transcriptEditor.value);
  });

  // Tombol cepat penyisipan
  els.quickTagButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const type = btn.getAttribute('data-insert');
      if (type === 'time') {
        insertTextAtCursor(getCurrentTime24h());
      } else {
        insertTextAtCursor(type);
      }
    });
  });

  // --- Kirim ke Google Spreadsheet ---
  els.btnSendSheet.addEventListener('click', async () => {
    const transcriptText = els.transcriptEditor.value.trim();
    if (!transcriptText) {
      showToast('Isi notulensi masih kosong. Silakan rekam atau ketik catatan terlebih dahulu.', 'warning');
      els.transcriptEditor.focus();
      return;
    }

    const settings = StorageManager.getSettings();
    if (!settings.gasUrl || !settings.pin) {
      showToast('Lengkapi Web App URL GAS dan PIN Keamanan terlebih dahulu.', 'warning');
      openSettingsModal();
      return;
    }

    // Hentikan rekaman saat mengirim agar data final masuk semua
    if (speechService.isRecording) {
      speechService.stop();
    }

    const payload = {
      sessionId: currentSessionId,
      date: els.meetingDate.value || getTodayIsoDate(),
      title: els.meetingTitle.value.trim() || 'Tanpa Judul',
      notulis: els.notulisName.value.trim() || '-',
      transcript: transcriptText,
      duration: formatDuration(elapsedSeconds)
    };

    els.btnSendSheet.disabled = true;
    els.btnSendSheet.textContent = '⏳ Mengirim...';

    const result = await ApiService.sendToSpreadsheet(payload);

    els.btnSendSheet.disabled = false;
    els.btnSendSheet.textContent = '📤 Kirim ke Spreadsheet';

    if (result.success) {
      showToast(result.message, 'success', 5000);
      StorageManager.removeOfflineItem(payload.sessionId);
      updateQueueBadge();
    } else if (result.requiresConfig) {
      showToast(result.message, 'warning');
      openSettingsModal();
    } else {
      // Masukkan ke antrean offline jika gagal kirim / sedang offline
      StorageManager.enqueueOfflineItem(payload);
      updateQueueBadge();
      showToast(
        `${result.message} Data disimpan ke antrean offline dan akan dikirim otomatis saat online.`,
        'warning',
        6500
      );
    }
  });

  // --- Unduh File .TXT ---
  els.btnDownloadTxt.addEventListener('click', () => {
    const transcriptText = els.transcriptEditor.value.trim();
    if (!transcriptText) {
      showToast('Tidak ada teks notulensi untuk diunduh.', 'warning');
      return;
    }

    const title = els.meetingTitle.value.trim() || 'Tanpa Judul';
    const notulis = els.notulisName.value.trim() || '-';
    const date = els.meetingDate.value || getTodayIsoDate();
    const duration = formatDuration(elapsedSeconds);

    const fileContent = [
      '========================================',
      'NOTULENSI KEGIATAN',
      '========================================',
      `ID Sesi          : ${currentSessionId}`,
      `Judul Kegiatan   : ${title}`,
      `Tanggal          : ${date}`,
      `Notulis          : ${notulis}`,
      `Durasi Rekaman   : ${duration}`,
      '========================================',
      '',
      transcriptText,
      ''
    ].join('\n');

    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'notulensi';

    link.href = url;
    link.download = `${date}_${safeSlug}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast('File .TXT berhasil diunduh.', 'success', 3000);
  });

  // --- Reset / Sesi Baru ---
  els.btnClearDraft.addEventListener('click', () => {
    const confirmed = window.confirm('Hapus isi catatan saat ini dan mulai sesi notulensi baru?');
    if (!confirmed) return;

    if (speechService.isRecording) {
      speechService.stop();
    }

    StorageManager.clearDraft();
    currentSessionId = generateSessionId();
    elapsedSeconds = 0;
    els.recTimer.textContent = '00:00:00';
    els.meetingTitle.value = '';
    els.transcriptEditor.value = '';
    els.meetingDate.value = getTodayIsoDate();
    els.interimTranscript.textContent = 'Belum ada suara terdeteksi...';
    els.recStateLabel.textContent = 'Siap';
    persistCurrentDraft();
    showToast('Sesi baru siap digunakan.', 'info', 3000);
  });

  // --- Modal Pengaturan ---
  function openSettingsModal() {
    const current = StorageManager.getSettings();
    els.inputGasUrl.value = current.gasUrl;
    els.inputPin.value = current.pin;
    els.settingsModal.classList.remove('hidden');
  }

  function closeSettingsModal() {
    els.settingsModal.classList.add('hidden');
  }

  els.btnOpenSettings.addEventListener('click', openSettingsModal);
  els.btnCloseSettings.addEventListener('click', closeSettingsModal);
  els.settingsModal.addEventListener('click', (e) => {
    if (e.target === els.settingsModal) {
      closeSettingsModal();
    }
  });

  els.settingsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    StorageManager.saveSettings({
      gasUrl: els.inputGasUrl.value,
      pin: els.inputPin.value
    });
    closeSettingsModal();
    showToast('Pengaturan Web App URL & PIN berhasil disimpan.', 'success', 3500);
    triggerBackgroundSync();
  });

  els.btnSyncNow.addEventListener('click', async () => {
    StorageManager.saveSettings({
      gasUrl: els.inputGasUrl.value,
      pin: els.inputPin.value
    });
    await triggerBackgroundSync(true);
  });

  // --- Status Jaringan & Sinkronisasi Antrean Otomatis ---
  function updateNetworkUI() {
    if (navigator.onLine) {
      els.networkStatus.textContent = 'Online';
      els.networkStatus.className = 'badge badge-online';
    } else {
      els.networkStatus.textContent = 'Offline';
      els.networkStatus.className = 'badge badge-offline';
    }
  }

  function updateQueueBadge() {
    const count = StorageManager.getOfflineQueue().length;
    els.queueCount.textContent = String(count);
    if (count > 0) {
      els.queueBadge.classList.remove('hidden');
    } else {
      els.queueBadge.classList.add('hidden');
    }
  }

  async function triggerBackgroundSync(manual = false) {
    if (isSyncing) return;
    const queueLength = StorageManager.getOfflineQueue().length;

    if (queueLength === 0) {
      if (manual) {
        showToast('Tidak ada antrean tertunda untuk disinkronkan.', 'info', 3000);
      }
      return;
    }

    if (!navigator.onLine) {
      if (manual) {
        showToast('Perangkat masih offline. Sinkronisasi akan berjalan otomatis saat online.', 'warning');
      }
      return;
    }

    isSyncing = true;
    showToast(`Menyinkronkan ${queueLength} notulensi tertunda...`, 'info', 3000);

    const summary = await ApiService.syncOfflineQueue(({ remaining }) => {
      els.queueCount.textContent = String(remaining);
    });

    isSyncing = false;
    updateQueueBadge();

    if (summary.synced > 0) {
      showToast(`${summary.synced} notulensi dari antrean berhasil dikirim ke Spreadsheet.`, 'success', 5000);
    } else if (summary.failed > 0 && manual) {
      showToast('Sinkronisasi belum berhasil. Periksa kembali URL GAS dan PIN Keamanan.', 'error');
    }
  }

  window.addEventListener('online', () => {
    updateNetworkUI();
    showToast('Koneksi internet kembali aktif.', 'info', 2500);
    triggerBackgroundSync();
  });

  window.addEventListener('offline', () => {
    updateNetworkUI();
    showToast('Koneksi terputus (Mode Offline). Catatan tetap tersimpan lokal.', 'warning', 4000);
  });

  // Cek sinkronisasi saat aplikasi pertama kali dibuka jika ada antrean
  if (navigator.onLine && StorageManager.getOfflineQueue().length > 0) {
    triggerBackgroundSync();
  }
});