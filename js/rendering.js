// ================= Rendering =================
  const svg = document.getElementById("board");
  const NS = "http://www.w3.org/2000/svg";
  const turnLabel = document.getElementById("turnLabel");
  const turnDot = document.getElementById("turnDot");
  const moveHistoryPanel = document.getElementById("moveHistoryPanel");
  const moveHistoryList = document.getElementById("moveHistoryList");
  const pieceCountLabel = document.getElementById("pieceCount");
  const subtitle = document.getElementById("subtitle");
  const gameTitle = document.getElementById("gameTitle");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlaySubtitle = document.getElementById("overlaySubtitle");
  const scoreLineEl = document.getElementById("scoreLine");
  const startScreen = document.getElementById("startScreen");
  const modeScreenTitle = document.getElementById("modeScreenTitle");
  const gameChoiceScreen = document.getElementById("gameChoiceScreen");
  const onlinePanel = document.getElementById("onlinePanel");
  const onlineStatus = document.getElementById("onlineStatus");
  const startBtn = document.getElementById("startBtn");
  const roomCodeDisplay = document.getElementById("roomCodeDisplay");
  const sideButtons = document.getElementById("sideButtons");

  const lineLayer = document.createElementNS(NS, "g");
  const dotLayer = document.createElementNS(NS, "g");
  const pieceLayer = document.createElementNS(NS, "g");
  const hitLayer = document.createElementNS(NS, "g");
  svg.appendChild(lineLayer);
  svg.appendChild(dotLayer);
  svg.appendChild(pieceLayer);
  svg.appendChild(hitLayer);

  // ---- Cờ Thú (grid) rendering layers, coexisting with the lattice layers above ----
  const CT_CELL = 58, CT_PAD_X = 20, CT_PAD_Y = 20;
  const CT_VIEW_W = CT_COLS * CT_CELL + CT_PAD_X * 2;
  const CT_VIEW_H = CT_ROWS * CT_CELL + CT_PAD_Y * 2;
  function ctCoordX(col) { return CT_PAD_X + col * CT_CELL + CT_CELL / 2; }
  function ctCoordY(row) { return CT_PAD_Y + row * CT_CELL + CT_CELL / 2; }

  const ctTerrainLayer = document.createElementNS(NS, "g");
  const ctGridLayer = document.createElementNS(NS, "g");
  const ctPieceLayer = document.createElementNS(NS, "g");
  const ctHitLayer = document.createElementNS(NS, "g");
  const ctCoordLayer = document.createElementNS(NS, "g");
  svg.appendChild(ctTerrainLayer);
  svg.appendChild(ctGridLayer);
  svg.appendChild(ctPieceLayer);
  svg.appendChild(ctHitLayer);
  svg.appendChild(ctCoordLayer);
  ctTerrainLayer.style.display = "none";
  ctGridLayer.style.display = "none";
  ctPieceLayer.style.display = "none";
  ctHitLayer.style.display = "none";
  ctCoordLayer.style.display = "none";

  const ctPointEls = {};
  const ctDenImages = [];
  const ctTrapImages = [];
  const ctCoordLabels = [];
  let ctBoardBuilt = false;

  // ---- Chess (8x8) rendering layers ----
  const CHESS_CELL = 54, CHESS_PAD = 22;
  const CHESS_VIEW = 8 * CHESS_CELL + CHESS_PAD * 2;
  function chessCoordX(col) { return CHESS_PAD + col * CHESS_CELL + CHESS_CELL / 2; }
  function chessCoordY(row) { return CHESS_PAD + row * CHESS_CELL + CHESS_CELL / 2; }

  const chessSquareLayer = document.createElementNS(NS, "g");
  const chessPieceLayer = document.createElementNS(NS, "g");
  const chessHitLayer = document.createElementNS(NS, "g");
  const chessCoordLayer = document.createElementNS(NS, "g");
  svg.appendChild(chessSquareLayer);
  svg.appendChild(chessPieceLayer);
  svg.appendChild(chessHitLayer);
  svg.appendChild(chessCoordLayer);
  chessSquareLayer.style.display = "none";
  chessPieceLayer.style.display = "none";
  chessHitLayer.style.display = "none";
  chessCoordLayer.style.display = "none";

  const chessPointEls = {};
  const chessCoordLabels = [];
  let chessBoardBuilt = false;

  // mode: "lattice" | "cothu" | "chess"
  function setBoardMode(mode) {
    if (mode === true) mode = "cothu";
    if (mode === false) mode = "lattice";

    const lat = mode === "lattice" ? "" : "none";
    const ct = mode === "cothu" ? "" : "none";
    const ch = mode === "chess" ? "" : "none";

    lineLayer.style.display = lat; dotLayer.style.display = lat;
    pieceLayer.style.display = lat; hitLayer.style.display = lat;
    ctTerrainLayer.style.display = ct; ctGridLayer.style.display = ct;
    ctPieceLayer.style.display = ct; ctHitLayer.style.display = ct;
    ctCoordLayer.style.display = ct;
    chessSquareLayer.style.display = ch; chessPieceLayer.style.display = ch; chessHitLayer.style.display = ch;
    chessCoordLayer.style.display = ch;

    if (mode === "cothu") svg.setAttribute("viewBox", `0 0 ${CT_VIEW_W} ${CT_VIEW_H}`);
    else if (mode === "chess") svg.setAttribute("viewBox", `0 0 ${CHESS_VIEW} ${CHESS_VIEW}`);
    else svg.setAttribute("viewBox", "0 0 450 450");

    if (mode === "cothu" && !ctBoardBuilt) { buildCoThuBoard(); ctBoardBuilt = true; }
    if (mode === "chess" && !chessBoardBuilt) { buildChessBoard(); chessBoardBuilt = true; }
  }

  // On phone, the CSS attempt at "shrink the board to whatever height is
  // left" (flexbox + auto-width-from-viewBox-aspect-ratio) turned out not
  // to be reliable across real devices, even though it worked in desktop
  // devtools' phone emulation. This does the same job without depending on
  // any of that: it directly measures how much vertical space is actually
  // left below the header/status bar and above the controls on THIS
  // device, and sets the board's width/height in real pixels itself, using
  // the SVG's own viewBox to keep the aspect ratio correct. No flexbox
  // percentage-height or SVG intrinsic-sizing behavior involved anywhere.
  function fitBoardForPhone() {
    if (!window.matchMedia("(max-width: 760px)").matches || !document.body.classList.contains("playing")) {
      svg.style.width = "";
      svg.style.height = "";
      return;
    }
    const boardRow = document.querySelector(".board-row");
    const controls = document.querySelector(".controls");
    const wrap = document.querySelector(".board-wrap");
    if (!boardRow || !wrap) return;

    const vb = svg.viewBox && svg.viewBox.baseVal;
    const aspect = (vb && vb.width && vb.height) ? (vb.width / vb.height) : 1;

    const viewportH = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    const rowTop = boardRow.getBoundingClientRect().top;
    let controlsSpace = 0;
    if (controls) {
      const cs = getComputedStyle(controls);
      controlsSpace = controls.getBoundingClientRect().height
        + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
    }
    const bottomSafety = 10;

    let availableHeight = viewportH - rowTop - controlsSpace - bottomSafety;
    availableHeight = Math.max(120, availableHeight);

    const wrapWidth = wrap.getBoundingClientRect().width || window.innerWidth;
    let width = availableHeight * aspect;
    let height = availableHeight;
    if (width > wrapWidth) {
      width = wrapWidth;
      height = width / aspect;
    }

    svg.style.width = width + "px";
    svg.style.height = height + "px";
  }
  // Re-measure whenever the layout could plausibly have changed: after
  // (re)building the board, on resize/orientation change (phones fire
  // both), and — since fonts/webfont swaps can shift the header's height
  // slightly after first paint — once more shortly after each of those.
  window.addEventListener("resize", () => requestAnimationFrame(fitBoardForPhone));
  window.addEventListener("orientationchange", () => setTimeout(fitBoardForPhone, 150));

  function renderBoard() {
    const mode = G().boardMode || "lattice";
    setBoardMode(mode);
    if (mode === "cothu") ctSyncPieces();
    else if (mode === "chess") chessSyncPieces();
    else syncPieces();
  }

  function buildChessBoard() {
    for (const p of chessAllPoints()) {
      const x = CHESS_PAD + p.x * CHESS_CELL, y = CHESS_PAD + p.y * CHESS_CELL;
      const isLight = (p.x + p.y) % 2 === 0;
      const sq = document.createElementNS(NS, "rect");
      sq.setAttribute("x", x); sq.setAttribute("y", y);
      sq.setAttribute("width", CHESS_CELL); sq.setAttribute("height", CHESS_CELL);
      sq.setAttribute("class", isLight ? "chess-sq-light" : "chess-sq-dark");
      chessSquareLayer.appendChild(sq);

      const hit = document.createElementNS(NS, "rect");
      hit.setAttribute("x", x); hit.setAttribute("y", y);
      hit.setAttribute("width", CHESS_CELL); hit.setAttribute("height", CHESS_CELL);
      hit.setAttribute("fill", "transparent");
      hit.setAttribute("class", "point-hit");
      hit.addEventListener("click", () => onPointClicked(p));
      chessHitLayer.appendChild(hit);

      chessPointEls[p.x+","+p.y] = { hit, pieceGroup: null };
    }
    buildChessCoordLabels();
  }

  // "a"-"h" under the board, "1"-"8" to its left. Kept upright and correctly
  // placed even when the board is flipped 180° (see updateChessCoordRotation).
  function buildChessCoordLabels() {
    const files = "abcdefgh";
    const bottomY = CHESS_PAD + 8 * CHESS_CELL + CHESS_PAD / 2;
    for (let col = 0; col < 8; col++) {
      const t = document.createElementNS(NS, "text");
      t.setAttribute("class", "board-coord-label");
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("dominant-baseline", "central");
      t.textContent = files[col];
      const cx = chessCoordX(col);
      t.dataset.tx = cx; t.dataset.ty = bottomY;
      t.style.transform = `translate(${cx}px, ${bottomY}px)`;
      chessCoordLayer.appendChild(t);
      chessCoordLabels.push(t);
    }
    const leftX = CHESS_PAD / 2;
    for (let row = 0; row < 8; row++) {
      const t = document.createElementNS(NS, "text");
      t.setAttribute("class", "board-coord-label");
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("dominant-baseline", "central");
      t.textContent = String(8 - row);
      const cy = chessCoordY(row);
      t.dataset.tx = leftX; t.dataset.ty = cy;
      t.style.transform = `translate(${leftX}px, ${cy}px)`;
      chessCoordLayer.appendChild(t);
      chessCoordLabels.push(t);
    }
  }

  function updateChessCoordRotation() {
    for (const el of chessCoordLabels) {
      const base = `translate(${el.dataset.tx}px, ${el.dataset.ty}px)`;
      el.style.transform = base + (boardFlipped ? " rotate(180deg)" : "");
    }
  }

  function chessMakePieceShape(piece) {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "piece-group");
    const img = document.createElementNS(NS, "image");
    const size = 44;
    const key = piece.owner + "_" + piece.type;
    const src = (typeof CHESS_PIECE_IMAGES !== "undefined" && CHESS_PIECE_IMAGES[key])
      ? CHESS_PIECE_IMAGES[key]
      : ("images/" + (piece.owner === "white" ? "w" : "b") + piece.type[0] + ".png");
    img.setAttribute("href", src);
    img.setAttribute("x", -size/2); img.setAttribute("y", -size/2);
    img.setAttribute("width", size); img.setAttribute("height", size);
    g.appendChild(img);
    return g;
  }

  function chessPlaceGroupAt(group, point, animate) {
    const cx = chessCoordX(point.x), cy = chessCoordY(point.y);
    group.style.transition = animate ? "transform 0.28s ease" : "none";
    group.style.transform = `translate(${cx}px, ${cy}px)` + (boardFlipped ? " rotate(180deg)" : "");
  }

  function chessSyncPieces() {
    for (const p of chessAllPoints()) {
      const entry = chessPointEls[p.x+","+p.y];
      if (entry.pieceGroup) { chessPieceLayer.removeChild(entry.pieceGroup); entry.pieceGroup = null; }
      const piece = getPiece(board, p);
      if (!piece) continue;
      const group = chessMakePieceShape(piece);
      chessPlaceGroupAt(group, p, false);
      chessPieceLayer.appendChild(group);
      entry.pieceGroup = group;
    }
  }

  function chessAnimateMove(from, to) {
    const fromEntry = chessPointEls[from.x+","+from.y];
    const toEntry = chessPointEls[to.x+","+to.y];
    const group = fromEntry.pieceGroup;
    fromEntry.pieceGroup = null;
    if (!group) return;
    if (toEntry.pieceGroup) {
      const captured = toEntry.pieceGroup;
      toEntry.pieceGroup = null;
      captured.style.transition = "opacity 0.25s ease, transform 0.25s ease";
      captured.style.opacity = "0";
      const cx = chessCoordX(to.x), cy = chessCoordY(to.y);
      captured.style.transform = `translate(${cx}px, ${cy}px) scale(0.2)`;
      setTimeout(() => { if (captured.parentNode) chessPieceLayer.removeChild(captured); }, 260);
    }
    toEntry.pieceGroup = group;
    chessPlaceGroupAt(group, to, true);
  }

  function chessAnimateSideCapture(at) {
    const entry = chessPointEls[at.x+","+at.y];
    const group = entry.pieceGroup;
    entry.pieceGroup = null;
    if (!group) return;
    group.style.transition = "opacity 0.25s ease, transform 0.25s ease";
    group.style.opacity = "0";
    const cx = chessCoordX(at.x), cy = chessCoordY(at.y);
    group.style.transform = `translate(${cx}px, ${cy}px) scale(0.2)`;
    setTimeout(() => { if (group.parentNode) chessPieceLayer.removeChild(group); }, 260);
  }

  function chessAnimateCastleRook(isCastle, row) {
    if (!isCastle) return;
    const from = isCastle === "king" ? {x:7,y:row} : {x:0,y:row};
    const to = isCastle === "king" ? {x:5,y:row} : {x:3,y:row};
    chessAnimateMove(from, to);
  }

  function chessRefreshPieceAt(point) {
    const entry = chessPointEls[point.x+","+point.y];
    if (entry.pieceGroup) { chessPieceLayer.removeChild(entry.pieceGroup); entry.pieceGroup = null; }
    const piece = getPiece(board, point);
    if (!piece) return;
    const group = chessMakePieceShape(piece);
    chessPlaceGroupAt(group, point, false);
    chessPieceLayer.appendChild(group);
    entry.pieceGroup = group;
  }


  function applyLastMoveSquare(entry, p, layer, coordX, coordY, cell) {
    if (entry._lastMarker) {
      if (entry._lastMarker.parentNode) entry._lastMarker.parentNode.removeChild(entry._lastMarker);
      entry._lastMarker = null;
    }
    if (!lastMove) return;
    const isFrom = samePoint(lastMove.from, p);
    const isTo = samePoint(lastMove.to, p);
    if (!isFrom && !isTo) return;
    const rect = document.createElementNS(NS, "rect");
    const pad = 2;
    rect.setAttribute("x", coordX(p.x) - cell / 2 + pad);
    rect.setAttribute("y", coordY(p.y) - cell / 2 + pad);
    rect.setAttribute("width", cell - pad * 2);
    rect.setAttribute("height", cell - pad * 2);
    rect.setAttribute("rx", "4");
    rect.setAttribute("fill", isTo ? "rgba(244,192,99,0.38)" : "rgba(244,192,99,0.18)");
    rect.setAttribute("stroke", isTo ? "var(--selected)" : "rgba(244,192,99,0.55)");
    rect.setAttribute("stroke-width", isTo ? "2.5" : "1.5");
    rect.style.pointerEvents = "none";
    layer.insertBefore(rect, entry.hit);
    entry._lastMarker = rect;
  }

  // Chess-only: rings the piece itself rather than filling the whole square
  // (Cờ Thú keeps the square-fill style via applyLastMoveSquare above).
  function applyLastMovePieceRing(entry, p, layer, coordX, coordY) {
    if (entry._lastMarker) {
      if (entry._lastMarker.parentNode) entry._lastMarker.parentNode.removeChild(entry._lastMarker);
      entry._lastMarker = null;
    }
    if (!lastMove) return;
    const isFrom = samePoint(lastMove.from, p);
    const isTo = samePoint(lastMove.to, p);
    if (!isFrom && !isTo) return;
    const ring = document.createElementNS(NS, "circle");
    ring.setAttribute("cx", coordX(p.x));
    ring.setAttribute("cy", coordY(p.y));
    ring.setAttribute("r", isTo ? 25 : 20);
    ring.setAttribute("fill", "none");
    ring.setAttribute("stroke", "var(--selected)");
    ring.setAttribute("stroke-width", isTo ? "3" : "2");
    ring.setAttribute("stroke-opacity", isTo ? "0.9" : "0.45");
    ring.style.pointerEvents = "none";
    layer.insertBefore(ring, entry.hit);
    entry._lastMarker = ring;
  }

  function chessRefreshHighlights() {
    let dests = [];
    if (selected) dests = CHESS.getLegalMoves(board, selected, chessState).map(m => m.to);
    const humanTurn = isHumanTurn();

    for (const p of chessAllPoints()) {
      const entry = chessPointEls[p.x+","+p.y];
      const isSelected = selected && samePoint(selected, p);
      const isDest = dests.some(m => samePoint(m, p));
      if (entry._marker) { entry.hit.parentNode && chessHitLayer.removeChild(entry._marker); entry._marker = null; }
      applyLastMovePieceRing(entry, p, chessHitLayer, chessCoordX, chessCoordY);
      if (isSelected || isDest) {
        const marker = document.createElementNS(NS, "circle");
        marker.setAttribute("cx", chessCoordX(p.x));
        marker.setAttribute("cy", chessCoordY(p.y));
        marker.setAttribute("r", isSelected ? 25 : 8);
        marker.setAttribute("fill", isSelected ? "none" : "var(--legal)");
        marker.setAttribute("stroke", isSelected ? "var(--selected)" : "none");
        marker.setAttribute("stroke-width", "3");
        marker.style.pointerEvents = "none";
        chessHitLayer.insertBefore(marker, entry.hit);
        entry._marker = marker;
      }

      const piece = getPiece(board, p);
      let clickable = !isGameOver && humanTurn;
      if (clickable) {
        if (piece && piece.owner === currentTurn) clickable = true;
        else clickable = isDest;
      }
      entry.hit.classList.toggle("clickable", !!clickable);
    }
  }


  function ctTerrainSrc(kind) {
    if (typeof CT_TERRAIN_IMAGES !== "undefined" && CT_TERRAIN_IMAGES[kind]) {
      return CT_TERRAIN_IMAGES[kind];
    }
    return null;
  }

  function buildCoThuBoard() {
    for (const p of ctAllPoints()) {
      const x = CT_PAD_X + p.x * CT_CELL, y = CT_PAD_Y + p.y * CT_CELL;

      // Base cell (transparent — background can show through)
      const rect = document.createElementNS(NS, "rect");
      rect.setAttribute("x", x); rect.setAttribute("y", y);
      rect.setAttribute("width", CT_CELL); rect.setAttribute("height", CT_CELL);
      rect.setAttribute("fill", "transparent");
      ctTerrainLayer.appendChild(rect);

      // Terrain image (river / den / trap) or color fallback if file missing
      let kind = null;
      let fallback = null;
      if (ctIsRiver(p)) { kind = "river"; fallback = "rgba(79,143,209,0.35)"; }
      else if (ctDenOwnerAt(p)) { kind = "den"; fallback = "rgba(217,151,63,0.45)"; }
      else if (ctTrapOwnerAt(p)) { kind = "trap"; fallback = "rgba(224,122,74,0.3)"; }

      if (kind) {
        const src = ctTerrainSrc(kind);
        if (src) {
          const img = document.createElementNS(NS, "image");
          img.setAttributeNS("http://www.w3.org/1999/xlink", "href", src);
          img.setAttribute("href", src);
          img.setAttribute("x", x);
          img.setAttribute("y", y);
          img.setAttribute("width", CT_CELL);
          img.setAttribute("height", CT_CELL);
          img.setAttribute("preserveAspectRatio", "none");
          img.style.pointerEvents = "none";
          if (kind === "river") {
            img.classList.add("ct-river-water");
          }
          if (kind === "den") {
            img.classList.add("ct-den-img");
            ctDenImages.push(img);
          }
          if (kind === "trap") {
            img.classList.add("ct-trap-img");
            ctTrapImages.push(img);
          }
          // If image fails to load, leave a color underlay
          const under = document.createElementNS(NS, "rect");
          under.setAttribute("x", x); under.setAttribute("y", y);
          under.setAttribute("width", CT_CELL); under.setAttribute("height", CT_CELL);
          under.setAttribute("fill", fallback);
          ctTerrainLayer.appendChild(under);
          ctTerrainLayer.appendChild(img);
        } else {
          const fillRect = document.createElementNS(NS, "rect");
          fillRect.setAttribute("x", x); fillRect.setAttribute("y", y);
          fillRect.setAttribute("width", CT_CELL); fillRect.setAttribute("height", CT_CELL);
          fillRect.setAttribute("fill", fallback);
          ctTerrainLayer.appendChild(fillRect);
        }
      }

      const border = document.createElementNS(NS, "rect");
      border.setAttribute("x", x); border.setAttribute("y", y);
      border.setAttribute("width", CT_CELL); border.setAttribute("height", CT_CELL);
      border.setAttribute("fill", "none");
      border.setAttribute("stroke", "var(--line-dim)");
      border.setAttribute("stroke-width", "1.5");
      ctGridLayer.appendChild(border);

      const hit = document.createElementNS(NS, "rect");
      hit.setAttribute("x", x); hit.setAttribute("y", y);
      hit.setAttribute("width", CT_CELL); hit.setAttribute("height", CT_CELL);
      hit.setAttribute("fill", "transparent");
      hit.setAttribute("class", "point-hit");
      hit.addEventListener("click", () => onPointClicked(p));
      ctHitLayer.appendChild(hit);

      ctPointEls[p.x+","+p.y] = { hit, pieceGroup: null };
    }
    buildCtCoordLabels();
  }

  // "a"-"g" under the board, "1"-"9" to its left (matches the move-notation
  // square naming: file = column letter, rank = CT_ROWS - row). Kept upright
  // and correctly placed even when the board is flipped 180°.
  function buildCtCoordLabels() {
    const files = "abcdefg";
    const bottomY = CT_PAD_Y + CT_ROWS * CT_CELL + CT_PAD_Y / 2;
    for (let col = 0; col < CT_COLS; col++) {
      const t = document.createElementNS(NS, "text");
      t.setAttribute("class", "board-coord-label");
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("dominant-baseline", "central");
      t.textContent = files[col];
      const cx = ctCoordX(col);
      t.dataset.tx = cx; t.dataset.ty = bottomY;
      t.style.transform = `translate(${cx}px, ${bottomY}px)`;
      ctCoordLayer.appendChild(t);
      ctCoordLabels.push(t);
    }
    const leftX = CT_PAD_X / 2;
    for (let row = 0; row < CT_ROWS; row++) {
      const t = document.createElementNS(NS, "text");
      t.setAttribute("class", "board-coord-label");
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("dominant-baseline", "central");
      t.textContent = String(CT_ROWS - row);
      const cy = ctCoordY(row);
      t.dataset.tx = leftX; t.dataset.ty = cy;
      t.style.transform = `translate(${leftX}px, ${cy}px)`;
      ctCoordLayer.appendChild(t);
      ctCoordLabels.push(t);
    }
  }

  function updateCtCoordRotation() {
    for (const el of ctCoordLabels) {
      const base = `translate(${el.dataset.tx}px, ${el.dataset.ty}px)`;
      el.style.transform = base + (boardFlipped ? " rotate(180deg)" : "");
    }
  }

  // Den and trap images stay upright and facing the middle of the board even
  // when the whole board is rotated 180° for the other player's perspective.
  function updateCtDenRotation() {
    const t = boardFlipped ? "rotate(180deg)" : "";
    for (const img of ctDenImages) img.style.transform = t;
    for (const img of ctTrapImages) img.style.transform = t;
  }

  

