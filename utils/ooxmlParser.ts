import JSZip from 'jszip';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getMimeFromExt(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  return 'image/png';
}

function getAttr(el: Element | null, names: string[]): string | null {
  if (!el) return null;
  for (const n of names) {
    const val = el.getAttribute(n);
    if (val !== null) return val;
  }
  return null;
}

function findDirectOrDescendant(el: Element, localName: string): Element[] {
  const out: Element[] = [];
  const all = el.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === localName) {
      out.push(all[i]);
    }
  }
  return out;
}

function findFirstChild(el: Element, localName: string): Element | null {
  for (let i = 0; i < el.children.length; i++) {
    if (el.children[i].localName === localName) {
      return el.children[i];
    }
  }
  return null;
}

export async function parseDocxToHtml(arrayBuffer: ArrayBuffer): Promise<{
  html: string;
  title: string;
  wordCount: number;
}> {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error('Invalid .docx file: word/document.xml not found.');
  }

  const docXmlText = await docEntry.async('text');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(docXmlText, 'application/xml');

  // Map relationship IDs to base64 image data URLs
  const mediaMap: Record<string, string> = {};
  const relsEntry = zip.file('word/_rels/document.xml.rels');
  if (relsEntry) {
    const relsXml = parser.parseFromString(await relsEntry.async('text'), 'application/xml');
    const relEls = Array.from(relsXml.getElementsByTagName('Relationship'));
    for (const rel of relEls) {
      const id = rel.getAttribute('Id') || '';
      const target = rel.getAttribute('Target') || '';
      if (!id || !target) continue;
      const cleanPath = target.startsWith('/') ? target.slice(1) : `word/${target.replace(/^\.\//, '')}`;
      const mediaFile = zip.file(cleanPath);
      if (mediaFile && /\.(png|jpe?g|gif|webp)$/i.test(cleanPath)) {
        const b64 = await mediaFile.async('base64');
        mediaMap[id] = `data:${getMimeFromExt(cleanPath)};base64,${b64}`;
      }
    }
  }

  const body = findDirectOrDescendant(xmlDoc.documentElement, 'body')[0];
  if (!body) {
    return { html: '<p></p>', title: 'Document', wordCount: 0 };
  }

  let plainWordText = '';
  let detectedTitle = '';

  const renderRun = (runEl: Element): string => {
    const rPr = findFirstChild(runEl, 'rPr');
    let bold = false;
    let italic = false;
    let underline = false;
    let strike = false;
    let colorHex = '';
    let fontSizePt = 0;

    if (rPr) {
      const bEl = findFirstChild(rPr, 'b');
      if (bEl && getAttr(bEl, ['w:val', 'val']) !== '0' && getAttr(bEl, ['w:val', 'val']) !== 'false') {
        bold = true;
      }
      const iEl = findFirstChild(rPr, 'i');
      if (iEl && getAttr(iEl, ['w:val', 'val']) !== '0' && getAttr(iEl, ['w:val', 'val']) !== 'false') {
        italic = true;
      }
      const uEl = findFirstChild(rPr, 'u');
      if (uEl && getAttr(uEl, ['w:val', 'val']) !== 'none') {
        underline = true;
      }
      const sEl = findFirstChild(rPr, 'strike');
      if (sEl && getAttr(sEl, ['w:val', 'val']) !== '0') {
        strike = true;
      }
      const cEl = findFirstChild(rPr, 'color');
      const rawColor = getAttr(cEl, ['w:val', 'val']);
      if (rawColor && /^[0-9a-fA-F]{6}$/.test(rawColor) && rawColor.toUpperCase() !== '000000') {
        colorHex = `#${rawColor}`;
      }
      const szEl = findFirstChild(rPr, 'sz');
      const rawSz = getAttr(szEl, ['w:val', 'val']);
      if (rawSz && !Number.isNaN(Number(rawSz))) {
        fontSizePt = Number(rawSz) / 2;
      }
    }

    // Check for inline images
    const blips = findDirectOrDescendant(runEl, 'blip');
    let imageHtml = '';
    for (const blip of blips) {
      const rId = getAttr(blip, ['r:embed', 'embed']);
      if (rId && mediaMap[rId]) {
        imageHtml += `<img src="${mediaMap[rId]}" alt="Embedded image" style="max-width:100%;height:auto;margin:8px 0;border-radius:4px;" />`;
      }
    }

    let content = '';
    for (let i = 0; i < runEl.children.length; i++) {
      const ch = runEl.children[i];
      if (ch.localName === 't') {
        const txt = ch.textContent || '';
        plainWordText += txt + ' ';
        content += escapeHtml(txt);
      } else if (ch.localName === 'tab') {
        content += '&nbsp;&nbsp;&nbsp;&nbsp;';
      } else if (ch.localName === 'br') {
        content += '<br />';
      }
    }

    if (!content && !imageHtml) return '';

    const styles: string[] = [];
    if (colorHex) styles.push(`color:${colorHex}`);
    if (fontSizePt >= 8 && fontSizePt <= 48) styles.push(`font-size:${fontSizePt}pt`);
    if (underline) styles.push('text-decoration:underline');
    if (strike) styles.push('text-decoration:line-through');

    let styled = content;
    if (bold) styled = `<strong>${styled}</strong>`;
    if (italic) styled = `<em>${styled}</em>`;
    if (styles.length > 0 && styled) {
      styled = `<span style="${styles.join(';')}">${styled}</span>`;
    }
    return imageHtml + styled;
  };

  const renderParagraph = (pEl: Element): string => {
    const pPr = findFirstChild(pEl, 'pPr');
    let tag: 'p' | 'h1' | 'h2' | 'h3' | 'h4' | 'li' = 'p';
    let align = '';

    if (pPr) {
      const pStyle = findFirstChild(pPr, 'pStyle');
      const styleVal = (getAttr(pStyle, ['w:val', 'val']) || '').toLowerCase();
      if (styleVal === 'title' || styleVal === 'heading1' || styleVal === '1') tag = 'h1';
      else if (styleVal === 'subtitle' || styleVal === 'heading2' || styleVal === '2') tag = 'h2';
      else if (styleVal === 'heading3' || styleVal === '3') tag = 'h3';
      else if (styleVal.startsWith('heading')) tag = 'h4';

      const numPr = findFirstChild(pPr, 'numPr');
      if (numPr && tag === 'p') {
        tag = 'li';
      }

      const jc = findFirstChild(pPr, 'jc');
      const jcVal = (getAttr(jc, ['w:val', 'val']) || '').toLowerCase();
      if (jcVal === 'center' || jcVal === 'right' || jcVal === 'both' || jcVal === 'justify') {
        align = jcVal === 'both' ? 'justify' : jcVal;
      }
    }

    let inner = '';
    for (let i = 0; i < pEl.children.length; i++) {
      const child = pEl.children[i];
      if (child.localName === 'r') {
        inner += renderRun(child);
      } else if (child.localName === 'hyperlink') {
        const runs = findDirectOrDescendant(child, 'r');
        const linkBody = runs.map(renderRun).join('');
        inner += `<span style="color:#2563eb;text-decoration:underline;">${linkBody}</span>`;
      }
    }

    if (!detectedTitle && tag === 'h1' && pEl.textContent) {
      detectedTitle = pEl.textContent.trim();
    }

    const alignAttr = align ? ` style="text-align:${align};"` : '';
    if (!inner.trim()) {
      return tag === 'p' ? '<p style="min-height:0.9em;"></p>' : '';
    }
    return `<${tag}${alignAttr}>${inner}</${tag}>`;
  };

  const renderTable = (tblEl: Element): string => {
    const rows = Array.from(tblEl.children).filter((c) => c.localName === 'tr');
    const rowsHtml = rows
      .map((tr, rIdx) => {
        const cells = Array.from(tr.children).filter((c) => c.localName === 'tc');
        const cellsHtml = cells
          .map((tc) => {
            const inner = Array.from(tc.children)
              .filter((c) => c.localName === 'p')
              .map(renderParagraph)
              .join('');
            const tag = rIdx === 0 ? 'th' : 'td';
            return `<${tag} style="border:1px solid #cbd5e1;padding:6px 10px;text-align:left;vertical-align:top;">${inner}</${tag}>`;
          })
          .join('');
        return `<tr>${cellsHtml}</tr>`;
      })
      .join('');
    return `<table style="width:100%;border-collapse:collapse;margin:12px 0;font-size:10.5pt;">${rowsHtml}</table>`;
  };

  const blocks: string[] = [];
  let inList = false;

  for (let i = 0; i < body.children.length; i++) {
    const node = body.children[i];
    if (node.localName === 'p') {
      const pHtml = renderParagraph(node);
      if (pHtml.startsWith('<li')) {
        if (!inList) {
          blocks.push('<ul style="padding-left:22px;margin:8px 0;list-style-type:disc;">');
          inList = true;
        }
        blocks.push(pHtml);
      } else {
        if (inList) {
          blocks.push('</ul>');
          inList = false;
        }
        if (pHtml) blocks.push(pHtml);
      }
    } else if (node.localName === 'tbl') {
      if (inList) {
        blocks.push('</ul>');
        inList = false;
      }
      blocks.push(renderTable(node));
    }
  }
  if (inList) blocks.push('</ul>');

  const trimmedWords = plainWordText.trim();
  const wordCount = trimmedWords ? trimmedWords.split(/\s+/).length : 0;

  return {
    html: blocks.join('\n'),
    title: detectedTitle || 'Word Document',
    wordCount,
  };
}

