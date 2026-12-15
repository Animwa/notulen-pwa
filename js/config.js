/**
 * Konfigurasi konstanta non-sensitif aplikasi NotulenPWA.
 */
const APP_CONFIG = Object.freeze({
  APP_VERSION: '1.0.0',
  DEFAULT_LANG: 'id-ID',
  SUPPORTED_LANGUAGES: [
    { code: 'id-ID', label: 'Bahasa Indonesia (id-ID)' },
    { code: 'en-US', label: 'English (en-US)' },
    { code: 'jv-ID', label: 'Basa Jawa (jv-ID)' }
  ],
  LANGUAGE_DETECTION: Object.freeze({
    MIN_TEXT_LENGTH: 8,
    MIN_CONFIDENCE: 0.7,
    DEBOUNCE_MS: 300,
    MAX_SAMPLE_LENGTH: 600
  }),
  STORAGE_KEYS: Object.freeze({
    SETTINGS: 'notulen_pwa_settings_v1',
    DRAFT: 'notulen_pwa_draft_v1',
    OFFLINE_QUEUE: 'notulen_pwa_offline_queue_v1'
  })
});