const pieceImageCache = {};

// Preloads every image the four games can draw (Cờ Thú animals + terrain,
// chess pieces) so the first render of each game doesn't show a blank/pop-in
// frame while the browser fetches them on demand.
async function preloadPieceImages() {
  const allSources = Object.assign(
    {},
    CT_PIECE_IMAGES,
    CT_TERRAIN_IMAGES,
    CHESS_PIECE_IMAGES
  );

  const tasks = [];
  for (const [key, src] of Object.entries(allSources)) {
    const img = new Image();
    img.src = src;
    pieceImageCache[key] = img;
    tasks.push(new Promise(resolve => {
      img.onload = resolve;
      img.onerror = resolve;
    }));
  }

  await Promise.all(tasks);

  // Force browser to decode every image
  await Promise.all(
    Object.values(pieceImageCache).map(img =>
      img.decode ? img.decode().catch(() => {}) : Promise.resolve()
    )
  );
}

  function ctMakePieceShape(piece) {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "piece-group");

    const isTop = piece.owner === "top";
    const fill = isTop ? "var(--ct-red)" : "var(--ct-yellow)";
    const glow = isTop ? "var(--ct-red-glow)" : "var(--ct-yellow-glow)";

    // Proportions: outer ring stays bold; GIF is clipped to stay inside
    const OUTER_R = 28;
    const RING_STROKE = 3.5;
    const INNER_R = 22;   // dark socket for the GIF
    const IMG_SIZE = 40;  // must be < INNER_R * 2 so it fits in the circle

    // Bold team ring
    const outer = document.createElementNS(NS, "circle");
    outer.setAttribute("cx", "0");
    outer.setAttribute("cy", "0");
    outer.setAttribute("r", String(OUTER_R));
    outer.setAttribute("fill", fill);
    outer.setAttribute("stroke", glow);
    outer.setAttribute("stroke-width", String(RING_STROKE));
    outer.style.filter = isTop
      ? "drop-shadow(0 0 5px rgba(240,113,90,0.85))"
      : "drop-shadow(0 0 5px rgba(244,211,94,0.85))";
    g.appendChild(outer);

    // Dark socket behind the animal
    const inner = document.createElementNS(NS, "circle");
    inner.setAttribute("cx", "0");
    inner.setAttribute("cy", "0");
    inner.setAttribute("r", String(INNER_R));
    inner.setAttribute("fill", "#1a2030");
    g.appendChild(inner);

    let src = (CT_PIECE_IMAGES && CT_PIECE_IMAGES[piece.type]) || "";
    src = (src || "").trim();

    if (src) {
      // Clip GIF to a circle so corners never spill outside the ring
      const clipId = "ct-clip-" + piece.type + "-" + piece.owner + "-" + Math.random().toString(36).slice(2, 7);
      const defs = document.createElementNS(NS, "defs");
      const clip = document.createElementNS(NS, "clipPath");
      clip.setAttribute("id", clipId);
      const clipCircle = document.createElementNS(NS, "circle");
      clipCircle.setAttribute("cx", "0");
      clipCircle.setAttribute("cy", "0");
      clipCircle.setAttribute("r", String(INNER_R - 1));
      clip.appendChild(clipCircle);
      defs.appendChild(clip);
      g.appendChild(defs);

      const img = document.createElementNS(NS, "image");
      img.setAttributeNS("http://www.w3.org/1999/xlink", "href", src);
      img.setAttribute("href", src);
      img.setAttribute("x", String(-IMG_SIZE / 2));
      img.setAttribute("y", String(-IMG_SIZE / 2));
      img.setAttribute("width", String(IMG_SIZE));
      img.setAttribute("height", String(IMG_SIZE));
      img.setAttribute("preserveAspectRatio", "xMidYMid meet");
      img.setAttribute("clip-path", "url(#" + clipId + ")");
      g.appendChild(img);
    } else {
      const t = document.createElementNS(NS, "text");
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("dominant-baseline", "central");
      t.setAttribute("fill", "#fff");
      t.setAttribute("font-size", "18");
      t.setAttribute("font-family", "Cinzel, serif");
      t.textContent = (CT.LETTER && CT.LETTER[piece.type]) || piece.type[0].toUpperCase();
      g.appendChild(t);
    }
    return g;
  }

  function ctPlaceGroupAt(group, point, animate) {
    const cx = ctCoordX(point.x), cy = ctCoordY(point.y);
    group.style.transition = animate ? "transform 0.28s ease" : "none";
    group.style.transform = `translate(${cx}px, ${cy}px)` + (boardFlipped ? " rotate(180deg)" : "");
  }

  function ctSyncPieces() {
    for (const p of ctAllPoints()) {
      const key = p.x+","+p.y;
      const entry = ctPointEls[key];
      if (entry.pieceGroup) { ctPieceLayer.removeChild(entry.pieceGroup); entry.pieceGroup = null; }
      const piece = getPiece(board, p);
      if (!piece) continue;
      const group = ctMakePieceShape(piece);
      ctPlaceGroupAt(group, p, false);
      ctPieceLayer.appendChild(group);
      entry.pieceGroup = group;
    }
  }

  function ctAnimateMove(from, to) {
    const fromEntry = ctPointEls[from.x+","+from.y];
    const toEntry = ctPointEls[to.x+","+to.y];
    const group = fromEntry.pieceGroup;
    fromEntry.pieceGroup = null;
    if (!group) return;

    // A piece already at the destination means this move captured it — fade
    // it out here (captures in Cờ Thú land on the same square as the victim,
    // unlike Checkers, so this can't be handled as a separate "capture" step).
    if (toEntry.pieceGroup) {
      const capturedGroup = toEntry.pieceGroup;
      toEntry.pieceGroup = null;
      capturedGroup.style.transition = "opacity 0.25s ease, transform 0.25s ease";
      capturedGroup.style.opacity = "0";
      const cx = ctCoordX(to.x), cy = ctCoordY(to.y);
      capturedGroup.style.transform = `translate(${cx}px, ${cy}px) scale(0.2)`;
      setTimeout(() => { if (capturedGroup.parentNode) ctPieceLayer.removeChild(capturedGroup); }, 260);
    }

    toEntry.pieceGroup = group;
    ctPlaceGroupAt(group, to, true);
  }


  function buildStaticLines() {
    const lines = [];
    const full = SIZE - 1;
    lines.push({x1:coord(0),y1:coord(0),x2:coord(full),y2:coord(0), w:4});
    lines.push({x1:coord(0),y1:coord(full),x2:coord(full),y2:coord(full), w:4});
    lines.push({x1:coord(0),y1:coord(0),x2:coord(0),y2:coord(full), w:4});
    lines.push({x1:coord(full),y1:coord(0),x2:coord(full),y2:coord(full), w:4});
    lines.push({x1:coord(2),y1:coord(0),x2:coord(2),y2:coord(full), w:4});
    lines.push({x1:coord(0),y1:coord(2),x2:coord(full),y2:coord(2), w:4});
    lines.push({x1:coord(1),y1:coord(0),x2:coord(1),y2:coord(full), w:1.5});
    lines.push({x1:coord(3),y1:coord(0),x2:coord(3),y2:coord(full), w:1.5});
    lines.push({x1:coord(0),y1:coord(1),x2:coord(full),y2:coord(1), w:1.5});
    lines.push({x1:coord(0),y1:coord(3),x2:coord(full),y2:coord(3), w:1.5});
    const quads = [[0,0],[2,0],[0,2],[2,2]];
    for (const [qx,qy] of quads) {
      lines.push({x1:coord(qx),y1:coord(qy),x2:coord(qx+2),y2:coord(qy+2), w:1.5});
      lines.push({x1:coord(qx+2),y1:coord(qy),x2:coord(qx),y2:coord(qy+2), w:1.5});
    }
    for (const l of lines) {
      const el = document.createElementNS(NS, "line");
      el.setAttribute("x1", l.x1); el.setAttribute("y1", l.y1);
      el.setAttribute("x2", l.x2); el.setAttribute("y2", l.y2);
      el.setAttribute("stroke", "var(--line-dim)");
      el.setAttribute("stroke-width", l.w);
      el.setAttribute("stroke-linecap", "round");
      el.style.pointerEvents = "none";
      lineLayer.appendChild(el);
    }
  }

  function shapeKing() {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "piece-group");
    const w = 17, h = 14, bandH = 6;
    const d = `M ${-w},${h-bandH} L ${-w},${h} L ${w},${h} L ${w},${h-bandH}
               L ${w*0.6},${-h*0.2} L ${w*0.25},${h*0.35} L 0,${-h}
               L ${-w*0.25},${h*0.35} L ${-w*0.6},${-h*0.2} Z`;
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    p.setAttribute("class", "king-shape");
    g.appendChild(p);
    return g;
  }

  function shapePawn() {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "piece-group");
    const head = document.createElementNS(NS, "circle");
    head.setAttribute("cx", 0); head.setAttribute("cy", -7); head.setAttribute("r", 8.5);
    head.setAttribute("class", "pawn-shape");
    g.appendChild(head);
    const base = document.createElementNS(NS, "path");
    base.setAttribute("d", `M -12,13 Q 0,3 12,13 Z`);
    base.setAttribute("class", "pawn-shape");
    g.appendChild(base);
    return g;
  }

  function shapeCheckers(piece) {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "piece-group");
    const disc = document.createElementNS(NS, "circle");
    disc.setAttribute("cx", 0); disc.setAttribute("cy", 0); disc.setAttribute("r", 15);
    disc.setAttribute("class", piece.owner === "white" ? "ck-white" : "ck-black");
    g.appendChild(disc);
    if (piece.type === "king") {
      const ring = document.createElementNS(NS, "circle");
      ring.setAttribute("cx", 0); ring.setAttribute("cy", 0); ring.setAttribute("r", 8);
      ring.setAttribute("class", "ck-king-mark " + (piece.owner === "white" ? "on-white" : "on-black"));
      g.appendChild(ring);
    }
    return g;
  }

  const pointEls = {};

  function buildPoints() {
    for (const p of allPoints()) {
      const cx = coord(p.x), cy = coord(p.y);

      const dot = document.createElementNS(NS, "circle");
      dot.setAttribute("cx", cx); dot.setAttribute("cy", cy); dot.setAttribute("r", 6);
      dot.setAttribute("fill", "var(--point)");
      dot.setAttribute("class", "point-dot");
      dot.style.pointerEvents = "none";
      dotLayer.appendChild(dot);

      const hit = document.createElementNS(NS, "circle");
      hit.setAttribute("cx", cx); hit.setAttribute("cy", cy); hit.setAttribute("r", 38);
      hit.setAttribute("fill", "transparent");
      hit.setAttribute("class", "point-hit");
      hit.addEventListener("click", () => onPointClicked(p));
      hitLayer.appendChild(hit);

      pointEls[p.x+","+p.y] = { hit, dot, pieceGroup: null };
    }
  }

  function makePieceShape(piece) {
    if (activeGame === "kap") return piece.type === "king" ? shapeKing() : shapePawn();
    return shapeCheckers(piece);
  }

  function placeGroupAt(group, point, animate) {
    const cx = coord(point.x), cy = coord(point.y);
    group.style.transition = animate ? "transform 0.28s ease" : "none";
    group.style.transform = `translate(${cx}px, ${cy}px)` + (boardFlipped ? " rotate(180deg)" : "");
  }

  // Full (non-animated) rebuild of every piece from the current board state.
  // Used only for initial setup and full board resets.
  function syncPieces() {
    for (const p of allPoints()) {
      const key = p.x+","+p.y;
      const entry = pointEls[key];
      if (entry.pieceGroup) { pieceLayer.removeChild(entry.pieceGroup); entry.pieceGroup = null; }
      const piece = getPiece(board, p);
      if (!piece) continue;
      const group = makePieceShape(piece);
      placeGroupAt(group, p, false);
      pieceLayer.appendChild(group);
      entry.pieceGroup = group;
    }
  }

  // Animate an existing piece sliding from one point to another (same DOM element).
  function animateMove(from, to) {
    const fromEntry = pointEls[from.x+","+from.y];
    const toEntry = pointEls[to.x+","+to.y];
    const group = fromEntry.pieceGroup;
    fromEntry.pieceGroup = null;
    if (!group) return;
    toEntry.pieceGroup = group;
    placeGroupAt(group, to, true);
  }

  // Fade + shrink a captured piece out, then remove it from the DOM.
  function animateCapture(at) {
    const entry = pointEls[at.x+","+at.y];
    const group = entry.pieceGroup;
    entry.pieceGroup = null;
    if (!group) return;
    group.style.transition = "opacity 0.25s ease, transform 0.25s ease";
    group.style.opacity = "0";
    const cx = coord(at.x), cy = coord(at.y);
    group.style.transform = `translate(${cx}px, ${cy}px) scale(0.2)`;
    setTimeout(() => { if (group.parentNode) pieceLayer.removeChild(group); }, 260);
  }

  // Re-render a single piece in place (e.g. after promotion changes its shape).
  function refreshPieceAt(point) {
    const entry = pointEls[point.x+","+point.y];
    if (entry.pieceGroup) { pieceLayer.removeChild(entry.pieceGroup); entry.pieceGroup = null; }
    const piece = getPiece(board, point);
    if (!piece) return;
    const group = makePieceShape(piece);
    placeGroupAt(group, point, false);
    pieceLayer.appendChild(group);
    entry.pieceGroup = group;
  }

  // Plays a completed multi-jump chain hop-by-hop (board state is already fully
  // applied; this just replays the visuals in sequence), then calls onComplete.
  function animateChainCaptures(from, steps, onComplete) {
    let idx = 0, cur = from;
    function next() {
      if (idx >= steps.length) { if (onComplete) onComplete(); return; }
      const s = steps[idx++];
      animateMove(cur, s.landing);
      animateCapture(s.mid);
      cur = s.landing;
      later(next, 300);
    }
    next();
  }

  function currentLegalPlain(point) {
    return currentModule().getLegalPlain(point);
  }
  function currentLegalCaptures(point) {
    return currentModule().getLegalCaptures(point);
  }


  // Ring around the checkers piece that just moved
  function updateCheckersLastMoveRing(entry, p) {
    if (!entry || !entry.pieceGroup) return;
    const g = entry.pieceGroup;
    let ring = g.querySelector(".ck-last-move-ring");
    const show = activeGame === "checkers" && lastMove && samePoint(lastMove.to, p);
    if (show) {
      if (!ring) {
        ring = document.createElementNS(NS, "circle");
        ring.setAttribute("class", "ck-last-move-ring");
        ring.setAttribute("cx", "0");
        ring.setAttribute("cy", "0");
        ring.setAttribute("r", "20");
        ring.setAttribute("fill", "none");
        g.appendChild(ring);
      }
    } else if (ring) {
      ring.remove();
    }
  }

  function refreshHighlights() {
    if (activeGame === "cothu") { ctRefreshHighlights(); return; }
    if (activeGame === "chess") { chessRefreshHighlights(); return; }

    let plainDests = [], captureDests = [];
    if (selected) {
      plainDests = currentLegalPlain(selected);
      captureDests = currentLegalCaptures(selected).map(c => c.landing);
    }
    const humanTurn = isHumanTurn();

    for (const p of allPoints()) {
      const entry = pointEls[p.x+","+p.y];
      const isSelected = selected && samePoint(selected, p);
      const isCapture = captureDests.some(m => samePoint(m, p));
      const isPlain = !isCapture && plainDests.some(m => samePoint(m, p));
      const isLastFrom = lastMove && samePoint(lastMove.from, p);
      const isLastTo = lastMove && samePoint(lastMove.to, p);
      entry.dot.classList.toggle("selected", !!isSelected);
      entry.dot.classList.toggle("capture", !!isCapture);
      entry.dot.classList.toggle("legal", !!isPlain);
      entry.dot.classList.toggle("last-from", !!isLastFrom && !isSelected);
      entry.dot.classList.toggle("last-to", !!isLastTo && !isSelected);
      if (!isSelected && !isCapture && !isPlain && !isLastFrom && !isLastTo) entry.dot.setAttribute("fill", "var(--point)");

      const piece = getPiece(board, p);
      let clickable = !isGameOver && humanTurn;
      if (clickable) {
        if (ckPendingFrom) {
          clickable = samePoint(p, ckPendingFrom) || isCapture;
        } else if (piece && piece.owner === currentTurn) {
          clickable = true;
        } else {
          clickable = isPlain || isCapture;
        }
      }
      entry.hit.classList.toggle("clickable", !!clickable);
      updateCheckersLastMoveRing(entry, p);
    }
  }

  function ctRefreshHighlights() {
    let dests = [];
    if (selected) dests = CT.getLegalMoves(board, selected).map(m => m.to);
    const humanTurn = isHumanTurn();

    for (const p of ctAllPoints()) {
      const entry = ctPointEls[p.x+","+p.y];
      const isSelected = selected && samePoint(selected, p);
      const isDest = dests.some(m => samePoint(m, p));
      entry.hit.classList.remove("legal-marker");
      if (entry._marker) { entry.hit.parentNode && ctHitLayer.removeChild(entry._marker); entry._marker = null; }
      applyLastMoveSquare(entry, p, ctHitLayer, ctCoordX, ctCoordY, CT_CELL);
      if (isSelected || isDest) {
        const marker = document.createElementNS(NS, "circle");
        marker.setAttribute("cx", ctCoordX(p.x));
        marker.setAttribute("cy", ctCoordY(p.y));
        marker.setAttribute("r", isSelected ? 27 : 8);
        marker.setAttribute("fill", isSelected ? "none" : "var(--legal)");
        marker.setAttribute("stroke", isSelected ? "var(--selected)" : "none");
        marker.setAttribute("stroke-width", "3");
        marker.style.pointerEvents = "none";
        ctHitLayer.insertBefore(marker, entry.hit);
        entry._marker = marker;
      }

      const piece = getPiece(board, p);
      let clickable = !isGameOver && humanTurn;
      if (clickable) {
        if (piece && piece.owner === currentTurn) clickable = true;
        else clickable = isDest;
      }
      entry.hit.classList.toggle("clickable", !!clickable);
    }
  }

  function sideLabel(g, isA) {
    return (isA ? g.sideA.label : g.sideB.label)[lang];
  }
  function gameTitleText(g) { return g.title[lang]; }

  function updateStatus() {
    const g = G();
    const turnIsA = currentTurn === g.sideA.key;
    const label = sideLabel(g, turnIsA);
    turnLabel.textContent = isGameOver ? t("gameOver") : t("turnOf", label);
    turnLabel.classList.toggle("active-a", turnIsA && !isGameOver);
    turnLabel.classList.toggle("active-b", !turnIsA && !isGameOver);
    turnDot.classList.toggle("a", turnIsA);
    turnDot.classList.toggle("b", !turnIsA);

    if (!board) { pieceCountLabel.textContent = ""; }
    else if (activeGame === "kap") {
      pieceCountLabel.textContent = t("pawnsCount", KAP.countPawns(board));
    } else if (activeGame === "checkers") {
      const w = getPiecesOf(board, "white").length, bl = getPiecesOf(board, "black").length;
      pieceCountLabel.textContent = t("whiteBlackCount", w, bl);
    } else if (activeGame === "cothu") {
      const top = ctGetPiecesOf(board, "top").length, bo = ctGetPiecesOf(board, "bottom").length;
      pieceCountLabel.textContent = t("topBottomCount", top, bo);
    } else {
      const w = chessGetPiecesOf(board, "white").length, bl = chessGetPiecesOf(board, "black").length;
      pieceCountLabel.textContent = t("whiteBlackCount", w, bl);
    }
  }

  // Shown for games that have their own move notation (chess, Cờ Thú).
  const MOVE_HISTORY_GAMES = ["chess", "cothu"];
  function updateMoveHistoryDisplay() {
    const supportsHistory = MOVE_HISTORY_GAMES.includes(activeGame) && moveHistory.length > 0;
    // On phone, the move list would eat into the limited vertical space the
    // board itself needs mid-game — keep it hidden there until the game
    // actually ends (win, loss, or draw), then it's fine to show.
    const hiddenForPhoneMidGame = !isGameOver && window.matchMedia("(max-width: 760px)").matches;
    if (!supportsHistory || hiddenForPhoneMidGame) {
      moveHistoryPanel.style.display = "none";
      moveHistoryList.innerHTML = "";
      return;
    }
    moveHistoryPanel.style.display = "flex";
    let html = "";
    for (let i = 0; i < moveHistory.length; i += 2) {
      const num = i / 2 + 1;
      const firstMove = moveHistory[i];
      const secondMove = moveHistory[i + 1] || "";
      html += `<div class="move-pair"><span class="move-num">${num}.</span><span class="move-white">${firstMove}</span><span class="move-black">${secondMove}</span></div>`;
    }
    moveHistoryList.innerHTML = html;
    moveHistoryList.scrollTop = moveHistoryList.scrollHeight;
  }

  function applyThemeColors() {
    const g = G();
    document.documentElement.style.setProperty("--dot-a", g.colors.a);
    document.documentElement.style.setProperty("--dot-a-glow", g.colors.aGlow);
    document.documentElement.style.setProperty("--dot-b", g.colors.b);
    document.documentElement.style.setProperty("--dot-b-glow", g.colors.bGlow);
    gameTitle.textContent = gameTitleText(g);
  }

  function updateSubtitle() {
    const g = G();
    if (mode === "local") { subtitle.textContent = t("subtitleLocal"); return; }
    const label = sideLabel(g, humanSide === g.sideA.key);
    if (mode === "online") { subtitle.textContent = t("subtitleOnline", label); return; }
    subtitle.textContent = t("subtitleAI", label);
  }

  function renderGameOverPanel(winner) {
    const g = G();
    overlay.classList.add("show");
    const isA = winner === g.sideA.key;
    overlayTitle.textContent = t("winsSuffix", sideLabel(g, isA));
    overlayTitle.className = isA ? "a-win" : "b-win";
    if (activeGame === "kap") {
      overlaySubtitle.textContent = winner === "king" ? t("kapWinAllPawns") : t("kapWinTrapped");
    } else if (activeGame === "checkers") {
      overlaySubtitle.textContent = t("noMovesLeft");
    } else if (activeGame === "cothu") {
      overlaySubtitle.textContent = lastCtWinWasDen ? t("cothuWinDen") : t("noMovesLeft");
    } else {
      overlaySubtitle.textContent = t("chessCheckmate");
    }
    renderScoreLine();
  }

  function renderDrawPanel() {
    overlay.classList.add("show");
    overlayTitle.textContent = t("drawTitle");
    overlayTitle.className = "";
    overlaySubtitle.textContent = t("chessStalemate");
    renderScoreLine();
  }

  function showDraw() {
    lastWinner = null;
    renderDrawPanel();
    maybeUpdateEloAfterGame(0.5);
    // isGameOver is already true by now — reveal the move list on phone,
    // where updateMoveHistoryDisplay() kept it hidden during play.
    updateMoveHistoryDisplay();
  }

  function showGameOver(winner) {
    lastWinner = winner;
    const g = G();
    const isA = winner === g.sideA.key;
    if (isA) score.a++; else score.b++;
    renderGameOverPanel(winner);
    maybeUpdateEloAfterGame(winner === humanSide ? 1 : 0);
    // isGameOver is already true by now — reveal the move list on phone,
    // where updateMoveHistoryDisplay() kept it hidden during play.
    updateMoveHistoryDisplay();
  }

  function renderScoreLine() {
    const g = G();
    scoreLineEl.innerHTML =
      `<span class="score-a">${sideLabel(g, true)} ${score.a}</span>` +
      `<span class="score-sep">–</span>` +
      `<span class="score-b">${sideLabel(g, false)} ${score.b}</span>`;
  }

  function resetScore() {
    score = { a: 0, b: 0 };
  }