export interface PptxSlideData {
  slideNumber: number;
  title: string;
  bullets: string[];
  images: string[];
  notes?: string;
}

export async function parsePptxSlides(arrayBuffer: ArrayBuffer): Promise<PptxSlideData[]> {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const slideEntries = Object.keys(zip.files)
    .map((name) => {
      const m = /^ppt\/slides\/slide(\d+)\.xml$/i.exec(name);
      return m ? { name, num: parseInt(m[1], 10) } : null;
    })
    .filter((x): x is { name: string; num: number } => Boolean(x))
    .sort((a, b) => a.num - b.num);

  if (slideEntries.length === 0) {
    throw new Error('No slides found inside .pptx archive.');
  }

  const parser = new DOMParser();
  const slides: PptxSlideData[] = [];

  for (const entry of slideEntries) {
    const slideFile = zip.file(entry.name);
    if (!slideFile) continue;
    const xml = parser.parseFromString(await slideFile.async('text'), 'application/xml');

    // Load slide relationships for images & notes
    const relPath = `ppt/slides/_rels/slide${entry.num}.xml.rels`;
    const mediaMap: Record<string, string> = {};
    let notesText = '';
    const relsFile = zip.file(relPath);
    if (relsFile) {
      const relsXml = parser.parseFromString(await relsFile.async('text'), 'application/xml');
      const relEls = Array.from(relsXml.getElementsByTagName('Relationship'));
      for (const rel of relEls) {
        const id = rel.getAttribute('Id') || '';
        const target = rel.getAttribute('Target') || '';
        const resolved = target.replace(/^\.\.\//, 'ppt/').replace(/^\//, '');
        const f = zip.file(resolved);
        if (f && /\.(png|jpe?g|gif|webp)$/i.test(resolved)) {
          const b64 = await f.async('base64');
          mediaMap[id] = `data:${getMimeFromExt(resolved)};base64,${b64}`;
        } else if (f && /notesSlides\/notesSlide/i.test(resolved)) {
          const nXml = parser.parseFromString(await f.async('text'), 'application/xml');
          const tNodes = findDirectOrDescendant(nXml.documentElement, 't');
          notesText = tNodes
            .map((n) => n.textContent || '')
            .join(' ')
            .trim();
        }
      }
    }

    const shapes = findDirectOrDescendant(xml.documentElement, 'sp');
    const paragraphsByShape: Array<{ isTitle: boolean; lines: string[] }> = [];

    for (const sp of shapes) {
      const phEls = findDirectOrDescendant(sp, 'ph');
      const phType = phEls[0] ? getAttr(phEls[0], ['type']) || '' : '';
      const isTitle = phType === 'title' || phType === 'ctrTitle';

      const paras = findDirectOrDescendant(sp, 'p');
      const lines: string[] = [];
      for (const p of paras) {
        const tEls = findDirectOrDescendant(p, 't');
        const joined = tEls.map((n) => n.textContent || '').join('').trim();
        if (joined) lines.push(joined);
      }
      if (lines.length > 0) {
        paragraphsByShape.push({ isTitle, lines });
      }
    }

    let title = '';
    const bullets: string[] = [];
    const titleShape = paragraphsByShape.find((s) => s.isTitle);
    if (titleShape) {
      title = titleShape.lines.join(' ');
    }
    paragraphsByShape.forEach((s) => {
      if (s === titleShape) return;
      s.lines.forEach((l) => {
        if (!title) title = l;
        else bullets.push(l);
      });
    });

    const images = Object.values(mediaMap);
    slides.push({
      slideNumber: entry.num,
      title: title || `Slide ${entry.num}`,
      bullets,
      images,
      notes: notesText || undefined,
    });
  }

  return slides;
}

export async function buildPptxFromSlideImages(
  slides: Array<{ dataUrl: string; width: number; height: number }>,
  aspect: '16:9' | '4:3' | 'original'
): Promise<Blob> {
  if (slides.length === 0) {
    throw new Error('At least one slide image is required.');
  }

  const zip = new JSZip();

  let slideCx = 12192000; // 13.333 in (16:9)
  let slideCy = 6858000; // 7.5 in
  if (aspect === '4:3') {
    slideCx = 9144000;
    slideCy = 6858000;
  } else if (aspect === 'original') {
    const first = slides[0];
    const ratio = first.height / Math.max(1, first.width);
    slideCx = 9144000; // 10 in
    slideCy = Math.max(3000000, Math.min(13000000, Math.round(slideCx * ratio)));
  }

  const slideContentTypes: string[] = [];
  const presRels: string[] = [];
  const sldIdList: string[] = [];
  let hasPng = false;
  let hasJpg = false;

  for (let i = 0; i < slides.length; i++) {
    const idx = i + 1;
    const item = slides[i];
    const isJpg = item.dataUrl.startsWith('data:image/jpeg') || item.dataUrl.startsWith('data:image/jpg');
    const ext = isJpg ? 'jpg' : 'png';
    if (isJpg) hasJpg = true;
    else hasPng = true;

    const base64Data = item.dataUrl.split(',')[1] || '';
    zip.file(`ppt/media/image${idx}.${ext}`, base64Data, { base64: true });

    // Compute centered aspect-preserving rect inside slideCx x slideCy
    const scale = Math.min(slideCx / Math.max(1, item.width), slideCy / Math.max(1, item.height));
    const picCx = Math.round(item.width * scale);
    const picCy = Math.round(item.height * scale);
    const offX = Math.round((slideCx - picCx) / 2);
    const offY = Math.round((slideCy - picCy) / 2);

    zip.file(
      `ppt/slides/slide${idx}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      <p:pic>
        <p:nvPicPr><p:cNvPr id="2" name="PDF Page ${idx}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>
        <p:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
        <p:spPr>
          <a:xfrm><a:off x="${offX}" y="${offY}"/><a:ext cx="${picCx}" cy="${picCy}"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        </p:spPr>
      </p:pic>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`
    );

    zip.file(
      `ppt/slides/_rels/slide${idx}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${idx}.${ext}"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
</Relationships>`
    );

    slideContentTypes.push(
      `<Override PartName="/ppt/slides/slide${idx}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
    );
    presRels.push(
      `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${idx}.xml"/>`
    );
    sldIdList.push(`<p:sldId id="${255 + idx}" r:id="rId${idx + 1}"/>`);
  }

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasPng ? '<Default Extension="png" ContentType="image/png"/>' : ''}
  ${hasJpg ? '<Default Extension="jpg" ContentType="image/jpeg"/>' : ''}
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  ${slideContentTypes.join('\n  ')}
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`
  );

  zip.file(
    'ppt/presentation.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${sldIdList.join('')}</p:sldIdLst>
  <p:sldSz cx="${slideCx}" cy="${slideCy}"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`
  );

  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
  ${presRels.join('\n  ')}
  <Relationship Id="rId${slides.length + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>
