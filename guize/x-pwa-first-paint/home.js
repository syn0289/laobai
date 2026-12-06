if (matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)').matches && /^\/home\/?$/.test(location.pathname)) {
  if (document.documentElement) document.documentElement.setAttribute('data-moyu-home', '');
  else {
    const observer = new MutationObserver(() => {
      if (!document.documentElement) return;
      document.documentElement.setAttribute('data-moyu-home', '');
      observer.disconnect();
    });
    observer.observe(document, { childList: true });
  }
}
