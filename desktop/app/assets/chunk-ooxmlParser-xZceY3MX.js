import{J as U}from"./chunk-_toolazon-cdn_jszip-u4eveJcW.js";function G(i){return i.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}function W(i){const n=i.toLowerCase();return n.endsWith(".jpg")||n.endsWith(".jpeg")?"image/jpeg":n.endsWith(".gif")?"image/gif":n.endsWith(".webp")?"image/webp":n.endsWith(".svg")?"image/svg+xml":"image/png"}function T(i,n){if(!i)return null;for(const a of n){const r=i.getAttribute(a);if(r!==null)return r}return null}function j(i,n){const a=[],r=i.getElementsByTagName("*");for(let f=0;f<r.length;f++)r[f].localName===n&&a.push(r[f]);return a}function F(i,n){for(let a=0;a<i.children.length;a++)if(i.children[a].localName===n)return i.children[a];return null}async function X(i){const n=await U.loadAsync(i),a=n.file("word/document.xml");if(!a)throw new Error("Invalid .docx file: word/document.xml not found.");const r=await a.async("text"),f=new DOMParser,h=f.parseFromString(r,"application/xml"),x={},D=n.file("word/_rels/document.xml.rels");if(D){const e=f.parseFromString(await D.async("text"),"application/xml"),t=Array.from(e.getElementsByTagName("Relationship"));for(const l of t){const m=l.getAttribute("Id")||"",d=l.getAttribute("Target")||"";if(!m||!d)continue;const c=d.startsWith("/")?d.slice(1):`word/${d.replace(/^\.\//,"")}`,o=n.file(c);if(o&&/\.(png|jpe?g|gif|webp)$/i.test(c)){const s=await o.async("base64");x[m]=`data:${W(c)};base64,${s}`}}}const L=j(h.documentElement,"body")[0];if(!L)return{html:"<p></p>",title:"Document",wordCount:0};let M="",u="";const p=e=>{const t=F(e,"rPr");let l=!1,m=!1,d=!1,c=!1,o="",s=0;if(t){const $=F(t,"b");$&&T($,["w:val","val"])!=="0"&&T($,["w:val","val"])!=="false"&&(l=!0);const w=F(t,"i");w&&T(w,["w:val","val"])!=="0"&&T(w,["w:val","val"])!=="false"&&(m=!0);const R=F(t,"u");R&&T(R,["w:val","val"])!=="none"&&(d=!0);const H=F(t,"strike");H&&T(H,["w:val","val"])!=="0"&&(c=!0);const B=F(t,"color"),A=T(B,["w:val","val"]);A&&/^[0-9a-fA-F]{6}$/.test(A)&&A.toUpperCase()!=="000000"&&(o=`#${A}`);const z=F(t,"sz"),O=T(z,["w:val","val"]);O&&!Number.isNaN(Number(O))&&(s=Number(O)/2)}const P=j(e,"blip");let y="";for(const $ of P){const w=T($,["r:embed","embed"]);w&&x[w]&&(y+=`<img src="${x[w]}" alt="Embedded image" style="max-width:100%;height:auto;margin:8px 0;border-radius:4px;" />`)}let v="";for(let $=0;$<e.children.length;$++){const w=e.children[$];if(w.localName==="t"){const R=w.textContent||"";M+=R+" ",v+=G(R)}else w.localName==="tab"?v+="&nbsp;&nbsp;&nbsp;&nbsp;":w.localName==="br"&&(v+="<br />")}if(!v&&!y)return"";const k=[];o&&k.push(`color:${o}`),s>=8&&s<=48&&k.push(`font-size:${s}pt`),d&&k.push("text-decoration:underline"),c&&k.push("text-decoration:line-through");let N=v;return l&&(N=`<strong>${N}</strong>`),m&&(N=`<em>${N}</em>`),k.length>0&&N&&(N=`<span style="${k.join(";")}">${N}</span>`),y+N},b=e=>{const t=F(e,"pPr");let l="p",m="";if(t){const o=F(t,"pStyle"),s=(T(o,["w:val","val"])||"").toLowerCase();s==="title"||s==="heading1"||s==="1"?l="h1":s==="subtitle"||s==="heading2"||s==="2"?l="h2":s==="heading3"||s==="3"?l="h3":s.startsWith("heading")&&(l="h4"),F(t,"numPr")&&l==="p"&&(l="li");const y=F(t,"jc"),v=(T(y,["w:val","val"])||"").toLowerCase();(v==="center"||v==="right"||v==="both"||v==="justify")&&(m=v==="both"?"justify":v)}let d="";for(let o=0;o<e.children.length;o++){const s=e.children[o];if(s.localName==="r")d+=p(s);else if(s.localName==="hyperlink"){const y=j(s,"r").map(p).join("");d+=`<span style="color:#2563eb;text-decoration:underline;">${y}</span>`}}!u&&l==="h1"&&e.textContent&&(u=e.textContent.trim());const c=m?` style="text-align:${m};"`:"";return d.trim()?`<${l}${c}>${d}</${l}>`:l==="p"?'<p style="min-height:0.9em;"></p>':""},I=e=>`<table style="width:100%;border-collapse:collapse;margin:12px 0;font-size:10.5pt;">${Array.from(e.children).filter(m=>m.localName==="tr").map((m,d)=>`<tr>${Array.from(m.children).filter(s=>s.localName==="tc").map(s=>{const P=Array.from(s.children).filter(v=>v.localName==="p").map(b).join(""),y=d===0?"th":"td";return`<${y} style="border:1px solid #cbd5e1;padding:6px 10px;text-align:left;vertical-align:top;">${P}</${y}>`}).join("")}</tr>`).join("")}</table>`,g=[];let C=!1;for(let e=0;e<L.children.length;e++){const t=L.children[e];if(t.localName==="p"){const l=b(t);l.startsWith("<li")?(C||(g.push('<ul style="padding-left:22px;margin:8px 0;list-style-type:disc;">'),C=!0),g.push(l)):(C&&(g.push("</ul>"),C=!1),l&&g.push(l))}else t.localName==="tbl"&&(C&&(g.push("</ul>"),C=!1),g.push(I(t)))}C&&g.push("</ul>");const S=M.trim(),E=S?S.split(/\s+/).length:0;return{html:g.join(`
`),title:u||"Word Document",wordCount:E}}async function J(i){const n=await U.loadAsync(i),a=Object.keys(n.files).map(h=>{const x=/^ppt\/slides\/slide(\d+)\.xml$/i.exec(h);return x?{name:h,num:parseInt(x[1],10)}:null}).filter(h=>!!h).sort((h,x)=>h.num-x.num);if(a.length===0)throw new Error("No slides found inside .pptx archive.");const r=new DOMParser,f=[];for(const h of a){const x=n.file(h.name);if(!x)continue;const D=r.parseFromString(await x.async("text"),"application/xml"),L=`ppt/slides/_rels/slide${h.num}.xml.rels`,M={};let u="";const p=n.file(L);if(p){const e=r.parseFromString(await p.async("text"),"application/xml"),t=Array.from(e.getElementsByTagName("Relationship"));for(const l of t){const m=l.getAttribute("Id")||"",c=(l.getAttribute("Target")||"").replace(/^\.\.\//,"ppt/").replace(/^\//,""),o=n.file(c);if(o&&/\.(png|jpe?g|gif|webp)$/i.test(c)){const s=await o.async("base64");M[m]=`data:${W(c)};base64,${s}`}else if(o&&/notesSlides\/notesSlide/i.test(c)){const s=r.parseFromString(await o.async("text"),"application/xml");u=j(s.documentElement,"t").map(y=>y.textContent||"").join(" ").trim()}}}const b=j(D.documentElement,"sp"),I=[];for(const e of b){const t=j(e,"ph"),l=t[0]&&T(t[0],["type"])||"",m=l==="title"||l==="ctrTitle",d=j(e,"p"),c=[];for(const o of d){const P=j(o,"t").map(y=>y.textContent||"").join("").trim();P&&c.push(P)}c.length>0&&I.push({isTitle:m,lines:c})}let g="";const C=[],S=I.find(e=>e.isTitle);S&&(g=S.lines.join(" ")),I.forEach(e=>{e!==S&&e.lines.forEach(t=>{g?C.push(t):g=t})});const E=Object.values(M);f.push({slideNumber:h.num,title:g||`Slide ${h.num}`,bullets:C,images:E,notes:u||void 0})}return f}async function q(i,n){if(i.length===0)throw new Error("At least one slide image is required.");const a=new U;let r=12192e3,f=6858e3;if(n==="4:3")r=9144e3,f=6858e3;else if(n==="original"){const u=i[0],p=u.height/Math.max(1,u.width);r=9144e3,f=Math.max(3e6,Math.min(13e6,Math.round(r*p)))}const h=[],x=[],D=[];let L=!1,M=!1;for(let u=0;u<i.length;u++){const p=u+1,b=i[u],I=b.dataUrl.startsWith("data:image/jpeg")||b.dataUrl.startsWith("data:image/jpg"),g=I?"jpg":"png";I?M=!0:L=!0;const C=b.dataUrl.split(",")[1]||"";a.file(`ppt/media/image${p}.${g}`,C,{base64:!0});const S=Math.min(r/Math.max(1,b.width),f/Math.max(1,b.height)),E=Math.round(b.width*S),e=Math.round(b.height*S),t=Math.round((r-E)/2),l=Math.round((f-e)/2);a.file(`ppt/slides/slide${p}.xml`,`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      <p:pic>
        <p:nvPicPr><p:cNvPr id="2" name="PDF Page ${p}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>
        <p:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
        <p:spPr>
          <a:xfrm><a:off x="${t}" y="${l}"/><a:ext cx="${E}" cy="${e}"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        </p:spPr>
      </p:pic>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`),a.file(`ppt/slides/_rels/slide${p}.xml.rels`,`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${p}.${g}"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
</Relationships>`),h.push(`<Override PartName="/ppt/slides/slide${p}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`),x.push(`<Relationship Id="rId${p+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${p}.xml"/>`),D.push(`<p:sldId id="${255+p}" r:id="rId${p+1}"/>`)}return a.file("[Content_Types].xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${L?'<Default Extension="png" ContentType="image/png"/>':""}
  ${M?'<Default Extension="jpg" ContentType="image/jpeg"/>':""}
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  ${h.join(`
  `)}
</Types>`),a.file("_rels/.rels",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`),a.file("ppt/presentation.xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${D.join("")}</p:sldIdLst>
  <p:sldSz cx="${r}" cy="${f}"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`),a.file("ppt/_rels/presentation.xml.rels",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
  ${x.join(`
  `)}
  <Relationship Id="rId${i.length+2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>
</Relationships>`),a.file("ppt/slideMasters/slideMaster1.xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`),a.file("ppt/slideMasters/_rels/slideMaster1.xml.rels",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`),a.file("ppt/slideLayouts/slideLayout1.xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank">
  <p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`),a.file("ppt/slideLayouts/_rels/slideLayout1.xml.rels",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`),a.file("ppt/theme/theme1.xml",`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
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
</a:theme>`),a.generateAsync({type:"blob"})}export{J as a,q as b,X as p};
//# sourceMappingURL=chunk-ooxmlParser-xZceY3MX.js.map
