// ==UserScript==
// @name         双击空白处 · Google 网页双语翻译（免绑卡版）
// @namespace    local.safari.blanktap.translate.apps-script
// @version      1.3.1
// @updateURL    https://raw.githubusercontent.com/syn0289/laobai/refs/heads/main/guize/google-double-tap-chinese-only.user.js
// @downloadURL  https://raw.githubusercontent.com/syn0289/laobai/refs/heads/main/guize/google-double-tap-chinese-only.user.js
// @description  双击网页空白处只显示中文译文，再双击恢复原文。点击链接、文字、表单或滚动时不触发。
// @match        http://*/*
// @match        https://*/*
// @exclude      https://translate.google.com/*
// @exclude      https://translate.googleapis.com/*
// @noframes
// @run-at       document-idle
// @sandbox      DOM
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @connect      script.google.com
// @connect      script.googleusercontent.com
// ==/UserScript==

(() => {
  'use strict';

  // 双击后才向 Google 发送正文文本。不发送网页地址，不在磁盘保存原文。
  const KEY_NAME = 'privateGoogleTranslationService';
  const validUrl = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{15,}\/exec$/;
  const validSecret = /^[a-f0-9]{64}$/i;
  function readSettings() {
    try {
      const value = JSON.parse(GM_getValue(KEY_NAME, '{}'));
      return value && validUrl.test(value.url) && validSecret.test(value.secret) ? value : null;
    } catch (_) { return null; }
  }
  let cfg = readSettings();
  const TARGET = 'zh-CN';
  const doubleTapMs = 330;
  const doubleTapPx = 28;
  const blockSelector = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,figcaption,dd,dt,td,th,div';
  const interactive = 'a,button,input,textarea,select,label,summary,[contenteditable]:not([contenteditable="false"]),[role="button"],[role="link"],[role="textbox"],[role="menuitem"],[onclick],iframe,video,audio,canvas,svg,img';
  const skip = interactive + ',nav,footer,aside,form,pre,code,script,style,noscript,[hidden],[aria-hidden="true"],[role="navigation"],[role="menu"],[data-bt-own]';
  const mark = 'data-bt-own';
  const cache = new Map();
  const rendered = new Set();
  const originals = [];
  let active = false;
  let run = 0;
  let pending = null;
  let lastTap = null;
  let badge = null;
  let hideTimer;
  let jobs = new Set();

  function note(text, action) {
    clearTimeout(hideTimer);
    badge?.remove();
    if (!text) { badge = null; return; }
    const el = document.createElement(action ? 'button' : 'div');
    el.setAttribute(mark, '');
    el.setAttribute('role', action ? 'button' : 'status');
    if (action) el.type = 'button';
    el.textContent = text;
    el.style.cssText = 'all:initial;box-sizing:border-box;position:fixed;z-index:2147483647;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);width:max-content;max-width:85vw;padding:8px 13px;border-radius:12px;background:#202124;color:white;font:14px/1.4 -apple-system,sans-serif;text-align:center;white-space:normal;';
    if (action) el.addEventListener('click', action);
    document.body?.append(el);
    badge = el;
    if (!action) hideTimer = setTimeout(() => { if (badge === el) { el.remove(); badge = null; } }, 2400);
  }

  function hasTextAt(x, y) {
    const pos = document.caretPositionFromPoint?.(x, y);
    const range = !pos && document.caretRangeFromPoint?.(x, y);
    const n = pos?.offsetNode ?? range?.startContainer;
    const i = pos?.offset ?? range?.startOffset;
    if (!n || n.nodeType !== 3 || !n.length) return false;
    for (const index of [i - 1, i]) {
      if (index < 0 || index >= n.length || !/\S/.test(n.data[index])) continue;
      const r = document.createRange();
      r.setStart(n, index);
      r.setEnd(n, index + 1);
      for (const b of r.getClientRects()) {
        if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) return true;
      }
    }
    return false;
  }

  function isBlank(touch) {
    const x = touch.clientX, y = touch.clientY;
    if (x < 8 || x > innerWidth - 8) return false;
    const el = document.elementFromPoint(x, y);
    return Boolean(el && !el.closest(interactive + ',[data-bt-own]') &&
      !String(window.getSelection() || '').trim() && !hasTextAt(x, y));
  }

  function onStart(e) {
    pending = null;
    if (e.touches.length !== 1) { lastTap = null; return; }
    const t = e.touches[0];
    if (!isBlank(t)) { lastTap = null; return; }
    pending = { id: t.identifier, x: t.clientX, y: t.clientY, time: performance.now() };
  }

  function onMove(e) {
    if (!pending) return;
    const t = [...e.touches].find(item => item.identifier === pending.id);
    if (e.touches.length !== 1 || !t || Math.hypot(t.clientX - pending.x, t.clientY - pending.y) > 10) reset();
  }

  function reset() { pending = lastTap = null; }

  function onEnd(e) {
    if (!pending) return;
    const p = pending, now = performance.now();
    pending = null;
    const t = [...e.changedTouches].find(item => item.identifier === p.id);
    if (!t || e.touches.length || now - p.time > 260 ||
        Math.hypot(t.clientX - p.x, t.clientY - p.y) > 10 || !isBlank(t)) {
      lastTap = null; return;
    }
    if (lastTap && now - lastTap.time <= doubleTapMs &&
        Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) <= doubleTapPx) {
      lastTap = null;
      if (e.cancelable) e.preventDefault();
      toggle();
    } else lastTap = { x: t.clientX, y: t.clientY, time: now };
  }

  function normalize(text) { return text.replace(/\s+/g, ' ').trim(); }

  function ordinaryText(el) {
    if (el.closest(skip)) return '';
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        return p && !p.closest('script,style,noscript,input,textarea,select,button,pre,code,[data-bt-own],[hidden],[aria-hidden="true"]') ?
          NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    const chunks = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.data.trim()) { chunks.push(' '); continue; }
      // 不采集 display:none 的文字。
      const r = document.createRange();
      r.selectNodeContents(n);
      if (r.getClientRects().length && getComputedStyle(n.parentElement).visibility === 'visible') chunks.push(n.data);
    }
    return normalize(chunks.join(''));
  }

  function pageBlocks() {
    // 优先文章正文，找不到正文区域时向整个页面查找。
    const roots = [...document.querySelectorAll('article,main,[role="main"]')].filter(el => el.getClientRects().length && !el.closest(skip));
    const candidates = roots.filter(el => el.querySelector('p'));
    const root = candidates.find(el => el.matches('main,[role="main"]')) ||
      (candidates.length === 1 ? candidates[0] : document.body);
    if (!root) return [];
    const found = [];
    for (const el of root.querySelectorAll(blockSelector)) {
      if (!el.getClientRects().length || el.closest(skip) || el.querySelector(blockSelector)) continue;
      if (el.tagName === 'DIV' && (el.closest('p,li,td,th,blockquote') || el.querySelector('a,button'))) continue;
      const text = ordinaryText(el);
      if (text.length < 2 || !/\p{L}/u.test(text) || /^https?:\/\/\S+$/.test(text)) continue;
      const han = (text.match(/\p{Script=Han}/gu) || []).length;
      const kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text);
      const letters = (text.match(/\p{L}/gu) || []).length;
      if (!kana && han / letters > 0.85) continue;
      found.push({ el, text });
    }
    return found;
  }

  function splitText(text) {
    const points = [...text], result = [];
    for (let i = 0; i < points.length;) {
      let end = Math.min(i + 480, points.length);
      if (end < points.length) {
        for (let k = end - 1; k > i + 240; k--) {
          if (/[\s。！？.!?]/.test(points[k])) { end = k + 1; break; }
        }
      }
      result.push(points.slice(i, end).join('').trim());
      i = end;
    }
    return result.filter(Boolean);
  }

  function requestGoogle(texts, token) {
    return new Promise((resolve, reject) => {
      if (token !== run || !cfg) return reject({cancelled:true});
      const job = { handle:null, cancel:() => { reject({cancelled:true}); try { job.handle?.abort?.(); } catch (_) {} } };
      const done = (fn, value) => { jobs.delete(job); fn(value); };
      jobs.add(job);
      try {
        job.handle = GM_xmlhttpRequest({
          method:'POST', url:cfg.url, data:JSON.stringify({ secret:cfg.secret, texts }),
          headers:{'Content-Type':'text/plain;charset=UTF-8'},
          anonymous:true, timeout:35000,
          onload(r) {
            if (r.status !== 200) return done(reject, {code:'HTTP_' + r.status});
            let body;
            try { body = JSON.parse(r.responseText); } catch (_) { return done(reject,{code:'NOT_JSON'}); }
            if (!body?.ok) return done(reject,{code:body?.error || 'INVALID_RESPONSE'});
            const answers = body.translations;
            if (!Array.isArray(answers) || answers.length !== texts.length || answers.some(v => typeof v !== 'string' || !v.trim())) {
              return done(reject,{code:'INVALID_RESPONSE'});
            }
            done(resolve, answers);
          },
          onerror() { done(reject,{code:'NETWORK'}); },
          ontimeout() { done(reject,{code:'TIMEOUT'}); },
          onabort() { done(reject,{cancelled:true}); }
        });
      } catch (_) { done(reject,{code:'NETWORK'}); }
    });
  }

  function cachePut(text, result) {
    if (cache.size >= 1000) cache.delete(cache.keys().next().value);
    cache.set(text, result);
  }

  function show(el, original, translated) {
    if (!el.isConnected || !translated.trim() || normalize(original) === normalize(translated)) return;
    const span = document.createElement('span');
    span.setAttribute(mark, '');
    span.lang = TARGET;
    span.textContent = translated;
    // 保留段落容器、字号与布局。不销毁原节点，恢复时原来的链接和样式都在。
    for (const node of [...el.childNodes]) {
      if (node.nodeType === 1 && !node.hasAttribute(mark) && node.style) {
        const display = node.style.getPropertyValue('display');
        const priority = node.style.getPropertyPriority('display');
        node.style.setProperty('display', 'none', 'important');
        originals.push(() => {
          if (node.parentNode !== el || node.style.getPropertyValue('display') !== 'none' ||
              node.style.getPropertyPriority('display') !== 'important') return;
          if (display) node.style.setProperty('display', display, priority);
          else node.style.removeProperty('display');
        });
      } else if (node.nodeType === 3 && node.data.trim()) {
        const wrapper = document.createElement('span');
        wrapper.setAttribute(mark, '');
        wrapper.hidden = true;
        wrapper.style.setProperty('display', 'none', 'important');
        node.before(wrapper);
        wrapper.append(node);
        originals.push(() => {
          if (wrapper.parentNode === el && node.parentNode === wrapper) wrapper.replaceWith(node);
          else wrapper.remove();
        });
      }
    }
    el.prepend(span);
    rendered.add(span);
  }

  function stop() {
    active = false;
    run++;
    for (const job of [...jobs]) job.cancel();
    jobs.clear();
    for (const el of rendered) el.remove();
    rendered.clear();
    for (const restore of originals.splice(0)) restore();
    note('');
  }

  async function start() {
    cfg = readSettings();
    if (!cfg) { note('请先在篡改猴设置 Google 翻译地址和口令'); return; }
    const token = ++run;
    active = true;
    const blocks = pageBlocks();
    if (!blocks.length) { active = false; note('没找到需要翻译的正文'); return; }
    note('正在翻译网页…');
    // 从当前视口开始，然后覆盖本页已加载的正文，不会自动加载无限滚动内容。
    blocks.sort((a, b) => {
      const weight = el => {
        const r = el.getBoundingClientRect();
        return r.bottom < 0 ? -r.bottom : Math.max(0, r.top - innerHeight);
      };
      return weight(a.el) - weight(b.el);
    });
    const byText = new Map();
    for (const b of blocks) {
      if (!byText.has(b.text)) byText.set(b.text, []);
      byText.get(b.text).push(b.el);
    }
    const work = [];
    for (const [text, elements] of byText) {
      if (cache.has(text)) for (const el of elements) show(el, text, cache.get(text));
      else {
        const parts = splitText(text);
        const task = { text, elements, answers:new Array(parts.length), pending:parts.length };
        parts.forEach((part, i) => work.push({part, i, task}));
      }
    }
    try {
      for (let i = 0; i < work.length; i += 8) {
        if (token !== run) return;
        const batch = work.slice(i, i + 8);
        const values = await requestGoogle(batch.map(b => b.part), token);
        if (token !== run) return;
        batch.forEach(({i, task}, index) => {
          task.answers[i] = values[index].trim();
          if (--task.pending) return;
          const renderedText = task.answers.join(' ');
          cachePut(task.text, renderedText);
          for (const el of task.elements) show(el, task.text, renderedText);
        });
      }
      if (token === run) note('翻译完成，再双击恢复原文');
    } catch (error) {
      if (token !== run || error?.cancelled) return;
      const code = error?.code;
      const label = code === 'BAD_SECRET' ? '口令不匹配，请在篡改猴重新设置' :
        code === 'QUOTA' ? 'Google 今日额度已用完' :
        code === 'NOT_JSON' || code === 'HTTP_401' || code === 'HTTP_403' ? '请检查部署访问权限是否设为「任何人」' :
        code === 'HTTP_404' ? '翻译地址不存在，请核对 /exec 链接' :
        code === 'TIMEOUT' ? 'Google 翻译超时，点此重试' : 'Google 翻译未完成，点此重试';
      note(label, () => { stop(); void start(); });
    }
  }

  function toggle() { if (active) stop(); else void start(); }
  document.addEventListener('touchstart', onStart, { passive: true });
  document.addEventListener('touchmove', onMove, { passive: true });
  document.addEventListener('touchcancel', reset, { passive: true });
  document.addEventListener('touchend', onEnd, { passive: false });
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('翻译整页 / 恢复原文', toggle);
    GM_registerMenuCommand('设置 Google 翻译地址和口令', () => {
      if (location.origin !== 'https://example.com') {
        note('请在 Safari 打开 https://example.com 后再设置');
        return;
      }
      const url = window.prompt('粘贴你部署的 Google Apps Script 网页应用网址（以 /exec 结尾）', '');
      if (url === null) return;
      if (!validUrl.test(url.trim())) { note('网址不对，必须是 Google Apps Script 的 /exec 地址'); return; }
      const secret = window.prompt('粘贴运行 setupOnce 时显示的口令（不含 PASSPHRASE=）', '');
      if (secret === null) return;
      if (!validSecret.test(secret.trim())) { note('口令格式不对，请复制等号后的全部字符'); return; }
      stop();
      cache.clear();
      cfg = {url:url.trim(),secret:secret.trim()};
      GM_setValue(KEY_NAME, JSON.stringify(cfg));
      note('翻译设置已保存。回英文网页刷新，再双击空白处');
    });
    GM_registerMenuCommand('清除 Google 翻译设置', () => {
      if (location.origin !== 'https://example.com' || !window.confirm('清除 Google 翻译地址和口令？')) return;
      stop(); cache.clear(); cfg = null; GM_deleteValue(KEY_NAME);
      note('已清除 Google 翻译设置');
    });
  }
})();
// ==UserScript==
// @name         双击空白处 · Google 网页双语翻译（免绑卡版）
// @namespace    local.safari.blanktap.translate.apps-script
// @version      1.3.1
// @updateURL    https://raw.githubusercontent.com/syn0289/laobai/refs/heads/main/guize/google-double-tap-chinese-only.user.js
// @downloadURL  https://raw.githubusercontent.com/syn0289/laobai/refs/heads/main/guize/google-double-tap-chinese-only.user.js
// @description  双击网页空白处只显示中文译文，再双击恢复原文。点击链接、文字、表单或滚动时不触发。
// @match        http://*/*
// @match        https://*/*
// @exclude      https://translate.google.com/*
// @exclude      https://translate.googleapis.com/*
// @noframes
// @run-at       document-idle
// @sandbox      DOM
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @connect      script.google.com
// @connect      script.googleusercontent.com
// ==/UserScript==

