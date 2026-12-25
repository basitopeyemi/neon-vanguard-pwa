// Service Worker registration & Mobile PWA Install Handler
(() => {
  const installBtn = document.getElementById('installBtn');
  const installModal = document.getElementById('installModal');
  const installGuideText = document.getElementById('installGuideText');
  const closeInstallModal = document.getElementById('closeInstallModal');

  let deferredPrompt = null;

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  if (isStandalone && installBtn) {
    installBtn.classList.add('hidden');
  }

  // Register Service Worker for offline play
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // Capture Android / Chromium native install prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) {
      installBtn.classList.remove('hidden');
      installBtn.textContent = 'INSTALL APP';
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    if (installBtn) installBtn.classList.add('hidden');
  });

  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          deferredPrompt = null;
          installBtn.classList.add('hidden');
        }
        return;
      }

      // Platform-specific instructions when native prompt isn't available (e.g. iOS Safari)
      const ua = navigator.userAgent || '';
      const isIOS = /iPhone|iPad|iPod/i.test(ua);
      const isAndroid = /Android/i.test(ua);

      if (isIOS) {
        installGuideText.innerHTML =
          'On iPhone or iPad (Safari):<br><br>1. Tap the <b>Share</b> button at the bottom of Safari.<br>2. Scroll down and tap <b>Add to Home Screen</b>.<br>3. Tap <b>Add</b> to install Neon Vanguard as a full-screen app.';
      } else if (isAndroid) {
        installGuideText.innerHTML =
          'On Android (Chrome):<br><br>1. Tap the <b>⋮ Menu</b> in the top-right corner.<br>2. Tap <b>Add to Home screen</b> or <b>Install app</b>.<br><br>Note: Mobile browsers require an <b>HTTPS</b> URL (like GitHub Pages or Netlify) to enable one-tap install.';
      } else {
        installGuideText.innerHTML =
          'To install on your phone:<br><br>1. Host this folder on HTTPS (e.g., GitHub Pages, Netlify, or Vercel).<br>2. Open the link on your phone.<br>3. Tap <b>Install App</b> (Android) or <b>Share → Add to Home Screen</b> (iPhone).';
      }
      installModal.classList.remove('hidden');
    });
  }

  if (closeInstallModal) {
    closeInstallModal.addEventListener('click', () => {
      installModal.classList.add('hidden');
    });
  }
})();
