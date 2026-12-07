/* Minimal, dependency-free .docx writer for Good Notes.
 * window.makeDocx([{ title, tags: [], html }]) -> Uint8Array (a real OOXML .docx).
 * `html` must already be sanitized (only the tags the editor produces). */
(() => {
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const enc = new TextEncoder();
  const xesc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // ---------- ZIP (store, no compression) ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(files) {
    const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
      date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const parts = [], central = []; let offset = 0;
    for (const [name, text] of files) {
      const nb = enc.encode(name), data = enc.encode(text), crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nb.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), nb, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nb.length, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), nb);
      offset += 30 + nb.length + data.length;
    }
    const cdSize = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    const all = [...parts, ...central, new Uint8Array(end.buffer)];
    const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0)); let p = 0;
    for (const b of all) { out.set(b, p); p += b.length; }
    return out;
  }

  // ---------- HTML -> WordprocessingML ----------
  const BLOCK = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'BLOCKQUOTE', 'PRE', 'HR']);
  const hasBlock = el => [...el.children].some(c => BLOCK.has(c.tagName));

  function convert(items) {
    const rels = [];            // hyperlink targets
    const orderedLists = [];    // one w:num per <ol> so numbering restarts
    const link = url => { rels.push(url); return 'rIdL' + rels.length; };

    const rPr = f => {
      let x = '';
      if (f.link) x += '<w:rStyle w:val="Hyperlink"/>';
      if (f.code) x += '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>';
      if (f.sym) x += '<w:rFonts w:ascii="Segoe UI Symbol" w:hAnsi="Segoe UI Symbol"/>';
      if (f.b) x += '<w:b/>';
      if (f.i) x += '<w:i/>';
      if (f.s) x += '<w:strike/>';
      if (f.gray) x += '<w:color w:val="808080"/>';
      if (f.u) x += '<w:u w:val="single"/>';
      return x ? `<w:rPr>${x}</w:rPr>` : '';
    };
    const run = (text, f) => {
      const segs = String(text).split('\n'); let out = '';
      segs.forEach((seg, i) => { if (i) out += `<w:r>${rPr(f)}<w:br/></w:r>`; if (seg) out += `<w:r>${rPr(f)}<w:t xml:space="preserve">${xesc(seg)}</w:t></w:r>`; });
      return out;
    };
    function inline(node, f) {
      if (node.nodeType === 3) return run(node.nodeValue.replace(/ /g, ' '), f);
      if (node.nodeType !== 1) return '';
      const g = { ...f };
      switch (node.tagName) {
        case 'B': case 'STRONG': g.b = true; break;
        case 'I': case 'EM': g.i = true; break;
        case 'U': g.u = true; break;
        case 'S': case 'STRIKE': case 'DEL': g.s = true; break;
        case 'CODE': g.code = true; break;
        case 'BR': return '<w:r><w:br/></w:r>';
        case 'A': {
          const href = node.getAttribute('href') || '';
          const inner = [...node.childNodes].map(c => inline(c, { ...g, link: true, u: true })).join('');
          return /^https?:\/\//i.test(href) ? `<w:hyperlink r:id="${link(href)}">${inner}</w:hyperlink>` : inner;
        }
      }
      return [...node.childNodes].map(c => inline(c, g)).join('');
    };
    const inlineAll = (nodes, f = {}) => nodes.map(n => inline(n, f)).join('');
    const para = (runs, ppr = '') => `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${runs}</w:p>`;

    function list(el, level, out) {
      const ordered = el.tagName === 'OL';
      let numId = 1;
      if (ordered) { orderedLists.push(1); numId = 1 + orderedLists.length; }
      for (const li of el.children) {
        if (li.tagName !== 'LI') continue;
        const todo = li.hasAttribute('data-todo'), done = li.getAttribute('data-done') === '1';
        const lvl = Math.min(level, 8);
        const ppr = todo
          ? `<w:pStyle w:val="ListParagraph"/><w:ind w:left="${720 * (lvl + 1)}" w:hanging="360"/>`
          : `<w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="${numId}"/></w:numPr>`;
        const f = todo && done ? { s: true, gray: true } : {};
        let buf = [], emitted = false;
        const flush = () => {
          if (emitted && !buf.length) return;
          const box = todo ? run(done ? '☑ ' : '☐ ', { sym: true }) : '';
          out.push(para(box + inlineAll(buf, f), ppr)); buf = []; emitted = true;
        };
        for (const c of li.childNodes) {
          if (c.nodeType === 1 && (c.tagName === 'UL' || c.tagName === 'OL')) { flush(); list(c, level + 1, out); }
          else buf.push(c);
        }
        flush();
      }
    }

    function blocks(container, out) {
      let buf = [];
      const flush = () => { if (buf.some(n => n.nodeType !== 3 || n.nodeValue.trim())) out.push(para(inlineAll(buf))); buf = []; };
      for (const n of container.childNodes) {
        if (n.nodeType !== 1 || !BLOCK.has(n.tagName)) { buf.push(n); continue; }
        flush();
        const t = n.tagName;
        if (/^H[1-4]$/.test(t)) out.push(para(inlineAll([...n.childNodes]), `<w:pStyle w:val="Heading${t[1]}"/>`));
        else if (t === 'UL' || t === 'OL') list(n, 0, out);
        else if (t === 'BLOCKQUOTE') out.push(para(inlineAll([...n.childNodes]), '<w:pStyle w:val="Quote"/>'));
        else if (t === 'PRE') n.textContent.replace(/\n$/, '').split('\n').forEach(l => out.push(para(run(l, { code: true }), '<w:pStyle w:val="Code"/>')));
        else if (t === 'HR') out.push(para('', '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr>'));
        else if (hasBlock(n)) blocks(n, out);               // P / DIV
        else out.push(para(inlineAll([...n.childNodes])));
      }
      flush();
    }

    const body = [];
    items.forEach((it, idx) => {
      if (idx) body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
      body.push(para(run(it.title, {}), '<w:pStyle w:val="Title"/>'));
      if (it.tags && it.tags.length) body.push(para(run(it.tags.map(t => '#' + t).join('  '), { gray: true }), '<w:pStyle w:val="Tags"/>'));
      const root = new DOMParser().parseFromString('<body>' + it.html + '</body>', 'text/html').body;
      blocks(root, body);
    });
    if (!body.length) body.push('<w:p/>');
    const sect = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>';
    return { document: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W}" xmlns:r="${R}"><w:body>${body.join('')}${sect}</w:body></w:document>`, rels, orderedLists };
  }

  // ---------- static parts ----------
  const numbering = orderedCount => {
    const lvls = kind => Array.from({ length: 9 }, (_, i) => {
      const bullet = kind === 'bullet', fmt = bullet ? 'bullet' : ['decimal', 'lowerLetter', 'lowerRoman'][i % 3];
      const text = bullet ? ['•', '◦', '▪'][i % 3] : `%${i + 1}.`;
      return `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (i + 1)}" w:hanging="360"/></w:pPr></w:lvl>`;
    }).join('');
    let x = `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${lvls('bullet')}</w:abstractNum>` +
      `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${lvls('decimal')}</w:abstractNum>` +
      '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>';
    for (let k = 0; k < orderedCount; k++)
      x += `<w:num w:numId="${k + 2}"><w:abstractNumId w:val="1"/>${Array.from({ length: 9 }, (_, i) => `<w:lvlOverride w:ilvl="${i}"><w:startOverride w:val="1"/></w:lvlOverride>`).join('')}</w:num>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="${W}">${x}</w:numbering>`;
  };
  const style = (id, name, ppr, rpr, extra = '') =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/>${extra}<w:qFormat/>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}</w:style>`;
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="${W}">` +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft YaHei" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    style('Title', 'Title', '<w:keepNext/><w:spacing w:before="0" w:after="160"/>', '<w:b/><w:sz w:val="44"/><w:szCs w:val="44"/>') +
    style('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="36"/><w:szCs w:val="36"/>') +
    style('Heading2', 'heading 2', '<w:keepNext/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="1"/>', '<w:b/><w:sz w:val="30"/><w:szCs w:val="30"/>') +
    style('Heading3', 'heading 3', '<w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="2"/>', '<w:b/><w:sz w:val="26"/><w:szCs w:val="26"/>') +
    style('Heading4', 'heading 4', '<w:keepNext/><w:spacing w:before="160" w:after="60"/><w:outlineLvl w:val="3"/>', '<w:b/><w:sz w:val="24"/><w:szCs w:val="24"/>') +
    style('ListParagraph', 'List Paragraph', '<w:spacing w:after="40"/><w:contextualSpacing/>', '') +
    style('Quote', 'Quote', '<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="BBBBBB"/></w:pBdr><w:ind w:left="360"/>', '<w:i/><w:color w:val="666666"/>') +
    style('Code', 'Code', '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/><w:spacing w:after="0"/>', '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="20"/>') +
    style('Tags', 'Tags', '<w:spacing w:after="200"/>', '<w:sz w:val="20"/>') +
    '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>' +
    '</w:styles>';

  window.makeDocx = items => {
    const { document: doc, rels, orderedLists } = convert(items);
    const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rIdStyles" Type="${R}/styles" Target="styles.xml"/>` +
      `<Relationship Id="rIdNum" Type="${R}/numbering" Target="numbering.xml"/>` +
      rels.map((u, i) => `<Relationship Id="rIdL${i + 1}" Type="${R}/hyperlink" Target="${xesc(u)}" TargetMode="External"/>`).join('') + '</Relationships>';
    return zip([
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>'],
      ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`],
      ['word/document.xml', doc],
      ['word/_rels/document.xml.rels', docRels],
      ['word/styles.xml', STYLES],
      ['word/numbering.xml', numbering(orderedLists.length)]
    ]);
  };
})();
