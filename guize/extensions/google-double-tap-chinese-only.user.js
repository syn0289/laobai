// ==UserScript==
// @name         双击空白处 · Google 网页双语翻译（免绑卡版）
// @namespace    local.safari.blanktap.translate.apps-script
// @version      1.4.0
// @updateURL    https://raw.githubusercontent.com/syn0289/laobai/main/guize/extensions/google-double-tap-chinese-only.user.js
// @downloadURL  https://raw.githubusercontent.com/syn0289/laobai/main/guize/extensions/google-double-tap-chinese-only.user.js
// @description  双击空白处翻正文；从翻译菜单补翻网页按钮、菜单和表单标签。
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

  // 手动触发后才向 Google 发送选中的正文或界面文字。不发送网页地址，不在磁盘保存原文。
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
  const doubleTapMs = 480;
  const doubleTapPx = 44;
  const maxTapMovePx = 16;
  const maxTapDurationMs = 380;
  const blockSelector = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,figcaption,dd,dt,td,th,div';
  const interactive = 'a,button,input,textarea,select,label,summary,[contenteditable]:not([contenteditable="false"]),[role="button"],[role="link"],[role="textbox"],[role="menuitem"],[onclick],iframe,video,audio,canvas,svg,img';
  const skip = interactive + ',nav,footer,aside,form,pre,code,script,style,noscript,[hidden],[aria-hidden="true"],[role="navigation"],[role="menu"],[data-bt-own]';
  const mark = 'data-bt-own';
  const cache = new Map();
  const rendered = new Set();
  let uiChanges = 0;
  let activeMode = 'body';
  const originals = [];
  let active = false;
  let busy = false;
  let firstVisibleAt = null;
  let lastToggleAt = -Infinity;
  let run = 0;
  let pending = null;
  let lastTap = null;
  let badge = null;
  let hideTimer;
  let jobs = new Set();
  let floatingButton = null;
  const BUTTON_KEY = 'showFloatingTranslateButton';
  const BUTTON_LAYOUT_KEY = 'floatingTranslateButtonLayout';
  const DEFAULT_LAYOUT = Object.freeze({ size:56, bottom:110, side:'right', showCompletion:false });
  let layoutPanel = null;

  function note(text, action, sticky = false) {
    syncButton();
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
    if (!action && !sticky) hideTimer = setTimeout(() => { if (badge === el) { el.remove(); badge = null; } }, 2400);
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
    if (x < 5 || x > innerWidth - 5) return false;
    const el = document.elementFromPoint(x, y);
    return Boolean(el && !el.closest(interactive + ',[data-bt-own]') &&
      !String(window.getSelection() || '').trim() && !hasTextAt(x, y));
  }

  function onStart(e) {
    pending = null;
    if (e.touches.length !== 1) { lastTap = null; return; }
    const t = e.touches[0];
    // 在抬手时只判断一次落点，避免轻微手指漂移导致重复判定。
    pending = {
      id:t.identifier, x:t.clientX, y:t.clientY, time:performance.now(),
      sx:window.scrollX, sy:window.scrollY
    };
  }

  function onMove(e) {
    if (!pending) return;
    const t = Array.from(e.touches).find(item => item.identifier === pending.id);
    if (e.touches.length !== 1 || !t || Math.hypot(t.clientX - pending.x, t.clientY - pending.y) > maxTapMovePx) reset();
  }

  function reset() { pending = lastTap = null; }

  function onEnd(e) {
    if (!pending) return;
    const p = pending, now = performance.now();
    pending = null;
    const t = Array.from(e.changedTouches).find(item => item.identifier === p.id);
    if (!t || e.touches.length || now - p.time > maxTapDurationMs ||
        Math.hypot(t.clientX - p.x, t.clientY - p.y) > maxTapMovePx ||
        Math.hypot(window.scrollX - p.sx, window.scrollY - p.sy) > 6 || !isBlank(t)) {
      lastTap = null; return;
    }
    if (lastTap && p.time - lastTap.time <= doubleTapMs &&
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
      const rect = el.getBoundingClientRect();
      const distance = rect.bottom < 0 ? -rect.bottom : Math.max(0, rect.top - innerHeight);
      found.push({ el, text, distance });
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

  // 界面模式只改文字，不重建按钮、链接或表单控件。不读取输入内容。
  function interfaceBlocks() {
    const root = document.body;
    if (!root) return [];
    const ignore = 'script,style,noscript,svg,canvas,pre,code,[contenteditable],[translate="no"],.notranslate,[hidden],[aria-hidden="true"],[' + mark + ']';
    const selector = 'button,a[href],label,legend,summary,option[value],h1,h2,h3,h4,h5,h6,nav,header,footer,dialog,th,[role="button"],[role="tab"],[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="navigation"],[role="heading"],[role="dialog"],[role="toolbar"]';
    const found = [], seen = new WeakSet();
    function visible(el) {
      return Boolean(el?.getClientRects().length && getComputedStyle(el).visibility === 'visible');
    }
    function add(el, original, current, write) {
      const text = normalize(original);
      if (text.length < 2 || text.length > 320 || !/\p{L}/u.test(text) ||
          /^(?:https?:\/\/|www\.)/i.test(text) || /^[\w.+-]+@[\w.-]+$/u.test(text)) return;
      const han = (text.match(/\p{Script=Han}/gu) || []).length;
      if (han && !/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text) &&
          han / (text.match(/\p{L}/gu) || []).length > 0.85) return;
      const rect = el.getBoundingClientRect();
      const distance = rect.bottom < 0 ? -rect.bottom : Math.max(0, rect.top - innerHeight);
      found.push({ text, distance, apply(translated) {
        if (!el.isConnected || current() !== original || normalize(translated) === text) return;
        const next = original.match(/^\s*/)[0] + translated.trim() + original.match(/\s*$/)[0];
        if (!next.trim()) return;
        write(next);
        uiChanges++;
        originals.push(() => { if (el.isConnected && current() === next) write(original); });
      } });
    }
    for (const el of root.querySelectorAll(selector)) {
      const option = el.matches('option[value]');
      const display = option ? el.closest('select') : el;
      if (!visible(display) || display.closest(ignore) ||
          (option && el.matches('[hidden],[aria-hidden="true"]'))) continue;
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walk.nextNode(); node; node = walk.nextNode()) {
        const p = node.parentElement;
        if (seen.has(node) || (!option && (!visible(p) || p.closest(ignore))) ||
            !p || p.closest(selector) !== el) continue;
        seen.add(node);
        add(display, node.data, () => node.isConnected && el.contains(node) ? node.data : null, next => { node.data = next; });
      }
    }
    for (const el of root.querySelectorAll('input[placeholder],textarea[placeholder]')) {
      // 只翻提示文字，不读 value，不处理密码或验证码字段。
      if (!visible(el) || el.closest(ignore) ||
          el.matches('input[type="password"],[autocomplete="one-time-code"]')) continue;
      add(el, el.getAttribute('placeholder'), () => el.getAttribute('placeholder'),
          next => el.setAttribute('placeholder', next));
    }
    found.sort((a, b) => a.distance - b.distance);
    return found.slice(0, 240);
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
    busy = false;
    firstVisibleAt = null;
    run++;
    for (const job of [...jobs]) job.cancel();
    jobs.clear();
    for (const el of rendered) el.remove();
    rendered.clear();
    uiChanges = 0;
    for (const restore of originals.splice(0)) restore();
    note('');
  }

  async function queueBatches(work, token, applyBatch) {
    // 首批只送两个文本片段，余下每批最多八个。至多两批同时进行。
    const batches = work.length ? [work.slice(0, 2)] : [];
    for (let i = 2; i < work.length; i += 8) batches.push(work.slice(i, i + 8));
    let next = 0, failure, failed = false;
    async function worker() {
      while (!failed && token === run && next < batches.length) {
        const batch = batches[next++];
        try {
          const values = await requestGoogle(batch.map(b => b.part), token);
          if (token !== run) return;
          applyBatch(batch, values);
        } catch (error) {
          if (token !== run || error?.cancelled) return;
          if (!failed) { failed = true; failure = error; }
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(2, batches.length) }, () => worker()));
    if (failed) throw failure;
  }

  async function start(mode = 'body') {
    cfg = readSettings();
    if (!cfg) { note('请先在篡改猴设置 Google 翻译地址和口令'); return; }
    const token = ++run;
    activeMode = mode;
    active = true;
    busy = true;
    firstVisibleAt = null;
    const isUI = mode === 'ui';
    note(isUI ? '正在翻译网页界面…' : '正在翻译眼前的内容…', null, true);
    // 让 Safari 有机会先绘制反馈，再整理本页正文。
    await new Promise(resolve => {
      let timer;
      const resume = () => { clearTimeout(timer); resolve(); };
      timer = setTimeout(resume, 36);
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(resume));
    });
    if (token !== run) return;
    const blocks = isUI ? interfaceBlocks() : pageBlocks();
    if (!blocks.length) { active = false; busy = false; note(isUI ? '没找到需要翻译的界面文字' : '没找到需要翻译的正文'); return; }
    const apply = (el, original, translated) => isUI ? el.apply(translated) : show(el, original, translated);
    const hasChanges = () => rendered.size > 0 || uiChanges > 0;
    blocks.sort((a, b) => a.distance - b.distance);
    const byText = new Map();
    for (const b of blocks) {
      if (!byText.has(b.text)) byText.set(b.text, []);
      byText.get(b.text).push(isUI ? b : b.el);
    }
    const work = [];
    for (const [text, elements] of byText) {
      if (cache.has(text)) {
        for (const el of elements) apply(el, text, cache.get(text));
        if (hasChanges() && firstVisibleAt === null) { firstVisibleAt = performance.now(); note(''); }
      }
      else {
        const parts = splitText(text);
        const task = { text, elements, answers:new Array(parts.length), pending:parts.length };
        parts.forEach((part, i) => work.push({part, i, task}));
      }
    }
    try {
      await queueBatches(work, token, (batch, values) => {
        batch.forEach(({i, task}, index) => {
          task.answers[i] = values[index].trim();
          if (--task.pending) return;
          const renderedText = task.answers.join(' ');
          cachePut(task.text, renderedText);
          for (const el of task.elements) apply(el, task.text, renderedText);
          if (hasChanges() && firstVisibleAt === null) { firstVisibleAt = performance.now(); note(''); }
        });
      });
      if (token === run) finishTranslation();
    } catch (error) {
      if (token !== run || error?.cancelled) return;
      busy = false;
      if (!hasChanges()) active = false;
      const code = error?.code;
      const label = code === 'BAD_SECRET' ? '口令不匹配，请在篡改猴重新设置' :
        code === 'QUOTA' ? 'Google 今日额度已用完' :
        code === 'NOT_JSON' || code === 'HTTP_401' || code === 'HTTP_403' ? '请检查部署访问权限是否设为「任何人」' :
        code === 'HTTP_404' ? '翻译地址不存在，请核对 /exec 链接' :
        code === 'TIMEOUT' ? 'Google 翻译超时，点此重试' : 'Google 翻译未完成，点此重试';
      note(label, () => { stop(); void start(mode); });
    }
  }

  function finishTranslation() {
    busy = false;
    note(readLayout().showCompletion ? (activeMode === 'ui' ? '界面翻译完成，可点「原」恢复' : '翻译完成，再双击恢复原文') : '');
  }

  function toggle(viaButton = false) {
    const now = performance.now();
    // 刚开始翻译时忽略重复按键；显示首段后，按钮可明确地恢复原文。
    if (busy && (firstVisibleAt === null || (viaButton !== true && now - firstVisibleAt < 850))) return;
    if (now - lastToggleAt < (viaButton === true ? 250 : 650)) return;
    lastToggleAt = now;
    if (active) stop(); else void start();
  }
  function syncButton() {
    if (!floatingButton) return;
    const waiting = busy && firstVisibleAt === null;
    const label = waiting ? '正在翻译，请稍等' : active ? '恢复原文' : '翻译网页为中文';
    floatingButton.textContent = waiting ? '…' : active ? '原' : '译';
    floatingButton.setAttribute('aria-label', label);
    floatingButton.setAttribute('aria-disabled', String(waiting));
    floatingButton.title = label;
  }

  function cleanLayout(value) {
    const bounded = (x, fallback, min, max) =>
      Number.isFinite(x) ? Math.min(max, Math.max(min, Math.round(x))) : fallback;
    return {
      size:bounded(value?.size, DEFAULT_LAYOUT.size, 36, 88),
      bottom:bounded(value?.bottom, DEFAULT_LAYOUT.bottom, 24, 260),
      side:value?.side === 'left' ? 'left' : 'right',
      showCompletion:value?.showCompletion === true
    };
  }

  function readLayout() {
    try { return cleanLayout(JSON.parse(GM_getValue(BUTTON_LAYOUT_KEY, '{}'))); }
    catch (_) { return { ...DEFAULT_LAYOUT }; }
  }

  function applyLayout(value) {
    if (!floatingButton) return;
    const cfg = cleanLayout(value);
    const visibleBottom = Math.min(cfg.bottom, Math.max(24, innerHeight - cfg.size - 35));
    const style = floatingButton.style;
    style.width = style.height = cfg.size + 'px';
    style.fontSize = Math.max(14, Math.round(cfg.size * .37)) + 'px';
    style.bottom = 'calc(' + visibleBottom + 'px + env(safe-area-inset-bottom))';
    style.left = cfg.side === 'left' ? 'calc(12px + env(safe-area-inset-left))' : 'auto';
    style.right = cfg.side === 'right' ? 'calc(12px + env(safe-area-inset-right))' : 'auto';
  }

  function openButtonSettings() {
    if (!document.body) return;
    if (layoutPanel?.isConnected) return;
    const saved = readLayout();
    let draft = { ...saved };
    const panel = document.createElement('section');
    panel.setAttribute(mark, '');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '翻译按钮设置');
    panel.style.cssText = 'all:initial;position:fixed;z-index:2147483647;box-sizing:border-box;top:calc(14px + env(safe-area-inset-top));left:calc(14px + env(safe-area-inset-left));width:min(290px, calc(100vw - 32px));padding:16px;max-height:calc(100vh - 32px);overflow:auto;border-radius:14px;background:#202124;color:white;box-shadow:0 4px 24px #0006;font:15px/1.35 -apple-system,sans-serif;';
    const title = document.createElement('strong');
    title.textContent = '翻译按钮设置';
    panel.append(title);
    const hint = document.createElement('div');
    hint.textContent = '改变选项或拖动滑块，按钮会实时预览';
    hint.style.cssText = 'margin:6px 0 14px;font-size:13px;opacity:.8;';
    panel.append(hint);
    const sliders = {};
    for (const [key, label, min, max] of [['size','按钮大小',36,88],['bottom','离底部距离',24,260]]) {
      const wrap = document.createElement('label');
      wrap.style.cssText = 'display:block;margin-top:10px;';
      const output = document.createElement('span');
      const input = document.createElement('input');
      input.type = 'range'; input.min = String(min); input.max = String(max); input.step = '1';
      input.style.cssText = 'display:block;width:100%;margin:4px 0 0;accent-color:#93c5fd;';
      const refresh = () => { input.value = String(draft[key]); output.textContent = label + '：' + draft[key] + ' px'; };
      input.addEventListener('input', () => {
        draft = cleanLayout({ ...draft, [key]:Number(input.value) });
        refresh(); applyLayout(draft);
      });
      wrap.append(output, input);
      panel.append(wrap);
      sliders[key] = refresh;
      refresh();
    }
    const sideLabel = document.createElement('label');
    sideLabel.style.cssText = 'display:flex;gap:8px;justify-content:space-between;align-items:center;margin-top:12px;';
    const sideText = document.createElement('span');
    sideText.textContent = '按钮靠边';
    const sideInput = document.createElement('select');
    sideInput.style.cssText = 'font:inherit;padding:4px 8px;border-radius:7px;background:#374151;color:#fff;border:1px solid #ffffff55;';
    for (const [value,text] of [['left','靠左'],['right','靠右']]) {
      const option = document.createElement('option');
      option.value = value; option.textContent = text; sideInput.append(option);
    }
    sliders.side = () => { sideInput.value = draft.side; };
    sideInput.addEventListener('change', () => {
      draft = cleanLayout({ ...draft, side:sideInput.value });
      applyLayout(draft);
    });
    sideLabel.append(sideText, sideInput);
    panel.append(sideLabel);
    sliders.side();
    const noticeLabel = document.createElement('label');
    noticeLabel.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:12px;';
    const noticeText = document.createElement('span');
    noticeText.textContent = '翻译完成提示';
    const noticeInput = document.createElement('input');
    noticeInput.type = 'checkbox';
    noticeInput.setAttribute('role', 'switch');
    noticeInput.style.cssText = 'margin:0;width:22px;height:22px;accent-color:#93c5fd;';
    sliders.showCompletion = () => { noticeInput.checked = draft.showCompletion; };
    noticeInput.addEventListener('change', () => {
      draft = cleanLayout({ ...draft, showCompletion:noticeInput.checked });
    });
    noticeLabel.append(noticeText, noticeInput);
    panel.append(noticeLabel);
    sliders.showCompletion();
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;justify-content:space-between;margin-top:14px;';
    const close = (commit) => {
      if (commit) GM_setValue(BUTTON_LAYOUT_KEY, JSON.stringify(draft));
      applyLayout(commit ? draft : saved);
      panel.remove(); layoutPanel = null;
    };
    for (const [label, fn] of [
      ['恢复默认', () => { draft = { ...DEFAULT_LAYOUT }; for (const refresh of Object.values(sliders)) refresh(); applyLayout(draft); }],
      ['取消', () => close(false)],
      ['保存', () => close(true)]
    ]) {
      const control = document.createElement('button');
      control.type = 'button'; control.textContent = label;
      control.style.cssText = 'all:initial;cursor:pointer;font:inherit;color:#fff;padding:8px 9px;background:#374151;border-radius:8px;';
      control.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); fn(); });
      row.append(control);
    }
    panel.append(row);
    document.body.append(panel); layoutPanel = panel;
  }

  function updateFloatingButton() {
    if (GM_getValue(BUTTON_KEY, true) === false) {
      floatingButton?.remove();
      floatingButton = null;
      return;
    }
    if (floatingButton?.isConnected || !document.body) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute(mark, '');
    button.style.cssText = 'all:initial;box-sizing:border-box;display:grid;place-items:center;position:fixed;z-index:2147483646;right:calc(12px + env(safe-area-inset-right));bottom:calc(52px + env(safe-area-inset-bottom));width:44px;height:44px;border-radius:50%;background:#1f2937;color:#fff;border:1px solid #ffffff55;box-shadow:0 2px 9px #0004;cursor:pointer;font:600 17px/1 -apple-system,sans-serif;touch-action:manipulation;user-select:none;-webkit-user-select:none;';
    button.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); toggle(true); });
    document.body.append(button);
    floatingButton = button;
    applyLayout(readLayout());
    syncButton();
  }

  updateFloatingButton();
  window.addEventListener('pageshow', updateFloatingButton);
  window.addEventListener('resize', () => { if (!layoutPanel?.isConnected) applyLayout(readLayout()); }, { passive:true });
  document.addEventListener('touchstart', onStart, { capture: true, passive: true });
  document.addEventListener('touchmove', onMove, { capture: true, passive: true });
  document.addEventListener('touchcancel', reset, { capture: true, passive: true });
  document.addEventListener('touchend', onEnd, { capture: true, passive: false });
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('翻译正文 / 恢复原文', () => toggle());
    GM_registerMenuCommand('翻译网页界面 / 恢复原文', () => {
      const restore = active && activeMode === 'ui';
      if (active || busy) stop();
      if (!restore) void start('ui');
    });
    GM_registerMenuCommand('翻译按钮设置', openButtonSettings);
    GM_registerMenuCommand('显示 / 隐藏翻译按钮', () => {
      GM_setValue(BUTTON_KEY, GM_getValue(BUTTON_KEY, true) === false);
      updateFloatingButton();
    });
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
