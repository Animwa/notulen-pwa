/**
 * Wrapper Web Speech API dengan continuous mode, interimResults,
 * dan mekanisme auto-restart saat sesi berhenti otomatis.
 */
class SpeechRecognizerService {
  constructor(callbacks = {}) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.isSupported = Boolean(SpeechRecognition);
    this.recognition = this.isSupported ? new SpeechRecognition() : null;

    this.isRecording = false;
    this.language = APP_CONFIG.DEFAULT_LANG;
    this.restartTimer = null;

    this.onInterim = callbacks.onInterim || (() => {});
    this.onFinal = callbacks.onFinal || (() => {});
    this.onStateChange = callbacks.onStateChange || (() => {});
    this.onError = callbacks.onError || (() => {});

    if (this.isSupported) {
      this._initRecognition();
    }
  }

  _initRecognition() {
    this.recognition.continuous = true;
    this.recognition.interimResults = true;
    this.recognition.maxAlternatives = 1;
    this.recognition.lang = this.language;

    this.recognition.onstart = () => {
      this.onStateChange(true);
    };

    this.recognition.onresult = (event) => {
      let interimText = '';
      let finalText = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalText += transcript;
        } else {
          interimText += transcript;
        }
      }

      if (finalText.trim()) {
        this.onFinal(finalText.trim());
      }
      this.onInterim(interimText);
    };

    this.recognition.onerror = (event) => {
      const errorCode = event.error;

      // Abaikan aborted saat pengguna memang menekan jeda
      if (errorCode === 'aborted' && !this.isRecording) {
        return;
      }

      let friendlyMessage = '';
      switch (errorCode) {
        case 'no-speech':
          friendlyMessage = 'Tidak ada suara terdeteksi. Mikrofon tetap aktif mendengarkan...';
          break;
        case 'network':
          friendlyMessage = 'Gangguan jaringan pada layanan pengenalan suara. Mencoba menyambung ulang...';
          break;
        case 'not-allowed':
        case 'service-not-allowed':
          friendlyMessage = 'Izin mikrofon ditolak. Aktifkan akses mikrofon pada pengaturan browser Anda.';
          this.isRecording = false;
          this.onStateChange(false);
          break;
        case 'audio-capture':
          friendlyMessage = 'Mikrofon tidak ditemukan atau sedang digunakan aplikasi lain.';
          this.isRecording = false;
          this.onStateChange(false);
          break;
        default:
          friendlyMessage = `Kendala pengenalan suara (${errorCode}).`;
          break;
      }

      if (friendlyMessage) {
        this.onError(friendlyMessage, errorCode);
      }
    };

    this.recognition.onend = () => {
      this.onInterim('');

      // Auto-restart jika status masih merekam (mengatasi timeout browser)
      if (this.isRecording) {
        clearTimeout(this.restartTimer);
        this.restartTimer = setTimeout(() => {
          if (!this.isRecording) return;
          try {
            this.recognition.lang = this.language;
            this.recognition.start();
          } catch (err) {
            // Tangani kasus start dipanggil terlalu cepat
            console.warn('Auto-restart speech tertunda:', err.message);
          }
        }, 250);
      } else {
        this.onStateChange(false);
      }
    };
  }

  setLanguage(langCode) {
    this.language = langCode || APP_CONFIG.DEFAULT_LANG;
    if (this.recognition) {
      this.recognition.lang = this.language;
    }

    // Jika sedang merekam, restart singkat agar bahasa baru langsung berlaku
    if (this.isRecording && this.recognition) {
      try {
        this.recognition.stop();
      } catch (err) {
        console.warn(err);
      }
    }
  }

  start() {
    if (!this.isSupported) {
      this.onError('Browser ini tidak mendukung Web Speech API. Gunakan Google Chrome atau Microsoft Edge.', 'unsupported');
      return false;
    }

    if (this.isRecording) return true;

    this.isRecording = true;
    this.recognition.lang = this.language;
    try {
      this.recognition.start();
      return true;
    } catch (err) {
      this.isRecording = false;
      this.onError('Gagal memulai mikrofon: ' + err.message, 'start-failed');
      return false;
    }
  }

  stop() {
    this.isRecording = false;
    clearTimeout(this.restartTimer);
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (err) {
        console.warn('Stop speech warning:', err.message);
      }
    }
    this.onInterim('');
    this.onStateChange(false);
  }
}