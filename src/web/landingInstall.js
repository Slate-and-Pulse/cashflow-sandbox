/**
 * Progressive-enhancement offline app install handler for the static `/` landing page.
 * - Registers ./sw.js on production origins (auto-unregisters on localhost unless ?sw=1).
 * - Captures beforeinstallprompt synchronously for 1-tap Chromium install.
 * - Falls back cleanly to a native <dialog> 2-step guide on Safari/Firefox.
 */
(function () {
  var deferredPrompt = null;
  var installButtons = Array.prototype.slice.call(
    document.querySelectorAll('[data-install-trigger]')
  );
  var dialog = document.getElementById('cf-install-dialog');
  var iosSteps = document.getElementById('cf-install-ios-steps');
  var genericSteps = document.getElementById('cf-install-generic-steps');
  var closeBtns = dialog
    ? Array.prototype.slice.call(dialog.querySelectorAll('[data-install-close]'))
    : [];

  function isIosDevice() {
    var ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  }

  function isStandalone() {
    try {
      if (window.matchMedia('(display-mode: standalone)').matches) return true;
      if (window.matchMedia('(display-mode: window-controls-overlay)').matches) return true;
    } catch (_) {
      // ignore
    }
    return navigator.standalone === true;
  }

  function registerOrCleanupSw() {
    if (!('serviceWorker' in navigator)) return;
    var host = window.location.hostname;
    var isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
    var params = new URLSearchParams(window.location.search);
    var forceSw = params.get('sw') === '1';

    if (isLocal && !forceSw) {
      navigator.serviceWorker
        .getRegistrations()
        .then(function (regs) {
          return Promise.all(regs.map(function (r) { return r.unregister(); }));
        })
        .catch(function () {});
      return;
    }

    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
    });
  }

  function openGuideDialog() {
    if (!dialog) {
      window.location.href = './app/';
      return;
    }
    var ios = isIosDevice();
    if (iosSteps) iosSteps.hidden = !ios;
    if (genericSteps) genericSteps.hidden = ios;
    if (typeof dialog.showModal === 'function' && !dialog.open) {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function closeGuideDialog() {
    if (!dialog) return;
    if (typeof dialog.close === 'function' && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
  }

  function markInstalledUi() {
    deferredPrompt = null;
    installButtons.forEach(function (btn) {
      btn.textContent = 'App Installed · Open Sandbox';
      btn.setAttribute('data-installed', 'true');
    });
  }

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferredPrompt = event;
  });

  window.addEventListener('appinstalled', function () {
    markInstalledUi();
    closeGuideDialog();
  });

  if (isStandalone()) {
    markInstalledUi();
  }

  installButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (btn.getAttribute('data-installed') === 'true') {
        window.location.href = './app/';
        return;
      }
      if (deferredPrompt && typeof deferredPrompt.prompt === 'function') {
        var promptEvent = deferredPrompt;
        deferredPrompt = null;
        promptEvent
          .prompt()
          .then(function () {
            return promptEvent.userChoice;
          })
          .then(function (choice) {
            if (choice && choice.outcome === 'accepted') {
              markInstalledUi();
            }
          })
          .catch(function () {
            openGuideDialog();
          });
        return;
      }
      openGuideDialog();
    });
  });

  closeBtns.forEach(function (btn) {
    btn.addEventListener('click', closeGuideDialog);
  });

  if (dialog && !('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', function (event) {
      if (event.target !== dialog) return;
      var rect = dialog.getBoundingClientRect();
      var inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) closeGuideDialog();
    });
  }

  registerOrCleanupSw();
})();
