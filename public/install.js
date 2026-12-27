/* HQ-144：訪客安裝提示。Chrome 用 beforeinstallprompt；iOS 寫分享步驟。已安裝不彈。 */
(function () {
  var STORAGE_KEY = "sino-pwa-install-dismissed";
  var INSTALLED_KEY = STORAGE_KEY.replace(/dismissed$/, "installed");
  var DISMISS_MS = 14 * 24 * 60 * 60 * 1000;
  var deferredPrompt = null;
  var installedKnown = false;

  function isStandalone() {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      window.matchMedia("(display-mode: minimal-ui)").matches ||
      window.navigator.standalone === true
    );
  }

  function markedInstalled() {
    try {
      return localStorage.getItem(INSTALLED_KEY) === "1";
    } catch (e) {
      return false;
    }
  }

  function markInstalled() {
    installedKnown = true;
    try {
      localStorage.setItem(INSTALLED_KEY, "1");
    } catch (e) {}
  }

  function dismissedRecently() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      var at = Number(raw);
      return Number.isFinite(at) && Date.now() - at < DISMISS_MS;
    } catch (e) {
      return false;
    }
  }

  function isIos() {
    var ua = window.navigator.userAgent || "";
    var iOS = /iPad|iPhone|iPod/.test(ua);
    var iPadOs = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
    return iOS || iPadOs;
  }

  function $(id) {
    return document.getElementById(id);
  }

  function ensureBanner() {
    var existing = $("jere-install");
    if (existing) return existing;
    var el = document.createElement("aside");
    el.id = "jere-install";
    el.className = "jere-install";
    el.hidden = true;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-labelledby", "jere-install-title");
    el.innerHTML =
      '<div class="jere-install-row">' +
      '<div class="jere-install-text">' +
      '<h2 id="jere-install-title">加到主畫面</h2>' +
      '<p id="jere-install-copy">下次可從主畫面直接打開。</p>' +
      "</div>" +
      '<div class="jere-install-actions">' +
      '<button type="button" class="jere-install-go" id="jere-install-go">安裝</button>' +
      '<button type="button" class="jere-install-later" id="jere-install-later">稍後</button>' +
      "</div></div>";
    document.body.appendChild(el);
    return el;
  }

  function hideBanner() {
    var el = $("jere-install");
    if (el) el.hidden = true;
  }

  function blocked() {
    return installedKnown || isStandalone() || markedInstalled() || dismissedRecently();
  }

  function showBanner() {
    if (blocked()) return;
    if (!isIos() && !deferredPrompt) return;
    var el = ensureBanner();
    var copy = $("jere-install-copy");
    var go = $("jere-install-go");
    if (isIos()) {
      if (copy) copy.textContent = "點分享，再選「加入主畫面」。";
      if (go) go.textContent = "知道了";
    } else {
      if (copy) copy.textContent = "下次可從主畫面直接打開。";
      if (go) go.textContent = "安裝";
    }
    el.hidden = false;
  }

  function bind() {
    var go = $("jere-install-go");
    var later = $("jere-install-later");
    if (go) {
      go.addEventListener("click", function () {
        if (deferredPrompt) {
          deferredPrompt.prompt();
          deferredPrompt.userChoice
            .then(function (choice) {
              if (choice && choice.outcome === "accepted") markInstalled();
            })
            .finally(function () {
              deferredPrompt = null;
              hideBanner();
            });
          return;
        }
        hideBanner();
      });
    }
    if (later) {
      later.addEventListener("click", function () {
        try {
          localStorage.setItem(STORAGE_KEY, String(Date.now()));
        } catch (e) {}
        hideBanner();
      });
    }
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") hideBanner();
    });
  }

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferredPrompt = event;
    showBanner();
  });

  window.addEventListener("appinstalled", function () {
    deferredPrompt = null;
    markInstalled();
    hideBanner();
  });

  function registerSw() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(function () {});
    }
  }
  if (document.readyState === "complete") registerSw();
  else window.addEventListener("load", registerSw);

  window.JerePwaInstall = {
    show: showBanner,
    hide: hideBanner,
    key: STORAGE_KEY,
  };

  function checkRelatedApps() {
    if (!navigator.getInstalledRelatedApps) return Promise.resolve(false);
    return navigator
      .getInstalledRelatedApps()
      .then(function (apps) {
        if (apps && apps.length) {
          markInstalled();
          hideBanner();
          return true;
        }
        return false;
      })
      .catch(function () {
        return false;
      });
  }

  function boot() {
    if (isStandalone()) markInstalled();
    ensureBanner();
    bind();
    checkRelatedApps().then(function () {
      if (blocked()) {
        hideBanner();
        return;
      }
      if (isIos()) window.setTimeout(showBanner, 900);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
