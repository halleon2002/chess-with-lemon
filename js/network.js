// ================= Online networking =================
const TURN_CONFIG = {
  meteredSubdomain: "chess-together",
  meteredApiKey: "df354fde4eb1f9d614b8afebb574078d2830"
};
const STUN_FALLBACK = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" }
];

async function getIceServers() {
  if (!TURN_CONFIG.meteredSubdomain || !TURN_CONFIG.meteredApiKey) return STUN_FALLBACK;
  try {
    const res = await fetch(
      `https://${TURN_CONFIG.meteredSubdomain}.metered.live/api/v1/turn/credentials?apiKey=${TURN_CONFIG.meteredApiKey}`
    );
    const servers = await res.json();
    return Array.isArray(servers) && servers.length ? servers : STUN_FALLBACK;
  } catch (e) {
    return STUN_FALLBACK;
  }
}

function setOnlineStatus(text, cls) {
  onlineStatus.textContent = text || "";
  onlineStatus.className = "online-status" + (cls ? " " + cls : "");
}

function randomRoomCode(len) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < len; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

// Changes on every teardown, so a room still being set up can tell it was abandoned.
let netSession = 0;

function teardownConnection() {
  netSession++;
  const oldPeer = peer;
  // Cleared first: destroy() fires "close", which must not look like the friend left.
  peer = null;
  conn = null;
  if (oldPeer) { try { oldPeer.destroy(); } catch (e) {} }
  opponentElo = null;
  clearConnectTimeout();
  hideChatUI();
}

let connectTimeoutId = null;
function clearConnectTimeout() {
  if (connectTimeoutId) { clearTimeout(connectTimeoutId); connectTimeoutId = null; }
}

async function createRoom() {
  teardownConnection();
  isHost = true;
  const code = randomRoomCode(4);
  roomCodeDisplay.style.display = "none";
  setOnlineStatus(t("creatingRoom"));
  const session = netSession;
  const iceServers = await getIceServers();
  if (session !== netSession) return; // left the screen or started over meanwhile
  peer = new Peer(ROOM_PREFIX + code.toLowerCase(), { config: { iceServers } });
  peer.on("open", () => {
    roomCodeDisplay.style.display = "block";
    roomCodeDisplay.textContent = code;
    setOnlineStatus(t("waitingForFriend"));
    clearConnectTimeout();
    connectTimeoutId = setTimeout(() => {
      if (!conn) setOnlineStatus(t("stillWaitingHint"), "error");
    }, 30000);
  });
  peer.on("connection", incoming => {
    if (conn && conn.open) {
      // Room already has two players — don't let a third replace the friend.
      incoming.on("open", () => {
        incoming.send({ type: "roomFull" });
        setTimeout(() => incoming.close(), 1000);
      });
      return;
    }
    clearConnectTimeout();
    conn = incoming;
    setupConnection();
  });
  peer.on("error", err => {
    clearConnectTimeout();
    setOnlineStatus(t("connectionErrorCreate", err.type), "error");
  });
}

async function joinRoom(codeRaw) {
  const code = (codeRaw || "").trim().toLowerCase();
  if (!code) { setOnlineStatus(t("enterRoomCodeFirst"), "error"); return; }
  teardownConnection();
  isHost = false;
  setOnlineStatus(t("connecting"));
  const session = netSession;
  const iceServers = await getIceServers();
  if (session !== netSession) return; // left the screen or started over meanwhile
  peer = new Peer({ config: { iceServers } });
  peer.on("open", () => {
    conn = peer.connect(ROOM_PREFIX + code, { reliable: true });
    setupConnection();
    clearConnectTimeout();
    connectTimeoutId = setTimeout(() => {
      if (!conn || !conn.open) {
        setOnlineStatus(t("connectTimeoutJoin"), "error");
        teardownConnection();
      }
    }, 20000);
  });
  peer.on("error", err => {
    clearConnectTimeout();
    setOnlineStatus(t("connectionErrorJoin", err.type), "error");
  });
}

