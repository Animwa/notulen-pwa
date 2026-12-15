/**
 * Backend Google Apps Script untuk NotulenPWA
 * Mengamankan penulisan dengan API_TOKEN, LockService, dan sanitasi Formula Injection.
 */

const SHEET_NAME = 'Notulensi';
const HEADERS = [
  'Timestamp Server',
  'ID Sesi',
  'Tanggal Kegiatan',
  'Judul Kegiatan',
  'Notulis',
  'Isi Notulensi',
  'Durasi'
];

/**
 * Mencegah Formula Injection dengan menambahkan tanda petik tunggal (')
 * jika string diawali karakter rumus spreadsheet (=, +, -, @).
 */
function sanitizeText(str) {
  if (str === null || str === undefined) return '';
  const text = String(str);
  if (/^[=+\-@]/.test(text.trim())) {
    return "'" + text;
  }
  return text;
}

/**
 * Helper untuk membentuk respons JSON standar.
 */
function createJsonResponse(success, message, extraData = {}) {
  const payload = Object.assign({ success: success, message: message }, extraData);
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Mengambil atau membuat sheet "Notulensi" beserta header jika belum ada.
 */
function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }

  return sheet;
}

/**
 * Endpoint utama penerima data POST dari aplikasi web.
 */
function doPost(e) {
  if (!e || !e.postData || !e.postData.contents) {
    return createJsonResponse(false, 'Payload kosong atau tidak valid.');
  }

  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return createJsonResponse(false, 'Format JSON tidak valid: ' + err.message);
  }

  // Validasi Token Keamanan dari Script Properties
  const scriptProps = PropertiesService.getScriptProperties();
  const validToken = scriptProps.getProperty('API_TOKEN');

  if (!validToken) {
    return createJsonResponse(false, 'Konfigurasi server belum lengkap (API_TOKEN belum diatur).');
  }

  if (!data.token || String(data.token).trim() !== String(validToken).trim()) {
    return createJsonResponse(false, 'Akses ditolak: PIN / Token keamanan tidak sesuai.');
  }

  // Validasi field wajib
  if (!data.transcript || String(data.transcript).trim() === '') {
    return createJsonResponse(false, 'Isi notulensi tidak boleh kosong.');
  }

  const lock = LockService.getScriptLock();
  try {
    // Tunggu hingga 10 detik untuk mencegah tabrakan penulisan bersamaan
    lock.waitLock(10000);
  } catch (lockErr) {
    return createJsonResponse(false, 'Server sedang sibuk memproses antrean. Silakan coba beberapa saat lagi.');
  }

  try {
    const sheet = getOrCreateSheet();
    const serverTimestamp = Utilities.formatDate(
      new Date(),
      Session.getScriptTimeZone() || 'Asia/Jakarta',
      'yyyy-MM-dd HH:mm:ss'
    );

    const rowData = [
      serverTimestamp,
      sanitizeText(data.sessionId || '-'),
      sanitizeText(data.date || '-'),
      sanitizeText(data.title || 'Tanpa Judul'),
      sanitizeText(data.notulis || '-'),
      sanitizeText(data.transcript),
      sanitizeText(data.duration || '00:00:00')
    ];

    sheet.appendRow(rowData);
    SpreadsheetApp.flush();

    return createJsonResponse(true, 'Notulensi berhasil disimpan ke Spreadsheet.', {
      sessionId: data.sessionId,
      savedAt: serverTimestamp
    });
  } catch (err) {
    return createJsonResponse(false, 'Gagal menyimpan data ke Spreadsheet: ' + err.message);
  } finally {
    lock.releaseLock();
  }
}

/**
 * Endpoint GET sederhana untuk mengecek status layanan.
 */
function doGet() {
  return createJsonResponse(true, 'Layanan Backend NotulenPWA aktif.');
}