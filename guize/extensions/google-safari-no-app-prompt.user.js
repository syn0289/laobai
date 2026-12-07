// ==UserScript==
// @name         Google 搜索：不再提示打开 App
// @namespace    https://github.com/syn0289/laobai
// @version      1.0.0
// @updateURL    https://raw.githubusercontent.com/syn0289/laobai/main/guize/extensions/google-safari-no-app-prompt.user.js
// @downloadURL  https://raw.githubusercontent.com/syn0289/laobai/main/guize/extensions/google-safari-no-app-prompt.user.js
// @description  在 iPhone/iPad 的 Safari 中自动关闭 Google 搜索的 App 推广弹窗。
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
  const stay = /^(?:no[,]?\s*thanks|not now|continue\s+(?:in|with|on|using)\s+(?:(?:this|the|your|my)\s+)?(?:safari|(?:web\s+)?browser)|stay\s+(?:in|on)\s+(?:safari|(?:this|the)\s+browser)|(?:在\s*)?(?:safari(?:\s*(?:浏览器|瀏覽器))?|(?:网页|網頁)?(?:浏览器|瀏覽器))(?:\s*中)?\s*(?:上)?\s*(?:继续|繼續)(?:使用|搜索|搜尋)?|(?:继续|繼續)\s*(?:在|使用|用|留在)?\s*(?:safari(?:\s*(?:浏览器|瀏覽器))?|(?:网页|網頁)?(?:浏览器|瀏覽器))(?:\s*(?:中|上))?\s*(?:搜索|搜尋|瀏覽|浏览)?|(?:不用了|暂不|暫不|不了))$/iu;
  const appBrand = /google\s*(?:search\s*)?(?:app\b|應用程式|应用程序|應用|应用|アプリ)|(?:appli|aplicaci[oó]n|app)\s+google\b/iu;
  const pitch = /(?:try|search|open|use|download|get|install|switch|continue|试用|試用|尝试|嘗試|搜索|搜尋|打开|開啟|使用|下载|下載|安裝|安装|試す|開く)/iu;
  const appAction = /^(?:continue|try(?: it)?(?: now)?|open|use|download|install|get(?: the app)?|(?:continue|try|open|use|download|install|get).{0,35}(?:google|app)|继续|繼續|试用|試用|打开|開啟|使用|下载|下載|安裝|安装|(?:继续|繼續|试用|試用|尝试|嘗試|打开|開啟|使用|下载|下載|安装|安裝).{0,25}(?:google|app|应用|應用))$/iu;
  const handled = new WeakSet();
  let pending = false;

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
    if (element.matches('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], g-bottom-sheet')) return true;
    const style = getComputedStyle(element);
    if (style.position !== 'fixed') return false;
    const rect = element.getBoundingClientRect();
    return rect.width >= innerWidth * 0.55 && rect.height >= 60 && rect.bottom >= innerHeight - 120;
  }

  function closePrompt() {
    pending = false;
    if (!document.body) return;
    for (const button of document.querySelectorAll(control)) {
      if (handled.has(button) || !isStay(button) || button.matches(':disabled,[aria-disabled="true"]')) continue;
      if (!button.getClientRects().length) continue;
      // 匹配同一弹窗里的品牌、推广文案和两个操作，避免误点搜索结果。
      for (let sheet = button.parentElement, level = 0;
           sheet && sheet !== document.body && level < 13;
           sheet = sheet.parentElement, level++) {
        if (!isSheet(sheet)) continue;
        const bits = [];
        const nodes = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
        for (let node = nodes.nextNode(); node && bits.length < 120; node = nodes.nextNode()) bits.push(node.nodeValue);
        const message = normalize(bits.join(' '));
        if (!message || message.length > 1100 || !appBrand.test(message) || !pitch.test(message)) continue;
        if (![...sheet.querySelectorAll(control)].some((other) =>
          other !== button && !isStay(other) && isAppButton(other))) continue;

        // 不点击会导航到另一 URL 的链接，更不点击「打开 Google App」。
        if (button instanceof HTMLAnchorElement) {
          const href = button.getAttribute('href');
          if (href && href !== '#' && !href.startsWith('#')) continue;
        }
        handled.add(button);
        button.click();
        return;
      }
    }
  }

  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(closePrompt);
  }

  function start() {
    if (!document.body) return;
    new MutationObserver(schedule).observe(document.body, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['aria-hidden', 'aria-label', 'open', 'hidden', 'class', 'style'],
    });
    addEventListener('pageshow', schedule);
    schedule();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
