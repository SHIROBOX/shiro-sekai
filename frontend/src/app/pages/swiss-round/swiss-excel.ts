import type { Player, PlayerStanding, SwissRoundData } from './swiss-engine';

export type CellValue = string | number | null | undefined;

export interface ExcelSheet {
  name: string;
  colWidths: number[];
  rows: CellValue[][];
}

export interface SwissExportInput {
  tournamentName: string;
  totalRounds: number;
  roundMinutes: number;
  players: readonly Player[];
  rounds: readonly SwissRoundData[];
  standings: readonly PlayerStanding[];
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function xmlEscape(text: string): string {
  // Strip XML 1.0 illegal control characters while preserving tabs/newlines.
  return text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colRef(colIndexZero: number): string {
  let n = colIndexZero + 1;
  let ref = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    ref = String.fromCharCode(65 + rem) + ref;
    n = Math.floor((n - 1) / 26);
  }
  return ref;
}

function sanitizeSheetName(raw: string, fallback: string): string {
  const cleaned = raw.replace(/[\\/*?:[\]]/g, '').trim();
  const safe = cleaned || fallback;
  return safe.slice(0, 31);
}

function buildWorksheetXml(sheet: ExcelSheet): string {
  const colsXml = sheet.colWidths.length
    ? `<cols>${sheet.colWidths
        .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
        .join('')}</cols>`
    : '';

  const rowsXml = sheet.rows
    .map((row, rIdx) => {
      const rNum = rIdx + 1;
      const styleAttr = rIdx === 0 ? ' s="1"' : '';
      const cells = row
        .map((val, cIdx) => {
          if (val === null || val === undefined || val === '') return '';
          const ref = `${colRef(cIdx)}${rNum}`;
          if (typeof val === 'number' && Number.isFinite(val)) {
            return `<c r="${ref}"${styleAttr} t="n"><v>${val}</v></c>`;
          }
          const str = xmlEscape(String(val));
          return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t xml:space="preserve">${str}</t></is></c>`;
        })
        .filter(Boolean)
        .join('');
      return `<row r="${rNum}">${cells}</row>`;
    })
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    colsXml +
    `<sheetData>${rowsXml}</sheetData>` +
    '</worksheet>'
  );
}

export function buildXlsxBytes(sheets: readonly ExcelSheet[]): Uint8Array {
  const encoder = new TextEncoder();
  const safeSheets = sheets.map((s, i) => ({
    ...s,
    name: sanitizeSheetName(s.name, `Sheet${i + 1}`)
  }));

  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    safeSheets
      .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
      .join('') +
    '</Types>';

  const rootRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets>' +
    safeSheets
      .map((s, i) => `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join('') +
    '</sheets></workbook>';

  const workbookRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    safeSheets
      .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
      .join('') +
    `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    '</Relationships>';

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
    '</styleSheet>';

  const files: Array<{ name: string; data: Uint8Array }> = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypes) },
    { name: '_rels/.rels', data: encoder.encode(rootRels) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRels) },
    { name: 'xl/styles.xml', data: encoder.encode(stylesXml) },
    ...safeSheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: encoder.encode(buildWorksheetXml(s))
    }))
  ];

  return buildStoredZip(files, encoder);
}

function buildStoredZip(files: Array<{ name: string; data: Uint8Array }>, encoder: TextEncoder): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const data = file.data;
    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true);      // STORE (no compression)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    localParts.push(local, data);
    centralParts.push(central);
    offset += local.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

export function exportSwissTournamentToXlsx(input: SwissExportInput): Uint8Array {
  const playerMap = new Map(input.players.map(p => [p.id, p]));

  const pairingRows: CellValue[][] = [
    ['Round', 'Table', 'Player 1', 'Score 1', 'Score 2', 'Player 2', 'Result', 'Notes']
  ];
  for (const round of input.rounds) {
    for (const m of round.matches) {
      const p1 = playerMap.get(m.player1Id)?.name ?? m.player1Id;
      const p2 = m.player2Id ? (playerMap.get(m.player2Id)?.name ?? m.player2Id) : 'BYE';
      const resultText = m.outcome === 'pending'
        ? 'Pending'
        : m.outcome === 'bye'
          ? 'BYE (+3)'
          : m.outcome === 'p1_win'
            ? `${p1} Win`
            : m.outcome === 'p2_win'
              ? `${p2} Win`
              : 'Draw';
      pairingRows.push([
        round.roundNumber,
        m.tableNumber,
        p1,
        m.score1 ?? '',
        m.player2Id ? (m.score2 ?? '') : '',
        p2,
        resultText,
        m.isRematch ? 'Rematch' : ''
      ]);
    }
  }

  const standingRows: CellValue[][] = [
    ['Rank', 'Player', 'Note', 'Points (3-1-0)', 'W', 'D', 'L', 'BYE', 'OMW%', 'Point%', 'Points For', 'Points Against', 'Diff']
  ];
  for (const row of input.standings) {
    standingRows.push([
      row.rank,
      row.player.name,
      row.player.note ?? '',
      row.matchPoints,
      row.wins,
      row.draws,
      row.losses,
      row.byes,
      `${(row.omwPct * 100).toFixed(2)}%`,
      `${(row.pointWinPct * 100).toFixed(2)}%`,
      row.pointsFor,
      row.pointsAgainst,
      row.pointDiff
    ]);
  }

  const top1 = input.standings[0];
  const top2 = input.standings[1];
  const top3 = input.standings[2];
  const summaryRows: CellValue[][] = [
    ['Field', 'Value'],
    ['Tournament', input.tournamentName],
    ['Total Rounds', input.totalRounds],
    ['Minutes per Round', input.roundMinutes],
    ['Total Players', input.players.length],
    ['Completed Rounds', input.rounds.filter(r => r.status === 'completed').length],
    ['1st Place (Champion)', top1 ? `${top1.player.name} (${top1.matchPoints} pts)` : '-'],
    ['2nd Place (1st Runner-up)', top2 ? `${top2.player.name} (${top2.matchPoints} pts)` : '-'],
    ['3rd Place (2nd Runner-up)', top3 ? `${top3.player.name} (${top3.matchPoints} pts)` : '-']
  ];

  return buildXlsxBytes([
    { name: 'Pairings', colWidths: [10, 10, 26, 12, 12, 26, 20, 14], rows: pairingRows },
    { name: 'Standings', colWidths: [8, 24, 18, 15, 6, 6, 6, 8, 12, 12, 13, 15, 10], rows: standingRows },
    { name: 'Summary', colWidths: [26, 42], rows: summaryRows }
  ]);
}
