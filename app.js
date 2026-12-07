(() => {
  const KEY = 'good-notes-v1', THEME = 'good-notes-theme';
  const $ = id => document.getElementById(id);
  let notes = [], currentId = null, preview = false, timer = null;

  const load = () => { try { notes = JSON.parse(localStorage.getItem(KEY)) || []; } catch { notes = []; } };
  const save = () => localStorage.setItem(KEY, JSON.stringify(notes));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esc = s => s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fmt = t => new Date(t).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  const cur = () => notes.find(n => n.id === currentId);

  // Minimal, safe Markdown renderer (input is escaped first)
  function md(src) {
    const blocks = [];
    let s = esc(src).replace(/```(?:\w*)\n([\s\S]*?)```/g, (_, c) => { blocks.push(`<pre><code>${c}</code></pre>`); return `\u0000${blocks.length - 1}\u0000`; });
    const inline = t => t
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    const out = []; let list = null;
    const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
    for (const line of s.split('\n')) {
      let m;
      if ((m = line.match(/^(#{1,6})\s+(.*)/))) { close(); out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); }
      else if ((m = line.match(/^\s*[-*]\s+(.*)/))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); }
      else if ((m = line.match(/^\s*\d+\.\s+(.*)/))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inline(m[1])}</li>`); }
      else if ((m = line.match(/^&gt;\s?(.*)/))) { close(); out.push(`<blockquote>${inline(m[1])}</blockquote>`); }
      else if (/^---+$/.test(line.trim())) { close(); out.push('<hr>'); }
      else if (line.trim() === '') { close(); }
      else { close(); out.push(`<p>${inline(line)}</p>`); }
    }
    close();
    return out.join('\n').replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[i]);
  }

  function renderList() {
    const q = $('search').value.trim().toLowerCase();
    const items = notes
      .filter(n => !q || (n.title + ' ' + n.body).toLowerCase().includes(q))
      .sort((a, b) => (b.pinned - a.pinned) || (b.updated - a.updated));
    $('list').innerHTML = items.map(n => `<li data-id="${n.id}" class="${n.id === currentId ? 'active' : ''}">
      <div class="t">${n.pinned ? '📌 ' : ''}${esc(n.title || '无标题')}</div>
      <div class="s">${esc(n.body.replace(/\s+/g, ' ').slice(0, 60)) || '空笔记'}</div>
      <div class="d">${fmt(n.updated)}</div></li>`).join('') || '<li style="cursor:default;color:var(--muted)">没有笔记</li>';
  }

  function renderEditor() {
    const n = cur();
    $('empty').hidden = !!n; $('pane').hidden = !n;
    $('app').classList.toggle('editing', !!n);
    if (!n) return;
    $('title').value = n.title; $('body').value = n.body;
    $('pinBtn').style.background = n.pinned ? 'var(--sel)' : '';
    $('meta').textContent = '更新于 ' + fmt(n.updated);
    setPreview(preview);
  }

  function setPreview(on) {
    preview = on;
    $('preview').hidden = !on; $('body').hidden = on;
    $('previewBtn').textContent = on ? '编辑' : '预览';
    if (on) $('preview').innerHTML = md($('body').value);
  }

  function select(id) { currentId = id; renderList(); renderEditor(); }

  function create() {
    const n = { id: uid(), title: '', body: '', pinned: false, created: Date.now(), updated: Date.now() };
    notes.unshift(n); save(); preview = false; select(n.id); $('title').focus();
  }

  function edit() {
    const n = cur(); if (!n) return;
    n.title = $('title').value; n.body = $('body').value; n.updated = Date.now();
    clearTimeout(timer);
    timer = setTimeout(() => { save(); renderList(); $('meta').textContent = '已保存 ' + fmt(n.updated); }, 300);
  }

  $('newBtn').onclick = create;
  $('search').oninput = renderList;
  $('list').onclick = e => { const li = e.target.closest('li[data-id]'); if (li) select(li.dataset.id); };
  $('title').oninput = $('body').oninput = edit;
  $('pinBtn').onclick = () => { const n = cur(); if (n) { n.pinned = !n.pinned; save(); renderList(); renderEditor(); } };
  $('previewBtn').onclick = () => setPreview(!preview);
  $('backBtn').onclick = () => { currentId = null; renderList(); renderEditor(); };
  $('delBtn').onclick = () => {
    const n = cur(); if (!n || !confirm('确定删除这条笔记吗？')) return;
    notes = notes.filter(x => x.id !== n.id); save(); select(null);
  };
  $('themeBtn').onclick = () => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t; localStorage.setItem(THEME, t);
  };
  $('exportBtn').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(notes, null, 2)], { type: 'application/json' }));
    a.download = 'good-notes-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('importFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data)) throw 0;
      const ids = new Set(notes.map(n => n.id));
      for (const n of data) if (n && typeof n.body === 'string' && !ids.has(n.id))
        notes.push({ id: String(n.id || uid()), title: String(n.title || ''), body: n.body, pinned: !!n.pinned, created: +n.created || Date.now(), updated: +n.updated || Date.now() });
      save(); renderList(); alert('导入完成');
    } catch { alert('导入失败：文件格式不正确'); }
    e.target.value = '';
  };
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') { e.preventDefault(); create(); }
  });

  document.documentElement.dataset.theme = localStorage.getItem(THEME) ||
    (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  load(); renderList(); renderEditor();
})();
