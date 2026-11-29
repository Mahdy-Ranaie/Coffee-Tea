/* Deterministic, dependency-free DOCX generation for the canonical Markdown subset. */
const fs = require('node:fs');
const path = require('node:path');
const folder = path.join(__dirname, '..', 'docs', 'master-prompts');
const xml = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function zip(entries) {
  const chunks=[], central=[]; let offset=0;
  const crc32=b=>{let c=0xffffffff;for(const x of b){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
  for(const [name,content] of entries){
    const n=Buffer.from(name), b=Buffer.from(content), crc=crc32(b);
    const l=Buffer.alloc(30), d=Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50,0); l.writeUInt16LE(20,4); l.writeUInt16LE(33,12); l.writeUInt32LE(crc,14); l.writeUInt32LE(b.length,18); l.writeUInt32LE(b.length,22); l.writeUInt16LE(n.length,26);
    d.writeUInt32LE(0x02014b50,0); d.writeUInt16LE(20,4); d.writeUInt16LE(20,6); d.writeUInt16LE(33,14); d.writeUInt32LE(crc,16); d.writeUInt32LE(b.length,20); d.writeUInt32LE(b.length,24); d.writeUInt16LE(n.length,28); d.writeUInt32LE(offset,42);
    chunks.push(l,n,b);central.push(d,n);offset+=l.length+n.length+b.length;
  }
  const cd=Buffer.concat(central), end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...chunks,cd,end]);
}
function generate(md){
  const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const p=md.trimEnd().split('\n').filter(Boolean).map(line=>{const heading=line.startsWith('# ')?'Title':line.startsWith('## ')?'Heading1':'Normal';return `<w:p><w:pPr><w:pStyle w:val="${heading}"/>${md.startsWith('# Prompt05') && line.startsWith('## 4.')?'<w:pageBreakBefore/>':''}</w:pPr><w:r><w:t xml:space="preserve">${xml(line.replace(/^#{1,2} /,''))}</w:t></w:r></w:p>`;}).join('');
  const styles=`<w:styles xmlns:w="${ns}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="21"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="100" w:line="255" w:lineRule="auto"/><w:widowControl/></w:pPr><w:rPr><w:color w:val="2B2927"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:after="180"/></w:pPr><w:rPr><w:b/><w:color w:val="38271E"/><w:sz w:val="44"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="160" w:after="75"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="765335"/><w:sz w:val="28"/></w:rPr></w:style></w:styles>`;
  const document=`<w:document xmlns:w="${ns}"><w:body>${p}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1100" w:bottom="1000" w:left="1100"/></w:sectPr></w:body></w:document>`;
  const types='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>';
  const rels=(type,target)=>`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/></Relationships>`;
  return zip([['[Content_Types].xml',types],['_rels/.rels',rels('officeDocument','word/document.xml')],['word/document.xml',document],['word/styles.xml',styles],['word/_rels/document.xml.rels',rels('styles','styles.xml')]]);
}
for(const file of fs.readdirSync(folder).filter(f=>/^Prompt0[1-5]-.*\.md$/.test(f)).sort()){
  const markdown = fs.readFileSync(path.join(folder, file), 'utf8').replace(/\r\n/g, '\n');
  const target=path.join(folder,file.replace(/\.md$/,'.docx')), data=generate(markdown);
  if(process.argv.includes('--check')){if(!fs.existsSync(target)||!fs.readFileSync(target).equals(data)){console.error('Out of sync: '+file);process.exitCode=1;}}else fs.writeFileSync(target,data);
}
