(() => {
  const KEY = 'good-notes-v2', OLD = 'good-notes-v1', THEME = 'good-notes-theme', PURGE_MS = 30 * 864e5;
  const $ = id => document.getElementById(id);
  let notes = [], currentId = null, view = 'all', tagFilter = null, timer = null;

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esc = s => s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmtDate = ts => new Date(ts).toLocaleString(lang === 'zh' ? 'zh-CN' : lang, {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  // ---------- i18n ----------
  const I18N = {
    zh: { new:'＋ 新建', newTip:'新建笔记 (Ctrl/⌘+N)', search:'搜索笔记…', trash:'回收站', trashBtn:'🗑 回收站', back:'← 返回笔记', theme:'切换主题',
      exportAll:'导出全部…', allJson:'JSON（完整备份）', allMd:'Markdown（合并为一个文件）', allDoc:'Word（合并为一个文件）', noExport:'没有可导出的笔记', backupTip:'导出全部笔记', import:'导入', importTip:'导入 JSON', empty:'选择或新建一条笔记',
      trashNote:'这条笔记在回收站中（30 天后自动清除）', restore:'恢复', purge:'永久删除', pin:'置顶', exportTip:'导出当前笔记',
      export:'导出…', pdf:'PDF（打印）', toTrash:'移到回收站', titlePh:'标题', tagPh:'添加标签，回车确认', bodyPh:'开始书写…',
      bold:'加粗', italic:'斜体', underline:'下划线', strike:'删除线', h1:'标题 1', h2:'标题 2', para:'正文', ul:'无序列表', ol:'有序列表',
      todo:'待办清单', quote:'引用', link:'链接', hr:'分隔线', clear:'清除格式',
      untitled:'无标题', emptyNote:'空笔记', noNotes:'没有笔记', trashEmpty:'回收站是空的', remove:'移除', deletedAt:'删除于 ', updatedAt:'更新于 ', savedAt:'已保存 ',
      linkPrompt:'链接地址（https://…）', purgeConfirm:'永久删除后无法恢复，确定吗？', imported:n => `导入完成，新增 ${n} 条`, importFail:'导入失败：文件格式不正确' },
    en: { new:'＋ New', newTip:'New note (Ctrl/⌘+N)', search:'Search notes…', trash:'Trash', trashBtn:'🗑 Trash', back:'← Back to notes', theme:'Toggle theme',
      exportAll:'Export all…', allJson:'JSON (full backup)', allMd:'Markdown (one combined file)', allDoc:'Word (one combined file)', noExport:'No notes to export', backupTip:'Export all notes', import:'Import', importTip:'Import JSON', empty:'Select or create a note',
      trashNote:'This note is in the trash (deleted automatically after 30 days)', restore:'Restore', purge:'Delete forever', pin:'Pin', exportTip:'Export this note',
      export:'Export…', pdf:'PDF (print)', toTrash:'Move to trash', titlePh:'Title', tagPh:'Add a tag, press Enter', bodyPh:'Start writing…',
      bold:'Bold', italic:'Italic', underline:'Underline', strike:'Strikethrough', h1:'Heading 1', h2:'Heading 2', para:'Paragraph', ul:'Bullet list', ol:'Numbered list',
      todo:'Checklist', quote:'Quote', link:'Link', hr:'Divider', clear:'Clear formatting',
      untitled:'Untitled', emptyNote:'Empty note', noNotes:'No notes', trashEmpty:'Trash is empty', remove:'Remove', deletedAt:'Deleted ', updatedAt:'Updated ', savedAt:'Saved ',
      linkPrompt:'Link address (https://…)', purgeConfirm:'This cannot be undone. Delete forever?', imported:n => `Import complete: ${n} new note(s)`, importFail:'Import failed: invalid file format' },
    de: { new:'＋ Neu', newTip:'Neue Notiz (Strg/⌘+N)', search:'Notizen durchsuchen…', trash:'Papierkorb', trashBtn:'🗑 Papierkorb', back:'← Zurück zu den Notizen', theme:'Design wechseln',
      exportAll:'Alle exportieren…', allJson:'JSON (vollständige Sicherung)', allMd:'Markdown (eine gemeinsame Datei)', allDoc:'Word (eine gemeinsame Datei)', noExport:'Keine Notizen zum Exportieren', backupTip:'Alle Notizen exportieren', import:'Import', importTip:'JSON importieren', empty:'Notiz auswählen oder neu erstellen',
      trashNote:'Diese Notiz liegt im Papierkorb (wird nach 30 Tagen automatisch gelöscht)', restore:'Wiederherstellen', purge:'Endgültig löschen', pin:'Anheften', exportTip:'Diese Notiz exportieren',
      export:'Exportieren…', pdf:'PDF (Drucken)', toTrash:'In den Papierkorb', titlePh:'Titel', tagPh:'Tag hinzufügen, Enter drücken', bodyPh:'Schreib los…',
      bold:'Fett', italic:'Kursiv', underline:'Unterstrichen', strike:'Durchgestrichen', h1:'Überschrift 1', h2:'Überschrift 2', para:'Absatz', ul:'Aufzählung', ol:'Nummerierte Liste',
      todo:'Checkliste', quote:'Zitat', link:'Link', hr:'Trennlinie', clear:'Formatierung entfernen',
      untitled:'Ohne Titel', emptyNote:'Leere Notiz', noNotes:'Keine Notizen', trashEmpty:'Papierkorb ist leer', remove:'Entfernen', deletedAt:'Gelöscht ', updatedAt:'Aktualisiert ', savedAt:'Gespeichert ',
      linkPrompt:'Link-Adresse (https://…)', purgeConfirm:'Das kann nicht rückgängig gemacht werden. Endgültig löschen?', imported:n => `Import abgeschlossen: ${n} neue Notiz(en)`, importFail:'Import fehlgeschlagen: ungültiges Dateiformat' }
  };
  const LANGS = Object.keys(I18N), LANG_KEY = 'good-notes-lang';
  let lang = localStorage.getItem(LANG_KEY);
  if (!I18N[lang]) { const n = (navigator.language || 'en').slice(0, 2).toLowerCase(); lang = LANGS.includes(n) ? n : 'en'; }
  const tr = (k, ...a) => { const v = I18N[lang][k]; return typeof v === 'function' ? v(...a) : v; };
  function applyLang() {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
    document.querySelectorAll('[data-i18n]').forEach(e => e.textContent = tr(e.dataset.i18n));
    document.querySelectorAll('[data-i18n-title]').forEach(e => e.title = tr(e.dataset.i18nTitle));
    document.querySelectorAll('[data-i18n-ph]').forEach(e => e.placeholder = tr(e.dataset.i18nPh));
    document.querySelectorAll('[data-i18n-dph]').forEach(e => e.dataset.placeholder = tr(e.dataset.i18nDph));
    $('langSel').value = lang;
  }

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
      <div class="t">${n.pinned ? '📌 ' : ''}${esc(n.title || tr('untitled'))}</div>
      <div class="s">${esc(text(n.body).slice(0, 60)) || tr('emptyNote')}</div>
      ${(n.tags || []).length ? `<div class="tg">${n.tags.map(t => `<span>#${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="d">${fmtDate(n.updated)}</div></li>`).join('') ||
      `<li style="cursor:default;color:var(--muted)">${trash ? tr('trashEmpty') : tr('noNotes')}</li>`;
    const tags = allTags();
    $('tagBar').innerHTML = view === 'trash' ? '' : [...tags].sort().map(([t, c]) =>
      `<span class="tag ${t === tagFilter ? 'on' : ''}" data-tag="${esc(t)}">#${esc(t)} ${c}</span>`).join('');
    $('tagList').innerHTML = [...tags.keys()].map(t => `<option value="${esc(t)}">`).join('');
    const tc = notes.filter(n => n.trashed).length;
    $('viewBtn').textContent = trash ? tr('back') : tr('trashBtn') + (tc ? ' (' + tc + ')' : '');
  }

  // ---------- editor ----------
  function renderChips(n) {
    $('chips').innerHTML = (n.tags || []).map(t => `<span class="chip">#${esc(t)}<button data-rm="${esc(t)}" title="${tr('remove')}">×</button></span>`).join('');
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
    $('meta').textContent = (ro ? tr('deletedAt') + fmtDate(n.trashed) : tr('updatedAt') + fmtDate(n.updated));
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
    timer = setTimeout(() => { save(); renderList(); $('meta').textContent = tr('savedAt') + fmtDate(n.updated); }, 300);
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
      const u = prompt(tr('linkPrompt')); if (u && /^https?:\/\//i.test(u)) document.execCommand('createLink', false, u);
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
    const n = cur(); if (!n || !confirm(tr('purgeConfirm'))) return;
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
  const safeName = s => (s || tr('untitled')).replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
  const noteMd = n => {
    const root = document.createElement('div'); root.innerHTML = sanitize(n.body);
    const tags = (n.tags || []).length ? '\n\n' + n.tags.map(x => '#' + x).join(' ') : '';
    return `# ${n.title || tr('untitled')}${tags}\n\n${toMarkdown(root)}`;
  };
  const noteDocHtml = n => {
    const root = document.createElement('div'); root.innerHTML = sanitize(n.body);
    root.querySelectorAll('li[data-todo]').forEach(l => { l.insertBefore(document.createTextNode(l.getAttribute('data-done') === '1' ? '☑ ' : '☐ '), l.firstChild); l.style.listStyle = 'none'; });
    const tags = (n.tags || []).length ? `<p>${n.tags.map(x => '#' + esc(x)).join(' ')}</p>` : '';
    return `<h1>${esc(n.title || tr('untitled'))}</h1>${tags}${root.innerHTML}`;
  };
  const docPage = (title, inner) => `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(title)}</title></head><body>${inner}</body></html>`;
  $('exportSel').onchange = e => {
    const kind = e.target.value; e.target.value = ''; const n = cur(); if (!n || !kind) return;
    flush();
    if (kind === 'pdf') { document.title = n.title || 'Good Notes'; window.print(); document.title = 'Good Notes'; }
    else if (kind === 'md') download(safeName(n.title) + '.md', 'text/markdown', noteMd(n));
    else download(safeName(n.title) + '.doc', 'application/msword', docPage(n.title, noteDocHtml(n)));
  };
  $('exportAllSel').onchange = e => {
    const kind = e.target.value; e.target.value = ''; if (!kind) return;
    flush();
    const day = new Date().toISOString().slice(0, 10), name = 'good-notes-' + day;
    if (kind === 'json') return download(name + '.json', 'application/json', JSON.stringify(notes, null, 2));
    const list = notes.filter(n => !n.trashed).sort((a, b) => (b.pinned - a.pinned) || (b.updated - a.updated));
    if (!list.length) return alert(tr('noExport'));
    if (kind === 'md') download(name + '.md', 'text/markdown', list.map(noteMd).join('\n\n---\n\n'));
    else download(name + '.doc', 'application/msword', docPage('Good Notes', list.map(noteDocHtml).join('<br style="page-break-before:always">')));
  };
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
      save(); renderList(); alert(tr('imported', added));
    } catch { alert(tr('importFail')); }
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
  $('langSel').onchange = e => { flush(); lang = e.target.value; localStorage.setItem(LANG_KEY, lang); applyLang(); renderList(); renderEditor(); };
  applyLang(); load(); renderList(); renderEditor();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
