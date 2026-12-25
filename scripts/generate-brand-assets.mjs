import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

import { brand } from "../brand.config.ts";
import { wordmark } from "../brand.wordmark.ts";
import {
  drawingMarkup,
  logoGrid,
  logoMark,
  logoMarkSmall,
  logoTileRadius,
} from "../src/lib/brand/logo-shapes.ts";

/**
 * The tab icon and the social image, drawn from the brand config at build time.
 * They are not files somebody exported once and nobody can regenerate: change
 * the drawing or its colour, and the next build redraws them. That is also why
 * `public/` does not carry them in the repository - they are output, and
 * .gitignore says so.
 *
 * Rasterising happens here rather than through a Next metadata route because a
 * static export names such a route without a file extension, and a host serving
 * `/opengraph-image` with no extension hands a crawler an octet-stream. A real
 * `.png` needs no host to be configured into agreeing that it is an image.
 *
 * The output is identical on every machine: the mark and the name are both
 * outlines, so nothing depends on a font the build host has installed.
 */
const PUBLIC = "public";

/** A drawing of `width` by `height` pixels over its own `viewBox`. */
function picture(width, height, viewBox, content) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"` +
      ` viewBox="${viewBox}">${content}</svg>`,
  );
}

/**
 * The mark on its tile, `size` pixels square. The tile carries its own ground,
 * so a tab strip that is light in one browser and dark in the next shows it the
 * same.
 *
 * `radius` is zero for the home-screen icon: the platform rounds that icon's
 * corners itself, and transparent corners of our own would come out black.
 */
function icon(size, drawing, radius) {
  return picture(
    size,
    size,
    `0 0 ${logoGrid} ${logoGrid}`,
    `<rect width="${logoGrid}" height="${logoGrid}" rx="${radius}" fill="${brand.mark.background}"/>` +
      drawingMarkup(drawing, brand.mark.foreground),
  );
}

/**
 * The unfurled link: 1200x630, the usual size, and the one every network the
 * product is shared on reads - Facebook and the two crawlers that share its
 * infrastructure, Instagram and WhatsApp, plus Telegram and X.
 *
 * Three of those five do not show the picture as it is drawn. X crops a
 * `summary_large_image` card to 2:1, and WhatsApp and Instagram crop the
 * thumbnail in a conversation to a square. So the whole name is fitted into the
 * centre square rather than laid out across the width: what survives every crop
 * is the middle 630x630, and anything placed outside it is drawn for the one
 * network that shows the full frame.
 */
const CARD = { width: 1200, height: 630 };

/** The fraction of the crop-safe square the name is allowed to fill. */
const NAME_FILL = 0.9;

function social() {
  const scale = (CARD.height * NAME_FILL) / wordmark.width;
  const left = (CARD.width - wordmark.width * scale) / 2;
  const top = (CARD.height - wordmark.height * scale) / 2;
  return picture(
    CARD.width,
    CARD.height,
    `0 0 ${CARD.width} ${CARD.height}`,
    `<rect width="${CARD.width}" height="${CARD.height}" fill="${brand.themeColor.dark}"/>` +
      `<g transform="translate(${left} ${top}) scale(${scale})">` +
      `${drawingMarkup(wordmark, brand.mark.foreground)}</g>`,
  );
}

const assets = [
  { file: "icon.png", image: icon(64, logoMarkSmall, logoTileRadius) },
  { file: "apple-icon.png", image: icon(180, logoMark, 0) },
  { file: "opengraph-image.png", image: social() },
];

mkdirSync(PUBLIC, { recursive: true });
for (const { file, image } of assets) {
  const png = await sharp(image).png({ compressionLevel: 9 }).toBuffer();
  writeFileSync(join(PUBLIC, file), png);
  console.log(`brand asset: ${file} (${png.length} bytes)`);
}
