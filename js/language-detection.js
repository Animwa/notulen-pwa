/**
 * Deteksi bahasa teks tanpa mengubah pilihan bahasa pengenalan suara.
 */
class LanguageDetectionService {
  constructor() {
    this.detectorPromise = null;
    this.detectorUnavailable = false;
  }

  async detect(text, fallbackLanguage) {
    const sample = String(text || '').trim().slice(-APP_CONFIG.LANGUAGE_DETECTION.MAX_SAMPLE_LENGTH);
    const fallbackCode = this._normaliseLanguage(fallbackLanguage) || APP_CONFIG.DEFAULT_LANG;

    if (sample.length < APP_CONFIG.LANGUAGE_DETECTION.MIN_TEXT_LENGTH) {
      return this._fallback(fallbackCode);
    }

    const nativeResult = await this._detectWithBrowser(sample);
    if (nativeResult) {
      return nativeResult;
    }

    const heuristicResult = this._detectWithHeuristics(sample);
    return heuristicResult || this._fallback(fallbackCode);
  }

  async _detectWithBrowser(text) {
    const detector = await this._getBrowserDetector();
    if (!detector) return null;

    try {
      const results = await detector.detect(text);
      if (!Array.isArray(results) || results.length === 0) return null;

      const best = results
        .filter((result) => result && Number.isFinite(Number(result.confidence)))
        .sort((a, b) => Number(b.confidence) - Number(a.confidence))[0];
      if (!best || Number(best.confidence) < APP_CONFIG.LANGUAGE_DETECTION.MIN_CONFIDENCE) {
        return null;
      }

      const languageCode = this._normaliseLanguage(best.detectedLanguage);
      if (!languageCode) return null;

      return {
        detected: true,
        languageCode,
        confidence: Number(best.confidence),
        source: 'browser'
      };
    } catch (err) {
      this.detectorUnavailable = true;
      console.warn('Deteksi bahasa browser gagal; menggunakan deteksi lokal:', err.message);
      return null;
    }
  }

  async _getBrowserDetector() {
    const detectorApi = window.LanguageDetector;
    if (
      this.detectorUnavailable ||
      !detectorApi ||
      typeof detectorApi.create !== 'function'
    ) {
      return null;
    }

    if (!this.detectorPromise) {
      this.detectorPromise = (async () => {
        if (typeof detectorApi.availability === 'function') {
          const availability = await detectorApi.availability();
          if (availability !== 'available') return null;
        }
        return detectorApi.create();
      })().catch((err) => {
        this.detectorUnavailable = true;
        console.warn('API deteksi bahasa browser tidak tersedia; menggunakan deteksi lokal:', err.message);
        return null;
      });
    }

    return this.detectorPromise;
  }

  _detectWithHeuristics(text) {
    const words = text.toLowerCase().match(/[a-z\u00c0-\u024f']+/g) || [];
    if (words.length < 2) return null;

    const vocabularies = {
      'id-ID': new Set([
        'akan', 'adalah', 'bisa', 'dengan', 'dari', 'dan', 'karena', 'kami',
        'mereka', 'pada', 'rapat', 'saya', 'sudah', 'tidak', 'untuk', 'yang'
      ]),
      'en-US': new Set([
        'and', 'are', 'because', 'for', 'from', 'have', 'is', 'meeting',
        'please', 'that', 'the', 'this', 'was', 'we', 'will', 'with', 'you'
      ]),
      'jv-ID': new Set([
        'badhe', 'dhateng', 'dereng', 'ingkang', 'kados', 'kanggo', 'kula',
        'mboten', 'matur', 'monggo', 'nuwun', 'panjenengan', 'piyambak',
        'rawuh', 'saged', 'saking', 'sampun', 'wonten', 'nggih'
      ])
    };
    const uniqueWords = new Set(words);
    const scores = Object.keys(vocabularies).map((languageCode) => ({
      languageCode,
      score: Array.from(uniqueWords).filter((word) => vocabularies[languageCode].has(word)).length
    })).sort((a, b) => b.score - a.score);

    const best = scores[0];
    const runnerUp = scores[1];
    const margin = best.score - runnerUp.score;
    if (best.score < 2 || margin < 1) return null;

    const confidence = Math.min(0.86, 0.64 + best.score * 0.05 + margin * 0.025);
    if (confidence < APP_CONFIG.LANGUAGE_DETECTION.MIN_CONFIDENCE) return null;

    return {
      detected: true,
      languageCode: best.languageCode,
      confidence,
      source: 'heuristic'
    };
  }

  _normaliseLanguage(languageCode) {
    const baseCode = String(languageCode || '')
      .trim()
      .replace(/_/g, '-')
      .toLowerCase()
      .split('-')[0];
    const normalizedBase = baseCode === 'jw' ? 'jv' : baseCode;
    const match = APP_CONFIG.SUPPORTED_LANGUAGES.find((language) => (
      language.code.toLowerCase().split('-')[0] === normalizedBase
    ));
    return match ? match.code : null;
  }

  _fallback(languageCode) {
    return {
      detected: false,
      languageCode,
      confidence: 0,
      source: 'fallback'
    };
  }
}
