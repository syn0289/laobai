// ==UserScript==
// @name         X 页面调整
// @namespace    local.moyu.x
// @version      1.6.8
// @description  X PWA 默认显示推荐流，整条隐藏含视频的帖子，帖图默认显示小缩略图，提供原生页面刷新和手动返回顶部。
// @match        https://x.com/*
// @match        https://twitter.com/*
// @updateURL    https://raw.githubusercontent.com/syn0289/laobai/main/guize/extensions/x-small-window.user.js
// @downloadURL  https://raw.githubusercontent.com/syn0289/laobai/main/guize/extensions/x-small-window.user.js
// @run-at       document-start
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  if (location.hostname !== 'x.com' && location.hostname !== 'twitter.com') return;
  if (!window.matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)').matches) return;

  const homePath = /^\/home\/?$/;

  const domainMarker = ' [摸鱼X域]';
  function markTitle() {
    if (!document.title.endsWith(domainMarker)) document.title = (document.title || 'X') + domainMarker;
  }

  function watchTitle() {
    markTitle();
    new MutationObserver(markTitle).observe(document.head, { childList: true, subtree: true, characterData: true });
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
    refresh.addEventListener('click', () => location.reload());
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

  document.documentElement?.toggleAttribute('data-moyu-home', homePath.test(location.pathname));


  // Only X's native photo links, not profile avatars, card previews or player thumbnails.
  const photoSelector = 'a[href*="/status/"][href*="/photo/"]';
  const photoPath = /^\/(?:[^/]+|i\/web)\/status\/\d+\/photo\/\d+\/?$/;
  const photoMedia = '[data-testid="tweetPhoto"]';
  const blockedPhotoContext = '[role="dialog"], [aria-modal="true"], [data-testid="videoPlayer"]';
  const marker = 'data-moyu-compact-photo';
  const markerSelector = `[${marker}]`;
  const setting = 'compactPhotos';
  const displayFlag = 'data-moyu-compact-photos';
  let compact = typeof GM_getValue !== 'function' || GM_getValue(setting, true);
  function syncCompactSetting() {
    document.documentElement?.toggleAttribute(displayFlag, compact);
  }
  syncCompactSetting();
  if (!document.documentElement) document.addEventListener('DOMContentLoaded', syncCompactSetting, {once: true});
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('切换小缩略图 / 原尺寸', () => {
      compact = !compact;
      GM_setValue(setting, compact);
      syncCompactSetting();
    });
  }

  function isPhotoLink(link) {
    return photoPath.test(link.pathname) && !link.closest(blockedPhotoContext) &&
      (link.closest(photoMedia) || link.querySelector(photoMedia)) &&
      link.querySelector('img[src*="pbs.twimg.com/media/"], [style*="pbs.twimg.com/media/"]');
  }
  function compactArticle(article) {
    const layout = new Map();
    if (article.isConnected && article.closest(primary) && !article.closest(blockedPhotoContext)) {
      const links = [...article.querySelectorAll(photoSelector)].filter(link => link.closest(post) === article && isPhotoLink(link));
      const photoLinks = new Set(links);
      const wrappers = new Map();
      // A layout-only branch may contain known photo links and structural divs/spans,
      // never text, unrelated links, videos or controls belonging to the post.
      function classify(node) {
        if (wrappers.has(node)) return wrappers.get(node);
        let count = -1;
        if (photoLinks.has(node)) count = 1;
        else if (node.matches('div, span') && !node.matches(blockedPhotoContext) &&
            !node.matches('[role]:not([role="presentation"]), [tabindex], [contenteditable]') &&
            !Array.from(node.childNodes).some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim())) {
          const results = Array.from(node.children, classify);
          if (results.every(value => value >= 0)) count = results.reduce((a, b) => a + b, 0);
        }
        wrappers.set(node, count);
        return count;
      }
      const roots = new Set();
      for (const link of links) {
        let root = link;
        while (root.parentElement && root.parentElement !== article && classify(root.parentElement) > 0) {
          root = root.parentElement;
        }
        roots.add(root);
      }
      function mark(node, isRoot = false) {
        if (photoLinks.has(node)) { layout.set(node, 'link'); return; }
        const count = classify(node);
        if (count === 0) { layout.set(node, 'spacer'); return; }
        layout.set(node, isRoot ? 'row' : 'branch');
        for (const child of node.children) mark(child);
      }
      for (const root of roots) mark(root, true);
    }
    for (const node of article.querySelectorAll(markerSelector)) {
      if (node.closest(post) === article && !layout.has(node)) node.removeAttribute(marker);
    }
    for (const [node, value] of layout) {
      if (node.getAttribute(marker) !== value) node.setAttribute(marker, value);
    }
  }

  const dirtyPhotoArticles = new Set();
  let photoFrame = 0;
  function queuePhotoArticles(node) {
    if (!(node instanceof Element)) return;
    const nearest = node.closest(post);
    if (nearest) dirtyPhotoArticles.add(nearest);
    for (const article of node.querySelectorAll(post)) dirtyPhotoArticles.add(article);
    if (!photoFrame && dirtyPhotoArticles.size) {
      photoFrame = requestAnimationFrame(() => {
        photoFrame = 0;
        for (const article of dirtyPhotoArticles) compactArticle(article);
        dirtyPhotoArticles.clear();
      });
    }
  }
  const photoObserver = new MutationObserver(records => {
    for (const record of records) {
      const owner = (record.target instanceof Element ? record.target : record.target.parentElement)?.closest(post);
      if (owner) queuePhotoArticles(owner);
      else for (const node of record.addedNodes) queuePhotoArticles(node);
    }
  });
  photoObserver.observe(document, {
    subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ['href', 'src', 'style', 'data-testid', 'role', 'aria-modal']
  });
  queuePhotoArticles(document.documentElement);

  GM_addStyle(`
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


    /* Keep the native link/viewer. Only collapse wrappers around feed photos. */
    html[${displayFlag}] ${primary} [${marker}="row"] {
      display: flex !important;
      flex: 0 1 auto !important;
      flex-flow: row wrap !important;
      justify-content: flex-start !important;
      align-items: flex-start !important;
      gap: 4px !important;
      position: relative !important;
      box-sizing: border-box !important;
      width: max-content !important;
      max-width: 100% !important;
      height: auto !important;
      min-height: 0 !important;
      margin-top: 8px !important;
      padding: 0 !important;
      aspect-ratio: auto !important;
      overflow: visible !important;
    }
    html[${displayFlag}] ${primary} [${marker}="branch"] { display: contents !important; }
    html[${displayFlag}] ${primary} [${marker}="spacer"] { display: none !important; }
    html[${displayFlag}] ${primary} [${marker}="link"] {
      display: block !important;
      flex: 0 0 auto !important;
      position: relative !important;
      inset: auto !important;
      box-sizing: border-box !important;
      width: 96px !important;
      max-width: 100% !important;
      height: 96px !important;
      min-height: 0 !important;
      padding: 0 !important;
      margin: 0 !important;
      border-radius: 6px !important;
      overflow: hidden !important;
    }
    html[${displayFlag}] ${primary} [${marker}="link"] div:has(img[src*="pbs.twimg.com/media/"], [style*="pbs.twimg.com/media/"]),
    html[${displayFlag}] ${primary} [${marker}="link"] div[style*="pbs.twimg.com/media/"] {
      position: absolute !important;
      inset: 0 !important;
      width: 100% !important;
      height: 100% !important;
      padding: 0 !important;
      background-size: contain !important;
      background-repeat: no-repeat !important;
      background-position: center !important;
    }
    html[${displayFlag}] ${primary} [${marker}="link"] img[src*="pbs.twimg.com/media/"] {
      position: absolute !important;
      inset: 0 !important;
      width: 100% !important;
      height: 100% !important;
      object-fit: contain !important;
    }

    /* Hide the whole post, including the timeline wrapper and mixed-media thumbnails.
       :has() also matches when X mounts the media after inserting the post. */
    ${primary} [data-testid="cellInnerDiv"]:has(:is(${post}) ${videoEvidence}),
    ${primary} :is(${post}):has(${videoEvidence}) {
      display: none !important;
    }
  `);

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
    const home = homePath.test(location.pathname);
    document.documentElement?.toggleAttribute('data-moyu-home', home);
    if (!home) {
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
