// ================= Central app state & orchestration =================
// Game-specific logic lives on KAP / CK / CT / CHESS (Controller API).
// This file owns shared state, mode flow, and wiring only.

let board = null;
let currentTurn = "king";
let selected = null;
let isGameOver = false;
let humanSide = "king";
let mode = "ai"; // "ai" | "local" | "online"
let boardFlipped = false; // true when the board is rotated 180° so humanSide renders at the bottom
let ctDifficulty = "medium"; // Cờ Thú AI difficulty — easy | medium | hard
const CT_DIFFICULTY_DEPTH = { easy: 1, medium: 3, hard: 5 };

// Checkers multi-jump bookkeeping
let ckPendingFrom = null;
let ckChainOrigin = null;
let ckChainSteps = [];

// Cờ Thú / Chess extras
let lastCtWinWasDen = false;
let chessState = { enPassantTarget: null };

// Online
let peer = null, conn = null, isHost = false;
const ROOM_PREFIX = "kap-";

// Score
let score = { a: 0, b: 0 };
let lastWinner = null;
let lastMove = null; // { from: {x,y}, to: {x,y} } — last played move highlight
let moveHistory = []; // flat list of move-notation strings — status panel (chess, Cờ Thú)

function recordLastMove(from, to) {
  if (from && to) lastMove = { from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y } };
  else lastMove = null;
}

function recordMove(notation) {
  moveHistory.push(notation);
  updateMoveHistoryDisplay();
}

// Whichever side the local player is on should always render at the bottom of
// the board — flip (rotate) the board 180° whenever humanSide isn't the side
// that naturally sits at the bottom for the current game.
function computeBoardFlipped() {
  return humanSide !== G().bottomSide;
}

function isHumanTurn() {
  if (mode === "local") return true;
  if (mode === "online") return conn && conn.open && currentTurn === humanSide;
  return currentTurn === humanSide;
}

// Bumped whenever the current game is abandoned (reset, change mode, leave), so
// delayed work from the old game (AI reply, capture animation, game-over panel)
// never acts on the new one.
let gameEpoch = 0;
function later(fn, ms) {
  const epoch = gameEpoch;
  setTimeout(() => { if (epoch === gameEpoch) fn(); }, ms);
}

// ================= Interaction / AI dispatch =================
function onPointClicked(p) {
  if (isGameOver || !isHumanTurn()) return;
  currentModule().handleClick(p);
}

function maybeTriggerAI() {
  if (isGameOver) return;
  if (mode === "ai" && currentTurn !== humanSide) {
    later(() => aiMove(currentTurn), 550);
  }
}

function aiMove(side) {
  if (isGameOver || currentTurn !== side) return;
  if (activeGame === "cothu") currentModule().runAI(side, CT_DIFFICULTY_DEPTH[ctDifficulty]);
  else currentModule().runAI(side);
}

// ================= Reset / mode flow =================
function resetBoardLocal() {
  gameEpoch++;
  lastWinner = null;
  const g = G();
  setBoardMode(g.boardMode || "lattice");
  boardFlipped = computeBoardFlipped();
  svg.classList.toggle("board-flipped", boardFlipped);
  updateCtDenRotation();
  updateCtCoordRotation();
  updateChessCoordRotation();
  board = currentModule().createBoard();
  currentTurn = g.firstTurn;
  selected = null;
  lastMove = null;
  isGameOver = false;
  ckPendingFrom = null;
  ckChainOrigin = null;
  ckChainSteps = [];
  lastCtWinWasDen = false;
  chessState = { enPassantTarget: null };
  moveHistory = [];
  overlay.classList.remove("show");

  if (activeGame === "cothu") ctSyncPieces();
  else if (activeGame === "chess") chessSyncPieces();
  else syncPieces();

  updateStatus();
  refreshHighlights();
  updateMoveHistoryDisplay();
  // Layout has to actually paint before measuring it, hence the next-frame.
  requestAnimationFrame(fitBoardForPhone);
}

function restart() {
  resetBoardLocal();
  if (mode === "online" && conn && conn.open) conn.send({ type: "restart" });
  if (mode === "ai") maybeTriggerAI();
}