</Relationships>`
  );

  zip.file(
    'ppt/slideMasters/slideMaster1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`
  );

  zip.file(
    'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`
  );

  zip.file(
    'ppt/slideLayouts/slideLayout1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank">
  <p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`
  );

  zip.file(
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`
  );

  zip.file(
    'ppt/theme/theme1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office Theme">
  <a:themeElements>
    <a:clrScheme name="Office">
      <a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>
      <a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1F497D"/></a:dk2>
      <a:lt2><a:srgbClr val="EEECE1"/></a:lt2>
      <a:accent1><a:srgbClr val="4F81BD"/></a:accent1>
      <a:accent2><a:srgbClr val="C0504D"/></a:accent2>
      <a:accent3><a:srgbClr val="9BBB59"/></a:accent3>
      <a:accent4><a:srgbClr val="8064A2"/></a:accent4>
      <a:accent5><a:srgbClr val="4BACC6"/></a:accent5>
      <a:accent6><a:srgbClr val="F79646"/></a:accent6>
      <a:hlink><a:srgbClr val="0000FF"/></a:hlink>
      <a:folHlink><a:srgbClr val="800080"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Office">
      <a:majorFont><a:latin typeface="Calibri"/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Office">
      <a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>
      <a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="25400"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="38100"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>
      <a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
      <a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
</a:theme>`
  );

  return zip.generateAsync({ type: 'blob' });
}
