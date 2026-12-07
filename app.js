(() => {
  const KEY = 'good-notes-v2', OLD = 'good-notes-v1', THEME = 'good-notes-theme', PURGE_MS = 30 * 864e5;
  const $ = id => document.getElementById(id);
  let notes = [], currentId = null, view = 'all', tagFilter = null, timer = null;

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esc = s => s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmtDate = t => new Date(t).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  const cur = () => notes.find(n => n.id === currentId);
  const text = html => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.replace(/\s+/g, ' ').trim(); };

  // ---------- HTML sanitizer (allowlist) ----------
  const OK = new Set('B STRONG I EM U S STRIKE DEL H1 H2 H3 H4 P DIV BR UL OL LI BLOCKQUOTE PRE CODE A HR SPAN'.split(' '));
  const DROP = new Set('SCRIPT STYLE IFRAME OBJECT EMBED LINK META NOSCRIPT TEMPLATE SVG MATH'.split(' '));
  function cleanNode(src, dst) {
    for (const n of src.childNodes) {
      if (n.nodeType === 3) dst.appendChild(document.createTextNode(n.nodeValue));
      else if (n.nodeType === 1) {
        if (DROP.has(n.tagName)) continue;
        if (!OK.has(n.tagName)) { cleanNode(n, dst); continue; }
        const e = document.createElement(n.tagName);
        if (n.tagName === 'A') {
          const h = n.getAttribute('href') || '';
          if (/^https?:\/\//i.test(h)) { e.href = h; e.target = '_blank'; e.rel = 'noopener noreferrer'; }
        }
        if (n.tagName === 'LI' && n.hasAttribute('data-todo')) {
          e.setAttribute('data-todo', ''); e.setAttribute('data-done', n.getAttribute('data-done') === '1' ? '1' : '0');
        }
        cleanNode(n, e); dst.appendChild(e);
      }
    }
  }
  function sanitize(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const out = document.createElement('div'); cleanNode(doc.body, out); return out.innerHTML;
  }

  // ---------- storage + migration from v1 (Markdown) ----------
  function mdToHtml(src) {
    const blocks = [];
    let s = esc(src).replace(/```(?:\w*)\n([\s\S]*?)```/g, (_, c) => { blocks.push(`<pre><code>${c}</code></pre>`); return `\u0000${blocks.length - 1}\u0000`; });
    const inl = t => t.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
    const out = []; let list = null; const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
    for (const line of s.split('\n')) {
      let m;
      if ((m = line.match(/^(#{1,6})\s+(.*)/))) { close(); const l = Math.min(m[1].length, 4); out.push(`<h${l}>${inl(m[2])}</h${l}>`); }
      else if ((m = line.match(/^\s*[-*]\s+\[( |x)\]\s+(.*)/i))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li data-todo data-done="${m[1] === ' ' ? 0 : 1}">${inl(m[2])}</li>`); }
      else if ((m = line.match(/^\s*[-*]\s+(.*)/))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inl(m[1])}</li>`); }
      else if ((m = line.match(/^\s*\d+\.\s+(.*)/))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inl(m[1])}</li>`); }
      else if ((m = line.match(/^&gt;\s?(.*)/))) { close(); out.push(`<blockquote>${inl(m[1])}</blockquote>`); }
      else if (/^---+$/.test(line.trim())) { close(); out.push('<hr>'); }
      else if (line.trim() === '') close();
      else { close(); out.push(`<p>${inl(line)}</p>`); }
    }
    close();
    return out.join('').replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[i]);
  }
  function load() {
    try {
      const v2 = localStorage.getItem(KEY);
      if (v2) notes = JSON.parse(v2) || [];
      else {
        const v1 = JSON.parse(localStorage.getItem(OLD)) || [];
        notes = v1.map(n => ({ ...n, body: sanitize(mdToHtml(n.body || '')), tags: [], trashed: null }));
        if (notes.length) save();
      }
    } catch { notes = []; }
    const now = Date.now(), before = notes.length;
    notes = notes.filter(n => !(n.trashed && now - n.trashed > PURGE_MS));
    if (notes.length !== before) save();
  }
  const save = () => localStorage.setItem(KEY, JSON.stringify(notes));

  // ---------- list / sidebar ----------
  const allTags = () => { const m = new Map(); notes.filter(n => !n.trashed).forEach(n => (n.tags || []).forEach(t => m.set(t, (m.get(t) || 0) + 1))); return m; };

  function renderList() {
    const q = $('search').value.trim().toLowerCase(), trash = view === 'trash';
    const items = notes
      .filter(n => !!n.trashed === trash)
      .filter(n => !tagFilter || (n.tags || []).includes(tagFilter))
      .filter(n => !q || (n.title + ' ' + text(n.body) + ' ' + (n.tags || []).join(' ')).toLowerCase().includes(q))
      .sort((a, b) => trash ? b.trashed - a.trashed : (b.pinned - a.pinned) || (b.updated - a.updated));
    $('list').innerHTML = items.map(n => `<li data-id="${n.id}" class="${n.id === currentId ? 'active' : ''}">
      <div class="t">${n.pinned ? '📌 ' : ''}${esc(n.title || '无标题')}</div>
      <div class="s">${esc(text(n.body).slice(0, 60)) || '空笔记'}</div>
      ${(n.tags || []).length ? `<div class="tg">${n.tags.map(t => `<span>#${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="d">${fmtDate(n.updated)}</div></li>`).join('') ||
      `<li style="cursor:default;color:var(--muted)">${trash ? '回收站是空的' : '没有笔记'}</li>`;
    const tags = allTags();
    $('tagBar').innerHTML = view === 'trash' ? '' : [...tags].sort().map(([t, c]) =>
      `<span class="tag ${t === tagFilter ? 'on' : ''}" data-tag="${esc(t)}">#${esc(t)} ${c}</span>`).join('');
    $('tagList').innerHTML = [...tags.keys()].map(t => `<option value="${esc(t)}">`).join('');
    const tc = notes.filter(n => n.trashed).length;
    $('viewBtn').textContent = trash ? '← 返回笔记' : `🗑 回收站${tc ? ' (' + tc + ')' : ''}`;
  }

  // ---------- editor ----------
  function renderChips(n) {
    $('chips').innerHTML = (n.tags || []).map(t => `<span class="chip">#${esc(t)}<button data-rm="${esc(t)}" title="移除">×</button></span>`).join('');
  }
  function renderEditor() {
    const n = cur();
    $('empty').hidden = !!n; $('pane').hidden = !n;
    $('app').classList.toggle('editing', !!n);
    if (!n) return;
    const ro = !!n.trashed;
    $('title').value = n.title; $('body').innerHTML = sanitize(n.body);
    $('title').readOnly = ro; $('body').contentEditable = String(!ro);
    $('trashBar').hidden = !ro;
    ['tagInput', 'delBtn', 'pinBtn'].forEach(i => $(i).hidden = ro);
    $('fmt').hidden = ro;
    $('pinBtn').style.background = n.pinned ? 'var(--sel)' : '';
    $('meta').textContent = (ro ? '删除于 ' + fmtDate(n.trashed) : '更新于 ' + fmtDate(n.updated));
    renderChips(n);
  }
  const select = id => { currentId = id; renderList(); renderEditor(); };

  function create() {
    if (view === 'trash') view = 'all';
    const n = { id: uid(), title: '', body: '', tags: tagFilter ? [tagFilter] : [], pinned: false, trashed: null, created: Date.now(), updated: Date.now() };
    notes.unshift(n); save(); select(n.id); $('title').focus();
  }
  function edit() {
    const n = cur(); if (!n || n.trashed) return;
    n.title = $('title').value; n.body = $('body').innerHTML; n.updated = Date.now();
    clearTimeout(timer);
    timer = setTimeout(() => { save(); renderList(); $('meta').textContent = '已保存 ' + fmtDate(n.updated); }, 300);
  }
  function flush() { if (timer) { clearTimeout(timer); timer = null; save(); } }

  // ---------- formatting toolbar ----------
  const body = $('body');
  const li = () => { const s = getSelection(); let n = s.anchorNode; while (n && n !== body) { if (n.nodeName === 'LI') return n; n = n.parentNode; } return null; };
  $('fmt').addEventListener('mousedown', e => e.preventDefault());
  $('fmt').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    body.focus();
    if (b.dataset.cmd) document.execCommand(b.dataset.cmd);
    else if (b.dataset.block) {
      const tag = b.dataset.block, now = (document.queryCommandValue('formatBlock') || '').toUpperCase();
      document.execCommand('formatBlock', false, now === tag ? 'P' : tag);
    } else if (b.dataset.act === 'todo') {
      let l = li();
      if (!l) { document.execCommand('insertUnorderedList'); l = li(); }
      if (l) { if (l.hasAttribute('data-todo')) { l.removeAttribute('data-todo'); l.removeAttribute('data-done'); } else { l.setAttribute('data-todo', ''); l.setAttribute('data-done', '0'); } }
    } else if (b.dataset.act === 'link') {
      const u = prompt('链接地址（https://…）'); if (u && /^https?:\/\//i.test(u)) document.execCommand('createLink', false, u);
    }
    edit(); updateFmt();
  });
  body.addEventListener('click', e => {   // toggle checkbox by clicking the box area
    const l = e.target; if (l.nodeName === 'LI' && l.hasAttribute('data-todo') && body.isContentEditable && e.offsetX < 0) {
      l.setAttribute('data-done', l.getAttribute('data-done') === '1' ? '0' : '1'); edit();
    }
  });
  body.addEventListener('keydown', e => {
    if (e.key === 'Enter') setTimeout(() => { const l = li(); if (l && l.hasAttribute('data-todo') && !l.textContent.trim()) l.setAttribute('data-done', '0'); }, 0);
  });
  body.addEventListener('paste', e => {   // paste sanitized HTML only
    e.preventDefault();
    const h = e.clipboardData.getData('text/html'), t = e.clipboardData.getData('text/plain');
    document.execCommand('insertHTML', false, h ? sanitize(h) : esc(t).replace(/\n/g, '<br>')); edit();
  });
  // highlight toolbar buttons that match the formatting at the caret
  function updateFmt() {
    const sel = getSelection();
    if (document.activeElement !== body || !body.contains(sel.anchorNode) || !body.isContentEditable) { $('fmt').querySelectorAll('.active').forEach(b => b.classList.remove('active')); return; }
    const block = (document.queryCommandValue('formatBlock') || '').toUpperCase().replace(/[<>]/g, '');
    const l = li();
    $('fmt').querySelectorAll('button').forEach(b => {
      let on = false;
      if (b.dataset.cmd && b.dataset.cmd !== 'insertHorizontalRule' && b.dataset.cmd !== 'removeFormat') on = document.queryCommandState(b.dataset.cmd) && !(b.dataset.cmd === 'bold' && /^H[1-4]$/.test(block));
      else if (b.dataset.block) on = block === b.dataset.block;
      else if (b.dataset.act === 'todo') on = !!(l && l.hasAttribute('data-todo'));
      else if (b.dataset.act === 'link') { let n = sel.anchorNode; while (n && n !== body) { if (n.nodeName === 'A') { on = true; break; } n = n.parentNode; } }
      b.classList.toggle('active', on);
    });
  }
  document.addEventListener('selectionchange', updateFmt);
  body.addEventListener('blur', updateFmt);
  body.addEventListener('input', edit);
  $('title').addEventListener('input', edit);

  // ---------- tags ----------
  function addTag(raw) {
    const n = cur(); const t = raw.trim().replace(/^#/, ''); if (!n || !t) return;
    n.tags = n.tags || []; if (!n.tags.includes(t)) n.tags.push(t);
    n.updated = Date.now(); save(); renderChips(n); renderList();
  }
  $('tagInput').addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(e.target.value); e.target.value = ''; }
  });
  $('tagInput').addEventListener('change', e => { if (e.target.value) { addTag(e.target.value); e.target.value = ''; } });
  $('chips').addEventListener('click', e => {
    const t = e.target.dataset.rm, n = cur(); if (!t || !n) return;
    n.tags = n.tags.filter(x => x !== t); if (tagFilter === t && !allTags().has(t)) tagFilter = null;
    save(); renderChips(n); renderList();
  });
  $('tagBar').addEventListener('click', e => {
    const t = e.target.dataset.tag; if (!t) return;
    tagFilter = tagFilter === t ? null : t; renderList();
  });

  // ---------- trash ----------
  const toTrash = () => { const n = cur(); if (n) { flush(); n.trashed = Date.now(); save(); select(null); } };
  $('delBtn').onclick = toTrash;
  $('restoreBtn').onclick = () => { const n = cur(); if (n) { n.trashed = null; n.updated = Date.now(); save(); select(null); } };
  $('purgeBtn').onclick = () => {
    const n = cur(); if (!n || !confirm('永久删除后无法恢复，确定吗？')) return;
    notes = notes.filter(x => x.id !== n.id); save(); select(null);
  };
  $('viewBtn').onclick = () => { flush(); view = view === 'trash' ? 'all' : 'trash'; tagFilter = null; select(null); };

  // ---------- export ----------
  function toMarkdown(root) {
    const walk = (n, ctx = {}) => {
      if (n.nodeType === 3) return n.nodeValue;
      if (n.nodeType !== 1) return '';
      const kids = () => [...n.childNodes].map(c => walk(c, ctx)).join('');
      switch (n.tagName) {
        case 'B': case 'STRONG': return `**${kids()}**`;
        case 'I': case 'EM': return `*${kids()}*`;
        case 'S': case 'STRIKE': case 'DEL': return `~~${kids()}~~`;
        case 'CODE': return n.parentNode.nodeName === 'PRE' ? kids() : '`' + kids() + '`';
        case 'PRE': return '\n```\n' + n.textContent + '\n```\n';
        case 'A': return `[${kids()}](${n.getAttribute('href') || ''})`;
        case 'BR': return '\n';
        case 'HR': return '\n---\n';
        case 'H1': case 'H2': case 'H3': case 'H4': return `\n${'#'.repeat(+n.tagName[1])} ${kids()}\n`;
        case 'BLOCKQUOTE': return '\n' + kids().trim().split('\n').map(l => '> ' + l).join('\n') + '\n';
        case 'UL': case 'OL': { let i = 0; return '\n' + [...n.children].map(c => {
            const inner = walk(c, ctx).trim(), pad = '  ';
            const mark = c.hasAttribute('data-todo') ? `- [${c.getAttribute('data-done') === '1' ? 'x' : ' '}] ` : n.tagName === 'OL' ? `${++i}. ` : '- ';
            return mark + inner.split('\n').join('\n' + pad); }).join('\n') + '\n'; }
        case 'P': case 'DIV': return '\n' + kids() + '\n';
        default: return kids();
      }
    };
    return walk(root).replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }
  function download(name, mime, data) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: mime }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const safeName = s => (s || '无标题').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
  $('exportSel').onchange = e => {
    const kind = e.target.value; e.target.value = ''; const n = cur(); if (!n || !kind) return;
    flush();
    const root = document.createElement('div'); root.innerHTML = sanitize(n.body);
    if (kind === 'pdf') { document.title = n.title || 'Good Notes'; window.print(); document.title = 'Good Notes'; return; }
    if (kind === 'md') {
      const tags = (n.tags || []).length ? '\n\n' + n.tags.map(t => '#' + t).join(' ') : '';
      download(safeName(n.title) + '.md', 'text/markdown', `# ${n.title || '无标题'}${tags}\n\n${toMarkdown(root)}`);
    } else {
      root.querySelectorAll('li[data-todo]').forEach(l => { l.insertBefore(document.createTextNode(l.getAttribute('data-done') === '1' ? '☑ ' : '☐ '), l.firstChild); l.style.listStyle = 'none'; });
      download(safeName(n.title) + '.doc', 'application/msword',
        `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(n.title)}</title></head><body><h1>${esc(n.title || '无标题')}</h1>${root.innerHTML}</body></html>`);
    }
  };
  $('exportAllBtn').onclick = () => { flush(); download('good-notes-' + new Date().toISOString().slice(0, 10) + '.json', 'application/json', JSON.stringify(notes, null, 2)); };
  $('importFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text()); if (!Array.isArray(data)) throw 0;
      const ids = new Set(notes.map(n => n.id)); let added = 0;
      for (const n of data) if (n && typeof n.body === 'string' && !ids.has(n.id)) {
        // v1 backups hold Markdown (no tags field); v2 backups hold HTML
        const html = Array.isArray(n.tags) ? sanitize(n.body) : sanitize(mdToHtml(n.body));
        notes.push({ id: String(n.id || uid()), title: String(n.title || ''), body: html,
          tags: Array.isArray(n.tags) ? n.tags.map(String) : [], pinned: !!n.pinned, trashed: +n.trashed || null,
          created: +n.created || Date.now(), updated: +n.updated || Date.now() }); added++;
      }
      save(); renderList(); alert(`导入完成，新增 ${added} 条`);
    } catch { alert('导入失败：文件格式不正确'); }
    e.target.value = '';
  };

  // ---------- misc ----------
  $('newBtn').onclick = create;
  $('search').oninput = renderList;
  $('list').onclick = e => { const l = e.target.closest('li[data-id]'); if (l) { flush(); select(l.dataset.id); } };
  $('pinBtn').onclick = () => { const n = cur(); if (n) { n.pinned = !n.pinned; save(); renderList(); renderEditor(); } };
  $('backBtn').onclick = () => { flush(); select(null); };
  $('themeBtn').onclick = () => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t; localStorage.setItem(THEME, t);
  };
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') { e.preventDefault(); create(); } });
  addEventListener('beforeunload', flush);

  document.documentElement.dataset.theme = localStorage.getItem(THEME) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  load(); renderList(); renderEditor();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
