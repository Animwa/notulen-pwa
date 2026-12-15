document.addEventListener('DOMContentLoaded', () => {
  const installButton = document.getElementById('installAppButton');
  const installStatus = document.getElementById('installStatus');
  const networkStatus = document.getElementById('landingNetworkStatus');
  const pwaStatus = document.getElementById('landingPwaStatus');
  let deferredInstallPrompt = null;

  function updateNetworkStatus() {
    const online = navigator.onLine;
    networkStatus.textContent = online ? '● Online' : '● Offline';
    networkStatus.dataset.state = online ? 'online' : 'offline';
  }

  updateNetworkStatus();
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        pwaStatus.textContent = 'Dukungan PWA aktif';
        pwaStatus.dataset.state = 'ready';
      })
      .catch((err) => {
        console.warn('Registrasi Service Worker landing page gagal:', err);
        pwaStatus.textContent = 'Mode offline belum siap pada browser ini';
        pwaStatus.dataset.state = 'error';
      });
  } else {
    pwaStatus.textContent = 'Service Worker tidak didukung browser ini';
    pwaStatus.dataset.state = 'error';
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    installButton.textContent = 'Pasang NotulenPWA';
    installStatus.textContent = 'Aplikasi siap dipasang dari tombol ini.';
  });

  installButton.addEventListener('click', async () => {
    if (!deferredInstallPrompt) {
      installStatus.textContent =
        'Prompt instalasi belum tersedia. Gunakan menu browser: Instal aplikasi atau Tambahkan ke layar utama.';
      return;
    }

    installButton.disabled = true;
    try {
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      installStatus.textContent = choice.outcome === 'accepted'
        ? 'Instalasi aplikasi dimulai.'
        : 'Instalasi dibatalkan; workspace tetap dapat dibuka lewat browser.';
    } catch (err) {
      console.warn('Prompt instalasi gagal:', err);
      installStatus.textContent = 'Instalasi gagal dimulai. Coba menu instalasi pada browser.';
    } finally {
      deferredInstallPrompt = null;
      installButton.disabled = false;
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installStatus.textContent = 'NotulenPWA berhasil dipasang di perangkat ini.';
  });
});
