// ==UserScript==
// @name         X 页面调整
// @namespace    local.moyu.x
// @version      1.4.0
// @description  专用 X 小窗只显示推荐内容流，收起帖图，黑白视频点播。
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

  const entryMarker = 'moyu-small-window';
  const windowTitleMarker = ' [摸鱼X]';
  const dedicatedWindowName = 'moyu-x-dedicated-window';
  try {
    if (location.hash === '#' + entryMarker) {
      sessionStorage.setItem(entryMarker, '1');
      window.name = dedicatedWindowName;
    }
    if (window.name !== dedicatedWindowName || sessionStorage.getItem(entryMarker) !== '1') return;
  } catch {
    return;
  }

  function markWindowTitle() {
    if (!document.title.endsWith(windowTitleMarker)) {
      document.title = (document.title || 'X') + windowTitleMarker;
    }
  }

  function watchTitle() {
    markWindowTitle();
    new MutationObserver(markWindowTitle).observe(document.head, {
      childList: true, subtree: true, characterData: true
    });
  }

  if (document.head) watchTitle();
  else document.addEventListener('DOMContentLoaded', watchTitle, { once: true });

  const primary = '[data-testid="primaryColumn"]';
  const playerSelector = '[data-testid="videoPlayer"], [data-testid="videoComponent"], [data-testid="videoAttachment"]';
  const videoAssets = '[src*="/amplify_video_thumb/"], [src*="/ext_tw_video_thumb/"], [src*="/tweet_video_thumb/"], [style*="/amplify_video_thumb/"], [style*="/ext_tw_video_thumb/"], [style*="/tweet_video_thumb/"]';
  const videoContent = `video, ${playerSelector}, ${videoAssets}, [data-testid="playButton"], [data-testid="videoPlayButton"]`;
  const photoBox = '[data-testid="tweetPhoto"], a[href*="/status/"][href*="/photo/"], [data-testid="card.layoutLarge.media"], [data-testid="card.layoutSmall.media"]';
  const videoCard = `:is(${photoBox}):has(${videoContent})`;
  const gallery = '[data-testid="ScrollSnap-SwipeableList"]';
  const postContent = 'article, [role="article"], a[href*="/status/"]:not([href*="/photo/"]), [data-testid="tweetText"], [data-testid="User-Name"], [data-testid="reply"], [data-testid="retweet"], [data-testid="like"], [data-testid="card.wrapper"], [data-testid="nestedQuotePreview"]';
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

    :is(${photoBox}):not(:has(${videoContent}), :is(${videoContent}), :is(${playerSelector}) *),
    :is(article, [role="article"]) img:not([src*="/profile_images/"], [src*="/emoji/"], [src*="/hashflags/"], [data-testid^="UserAvatar"] *, :is(${videoAssets}), :is(${playerSelector}) *, ${videoCard} *),
    :is(article, [role="article"]) [style*="pbs.twimg.com/media/"]:empty:not(:is(${playerSelector}) *, ${videoCard} *),
    :is(article, [role="article"]) ${gallery}:has(:is(${photoBox})):not(:has(${videoContent}, ${postContent})),
    :is(article, [role="article"]) div:has(${gallery} :is(${photoBox})):not(:has(${videoContent}, ${postContent})) {
      display: none !important;
    }

    video, :is(${playerSelector}) img, ${videoCard} img, :is(${videoAssets}):empty {
      filter: grayscale(1) !important;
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

  const controls = 'button, [role="button"], input, [role="slider"], a[href]';
  const playButton = '[data-testid="playButton"], [data-testid="videoPlayButton"], [aria-label="Play" i], [aria-label="播放"]';
  const intent = new WeakMap();
  const playing = new WeakSet();
  const media = unsafeWindow.HTMLMediaElement.prototype;
  const nativePlay = media.play;
  const nativePause = media.pause;

  function registerClick(event) {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const target = event.target;
    const player = target.closest(playerSelector);
    if (!player && !(target instanceof HTMLVideoElement)) return;
    if (target.closest(controls) && !target.closest(playButton)) return;

    const deadline = performance.now() + 1000;
    const video = target instanceof HTMLVideoElement ? target : player?.querySelector('video');
    if (video) intent.set(video, deadline);
    if (player) intent.set(player, deadline);
  }

  function allowPlayback(video) {
    if (playing.has(video)) return true;
    const player = video.closest(playerSelector);
    const deadline = Math.max(intent.get(video) || 0, intent.get(player) || 0);
    if (deadline <= performance.now()) return false;

    intent.delete(video);
    intent.delete(player);
    playing.add(video);
    return true;
  }

  media.play = function play() {
    if (this instanceof unsafeWindow.HTMLVideoElement && !allowPlayback(this)) {
      return unsafeWindow.Promise.reject(new unsafeWindow.DOMException('点击视频后才能播放。', 'NotAllowedError'));
    }
    return nativePlay.call(this);
  };

  window.addEventListener('click', registerClick, true);
  window.addEventListener('play', event => {
    const video = event.target;
    if (video instanceof HTMLVideoElement && !allowPlayback(video)) nativePause.call(video);
  }, true);
  for (const type of ['pause', 'ended', 'emptied']) {
    window.addEventListener(type, event => {
      if (event.target instanceof HTMLVideoElement) playing.delete(event.target);
    }, true);
  }
})();
