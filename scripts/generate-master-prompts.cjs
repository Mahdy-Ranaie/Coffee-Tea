/** Synchronizes deterministic DOCX copies with the canonical Markdown prompts. */
const fs = require("node:fs");
const path = require("node:path");
const promptDirectory = path.join(__dirname, "..", "docs", "master-prompts");
const checkOnly = process.argv.includes("--check");

/** Escapes text before embedding it in an XML text node. */
const escapeXml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Computes the unsigned ZIP checksum for a stored entry. */
function crc32(bytes) {
  let checksum = 0xffffffff;
  for (const byte of bytes) {
    checksum ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      checksum = (checksum >>> 1) ^ (checksum & 1 ? 0xedb88320 : 0);
    }
  }
  return (checksum ^ 0xffffffff) >>> 0;
}

/** Packages UTF-8 document parts in a deterministic, uncompressed ZIP archive. */
function zip(entries) {
  const fileRecords = [];
  const directoryRecords = [];
  let fileOffset = 0;
  const zipVersion = 20;
  const dosDate = 33; // 1980-01-01 is the earliest representable date.
  for (const [name, content] of entries) {
    const filename = Buffer.from(name);
    const bytes = Buffer.from(content);
    const checksum = crc32(bytes);
    const fileHeader = Buffer.alloc(30);
    const directoryHeader = Buffer.alloc(46);

    fileHeader.writeUInt32LE(0x04034b50, 0);
    fileHeader.writeUInt16LE(zipVersion, 4);
    fileHeader.writeUInt16LE(dosDate, 12);
    fileHeader.writeUInt32LE(checksum, 14);
    fileHeader.writeUInt32LE(bytes.length, 18);
    fileHeader.writeUInt32LE(bytes.length, 22);
    fileHeader.writeUInt16LE(filename.length, 26);

    directoryHeader.writeUInt32LE(0x02014b50, 0);
    directoryHeader.writeUInt16LE(zipVersion, 4);
    directoryHeader.writeUInt16LE(zipVersion, 6);
    directoryHeader.writeUInt16LE(dosDate, 14);
    directoryHeader.writeUInt32LE(checksum, 16);
    directoryHeader.writeUInt32LE(bytes.length, 20);
    directoryHeader.writeUInt32LE(bytes.length, 24);
    directoryHeader.writeUInt16LE(filename.length, 28);
    directoryHeader.writeUInt32LE(fileOffset, 42);

    fileRecords.push(fileHeader, filename, bytes);
    directoryRecords.push(directoryHeader, filename);
    fileOffset += fileHeader.length + filename.length + bytes.length;
  }
  const directory = Buffer.concat(directoryRecords);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(fileOffset, 16);
  return Buffer.concat([...fileRecords, directory, end]);
}

/** Renders the approved line-oriented Markdown subset using the existing Word styles. */
function renderParagraphs(markdown) {
  const isWorkflow = markdown.startsWith("# Prompt05");
  return markdown
    .trimEnd()
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const style = line.startsWith("# ")
        ? "Title"
        : line.startsWith("## ")
          ? "Heading1"
          : "Normal";
      const pageBreak = isWorkflow && line.startsWith("## 4.") ? "<w:pageBreakBefore/>" : "";
      const text = escapeXml(line.replace(/^#{1,2} /, ""));
      return (
        `<w:p><w:pPr><w:pStyle w:val="${style}"/>${pageBreak}</w:pPr>` +
        `<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`
      );
    })
    .join("");
}

/** Creates the Open XML parts required for a readable Word document. */
function generate(markdown) {
  const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const styles = `<w:styles xmlns:w="${ns}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="21"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="100" w:line="255" w:lineRule="auto"/><w:widowControl/></w:pPr><w:rPr><w:color w:val="2B2927"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:after="180"/></w:pPr><w:rPr><w:b/><w:color w:val="38271E"/><w:sz w:val="44"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="160" w:after="75"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="765335"/><w:sz w:val="28"/></w:rPr></w:style></w:styles>`;
  const document = `<w:document xmlns:w="${ns}"><w:body>${renderParagraphs(markdown)}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1100" w:bottom="1000" w:left="1100"/></w:sectPr></w:body></w:document>`;
  const types =
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>';
  const rels = (type, target) =>
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/></Relationships>`;
  return zip([
    ["[Content_Types].xml", types],
    ["_rels/.rels", rels("officeDocument", "word/document.xml")],
    ["word/document.xml", document],
    ["word/styles.xml", styles],
    ["word/_rels/document.xml.rels", rels("styles", "styles.xml")],
  ]);
}
for (const file of fs
  .readdirSync(promptDirectory)
  .filter((name) => /^Prompt0[1-5]-.*\.md$/.test(name))
  .sort()) {
  const markdown = fs.readFileSync(path.join(promptDirectory, file), "utf8").replace(/\r\n/g, "\n");
  const target = path.join(promptDirectory, file.replace(/\.md$/, ".docx"));
  const data = generate(markdown);
  if (fs.existsSync(target) && fs.readFileSync(target).equals(data)) continue;
  if (checkOnly) {
    console.error("Out of sync: " + file);
    process.exitCode = 1;
  } else {
    fs.writeFileSync(target, data);
  }
}
