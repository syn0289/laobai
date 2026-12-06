// ==UserScript==
// @name         X 页面调整
// @namespace    local.moyu.x
// @version      1.5.2
// @description  X PWA 只显示推荐内容流，隐藏帖图和视频，保留正文和链接。
// @match        https://x.com/*
// @match        https://twitter.com/*
// @updateURL    https://raw.githubusercontent.com/syn0289/laobai/main/guize/x-small-window.user.js
// @downloadURL  https://raw.githubusercontent.com/syn0289/laobai/main/guize/x-small-window.user.js
// @run-at       document-start
// @grant        GM_addStyle
// @grant        unsafeWindow
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  if (location.hostname !== 'x.com' && location.hostname !== 'twitter.com') return;
  if (!window.matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)').matches) return;

  const domainMarker = ' [摸鱼X域]';
  function markTitle() {
    if (!document.title.endsWith(domainMarker)) document.title = (document.title || 'X') + domainMarker;
  }

  function addWindowControls() {
    markTitle();
    new MutationObserver(markTitle).observe(document.head, { childList: true, subtree: true, characterData: true });

    const refresh = document.createElement('button');
    refresh.type = 'button';
    refresh.id = 'moyu-x-refresh';
    refresh.title = '刷新';
    refresh.setAttribute('aria-label', '刷新');
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 28 28');
    icon.setAttribute('aria-hidden', 'true');
    const arrow = document.createElementNS(icon.namespaceURI, 'path');
    arrow.setAttribute('d', 'M22 10a9 9 0 1 0 1 8M22 5v5h-5');
    icon.append(arrow);
    refresh.append(icon);
    refresh.addEventListener('click', () => location.reload());
    document.body.append(refresh);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addWindowControls, { once: true });
  else addWindowControls();

  const primary = '[data-testid="primaryColumn"]';
  const playerSelector = '[data-testid="videoPlayer"], [data-testid="videoComponent"], [data-testid="videoAttachment"]';
  const videoAssets = '[src*="/amplify_video_thumb/"], [src*="/ext_tw_video_thumb/"], [src*="/tweet_video_thumb/"], [style*="/amplify_video_thumb/"], [style*="/ext_tw_video_thumb/"], [style*="/tweet_video_thumb/"]';
  const mediaBox = `[data-testid="tweetPhoto"], [data-testid="card.layoutLarge.media"], [data-testid="card.layoutSmall.media"], ${playerSelector}`;
  const gallery = '[data-testid="ScrollSnap-SwipeableList"]';
  const postContent = 'article, [role="article"], a[href*="/status/"]:not([href*="/photo/"], [href*="/video/"]), [data-testid="tweetText"], [data-testid="User-Name"], [data-testid="reply"], [data-testid="retweet"], [data-testid="like"], [data-testid="card.wrapper"], [data-testid="nestedQuotePreview"]';
  const homeTabs = `${primary} nav [role="tablist"], ${primary} [data-testid="ScrollSnap-List"][role="tablist"]`;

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

    html[data-moyu-home] ${primary} [data-testid="TopNavBar"],
    html[data-moyu-home] ${primary} > div > div:has(nav [role="tablist"]):not(:has(article, section, [data-testid="cellInnerDiv"], [data-testid^="tweetTextarea_"])),
    html[data-moyu-home] ${primary} nav:has([role="tablist"]),
    html[data-moyu-home] ${primary} [data-testid="ScrollSnap-List"][role="tablist"],
    html[data-moyu-home] ${primary} div:has([data-testid="tweetButtonInline"]):has([data-testid^="tweetTextarea_"]):not(:has(article, section, [data-testid="cellInnerDiv"])):not(article *, [role="dialog"] *) {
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

    #moyu-x-refresh {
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
    #moyu-x-refresh:hover { background: #272727; }
    #moyu-x-refresh:active { background: #303030; }
    #moyu-x-refresh svg {
      display: block;
      width: 28px;
      height: 28px;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
      shape-rendering: geometricPrecision;
    }

    :is(video, ${mediaBox}),
    :is(article, [role="article"]) img:not([src*="/profile_images/"], [src*="/emoji/"], [src*="/hashflags/"], [data-testid^="UserAvatar"] *),
    :is(article, [role="article"]) :is([style*="pbs.twimg.com/media/"], ${videoAssets}):empty,
    :is(article, [role="article"]) a:is([href*="/photo/"], [href*="/video/"]):has(:is(${mediaBox})):not([data-testid="tweetText"] *),
    :is(article, [role="article"]) ${gallery}:has(:is(${mediaBox}, video)):not(:has(${postContent})),
    :is(article, [role="article"]) div:has(${gallery} :is(${mediaBox}, video)):not(:has(${postContent})) {
      display: none !important;
    }
  `);

  const recommendationNames = /^(为你推荐|為你推薦|为你|為你|for you|おすすめ|추천)$/i;
  const requestedTabs = new WeakSet();
  const timelineObserver = new MutationObserver(syncTimeline);

  function syncTimeline() {
    const home = /^\/home\/?$/.test(location.pathname);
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

  const media = unsafeWindow.HTMLMediaElement.prototype;
  const nativePlay = media.play;
  const nativePause = media.pause;

  media.play = function play() {
    if (this instanceof unsafeWindow.HTMLVideoElement) {
      return unsafeWindow.Promise.reject(new unsafeWindow.DOMException('X 小窗已关闭视频播放。', 'NotAllowedError'));
    }
    return nativePlay.call(this);
  };

  window.addEventListener('play', event => {
    const video = event.target;
    if (video instanceof HTMLVideoElement) nativePause.call(video);
  }, true);
  document.querySelectorAll('video').forEach(video => {
    if (!video.paused) nativePause.call(video);
  });
})();