(() => {
  'use strict';

  // 双击后才向 Google 发送正文文本。不发送网页地址，不在磁盘保存原文。
  const KEY_NAME = 'privateGoogleTranslationService';
  const validUrl = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{15,}\/exec$/;
  const validSecret = /^[a-f0-9]{64}$/i;
  function readSettings() {
    try {
      const value = JSON.parse(GM_getValue(KEY_NAME, '{}'));
      return value && validUrl.test(value.url) && validSecret.test(value.secret) ? value : null;
    } catch (_) { return null; }
  }
  let cfg = readSettings();
  const TARGET = 'zh-CN';
  const doubleTapMs = 330;
  const doubleTapPx = 28;
  const blockSelector = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,figcaption,dd,dt,td,th,div';
  const interactive = 'a,button,input,textarea,select,label,summary,[contenteditable]:not([contenteditable="false"]),[role="button"],[role="link"],[role="textbox"],[role="menuitem"],[onclick],iframe,video,audio,canvas,svg,img';
  const skip = interactive + ',nav,footer,aside,form,pre,code,script,style,noscript,[hidden],[aria-hidden="true"],[role="navigation"],[role="menu"],[data-bt-own]';
  const mark = 'data-bt-own';
  const cache = new Map();
  const rendered = new Set();
  const originals = [];
  let active = false;
  let run = 0;
  let pending = null;
  let lastTap = null;
  let badge = null;
  let hideTimer;
  let jobs = new Set();

  function note(text, action) {
    clearTimeout(hideTimer);
    badge?.remove();
    if (!text) { badge = null; return; }
    const el = document.createElement(action ? 'button' : 'div');
    el.setAttribute(mark, '');
    el.setAttribute('role', action ? 'button' : 'status');
    if (action) el.type = 'button';
    el.textContent = text;
    el.style.cssText = 'all:initial;box-sizing:border-box;position:fixed;z-index:2147483647;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);width:max-content;max-width:85vw;padding:8px 13px;border-radius:12px;background:#202124;color:white;font:14px/1.4 -apple-system,sans-serif;text-align:center;white-space:normal;';
    if (action) el.addEventListener('click', action);
    document.body?.append(el);
    badge = el;
    if (!action) hideTimer = setTimeout(() => { if (badge === el) { el.remove(); badge = null; } }, 2400);
  }

  function hasTextAt(x, y) {
    const pos = document.caretPositionFromPoint?.(x, y);
    const range = !pos && document.caretRangeFromPoint?.(x, y);
    const n = pos?.offsetNode ?? range?.startContainer;
    const i = pos?.offset ?? range?.startOffset;
    if (!n || n.nodeType !== 3 || !n.length) return false;
    for (const index of [i - 1, i]) {
      if (index < 0 || index >= n.length || !/\S/.test(n.data[index])) continue;
      const r = document.createRange();
      r.setStart(n, index);
      r.setEnd(n, index + 1);
      for (const b of r.getClientRects()) {
        if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) return true;
      }
    }
    return false;
  }

  function isBlank(touch) {
    const x = touch.clientX, y = touch.clientY;
    if (x < 8 || x > innerWidth - 8) return false;
    const el = document.elementFromPoint(x, y);
    return Boolean(el && !el.closest(interactive + ',[data-bt-own]') &&
      !String(window.getSelection() || '').trim() && !hasTextAt(x, y));
  }

  function onStart(e) {
    pending = null;
    if (e.touches.length !== 1) { lastTap = null; return; }
    const t = e.touches[0];
    if (!isBlank(t)) { lastTap = null; return; }
    pending = { id: t.identifier, x: t.clientX, y: t.clientY, time: performance.now() };
  }

  function onMove(e) {
    if (!pending) return;
    const t = [...e.touches].find(item => item.identifier === pending.id);
    if (e.touches.length !== 1 || !t || Math.hypot(t.clientX - pending.x, t.clientY - pending.y) > 10) reset();
  }

  function reset() { pending = lastTap = null; }

  function onEnd(e) {
    if (!pending) return;
    const p = pending, now = performance.now();
    pending = null;
    const t = [...e.changedTouches].find(item => item.identifier === p.id);
    if (!t || e.touches.length || now - p.time > 260 ||
        Math.hypot(t.clientX - p.x, t.clientY - p.y) > 10 || !isBlank(t)) {
      lastTap = null; return;
    }
    if (lastTap && now - lastTap.time <= doubleTapMs &&
        Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) <= doubleTapPx) {
      lastTap = null;
      if (e.cancelable) e.preventDefault();
      toggle();
    } else lastTap = { x: t.clientX, y: t.clientY, time: now };
  }

  function normalize(text) { return text.replace(/\s+/g, ' ').trim(); }

  function ordinaryText(el) {
    if (el.closest(skip)) return '';
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        return p && !p.closest('script,style,noscript,input,textarea,select,button,pre,code,[data-bt-own],[hidden],[aria-hidden="true"]') ?
          NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    const chunks = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.data.trim()) { chunks.push(' '); continue; }
      // 不采集 display:none 的文字。
      const r = document.createRange();
      r.selectNodeContents(n);
      if (r.getClientRects().length && getComputedStyle(n.parentElement).visibility === 'visible') chunks.push(n.data);
    }
    return normalize(chunks.join(''));
  }

  function pageBlocks() {
    // 优先文章正文，找不到正文区域时向整个页面查找。
    const roots = [...document.querySelectorAll('article,main,[role="main"]')].filter(el => el.getClientRects().length && !el.closest(skip));
    const candidates = roots.filter(el => el.querySelector('p'));
    const root = candidates.find(el => el.matches('main,[role="main"]')) ||
      (candidates.length === 1 ? candidates[0] : document.body);
    if (!root) return [];
    const found = [];
    for (const el of root.querySelectorAll(blockSelector)) {
      if (!el.getClientRects().length || el.closest(skip) || el.querySelector(blockSelector)) continue;
      if (el.tagName === 'DIV' && (el.closest('p,li,td,th,blockquote') || el.querySelector('a,button'))) continue;
      const text = ordinaryText(el);
      if (text.length < 2 || !/\p{L}/u.test(text) || /^https?:\/\/\S+$/.test(text)) continue;
      const han = (text.match(/\p{Script=Han}/gu) || []).length;
      const kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text);
      const letters = (text.match(/\p{L}/gu) || []).length;
      if (!kana && han / letters > 0.85) continue;
      found.push({ el, text });
    }
    return found;
  }

  function splitText(text) {
    const points = [...text], result = [];
    for (let i = 0; i < points.length;) {
      let end = Math.min(i + 480, points.length);
      if (end < points.length) {
        for (let k = end - 1; k > i + 240; k--) {
          if (/[\s。！？.!?]/.test(points[k])) { end = k + 1; break; }
        }
      }
      result.push(points.slice(i, end).join('').trim());
      i = end;
    }
    return result.filter(Boolean);
  }

  function requestGoogle(texts, token) {
    return new Promise((resolve, reject) => {
      if (token !== run || !cfg) return reject({cancelled:true});
      const job = { handle:null, cancel:() => { reject({cancelled:true}); try { job.handle?.abort?.(); } catch (_) {} } };
      const done = (fn, value) => { jobs.delete(job); fn(value); };
      jobs.add(job);
      try {
        job.handle = GM_xmlhttpRequest({
          method:'POST', url:cfg.url, data:JSON.stringify({ secret:cfg.secret, texts }),
          headers:{'Content-Type':'text/plain;charset=UTF-8'},
          anonymous:true, timeout:35000,
          onload(r) {
            if (r.status !== 200) return done(reject, {code:'HTTP_' + r.status});
            let body;
            try { body = JSON.parse(r.responseText); } catch (_) { return done(reject,{code:'NOT_JSON'}); }
            if (!body?.ok) return done(reject,{code:body?.error || 'INVALID_RESPONSE'});
            const answers = body.translations;
            if (!Array.isArray(answers) || answers.length !== texts.length || answers.some(v => typeof v !== 'string' || !v.trim())) {
              return done(reject,{code:'INVALID_RESPONSE'});
            }
            done(resolve, answers);
          },
          onerror() { done(reject,{code:'NETWORK'}); },
          ontimeout() { done(reject,{code:'TIMEOUT'}); },
          onabort() { done(reject,{cancelled:true}); }
        });
      } catch (_) { done(reject,{code:'NETWORK'}); }
    });
  }

  function cachePut(text, result) {
    if (cache.size >= 1000) cache.delete(cache.keys().next().value);
    cache.set(text, result);
  }

  function show(el, original, translated) {
    if (!el.isConnected || !translated.trim() || normalize(original) === normalize(translated)) return;
    const span = document.createElement('span');
    span.setAttribute(mark, '');
    span.lang = TARGET;
    span.textContent = translated;
    // 保留段落容器、字号与布局。不销毁原节点，恢复时原来的链接和样式都在。
    for (const node of [...el.childNodes]) {
      if (node.nodeType === 1 && !node.hasAttribute(mark) && node.style) {
        const display = node.style.getPropertyValue('display');
        const priority = node.style.getPropertyPriority('display');
        node.style.setProperty('display', 'none', 'important');
        originals.push(() => {
          if (node.parentNode !== el || node.style.getPropertyValue('display') !== 'none' ||
              node.style.getPropertyPriority('display') !== 'important') return;
          if (display) node.style.setProperty('display', display, priority);
          else node.style.removeProperty('display');
        });
      } else if (node.nodeType === 3 && node.data.trim()) {
        const wrapper = document.createElement('span');
        wrapper.setAttribute(mark, '');
        wrapper.hidden = true;
        wrapper.style.setProperty('display', 'none', 'important');
        node.before(wrapper);
        wrapper.append(node);
        originals.push(() => {
          if (wrapper.parentNode === el && node.parentNode === wrapper) wrapper.replaceWith(node);
          else wrapper.remove();
        });
      }
    }
    el.prepend(span);
    rendered.add(span);
  }

  function stop() {
    active = false;
    run++;
    for (const job of [...jobs]) job.cancel();
    jobs.clear();
    for (const el of rendered) el.remove();
    rendered.clear();
    for (const restore of originals.splice(0)) restore();
    note('');
  }

  async function start() {
    cfg = readSettings();
    if (!cfg) { note('请先在篡改猴设置 Google 翻译地址和口令'); return; }
    const token = ++run;
    active = true;
    const blocks = pageBlocks();
    if (!blocks.length) { active = false; note('没找到需要翻译的正文'); return; }
    note('正在翻译网页…');
    // 从当前视口开始，然后覆盖本页已加载的正文，不会自动加载无限滚动内容。
    blocks.sort((a, b) => {
      const weight = el => {
        const r = el.getBoundingClientRect();
        return r.bottom < 0 ? -r.bottom : Math.max(0, r.top - innerHeight);
      };
      return weight(a.el) - weight(b.el);
    });
    const byText = new Map();
    for (const b of blocks) {
      if (!byText.has(b.text)) byText.set(b.text, []);
      byText.get(b.text).push(b.el);
    }
    const work = [];
    for (const [text, elements] of byText) {
      if (cache.has(text)) for (const el of elements) show(el, text, cache.get(text));
      else {
        const parts = splitText(text);
        const task = { text, elements, answers:new Array(parts.length), pending:parts.length };
        parts.forEach((part, i) => work.push({part, i, task}));
      }
    }
    try {
      for (let i = 0; i < work.length; i += 8) {
        if (token !== run) return;
        const batch = work.slice(i, i + 8);
        const values = await requestGoogle(batch.map(b => b.part), token);
        if (token !== run) return;
        batch.forEach(({i, task}, index) => {
          task.answers[i] = values[index].trim();
          if (--task.pending) return;
          const renderedText = task.answers.join(' ');
          cachePut(task.text, renderedText);
          for (const el of task.elements) show(el, task.text, renderedText);
        });
      }
      if (token === run) note('翻译完成，再双击恢复原文');
    } catch (error) {
      if (token !== run || error?.cancelled) return;
      const code = error?.code;
      const label = code === 'BAD_SECRET' ? '口令不匹配，请在篡改猴重新设置' :
        code === 'QUOTA' ? 'Google 今日额度已用完' :
        code === 'NOT_JSON' || code === 'HTTP_401' || code === 'HTTP_403' ? '请检查部署访问权限是否设为「任何人」' :
        code === 'HTTP_404' ? '翻译地址不存在，请核对 /exec 链接' :
        code === 'TIMEOUT' ? 'Google 翻译超时，点此重试' : 'Google 翻译未完成，点此重试';
      note(label, () => { stop(); void start(); });
    }
  }

  function toggle() { if (active) stop(); else void start(); }
  document.addEventListener('touchstart', onStart, { passive: true });
  document.addEventListener('touchmove', onMove, { passive: true });
  document.addEventListener('touchcancel', reset, { passive: true });
  document.addEventListener('touchend', onEnd, { passive: false });
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('翻译整页 / 恢复原文', toggle);
    GM_registerMenuCommand('设置 Google 翻译地址和口令', () => {
      if (location.origin !== 'https://example.com') {
        note('请在 Safari 打开 https://example.com 后再设置');
        return;
      }
      const url = window.prompt('粘贴你部署的 Google Apps Script 网页应用网址（以 /exec 结尾）', '');
      if (url === null) return;
      if (!validUrl.test(url.trim())) { note('网址不对，必须是 Google Apps Script 的 /exec 地址'); return; }
      const secret = window.prompt('粘贴运行 setupOnce 时显示的口令（不含 PASSPHRASE=）', '');
      if (secret === null) return;
      if (!validSecret.test(secret.trim())) { note('口令格式不对，请复制等号后的全部字符'); return; }
      stop();
      cache.clear();
      cfg = {url:url.trim(),secret:secret.trim()};
      GM_setValue(KEY_NAME, JSON.stringify(cfg));
      note('翻译设置已保存。回英文网页刷新，再双击空白处');
    });
    GM_registerMenuCommand('清除 Google 翻译设置', () => {
      if (location.origin !== 'https://example.com' || !window.confirm('清除 Google 翻译地址和口令？')) return;
      stop(); cache.clear(); cfg = null; GM_deleteValue(KEY_NAME);
      note('已清除 Google 翻译设置');
    });
  }
})();
