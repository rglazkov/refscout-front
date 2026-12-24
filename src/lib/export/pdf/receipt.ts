import { PDFDocument } from "pdf-lib";
import qrcode from "qrcode-generator";

import { type ReceiptDoc, type ReceiptEntry } from "../receipt";
import { Faces, type FaceBytes } from "./faces";
import { Sheet, type Span } from "./sheet";
import { colour, column, gap, leading, pad, size, tone } from "./theme";

/**
 * The verification receipt on A4: one column, made to be printed.
 *
 * The head says whose mark is on it, when the check ran and under which code,
 * and how the entries came out in one line of numbers. Under it the entries
 * follow in the order of the bibliography, each a card on the ground of its
 * verdict - the same colour the screen gives it - with the entry in the reading
 * face, character for character as the person wrote it, and under that every
 * database that was asked and what it said.
 */
export async function renderReceiptPdf(input: {
  readonly receipt: ReceiptDoc;
  readonly fonts: FaceBytes;
  readonly producer: string;
}): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  // The properties carry the title and nothing else: no document name, no
  // fragment of a bibliography.
  document.setTitle(input.receipt.title);
  document.setProducer(input.producer);
  document.setCreator(input.producer);

  const faces = await Faces.embed(document, input.fonts);
  drawReceipt(new Sheet(document, faces), input.receipt);
  return document.save();
}

/** The mark of the product at the head of the first page. */
const MARK = 22;
/** The QR code, and the air it keeps from the text beside it. */
const QR = { side: 74, gutter: 18 } as const;
/** Where the text of an entry stands inside its card. */
const INSIDE = { left: pad.panel + 3, right: pad.panel } as const;