// Make the mode screen reflect the current game / side / opponent. In an online
// match the host decides the game and side, so they can differ from what the
// joiner last picked here.
function syncModeScreen() {
  const g = G();
  modeScreenTitle.textContent = gameTitleText(g);
  document.getElementById("modeScreenIcon").src = `images/icon-${g.slug}.webp`;
  const sideBtns = sideButtons.querySelectorAll(".mode-btn");
  sideBtns[0].textContent = sideLabel(g, true);
  sideBtns[0].dataset.value = "a";
  sideBtns[1].textContent = sideLabel(g, false);
  sideBtns[1].dataset.value = "b";
  sideBtns[0].classList.toggle("active", humanSide === g.sideA.key);
  sideBtns[1].classList.toggle("active", humanSide === g.sideB.key);
  const opponent = mode === "local" ? "player" : mode;
  document.getElementById("opponentButtons").querySelectorAll(".mode-btn").forEach(b =>
    b.classList.toggle("active", b.dataset.value === opponent)
  );
  onlinePanel.style.display = mode === "online" ? "block" : "none";
  startBtn.style.display = mode === "online" ? "none" : "block";
  updateEloDisplay();
  updateDifficultyVisibility();
}

function openModeScreen() {
  gameEpoch++;
  overlay.classList.remove("show");
  teardownConnection();
  syncModeScreen();
  roomCodeDisplay.style.display = "none";
  setOnlineStatus("");
  startScreen.classList.add("show");
}

// Keep the address bar and tab title on the current game's own link.
// gameKey null = the home page. method: "pushState" | "replaceState" | null
// (null when the browser already changed the address, e.g. Back).
function showGameLink(gameKey, method) {
  if (method && gameFromPath(location.pathname) !== gameKey) {
    history[method](null, "", gameKey ? GAMES[gameKey].slug : "./");
  }
  updatePageTitle();
}

function updatePageTitle() {
  const key = gameFromPath(location.pathname);
  document.title = key ? `${gameTitleText(GAMES[key])} · Lemon Together` : "Lemon Together";
  // The login card covers everything, so it says which game the link opens.
  document.getElementById("authGame").classList.toggle("hidden", !key);
  if (key) {
    document.getElementById("authGameIcon").src = `images/icon-${GAMES[key].slug}.webp`;
    document.getElementById("authGameName").textContent = gameTitleText(GAMES[key]);
  }
}

function openGameChoiceScreen(historyMethod = "pushState") {
  gameEpoch++;
  teardownConnection();
  startScreen.classList.remove("show");
  overlay.classList.remove("show");
  gameChoiceScreen.classList.add("show");
  showLandingUI();
  gameTitle.textContent = t("appTitle");
  subtitle.textContent = t("chooseGameToBegin");
  showGameLink(null, historyMethod);
}

function updateDifficultyVisibility() {
  document.getElementById("ctDifficultyGroup").style.display =
    (activeGame === "cothu" && mode === "ai") ? "block" : "none";
}

function selectGame(gameKey, historyMethod = "pushState") {
  // Back/Forward can land here in the middle of another game.
  gameEpoch++;
  teardownConnection();
  overlay.classList.remove("show");
  roomCodeDisplay.style.display = "none";
  setOnlineStatus("");
  showLandingUI();
  activeGame = gameKey;
  const g = G();
  humanSide = g.sideA.key;
  mode = "ai";
  resetScore();
  gameChoiceScreen.classList.remove("show");
  startScreen.classList.add("show");
  syncModeScreen();
  showGameLink(gameKey, historyMethod);
}

// ================= Wiring =================
document.querySelectorAll(".game-pick-btn").forEach(btn => {
  btn.addEventListener("click", e => {
    // Real links: let the browser handle "open in new tab" clicks.
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    selectGame(btn.dataset.game);
  });
});

window.addEventListener("popstate", () => {
  const key = gameFromPath(location.pathname);
  if (key) selectGame(key, null);
  else openGameChoiceScreen(null);
});

function wireToggleGroup(containerId, onChange) {
  const container = document.getElementById(containerId);
  const buttons = container.querySelectorAll(".mode-btn");
  buttons.forEach(btn => {
    btn.addEventListener("click", () => {
      buttons.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      onChange(btn.dataset.value);
    });
  });
}