function logIceDiagnostics() {
  setTimeout(() => {
    const pc = conn && conn.peerConnection;
    if (!pc) return;
    pc.addEventListener("iceconnectionstatechange", () => {
      console.log("[WebRTC] ICE connection state:", pc.iceConnectionState);
    });
    pc.addEventListener("icegatheringstatechange", () => {
      console.log("[WebRTC] ICE gathering state:", pc.iceGatheringState);
    });
    pc.addEventListener("connectionstatechange", () => {
      console.log("[WebRTC] Connection state:", pc.connectionState);
    });
  }, 50);
}

// The mode screen's status line is hidden during a game, so show it there too.
function reportConnectionLost(text) {
  setOnlineStatus(text, "error");
  if (mode === "online" && document.body.classList.contains("playing")) subtitle.textContent = text;
}

function setupConnection() {
  logIceDiagnostics();
  const c = conn;
  c.on("open", () => {
    if (conn !== c) { c.close(); return; }
    clearConnectTimeout();
    setOnlineStatus(t("connected"), "success");
    showChatUI();
    // Host assigns the joiner's side and both start the game.
    if (isHost) {
      conn.send({ type: "assignSide", game: activeGame, side: otherSide(humanSide), elo: myElo || blankElo() });
      beginOnlineGame();
    }
  });
  c.on("data", msg => { if (conn === c) onData(msg); });
  c.on("close", () => { if (conn === c) reportConnectionLost(t("friendDisconnected")); });
  c.on("error", () => { if (conn === c) reportConnectionLost(t("connectionError")); });
}

// A move from the other device is only played if it is that side's turn and the
// move is legal here; anything else would corrupt or crash this board.
function isRemoteMoveLegal(msg) {
  if (!board || isGameOver || currentTurn === humanSide) return false;
  const ownsPiece = p => {
    const cell = p && board[p.x] && board[p.x][p.y];
    return !!cell && cell.owner === currentTurn;
  };
  if (!ownsPiece(msg.from)) return false;
  const reaches = moves => !!msg.to && moves.some(p => samePoint(p, msg.to));

  if (activeGame === "kap") return msg.type === "kapMove" && reaches(KAP.getLegalMoves(board, msg.from));
  if (activeGame === "cothu") return msg.type === "ctMove" && reaches(CT.getLegalMoves(board, msg.from).map(m => m.to));
  if (activeGame === "chess") return msg.type === "chessMove" && reaches(CHESS.getLegalMoves(board, msg.from, chessState).map(m => m.to));

  if (msg.type === "ckPlain") return reaches(CK.getPlainMoves(board, msg.from));
  if (msg.type !== "ckCapture" || !Array.isArray(msg.steps) || !msg.steps.length) return false;
  const probe = cloneBoard(board);
  let cur = msg.from;
  for (const step of msg.steps) {
    const legal = step && step.mid && step.landing && CK.getCaptures(probe, cur).find(c =>
      samePoint(c.mid, step.mid) && samePoint(c.landing, step.landing));
    if (!legal) return false;
    CK.applyCapture(probe, cur, legal);
    cur = legal.landing;
  }
  return true;
}

function onData(msg) {
  if (!msg || !msg.type) return;

  if (msg.type === "roomFull") {
    teardownConnection();
    setOnlineStatus(t("roomFull"), "error");
    return;
  }

  if (msg.type === "assignSide") {
    if (isHost || !GAMES[msg.game]) return;
    activeGame = msg.game;
    showGameLink(activeGame, "replaceState"); // the host may have picked another game
    humanSide = msg.side;
    opponentElo = msg.elo || blankElo();
    conn.send({ type: "eloHello", elo: myElo || blankElo() });
    beginOnlineGame();
    return;
  }

  if (msg.type === "eloHello") {
    opponentElo = msg.elo || blankElo();
    return;
  }

  if (msg.type === "restart") {
    resetBoardLocal();
    return;
  }

  if (msg.type === "chat") {
    receiveChatMessage(msg.text);
    return;
  }

  // All move messages go to the active game controller
  if (isRemoteMoveLegal(msg)) currentModule().applyRemote(msg);
}

function beginOnlineGame() {
  mode = "online";
  startScreen.classList.remove("show");
  if (typeof showPlayUI === "function") showPlayUI();
  applyThemeColors();
  updateSubtitle();
  resetScore();
  clearChatHistory();
  resetBoardLocal();
}
