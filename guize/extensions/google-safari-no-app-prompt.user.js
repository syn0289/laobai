// ==UserScript==
// @name         Google 搜索：不再提示打开 App
// @namespace    https://github.com/syn0289/laobai
// @version      1.1.0
// @updateURL    https://raw.githubusercontent.com/syn0289/laobai/main/guize/extensions/google-safari-no-app-prompt.user.js
// @downloadURL  https://raw.githubusercontent.com/syn0289/laobai/main/guize/extensions/google-safari-no-app-prompt.user.js
// @description  在 iPhone/iPad 的 Safari 中在绘制前屏蔽 Google 搜索的 App 推广弹层，不模拟点击。
// @match        https://www.google.com/*
// @match        https://google.com/*
// @match        https://www.google.com.hk/*
// @match        https://www.google.com.tw/*
// @match        https://www.google.co.jp/*
// @match        https://www.google.co.uk/*
// @match        https://www.google.com.sg/*
// @match        https://www.google.com.au/*
// @match        https://www.google.ca/*
// @match        https://www.google.de/*
// @match        https://www.google.fr/*
// @run-at       document-start
// @noframes
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  if (!/^(?:\/|\/search\/?|\/webhp\/?|\/m\/?|\/m\/search\/?)$/.test(location.pathname)) return;
  const ua = navigator.userAgent;
  const appleTouch = /iPhone|iPad|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  if (!appleTouch || !/Safari\//i.test(ua) || /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//i.test(ua)) return;

  const control = 'button, [role="button"], a[href], input[type="button"]';
  const stay = /^(?:no[,]?\s*thanks|not now|continue\s+(?:in|with|on|using)\s+(?:(?:this|the|your|my)\s+)?(?:safari|(?:web\s+)?browser)|stay\s+(?:in|on)\s+(?:safari|(?:(?:this|the)\s+)?browser)|(?:在\s*)?(?:safari(?:\s*(?:浏览器|瀏覽器))?|(?:网页|網頁)?(?:浏览器|瀏覽器))(?:\s*中)?\s*(?:上)?\s*(?:继续|繼續)(?:使用|搜索|搜尋)?|(?:继续|繼續)\s*(?:在|使用|用|留在)?\s*(?:safari(?:\s*(?:浏览器|瀏覽器))?|(?:网页|網頁)?(?:浏览器|瀏覽器))(?:\s*(?:中|上))?\s*(?:搜索|搜尋|瀏覽|浏览)?|(?:不用了|暂不|暫不|不了))$/iu;
  const appBrand = /google\s*(?:search\s*)?(?:app\b|應用程式|应用程序|應用|应用|アプリ)|(?:appli|aplicaci[oó]n|app)\s+google\b/iu;
  const pitch = /(?:try|search|open|use|download|get|install|switch|continue|试用|試用|尝试|嘗試|搜索|搜尋|打开|開啟|使用|下载|下載|安裝|安装|試す|開く)/iu;
  const appAction = /^(?:continue|try(?: it)?(?: now)?|open|use|download|install|get(?: the app)?|(?:continue|try|open|use|download|install|get).{0,35}(?:google|app)|继续|繼續|试用|試用|打开|開啟|使用|下载|下載|安裝|安装|(?:继续|繼續|试用|試用|尝试|嘗試|打开|開啟|使用|下载|下載|安装|安裝).{0,25}(?:google|app|应用|應用))$/iu;
  const modal = 'dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], g-bottom-sheet';
  const marker = 'data-laobai-google-app-promo';
  const unlock = 'data-laobai-google-app-unlock';
  const marked = new Set();
  const scrollWasOpen = new WeakMap();
  const css = document.createElement('style');
  css.textContent = `[${marker}] { display: none !important; }
    [${unlock}] { overflow-y: auto !important; }`;

  const normalize = (value) => (value || '').replace(/[\s\u200b-\u200d\ufeff]+/gu, ' ').trim();
  const labels = (element) => [element.getAttribute('aria-label'), element.textContent, element.value]
    .map(normalize).filter(Boolean);
  const isStay = (element) => labels(element).some((label) => stay.test(label));

  function isAppButton(element) {
    if (element instanceof HTMLAnchorElement &&
        /^(?:googleapp|google|itms-apps):|apps\.apple\.com\/[^?#]*id284815942\b/i.test(element.href)) return true;
    return labels(element).some((label) => appAction.test(label));
  }

  function isSheet(element) {
    if (element.matches(modal)) return true;
    const style = getComputedStyle(element);
    if (style.position !== 'fixed') return false;
    const rect = element.getBoundingClientRect();
    return rect.width >= innerWidth * 0.55 && rect.height >= 60 && rect.bottom >= innerHeight - 120;
  }

  function readPromo(element) {
    const bits = [];
    const nodes = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = nodes.nextNode(); node && bits.length < 140; node = nodes.nextNode()) {
      bits.push(node.nodeValue);
    }
    return normalize(bits.join(' '));
  }

  function isPromo(sheet) {
    const message = readPromo(sheet);
    if (!message || message.length > 1100 || !appBrand.test(message) || !pitch.test(message)) return false;
    const buttons = [...sheet.querySelectorAll(control)];
    return buttons.some(isStay) && buttons.some(other => !isStay(other) && isAppButton(other));
  }

  function isBackdrop(node) {
    if (node.querySelector(control) || normalize(node.textContent)) return false;
    const style = getComputedStyle(node);
    if (!['fixed', 'absolute'].includes(style.position)) return false;
    const r = node.getBoundingClientRect();
    return r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.85;
  }

  function preferShell(sheet) {
    // Only include a dedicated fixed shell with no unrelated siblings.
    const parent = sheet.parentElement;
    if (!parent || parent === document.body || parent === document.documentElement ||
        getComputedStyle(parent).position !== 'fixed') return sheet;
    const r = parent.getBoundingClientRect();
    if (r.width < innerWidth * 0.9 || r.height < innerHeight * 0.85) return sheet;
    const others = [...parent.children].filter(child => child !== sheet);
    if (others.length > 2 || !others.every(isBackdrop)) return sheet;
    return parent;
  }

  function block() {
    const root = document.documentElement;
    if (root && !css.isConnected) (document.head || root).appendChild(css);
    if (!document.body) return;

    for (const sheet of marked) {
      if (sheet.isConnected && isPromo(sheet)) continue;
      sheet.removeAttribute(marker);
      marked.delete(sheet);
    }

    for (const el of [root, document.body]) {
      if (!scrollWasOpen.has(el)) {
        scrollWasOpen.set(el, !['hidden', 'clip'].includes(getComputedStyle(el).overflowY));
      }
    }

    for (const button of document.querySelectorAll(control)) {
      if (!isStay(button) || button.closest(`[${marker}]`)) continue;
      for (let sheet = button.parentElement, level = 0;
           sheet && sheet !== document.body && level < 13;
           sheet = sheet.parentElement, level++) {
        if (!isSheet(sheet) || !isPromo(sheet)) continue;
        const shell = preferShell(sheet);
        shell.setAttribute(marker, '');
        marked.add(shell);
        // A native HTML modal also makes the rest of the page inert. Release
        // that state without activating either of the promotion's controls.
        if (sheet instanceof HTMLDialogElement && sheet.open) sheet.close();
        break;
      }
    }

    const anotherModal = marked.size && [...document.querySelectorAll(modal)].some(el =>
      !el.closest(`[${marker}]`) && !el.closest('[hidden],[aria-hidden="true"]') &&
      el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
    for (const el of [root, document.body]) {
      const keepOpen = marked.size > 0 && !anotherModal && scrollWasOpen.get(el);
      if (keepOpen && !el.hasAttribute(unlock) &&
          ['hidden', 'clip'].includes(getComputedStyle(el).overflowY)) el.setAttribute(unlock, '');
      else if (!keepOpen) el.removeAttribute(unlock);
    }
  }

  // Mutation observers run before rendering. Do not wait for a frame, click,
  // or navigate; only hide the verified promo and its dedicated backdrop.
  new MutationObserver(block).observe(document, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ['aria-hidden', 'aria-label', 'aria-modal', 'open', 'hidden', 'class', 'style', 'role'],
  });
  addEventListener('pageshow', block);
  block();
})();