wireToggleGroup("sideButtons", value => {
  humanSide = value === "a" ? G().sideA.key : G().sideB.key;
});
wireToggleGroup("opponentButtons", value => {
  mode = value === "player" ? "local" : value;
  const showOnline = mode === "online";
  onlinePanel.style.display = showOnline ? "block" : "none";
  startBtn.style.display = showOnline ? "none" : "block";
  if (showOnline) setOnlineStatus("");
  updateDifficultyVisibility();
});
wireToggleGroup("difficultyButtons", value => {
  ctDifficulty = value;
});
wireToggleGroup("onlineTabButtons", value => {
  document.getElementById("createTab").style.display = value === "create" ? "block" : "none";
  document.getElementById("joinTab").style.display = value === "create" ? "none" : "block";
  setOnlineStatus("");
});

document.getElementById("createRoomBtn").addEventListener("click", createRoom);
document.getElementById("joinRoomBtn").addEventListener("click", () => {
  joinRoom(document.getElementById("joinCodeInput").value);
});

function startGame() {
  teardownConnection();
  startScreen.classList.remove("show");
  showPlayUI();
  applyThemeColors();
  updateSubtitle();
  resetScore();
  restart();
}
document.getElementById("startBtn").addEventListener("click", startGame);

document.getElementById("restartBtn").addEventListener("click", restart);
document.getElementById("overlayRestartBtn").addEventListener("click", restart);
document.getElementById("changeModeBtn").addEventListener("click", openModeScreen);
document.getElementById("overlayReviewBtn").addEventListener("click", () => {
  overlay.classList.remove("show");
});
document.getElementById("backToGameChoice").addEventListener("click", () => openGameChoiceScreen());

// ================= Language toggle =================
const langToggleBtn = document.getElementById("langToggle");
function refreshAllText() {
  applyStaticTranslations();
  langToggleBtn.textContent = lang === "en" ? "VI" : "EN";
  updateEloDisplay();
  updatePageTitle();
  // Landing screen: the title/subtitle set just above are already right.
  if (!document.body.classList.contains("playing")) {
    if (startScreen.classList.contains("show")) syncModeScreen();
    return;
  }
  if (startScreen.classList.contains("show")) syncModeScreen();
  if (overlay.classList.contains("show")) {
    if (lastWinner) renderGameOverPanel(lastWinner);
    else renderDrawPanel();
  }
  applyThemeColors();
  updateStatus();
  updateSubtitle();
  requestAnimationFrame(fitBoardForPhone);
}
langToggleBtn.addEventListener("click", () => {
  lang = lang === "en" ? "vi" : "en";
  localStorage.setItem("lang", lang);
  refreshAllText();
});

// ================= Landing / play UI =================
function showPlayUI() {
  document.body.classList.remove("landing");
  document.body.classList.add("playing");
}

function showLandingUI() {
  document.body.classList.add("landing");
  document.body.classList.remove("playing");
}

// ================= Init =================
(async () => {
  wireGameModules();

  // Build the lattice before waiting on images: a player can start a game
  // while they are still downloading, and every lattice game needs it.
  buildStaticLines();
  buildPoints();

  applyStaticTranslations();

  // Opened from a game's own link: go straight to its board, against the AI
  // (Change Mode has the other options). Waits for login, because the board
  // can't be measured while the login screen hides it.
  let linkedGame = gameFromPath(location.pathname);
  if (linkedGame) {
    selectGame(linkedGame, null);
    auth.onAuthStateChanged(user => {
      if (!user || !linkedGame) return;
      // Only once, and not if Back/Forward has moved on to another page.
      if (gameFromPath(location.pathname) === linkedGame) startGame();
      linkedGame = null;
    });
  }

  await preloadPieceImages();

  applyStaticTranslations();
  langToggleBtn.textContent = lang === "en" ? "VI" : "EN";

  // preloadPieceImages() can take a few seconds (more so now that it also
  // preloads chess pieces and Cờ Thú terrain art, not just the animal
  // icons). The player can pick a game and hit Start well before this
  // promise settles, since it isn't awaited anywhere else. If that
  // happened, don't reset the screen they're already playing on back to
  // the landing/game-choice screen underneath them.
  if (document.body.classList.contains("playing")) {
    // applyStaticTranslations() above just overwrote #gameTitle/#subtitle
    // with their landing-screen defaults — those two elements double as the
    // in-game title/status line once a game is running. Put the game's own
    // text back, the same way refreshAllText() already does on a language
    // switch mid-game.
    applyThemeColors();
    updateSubtitle();
  } else {
    showLandingUI();
    gameTitle.textContent = t("appTitle");
    subtitle.textContent = t("chooseGameToBegin");
  }
})();
