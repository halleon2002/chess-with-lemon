// Writes one page per game (chess.html, co-thu.html, ...) from index.html, so
// each game has its own link with its own title and share preview.
// Edit index.html, never the generated pages. Runs on every `wrangler deploy`;
// by hand: node tools/build-pages.mjs
import { readFileSync, writeFileSync } from "node:fs";

const SITE = "https://chess.halleon.io.vn";
const root = new URL("../", import.meta.url);

// Slugs must match GAMES[...].slug in js/games.js.
const PAGES = [
  { slug: "kings-pawns", title: "Vua &amp; Tốt (Kings &amp; Pawns)", description: "Hai Vua đấu với 14 Tốt trên bàn cờ 5×5." },
  { slug: "checkers", title: "Cờ Nhào (Checkers)", description: "Nhảy qua quân đối phương để ăn, trên bàn cờ 5×5." },
  { slug: "co-thu", title: "Cờ Thú (Jungle Chess)", description: "Tám con thú, một dòng sông, và cái hang của đối thủ." },
  { slug: "chess", title: "Cờ Vua (Chess)", description: "Cờ vua cổ điển: chơi với máy, hai người cùng máy, hoặc trực tuyến." }
];

const template = readFileSync(new URL("index.html", root), "utf8");
const metaBlock = /<!-- page-meta:[\s\S]*?<!-- \/page-meta -->/;
if (!metaBlock.test(template)) throw new Error("page-meta block not found in index.html");

for (const { slug, title, description } of PAGES) {
  const meta = [
    `<!-- Generated from index.html by tools/build-pages.mjs. Do not edit. -->`,
    `<title>${title} · Lemon Together</title>`,
    `<meta name="description" content="${description}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${title} · Lemon Together">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:url" content="${SITE}/${slug}">`,
    `<meta property="og:image" content="${SITE}/images/icon-${slug}.jpg">`
  ].join("\n    ");
  writeFileSync(new URL(`${slug}.html`, root), template.replace(metaBlock, () => meta));
}
console.log(`Built ${PAGES.length} game pages.`);
