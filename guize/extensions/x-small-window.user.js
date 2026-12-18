// ==UserScript==
// @name         X 页面调整
// @namespace    local.moyu.x
// @version      1.7.2
// @description  X PWA 默认显示推荐流，整条隐藏含视频的帖子，小窗按比例缩小配图、外链大封面与外框，提供原生页面刷新和手动返回顶部。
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

  const galleryLimit = 180;
  const galleryAttr = 'data-moyu-gallery';
  const gallerySelector = `[${galleryAttr}]`;
  const photoTestId = '[data-testid="tweetPhoto"]';
  const mediaImage = 'img[src*="pbs.twimg.com/media/"], [style*="pbs.twimg.com/media/"]';
  const photoUrl = /\/status\/(\d+)\/photo\/\d+\/?$/;
  const noGallery = '[role="dialog"], [aria-modal="true"], [data-testid="videoPlayer"], [data-testid="card.wrapper"]';
  const largeCover = '[data-testid="card.layoutLarge.media"]';
  const carouselSelector = '[data-testid="ScrollSnap-List"], [data-testid="ScrollSnap-SwipeableList"], [class~="snap-x"]';
  const carouselControl = '[data-testid="ScrollSnap-prevButtonWrapper"], [data-testid="ScrollSnap-nextButtonWrapper"]';
  const carouselPhoto = '[data-testid="tweetPhoto"], a[href*="/status/"][href*="/photo/"]';
  const cardWrapper = '[data-testid="card.wrapper"]';
  const enabledKey = 'fitNativePhotoGallery';
  let fitPhotos = typeof GM_getValue !== 'function' || GM_getValue(enabledKey, true);

  function resetGallery(el) {
    el.removeAttribute(galleryAttr);
    for (const field of ['w','h','zoom']) el.style.removeProperty('--moyu-gallery-' + field);
  }
  const rect = el => el.getBoundingClientRect();
  const hasArea = b => b.width > 0 && b.height > 0;
  const containsRect = (outer, inner) =>
    outer.left <= inner.left + 2 && outer.right >= inner.right - 2 &&
    outer.top <= inner.top + 2 && outer.bottom >= inner.bottom - 2;

  function scaleMediaBlock(article, root, mediaBoxes) {
    const before = rect(root);
    const beforeArticle = rect(article).height;
    const scale = Math.min(1, galleryLimit / Math.max(before.width, before.height));
    if (scale > .97 || getComputedStyle(root).position === 'absolute' || !hasArea(before)) return;
    const boxes = mediaBoxes.map(box => [box, rect(box)]);
    root.style.setProperty('--moyu-gallery-w', before.width + 'px');
    root.style.setProperty('--moyu-gallery-h', before.height + 'px');
    root.style.setProperty('--moyu-gallery-zoom', scale);
    root.setAttribute(galleryAttr, '');
    const after = rect(root);
    const articleSavings = beforeArticle - rect(article).height;
    const matchesScale = (oldSize, newSize) => Math.abs(oldSize * scale - newSize) <= 3;
    if (!matchesScale(before.width, after.width) || !matchesScale(before.height, after.height) ||
        articleSavings + 6 < before.height - after.height ||
        !boxes.every(([box, prev]) => {
          const current = rect(box);
          return containsRect(after, current) && matchesScale(prev.width, current.width) &&
            matchesScale(prev.height, current.height) &&
            matchesScale(prev.left - before.left, current.left - after.left) &&
            matchesScale(prev.top - before.top, current.top - after.top);
        })) resetGallery(root);
  }

  function fitLinkCovers(article) {
    for (const cover of article.querySelectorAll(largeCover)) {
      const card = cover.closest(cardWrapper);
      if (!card || cover.closest(post) !== article ||
          cover.closest('[role="dialog"], [aria-modal="true"]') ||
          card.querySelector('video, [data-testid="videoPlayer"], [data-testid="playButton"], [data-testid="videoComponent"]')) continue;
      const links = [cover.closest('a[href]'), ...cover.querySelectorAll('a[href]')].filter(Boolean);
      const link = links.find(el => /^https?:$/.test(el.protocol) &&
          !/^(?:[^.]+\.)*(?:x|twitter)\.com$/i.test(el.hostname));
      if (!link || !cover.querySelector('img[src], [style*="url("]')) continue;
      if (link.contains(cover)) {
        // A card-wide hit area may also wrap the unscaled source/title.
        scaleMediaBlock(article, cover, [cover]);
      } else {
        // Leave the source label (outside the media) at its regular size.
        scaleMediaBlock(article, cover, [link]);
      }
    }
  }

  function fitPhotoCarousels(article) {
    const list = [...article.querySelectorAll(carouselSelector)].filter(el =>
      el.closest(post) === article && !el.closest(noGallery) &&
      el.querySelector(carouselPhoto) &&
      !el.querySelector('video, [data-testid="videoPlayer"], [data-testid="videoComponent"]') &&
      !el.querySelector(videoEvidence) &&
      /^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowX) &&
      el.scrollWidth > el.clientWidth + 4);
    for (const scroller of list) {
      if (list.some(other => other !== scroller && scroller.contains(other))) continue;
      // Verify the viewport, not every slide: off-screen slides are intentionally clipped.
      const viewport = rect(scroller);
      let frame = scroller;
      const layoutOnly = el => {
        if (el === scroller || el.matches(carouselControl)) return true;
        return el.matches('div, span, section') &&
          !el.matches('[role]:not([role="group"],[role="region"],[role="list"],[role="presentation"])') &&
          !el.matches(cardWrapper) &&
          !Array.from(el.childNodes).some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim()) &&
          Array.from(el.children).every(layoutOnly);
      };
      for (let parent = scroller.parentElement; parent && parent !== article; parent = parent.parentElement) {
        if (!layoutOnly(parent)) break;
        const outer = rect(parent);
        if (hasArea(outer) && containsRect(outer, viewport) &&
            outer.height <= viewport.height + 32 && outer.width <= viewport.width + 32) frame = parent;
      }
      const beforeScroll = scroller.scrollWidth - scroller.clientWidth;
      scaleMediaBlock(article, frame, [scroller]);
      if (frame.hasAttribute(galleryAttr) && Math.abs((scroller.scrollWidth - scroller.clientWidth) - beforeScroll) > 8) {
        resetGallery(frame);
      }
    }
  }

  function fitArticle(article) {
    for (const el of article.querySelectorAll(gallerySelector)) {
      if (el.closest(post) === article) resetGallery(el);
    }
    if (!article.isConnected || !fitPhotos || photoUrl.test(location.pathname) ||
        !article.closest(primary) || article.closest(noGallery) || !CSS.supports('zoom', '.5')) return;

    fitLinkCovers(article);
    fitPhotoCarousels(article);
    const photos = new Map();
    for (const marker of article.querySelectorAll(photoTestId)) {
      if (marker.closest(post) !== article || marker.closest(noGallery) || marker.closest(carouselSelector)) continue;
      if (!marker.matches(mediaImage) && !marker.querySelector(mediaImage)) continue;
      const link = marker.closest('a[href]') || marker.querySelector('a[href*="/photo/"]');
      const key = link && photoUrl.exec(link.pathname)?.[1];
      if (link && !key) continue;
      const branch = link && link.contains(marker) ? link : marker;
      // Don't treat a paintless wrapper as the image; check its native photo box.
      const imageBox = hasArea(rect(marker)) ? marker :
        [...marker.querySelectorAll(mediaImage)].find(node => hasArea(rect(node)));
      if (!imageBox || !hasArea(rect(branch))) continue;
      photos.set(branch, {box: imageBox, key: key || ''});
    }
    if (!photos.size) return;

    const branches = new Map();
    function mediaOnly(node) {
      if (branches.has(node)) return branches.get(node);
      let result = null;
      if (photos.has(node)) {
        result = [photos.get(node)];
      } else if (node.matches('div, span') && !node.matches(noGallery) &&
          !node.matches('[role]:not([role="presentation"],[role="group"],[role="link"]), [tabindex]:not([role="link"]), [contenteditable]') &&
          !Array.from(node.childNodes).some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim())) {
        const children = Array.from(node.children, mediaOnly);
        if (!children.includes(null)) {
          const boxes = children.flat();
          if (new Set(boxes.map(p => p.key).filter(Boolean)).size <= 1) result = boxes;
        }
      }
      branches.set(node, result);
      return result;
    }
    const roots = new Set();
    for (const branch of photos.keys()) {
      let root = branch;
      for (let parent = root.parentElement; parent && parent !== article; parent = parent.parentElement) {
        if (!mediaOnly(parent)?.length) break;
        const bounds = rect(parent);
        if (hasArea(bounds) && mediaOnly(parent).every(p => containsRect(bounds, rect(p.box)))) root = parent;
      }
      roots.add(root);
    }

    for (const root of roots) {
      // When adjacent photos couldn't be classified as a whole gallery, don't
      // shrink individual absolute-positioned tiles and leave the old grid behind.
      if ([...roots].some(other => other !== root && (other.contains(root) ||
          (other.parentElement === root.parentElement && rect(other).top < rect(root).bottom &&
           rect(root).top < rect(other).bottom)))) continue;
      scaleMediaBlock(article, root, mediaOnly(root).map(p => p.box));
    }
  }

  const pendingPhotos = new Set();
  let photoTick = 0;
  function enqueuePhotos(node) {
    if (!(node instanceof Element)) return;
    const owner = node.closest(post);
    if (owner) pendingPhotos.add(owner);
    for (const article of node.querySelectorAll(post)) pendingPhotos.add(article);
    if (!photoTick && pendingPhotos.size) photoTick = requestAnimationFrame(() => {
      photoTick = 0;
      for (const article of pendingPhotos) fitArticle(article);
      pendingPhotos.clear();
    });
  }
  const photosObserver = new MutationObserver(records => {
    for (const rec of records) {
      const el = rec.target instanceof Element ? rec.target : rec.target.parentElement;
      const owner = el?.closest(post);
      if (owner) enqueuePhotos(owner);
      else for (const node of rec.addedNodes) enqueuePhotos(node);
    }
  });
  photosObserver.observe(document, {childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ['src', 'srcset', 'href', 'data-testid', 'role', 'aria-modal']});
  const rescanPhotos = () => enqueuePhotos(document.documentElement);
  document.addEventListener('load', e => {
    if (e.target instanceof HTMLImageElement && e.target.closest(photoTestId + ", " + largeCover)) enqueuePhotos(e.target);
  }, true);
  window.addEventListener('resize', rescanPhotos);
  window.addEventListener('popstate', rescanPhotos);
  window.navigation?.addEventListener('currententrychange', rescanPhotos);
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('切换配图小图 / 原尺寸', () => {
      fitPhotos = !fitPhotos;
      GM_setValue(enabledKey, fitPhotos);
      rescanPhotos();
    });
  }
  rescanPhotos();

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

    ${primary} ${gallerySelector} {
      zoom: var(--moyu-gallery-zoom) !important;
      box-sizing: border-box !important;
      width: var(--moyu-gallery-w) !important;
      height: var(--moyu-gallery-h) !important;
      max-width: none !important;
      max-height: none !important;
      flex: none !important;
      align-self: flex-start !important;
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
