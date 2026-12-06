if (matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)').matches) {
  const markRoute = () => {
    document.documentElement.toggleAttribute('data-moyu-home', /^\/home\/?$/.test(location.pathname));
    document.documentElement.toggleAttribute('data-moyu-post-detail', /^\/(?:i\/web|[^/]+)\/status\/\d+(?:\/|$)/.test(location.pathname));
  };
  if (document.documentElement) markRoute();
  else {
    const observer = new MutationObserver(() => {
      if (!document.documentElement) return;
      markRoute();
      observer.disconnect();
    });
    observer.observe(document, { childList: true });
  }
}
