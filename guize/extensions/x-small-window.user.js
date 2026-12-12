// ==UserScript==
// @name         X 页面调整
// @namespace    local.moyu.x
// @version      1.6.5
// @description  X PWA 默认显示推荐流，整条隐藏含视频的帖子，保留帖图原色和原尺寸，刷新回顶并优先显示未读推荐，支持返回顶部。
// @match        https://x.com/*
// @match        https://twitter.com/*
// @updateURL    https://raw.githubusercontent.com/syn0289/laobai/main/guize/extensions/x-small-window.user.js
// @downloadURL  https://raw.githubusercontent.com/syn0289/laobai/main/guize/extensions/x-small-window.user.js
// @run-at       document-start
// @grant        GM_addStyle
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  if (location.hostname !== 'x.com' && location.hostname !== 'twitter.com') return;
  if (!window.matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)').matches) return;

  const refreshKey = 'moyu-x-reload';
  const refreshReady = 'data-moyu-reload-ready';
  const homePath = /^\/home\/?$/;

  function reloadFromButton() {
    try {
      const color = getComputedStyle(document.body).backgroundColor;
      sessionStorage.setItem(refreshKey, JSON.stringify({ time: Date.now(), color }));
    } catch {}
    location.reload();
  }

  function readRefresh() {
    try {
      const marker = JSON.parse(sessionStorage.getItem(refreshKey) || 'null');
      sessionStorage.removeItem(refreshKey);
      if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') return null;
      const age = Date.now() - marker?.time;
      if (!(age >= 0 && age < 15000)) return null;
      const color = /^rgb\(\d+, \d+, \d+\)$/.test(marker.color) ? marker.color : '#000';
      return color;
    } catch { return null; }
  }

  const refreshColor = readRefresh();

  const domainMarker = ' [摸鱼X域]';
  function markTitle() {
    if (!document.title.endsWith(domainMarker)) document.title = (document.title || 'X') + domainMarker;
  }

  function watchTitle() {
    markTitle();
    new MutationObserver(markTitle).observe(document.head, { childList: true, subtree: true, characterData: true });
  }

  let refreshing = false;
  function refreshPage() {
    if (refreshing) return;
    if (!homePath.test(location.pathname)) return reloadFromButton();

    // Save the visible posts before X replaces or recycles the timeline.
    rememberVisible();
    saveSeen();
    refreshing = true;
    const newPosts = Array.from(document.querySelectorAll(`${primary} button, ${primary} [role="button"]`)).find(button => {
      if (button.closest('article, [role="article"], [role="dialog"]') ||
          button.matches(':disabled, [aria-disabled="true"]') || !button.getClientRects().length) return false;
      const label = (button.getAttribute('aria-label') || button.textContent).trim();
      return /^(?:[显顯]示\s*(?:[\d,]+\+?\s*(?:条|條|个|個|則)?\s*)?新?(?:帖子|貼文|推文)|show\s+(?:[\d,]+\+?\s+)?(?:new\s+)?posts?)$/iu.test(label);
    });
    if (newPosts) {
      newPosts.click();
      startRefresh();
      return;
    }
    backToTop();
    reloadFromButton();
  }

  function backToTop() {
    const pageScroller = document.scrollingElement;
    // X usually scrolls the document; also support a wrapping timeline scroller.
    for (let element = document.querySelector(`main ${primary}`); element && element !== document.body && element !== pageScroller; element = element.parentElement) {
      if (element.scrollTop > 0 && /^(auto|scroll|overlay)$/.test(getComputedStyle(element).overflowY)) {
        element.scrollTo({ top: 0, behavior: 'instant' });
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function addWindowControls() {
    const refresh = document.createElement('button');
    refresh.type = 'button';
    refresh.id = 'moyu-x-refresh';
    refresh.title = '刷新';
    refresh.setAttribute('aria-label', '刷新');
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 32 32');
    icon.setAttribute('aria-hidden', 'true');
    const arrow = document.createElementNS(icon.namespaceURI, 'path');
    arrow.setAttribute('d', 'M25 11a10 10 0 1 0 1 9M25 5v6h-6');
    const smoothing = document.createElementNS(icon.namespaceURI, 'filter');
    smoothing.id = 'moyu-refresh-edge';
    const blur = document.createElementNS(icon.namespaceURI, 'feGaussianBlur');
    blur.setAttribute('stdDeviation', '.26');
    smoothing.append(blur);
    arrow.setAttribute('filter', 'url(#moyu-refresh-edge)');
    icon.append(smoothing, arrow);
    refresh.append(icon);
    refresh.addEventListener('click', refreshPage);
    const top = document.createElement('button');
    top.type = 'button';
    top.id = 'moyu-x-top';
    top.title = '返回顶部';
    top.setAttribute('aria-label', '返回顶部');
    const topIcon = document.createElementNS(icon.namespaceURI, 'svg');
    topIcon.setAttribute('viewBox', '0 0 32 32');
    topIcon.setAttribute('aria-hidden', 'true');
    const topArrow = document.createElementNS(icon.namespaceURI, 'path');
    topArrow.setAttribute('d', 'M8 7h16M16 25V12m-6 6 6-6 6 6');
    topIcon.append(topArrow);
    top.append(topIcon);
    top.addEventListener('click', backToTop);

    document.body.append(refresh, top);
  }

  const primary = '[data-testid="primaryColumn"]';
  const post = 'article, [role="article"]';
  // Shared carousel/player wrappers can exist on photo-only posts.
  // Require a concrete video source or a known X video thumbnail.
  const thumbnailPaths = ['/amplify_video_thumb/', '/ext_tw_video_thumb/', '/tweet_video_thumb/'];
  const thumbnailSelector = thumbnailPaths.flatMap(path =>
    ['src', 'srcset', 'poster', 'style'].map(attribute => `[${attribute}*="${path}"]`)
  );
  const videoEvidence = `:is(video[src]:not([src=""]), video > source[src]:not([src=""]), ${thumbnailSelector.join(', ')})`;
  // X reuses navigation and scroll-snap components in posts and carousels.
  const outsideFeed = ':not(article *, [role="article"] *, [data-testid="cellInnerDiv"] *, [role="dialog"] *)';
  const noPostContents = ':not(:has(article, [role="article"], [data-testid="cellInnerDiv"]))';
  const homeTabs = `${primary} :is(nav [role="tablist"], [data-testid="ScrollSnap-List"][role="tablist"])${outsideFeed}${noPostContents}`;

  const seenKey = 'moyu-x-seen-v1';
  const seen = new Set();
  try {
    const saved = JSON.parse(sessionStorage.getItem(seenKey) || '[]');
    if (Array.isArray(saved)) {
      for (const id of saved.slice(-600)) if (typeof id === 'string' && /^\d+$/.test(id)) seen.add(id);
    }
  } catch {}

  function saveSeen() {
    try { sessionStorage.setItem(seenKey, JSON.stringify([...seen])); } catch {}
  }
  function remember(id) {
    seen.delete(id);
    seen.add(id);
    if (seen.size > 600) seen.delete(seen.values().next().value);
  }

  const cellSelector = '[data-testid="cellInnerDiv"]';
  const tracked = new Map();
  const skipped = new Set();
  let previous = null;
  let stopRefresh;
  const visibility = new IntersectionObserver(entries => {
    for (const { target, isIntersecting, intersectionRect } of entries) {
      const id = tracked.get(target);
      if (id && isIntersecting && intersectionRect.height >= 24 && !document.hidden) remember(id);
    }
  }, { threshold: [0, 0.1, 0.5] });

  function rememberVisible() {
    if (document.hidden) return;
    for (const [article, id] of tracked) {
      const rect = article.getBoundingClientRect();
      if (Math.min(innerHeight, rect.bottom) - Math.max(0, rect.top) >= 24) remember(id);
    }
  }

  // X virtualizes cells. Never move them, and clear stale flags on reuse.
  function syncPosts() {
    const current = new Map();
    const rows = [];
    if (homePath.test(location.pathname)) {
      for (const cell of document.querySelectorAll(`main ${primary} ${cellSelector}`)) {
        const article = cell.querySelector(post);
        const link = article?.querySelector('a[href*="/status/"] time')?.closest('a');
        const id = link?.pathname.match(/\/status\/(\d+)/)?.[1];
        if (!id || article.closest('[role="dialog"]') || article.querySelector(videoEvidence)) {
          cell.removeAttribute('data-moyu-skip');
          continue;
        }
        current.set(article, id);
        rows.push({ cell, id });
      }
    }
    // Keep one real post if the entire loaded batch consists of repeats.
    // Bound the number of collapsed IDs so X cannot load endlessly.
    const keep = rows.length && rows.every(row => skipped.has(row.id) || previous?.has(row.id))
      ? rows.findLast(row => !skipped.has(row.id)) || rows.at(-1) : null;
    for (const row of rows) {
      if (previous?.has(row.id) && row !== keep && skipped.size < 16) skipped.add(row.id);
      row.cell.toggleAttribute('data-moyu-skip', row !== keep && skipped.has(row.id));
    }
    for (const article of tracked.keys()) {
      if (!current.has(article)) {
        visibility.unobserve(article);
        tracked.delete(article);
      }
    }
    for (const [article, id] of current) {
      if (tracked.get(article) === id) continue;
      visibility.unobserve(article);
      tracked.set(article, id);
      visibility.observe(article);
    }
  }

  function startRefresh() {
    stopRefresh?.();
    refreshing = true;
    previous = new Set(seen);
    skipped.clear();
    const controller = new AbortController();
    const options = { capture: true, passive: true, signal: controller.signal };
    const restore = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    document.documentElement?.setAttribute('data-moyu-settling', '');
    const timeout = setTimeout(finish, 2500);
    function finish() {
      clearTimeout(timeout);
      controller.abort();
      history.scrollRestoration = restore;
      document.documentElement?.removeAttribute('data-moyu-settling');
      previous = null;
      refreshing = false;
      stopRefresh = null;
    }
    stopRefresh = finish;
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'pagehide']) {
      window.addEventListener(type, finish, options);
    }
    window.addEventListener('scroll', event => {
      if (!homePath.test(location.pathname)) return finish();
      if (event.target === document || event.target.contains?.(document.querySelector(`main ${primary}`))) backToTop();
    }, options);
    backToTop();
    syncPosts();
  }

  let observedColumn;
  const postObserver = new MutationObserver(records => {
    if (records.some(r => r.type === 'attributes' ? r.target.matches('a:has(time)') : [...r.addedNodes, ...r.removedNodes].some(n =>
      n.nodeType === 1 && (n.matches('article, [role="article"], [data-testid="cellInnerDiv"], time') ||
        n.querySelector('article, [role="article"], time'))))) syncPosts();
  });
  const columnObserver = new MutationObserver(() => {
    if (!observedColumn?.isConnected && homePath.test(location.pathname)) connectColumn();
  });
  function connectColumn() {
    const column = homePath.test(location.pathname) && document.querySelector(`main ${primary}`);
    if (column === observedColumn) return;
    if (observedColumn) {
      for (const cell of observedColumn.querySelectorAll('[data-moyu-skip]')) cell.removeAttribute('data-moyu-skip');
    }
    postObserver.disconnect();
    observedColumn = column;
    if (column) postObserver.observe(column, { subtree: true, childList: true, attributes: true, attributeFilter: ['href'] });
    syncPosts();
  }
  columnObserver.observe(document, { childList: true, subtree: true });
  window.addEventListener('pagehide', saveSeen);
  window.addEventListener('pageshow', event => {
    if (event.persisted) refreshing = false;
  });
  document.addEventListener('visibilitychange', rememberVisible);
  if (refreshColor && homePath.test(location.pathname)) startRefresh();
  connectColumn();

  document.documentElement?.toggleAttribute('data-moyu-home', homePath.test(location.pathname));

  GM_addStyle(`
    ${refreshColor ? `
      @keyframes moyu-refresh-reveal { from { opacity: 0; } to { opacity: 1; } }
      html:not([${refreshReady}]) { background-color: ${refreshColor} !important; }
      html:not([${refreshReady}]) body {
        animation: moyu-refresh-reveal 900ms steps(1, end) both !important;
      }
    ` : ''}
    :has(> main [data-testid="primaryColumn"]) > :is(header, [role="banner"]),
    main [data-testid="sidebarColumn"],
    body:has(main [data-testid="primaryColumn"]) :is(
      [data-testid="GrokDrawer"], [data-testid="DMDrawer"], [data-testid="chat-drawer"]
    ) {
      display: none !important;
    }

    :has(> main [data-testid="primaryColumn"]) > main {
      flex: 1 1 auto !important;
      min-width: 0 !important;
    }

    main :has([data-testid="primaryColumn"]):not(:has(main)),
    main [data-testid="primaryColumn"] {
      width: 100% !important;
      min-width: 0 !important;
      max-width: none !important;
      flex: 1 1 auto !important;
    }

    html[data-moyu-home] ${primary} [data-testid="TopNavBar"]${outsideFeed}${noPostContents},
    html[data-moyu-home] ${primary} > div > div:has(nav [role="tablist"]):not(:has(section, [data-testid^="tweetTextarea_"]))${outsideFeed}${noPostContents},
    html[data-moyu-home] ${primary} nav:has([role="tablist"])${outsideFeed}${noPostContents},
    html[data-moyu-home] ${primary} [data-testid="ScrollSnap-List"][role="tablist"]${outsideFeed}${noPostContents},
    html[data-moyu-home] ${primary} div:has([data-testid="tweetButtonInline"]):has([data-testid^="tweetTextarea_"]):not(:has(section))${outsideFeed}${noPostContents} {
      display: none !important;
    }

    :is(html, body, main, main *) {
      scrollbar-width: auto !important;
      scrollbar-color: auto !important;
    }

    :is(html, body, main, main *)::-webkit-scrollbar { width: 5px; height: 5px; }
    :is(html, body, main, main *)::-webkit-scrollbar-track,
    :is(html, body, main, main *)::-webkit-scrollbar-corner { background: transparent; }
    :is(html, body, main, main *)::-webkit-scrollbar-button { display: none; }
    :is(html, body, main, main *)::-webkit-scrollbar-thumb { background: #353535; border-radius: 5px; }
    :is(html, body, main, main *)::-webkit-scrollbar-thumb:hover { background: #606060; }

    :is(#moyu-x-refresh, #moyu-x-top) {
      position: fixed;
      right: calc(8% + 2px);
      bottom: calc(24% - 9px);
      z-index: 90;
      display: grid;
      place-items: center;
      width: 56px;
      height: 56px;
      padding: 0;
      border: none;
      border-radius: 50%;
      color: #f5f5f5;
      background: #1c1c1c;
      cursor: pointer;
    }
    #moyu-x-top { bottom: calc(24% + 57px); }
    :is(#moyu-x-refresh, #moyu-x-top):hover { background: #272727; }
    :is(#moyu-x-refresh, #moyu-x-top):active { background: #303030; }
    :is(#moyu-x-refresh, #moyu-x-top) svg {
      display: block;
      width: 32px;
      height: 32px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.4;
      stroke-linecap: round;
      stroke-linejoin: round;
      shape-rendering: geometricPrecision;
    }

    html[data-moyu-settling], html[data-moyu-settling] body, html[data-moyu-settling] main {
      overflow-anchor: none !important;
      scroll-behavior: auto !important;
    }
    html[data-moyu-home] ${primary} [data-moyu-skip] { display: none !important; }

    /* Hide the whole post, including the timeline wrapper and mixed-media thumbnails.
       :has() also matches when X mounts the media after inserting the post. */
    ${primary} [data-testid="cellInnerDiv"]:has(:is(${post}) ${videoEvidence}),
    ${primary} :is(${post}):has(${videoEvidence}) {
      display: none !important;
    }
  `);

  if (refreshColor) {
    let readyQueued = false;
    const refreshObserver = new MutationObserver(revealWhenReady);
    function reveal() {
      refreshObserver.disconnect();
      document.documentElement?.setAttribute(refreshReady, '');
    }
    function revealWhenReady() {
      document.documentElement?.toggleAttribute('data-moyu-home', homePath.test(location.pathname));
      if (readyQueued || !document.body || !document.querySelector(`main ${primary}`)) return;
      if (homePath.test(location.pathname) && !document.querySelector(`main ${primary} article time`)) return;
      readyQueued = true;
      refreshObserver.disconnect();
      requestAnimationFrame(() => requestAnimationFrame(reveal));
    }
    refreshObserver.observe(document, { childList: true, subtree: true });
    setTimeout(reveal, 900);
    revealWhenReady();
  }

  if (document.head) watchTitle();
  else {
    const headObserver = new MutationObserver(() => {
      if (!document.head) return;
      headObserver.disconnect();
      watchTitle();
    });
    headObserver.observe(document, { childList: true, subtree: true });
  }
  if (document.body) addWindowControls();
  else document.addEventListener('DOMContentLoaded', addWindowControls, { once: true });

  const recommendationNames = /^(为你推荐|為你推薦|为你|為你|for you|おすすめ|추천)$/i;
  const requestedTabs = new WeakSet();
  const timelineObserver = new MutationObserver(syncTimeline);

  function syncTimeline() {
    const home = /^\/home\/?$/.test(location.pathname);
    document.documentElement?.toggleAttribute('data-moyu-home', home);
    if (!home) {
      skipped.clear();
      timelineObserver.disconnect();
      return;
    }

    for (const list of document.querySelectorAll(homeTabs)) {
      const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
      const recommended = tabs.find(tab => recommendationNames.test((tab.getAttribute('aria-label') || tab.textContent).trim()));
      if (!recommended) continue;
      const selected = recommended.getAttribute('aria-selected');
      if (selected === 'true') {
        timelineObserver.disconnect();
      } else if (selected === 'false' && !requestedTabs.has(recommended)) {
        requestedTabs.add(recommended);
        recommended.click();
      }
      return;
    }
  }

  function watchTimeline() {
    if (!homePath.test(location.pathname)) stopRefresh?.();
    connectColumn();
    timelineObserver.observe(document, { childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['aria-selected', 'aria-label'] });
    syncTimeline();
  }

  window.navigation?.addEventListener('currententrychange', watchTimeline);
  window.addEventListener('popstate', watchTimeline);
  watchTimeline();

  // Do not alter browser-wide playback; only stop video inside a filtered post.
  window.addEventListener('play', event => {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement)) return;
    const article = video.closest(post);
    if (article?.closest(primary) && article.querySelector(videoEvidence)) video.pause();
  }, true);
})();