export function drawReceipt(sheet: Sheet, receipt: ReceiptDoc): void {
  drawHead(sheet, receipt);

  receipt.entries.forEach((entry, index) => {
    if (index > 0) sheet.down(gap.betweenFindings);
    drawEntry(sheet, entry, index + 1, receipt);
  });

  sheet.head((index) => (index === 0 ? null : receipt.labels.runningHead));
  sheet.foot(receipt.brand.url.replace(/^https?:\/\//, ""), (current, total) =>
    numbered(
      receipt.labels.pageNumbers
        .replace("{page}", String(current))
        .replace("{total}", String(total)),
      size.footer,
      colour.muted,
    ),
  );
}

function drawHead(sheet: Sheet, receipt: ReceiptDoc): void {
  const start = sheet.top;
  // The code stands in the top right corner with its address under it, and
  // the head's text keeps clear of whichever of the two is wider.
  const address = receipt.verifyUrl === null ? [] : addressSpans(receipt.verifyUrl);
  const beside =
    receipt.verifyUrl === null
      ? 0
      : Math.max(QR.side, sheet.widthOf(address)) + QR.gutter;

  // The mark and the name beside it, the name a link to the site.
  sheet.mark(sheet.margin, start, MARK, colour.accent, colour.white);
  const name: Span[] = [{ text: receipt.brand.name, role: "bold", size: 12 }];
  const nameX = sheet.margin + MARK + 8;
  sheet.at(name, nameX, start - MARK / 2 - 4);
  sheet.link(receipt.brand.url, {
    x: sheet.margin,
    top: start,
    width: MARK + 8 + sheet.widthOf(name),
    height: MARK,
  });
  sheet.down(MARK + 18);

  sheet.paragraph([{ text: receipt.title, role: "bold", size: size.title }], {
    right: beside,
  });
  sheet.down(8);
  for (const line of [receipt.checked, receipt.code]) {
    sheet.paragraph(
      [
        { text: `${line.label} `, size: size.produced, color: colour.muted },
        { text: line.value, role: "mono", size: size.produced },
      ],
      { right: beside },
    );
    sheet.down(3);
  }
  sheet.down(4);
  sheet.paragraph(numbered(receipt.counts, size.produced, colour.text), {
    right: beside,
  });

  if (receipt.verifyUrl !== null) {
    drawCode(sheet, receipt.verifyUrl, address, start);
    const used = start - sheet.top;
    const needed = QR.side + ADDRESS_GAP + 4;
    if (used < needed) sheet.down(needed - used);
  }

  sheet.down(gap.afterDocument);
  sheet.rule();
  sheet.down(gap.afterDocument);
}

/**
 * The signed address that confirms the receipt, as a QR code with the page it
 * leads to set under it. The code is drawn as squares of ink, merged along each row, so it
 * comes out as sharp as the printer allows and weighs a few hundred bytes.
 */
function drawCode(
  sheet: Sheet,
  url: string,
  address: readonly Span[],
  top: number,
): void {
  const code = qrcode(0, "M");
  code.addData(url);
  code.make();
  const count = code.getModuleCount();
  const cell = QR.side / count;
  const left = sheet.margin + column - QR.side;

  for (let row = 0; row < count; row += 1) {
    let col = 0;
    while (col < count) {
      if (!code.isDark(row, col)) {
        col += 1;
        continue;
      }
      let end = col;
      while (end + 1 < count && code.isDark(row, end + 1)) end += 1;
      sheet.cells(left + col * cell, top - row * cell, (end - col + 1) * cell, cell);
      col = end + 1;
    }
  }

  const width = sheet.widthOf(address);
  sheet.at(address, sheet.margin + column - width, top - QR.side - ADDRESS_GAP);
  sheet.link(url, {
    x: sheet.margin + column - Math.max(width, QR.side),
    top,
    width: Math.max(width, QR.side),
    height: QR.side + ADDRESS_GAP + 4,
  });
}

/** How far under the code its address stands, to the baseline. */
const ADDRESS_GAP = 11;

/**
 * The address as it is printed under the code: the page without its scheme and
 * without the signed token, which is for the scanner and not for the eye.
 */
function addressSpans(url: string): readonly Span[] {
  return [
    {
      text: url.replace(/^https?:\/\//, "").replace(/#.*$/, ""),
      role: "mono",
      size: 6.5,
      color: colour.muted,
    },
  ];
}

/** One piece of an entry's card: how tall it is, and how to draw it. */
type Piece = {
  readonly height: number;
  readonly draw: (band?: (line: { top: number; height: number }) => void) => void;
};

/**
 * An entry, as a card on the ground of its verdict. Measured before it is
 * drawn, so it moves to the next page whole; an entry longer than a page - a
 * bibliography entry with forty authors and every source answering - is drawn
 * on a band line by line instead, and breaks where the lines do.
 */
function drawEntry(
  sheet: Sheet,
  entry: ReceiptEntry,
  number: number,
  receipt: ReceiptDoc,
): void {
  const look = tone[entry.tone];
  const pieces = piecesOf(sheet, entry, number, receipt);
  const height = pieces.reduce((total, piece) => total + piece.height, 0) + pad.panel * 2;

  if (height <= sheet.full) sheet.keep(height);
  if (height <= sheet.room) {
    sheet.panel(height, look);
    sheet.down(pad.panel);
    for (const piece of pieces) piece.draw();
    sheet.down(pad.panel);
    return;
  }
  const band = (line: { top: number; height: number }): void => {
    sheet.fillLine(line, look);
  };
  for (const piece of pieces) piece.draw(band);
}

function piecesOf(
  sheet: Sheet,
  entry: ReceiptEntry,
  number: number,
  receipt: ReceiptDoc,
): readonly Piece[] {
  const look = tone[entry.tone];
  const pieces: Piece[] = [];

  const head: Span[] = [
    { text: `${String(number)}.`, role: "mono", size: size.place, color: colour.muted },
  ];
  if (entry.verdict !== null) {
    head.push(
      { text: "   ", size: size.place },
      {
        text: entry.verdict.toUpperCase(),
        role: "bold",
        size: size.badge,
        color: look.edge,
      },
    );
  }
  pieces.push(run(sheet, head, null, gap.afterFindingTitle));
  if (entry.note !== null) {
    pieces.push(
      run(sheet, [{ text: entry.note, size: size.detail }], null, gap.beforeDetail),
    );
  }

  pieces.push(
    run(
      sheet,
      [
        entry.face === "serif"
          ? { text: entry.text, role: "serif", size: size.quote }
          : { text: entry.text, role: "mono", size: size.place },
      ],
      null,
      gap.beforeDetail,
      leading.quote,
    ),
  );

  if (entry.doi !== null) {
    pieces.push(
      run(
        sheet,
        [
          { text: `${receipt.labels.doi} `, size: size.evidence, color: colour.muted },
          { text: entry.doi, role: "mono", size: size.evidence },
        ],
        `https://doi.org/${entry.doi}`,
        3,
      ),
    );
  }

  for (const source of entry.sources) {
    const spans: Span[] = [
      { text: source.name, role: "bold", size: size.evidence },
      { text: ` · ${source.answer}`, size: size.evidence, color: colour.muted },
    ];
    if (source.url !== null) {
      spans.push(
        { text: "   ", size: size.evidence },
        { text: source.url, role: "mono", size: size.evidence },
      );
    }
    pieces.push(run(sheet, spans, source.url, 2));
  }

  if (entry.openCopy !== null) {
    pieces.push(
      run(
        sheet,
        [
          {
            text: `${receipt.labels.openCopy} `,
            size: size.evidence,
            color: colour.muted,
          },
          { text: entry.openCopy, role: "mono", size: size.evidence },
        ],
        entry.openCopy,
        2,
      ),
    );
  }
  return pieces;
}

/**
 * A run of text inside an entry, measured now and drawn later. With an address
 * it is a link as well: the area it took on the page is made pressable, so the
 * DOI and the record of every source open from the paper's PDF as they do from
 * the screen.
 */
function run(
  sheet: Sheet,
  spans: readonly Span[],
  url: string | null,
  after: number,
  lead?: number,
): Piece {
  const flow = lead === undefined ? INSIDE : { ...INSIDE, leading: lead };
  return {
    height: sheet.measure(spans, flow) + after,
    draw: (band) => {
      const top = sheet.top;
      const on = sheet.here;
      sheet.paragraph(spans, band === undefined ? flow : { ...flow, beside: band });
      if (url !== null && sheet.here === on) {
        sheet.link(url, {
          x: sheet.margin + INSIDE.left,
          top,
          width: column - INSIDE.left - INSIDE.right,
          height: top - sheet.top,
        });
      }
      sheet.down(after);
    },
  };
}

/**
 * A worded line with numbers in it, cut so the numbers come out in the mono
 * face and the words around them do not.
 */
function numbered(text: string, at: number, color: Span["color"]): readonly Span[] {
  const spans: Span[] = [];
  for (const piece of text.split(/(\d[\d,.\u00a0\u202f]*)/)) {
    if (piece === "") continue;
    spans.push(
      /^\d/.test(piece)
        ? {
            text: piece,
            role: "mono",
            size: at,
            ...(color === undefined ? {} : { color }),
          }
        : { text: piece, size: at, ...(color === undefined ? {} : { color }) },
    );
  }
  return spans;
}
