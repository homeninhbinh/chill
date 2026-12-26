// Tạo tệp .xlsx một trang tính. Dùng Excel thật thay cho CSV để tiếng Việt và số điện thoại không bị lỗi.
import { crc32, deflateRawSync } from 'node:zlib';

const escape = (value) => String(value ?? '')
  .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function zip(files) {
  const parts = [];
  const index = [];
  let offset = 0;
  for (const [name, content] of files) {
    const data = Buffer.from(content);
    const packed = deflateRawSync(data);
    const path = Buffer.from(name);
    // Phần đầu chung của hai bản ghi: phiên bản, cờ, cách nén, giờ, ngày 1/1/1980, mã kiểm tra, cỡ.
    const info = Buffer.alloc(26);
    info.writeUInt16LE(20, 0);
    info.writeUInt16LE(8, 4);
    info.writeUInt16LE(33, 8);
    info.writeUInt32LE(crc32(data), 10);
    info.writeUInt32LE(packed.length, 14);
    info.writeUInt32LE(data.length, 18);
    info.writeUInt16LE(path.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), info, path, packed);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), info, tail, path);
    offset += 4 + info.length + path.length + packed.length;
  }
  const directory = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const rels = (list) => `${XML}<Relationships xmlns="${PACKAGE}/relationships">${list.map(([id, type, target, extra = '']) =>
  `<Relationship Id="${id}" Type="${OFFICE}/${type}" Target="${escape(target)}"${extra}/>`).join('')}</Relationships>`;

// columns: [{ name, width, link }]. rows: mảng chữ, mọi ô đều ghi dạng chữ nên không ô nào chạy thành công thức.
export function excel(sheet, columns, rows) {
  const letter = (i) => String.fromCharCode(65 + i);
  const cell = (value, x, y, style) => (value === '' || value === null || value === undefined ? ''
    : `<c r="${letter(x)}${y}" t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${escape(value)}</t></is></c>`);
  const links = [];
  const body = [columns.map(({ name }) => name), ...rows].map((row, i) => `<row r="${i + 1}">${row.map((value, x) => {
    const link = i > 0 && columns[x].link && /^https?:\/\//.test(value);
    if (link) links.push([`${letter(x)}${i + 1}`, value]);
    return cell(value, x, i + 1, i === 0 ? 1 : link ? 2 : 0);
  }).join('')}</row>`).join('');
  const last = `${letter(columns.length - 1)}${rows.length + 1}`;
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${[
      ['workbook', 'sheet.main'], ['worksheets/sheet1', 'worksheet'], ['styles', 'styles'],
    ].map(([part, type]) => `<Override PartName="/xl/${part}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', rels([['rId1', 'officeDocument', 'xl/workbook.xml']])],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${MAIN}" xmlns:r="${OFFICE}"><sheets><sheet name="${escape(sheet)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', rels([['rId1', 'worksheet', 'worksheets/sheet1.xml'], ['rId2', 'styles', 'styles.xml']])],
    ['xl/styles.xml', `${XML}<styleSheet xmlns="${MAIN}"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" applyFont="1"/><xf fontId="2" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${XML}<worksheet xmlns="${MAIN}" xmlns:r="${OFFICE}"><sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>${columns.map(({ width }, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData><autoFilter ref="A1:${last}"/>${links.length
      ? `<hyperlinks>${links.map(([at], i) => `<hyperlink ref="${at}" r:id="rId${i + 1}"/>`).join('')}</hyperlinks>` : ''}</worksheet>`],
    ['xl/worksheets/_rels/sheet1.xml.rels', rels(links.map(([, url], i) => [`rId${i + 1}`, 'hyperlink', url, ' TargetMode="External"']))],
  ]);
}
