(() => {
  const install = document.querySelector('#pwaInstall');
  const status = document.querySelector('#pwaStatus');
  const update = document.querySelector('#pwaUpdate');
  const standalone = matchMedia('(display-mode: standalone)');
  let prompt, registration, updating = false;
  const isInstalled = () => standalone.matches || navigator.standalone === true;
  const syncInstall = () => { install.hidden = isInstalled(); };
  syncInstall();
  standalone.addEventListener?.('change', syncInstall);
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    prompt = event;
    syncInstall();
  });
  window.addEventListener('appinstalled', () => { prompt = null; install.hidden = true; });
  install.addEventListener('click', async () => {
    if (prompt) {
      try { await prompt.prompt(); await prompt.userChoice; }
      finally { prompt = null; }
    } else {
      alert(/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
        ? '在 Safari 中点击分享 → 添加到主屏幕。'
        : '打开浏览器菜单，选择「安装应用」或「添加到主屏幕」。若尚未出现，请稍后刷新。');
    }
  });
  const online = () => {
    status.hidden = navigator.onLine;
    status.textContent = '离线 · 可查看精选项目及本机记录，搜索和 AI 需联网';
  };
  addEventListener('online', online);
  addEventListener('offline', online);
  online();
  if (!('serviceWorker' in navigator) || !window.isSecureContext || location.protocol === 'file:') return;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updating) location.reload();
  });
  update.addEventListener('click', () => {
    if (!registration?.waiting) return;
    updating = true;
    update.disabled = true;
    registration.waiting.postMessage('SKIP_WAITING');
  });
  const showUpdate = () => { update.hidden = !registration.waiting || !navigator.serviceWorker.controller; };
  navigator.serviceWorker.register('./sw.js', {scope:'./', updateViaCache:'none'}).then(reg => {
    registration = reg;
    showUpdate();
    reg.addEventListener('updatefound', () => {
      reg.installing?.addEventListener('statechange', showUpdate);
    });
    addEventListener('focus', () => reg.update().catch(() => {}));
  }).catch(error => console.warn('PWA registration failed:', error));
})();
