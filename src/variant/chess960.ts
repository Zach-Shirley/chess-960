// Chess960 (Fischer Random Chess): the back rank is shuffled into one of 960 starting positions,
// mirrored for both sides, with the bishops on opposite colours and the king between the rooks.
// Everything else is standard chess, except castling, which works from any start:
//   - the king ends on the g-file (O-O) or c-file (O-O-O), the rook beside it on f or d;
//   - every square between the king and its destination, and between the rook and its destination,
//     must be empty apart from those two pieces;
//   - the king may not be in check, pass through an attacked square or end in check;
//   - in the app you castle by moving the king onto its own rook (as on most chess sites), so a
//     king that castles onto a square it could also step to is never ambiguous.
import {
  createEmptyBoard,
  defineVariant,
  homeRow,
  opponentOf,
  PLAYING_STATUS,
  squareName,
  type Board,
  type CastleSide,
  type GameState,
  type Move,
  type Piece,
  type PieceKind,
  type Player,
  type StdRules
} from "../engine";

export type RookFiles = { kingSide: number | null; queenSide: number | null };
export type Chess960Extra = {
  // Scharnagl number of the starting position (518 is the standard setup). null: loaded from a FEN.
  position: number | null;
  // The file of each side's castling rook. Rights themselves live in state.castling.
  rookFiles: Record<Player, RookFiles>;
};

const KNIGHT_PAIRS: [number, number][] = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]];

// The back rank for start position `n` (0-959), by Reinhard Scharnagl's numbering.
export function backRank(n: number): PieceKind[] {
  if (!Number.isInteger(n) || n < 0 || n > 959) throw new Error(`No Chess960 position ${n}`);
  const rank: (PieceKind | null)[] = Array(8).fill(null);
  rank[(n % 4) * 2 + 1] = "bishop"; // light-squared bishop: b, d, f or h
  n = Math.floor(n / 4);
  rank[(n % 4) * 2] = "bishop"; // dark-squared bishop: a, c, e or g
  n = Math.floor(n / 4);
  const empties = () => rank.map((kind, col) => (kind ? -1 : col)).filter((col) => col >= 0);
  rank[empties()[n % 6]] = "queen";
  n = Math.floor(n / 6);
  const [a, b] = KNIGHT_PAIRS[n];
  const five = empties();
  rank[five[a]] = "knight";
  rank[five[b]] = "knight";
  const [r1, k, r2] = empties();
  rank[r1] = "rook";
  rank[k] = "king";
  rank[r2] = "rook";
  return rank as PieceKind[];
}

const LETTERS: Record<PieceKind, string> = { pawn: "P", knight: "N", bishop: "B", rook: "R", queen: "Q", king: "K" };
export const backRankText = (n: number) => backRank(n).map((kind) => LETTERS[kind]).join("");

function rookFilesOf(board: Board, player: Player): RookFiles {
  const row = homeRow(player);
  const line = board[row];
  const king = line.findIndex((piece) => piece?.player === player && piece.kind === "king");
  if (king < 0) return { kingSide: null, queenSide: null };
  const rooks = line.map((piece, col) => (piece?.player === player && piece.kind === "rook" ? col : -1)).filter((col) => col >= 0);
  // The outermost rook on each side (what KQkq means in X-FEN).
  const right = rooks.filter((col) => col > king);
  const left = rooks.filter((col) => col < king);
  return { kingSide: right.length ? Math.max(...right) : null, queenSide: left.length ? Math.min(...left) : null };
}

function boardFor(n: number): Board {
  const board = createEmptyBoard();
  const rank = backRank(n);
  const files = "abcdefgh";
  for (const player of ["white", "black"] as Player[]) {
    const row = homeRow(player);
    const pawnRow = player === "white" ? 6 : 1;
    rank.forEach((kind, col) => {
      board[row][col] = { id: `${player}-${kind}-${files[col]}${8 - row}`, player, kind };
      board[pawnRow][col] = { id: `${player}-pawn-${files[col]}${8 - pawnRow}`, player, kind: "pawn" };
    });
  }
  return board;
}

// A random start position. Uses crypto when available so every shuffle is equally likely.
export function randomPosition(): number {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto;
  if (cryptoObj?.getRandomValues) {
    const buffer = new Uint32Array(1);
    // Reject the top of the range so all 960 numbers are equally likely.
    do cryptoObj.getRandomValues(buffer);
    while (buffer[0] >= Math.floor(0x100000000 / 960) * 960);
    return buffer[0] % 960;
  }
  return Math.floor(Math.random() * 960);
}

// "?position=518" in the page address picks a start position (for sharing a setup).
// The address the app was opened with: navigating from the home screen to a game drops the query
// string, so ?position=N on the home URL is remembered from page load.
const LOAD_SEARCH = (globalThis as { location?: { search?: string } }).location?.search ?? "";

// A start position picked on the home screen (null: shuffle every game). Kept on this device.
const PICK_KEY = "chess960:start-position";

export function pickedPosition(): number | null {
  try {
    const value = localStorage.getItem(PICK_KEY);
    if (value === null || !/^\d{1,3}$/.test(value)) return null;
    const n = Number(value);
    return n <= 959 ? n : null;
  } catch {
    return null;
  }
}

export function setPickedPosition(n: number | null) {
  try {
    if (n === null) localStorage.removeItem(PICK_KEY);
    else localStorage.setItem(PICK_KEY, String(n));
  } catch {
    // Not kept; new games shuffle.
  }
}

// An address with ?position=N wins over the home-screen pick.
export function requestedPosition(): number | null {
  const current = (globalThis as { location?: { search?: string } }).location?.search;
  const search = current && current.includes("position=") ? current : LOAD_SEARCH;
  if (!search || !search.includes("position=")) return pickedPosition();
  const value = new URLSearchParams(search).get("position");
  if (value === null || !/^\d{1,3}$/.test(value)) return null;
  const n = Number(value);
  return n >= 0 && n <= 959 ? n : null;
}

const KING_TO: Record<CastleSide, number> = { king: 6, queen: 2 };
const ROOK_TO: Record<CastleSide, number> = { king: 5, queen: 3 };
const RIGHT: Record<CastleSide, "kingSide" | "queenSide"> = { king: "kingSide", queen: "queenSide" };

function castlingMoves(state: GameState<Chess960Extra>, king: Piece, from: { row: number; col: number }): Move[] {
  const row = homeRow(king.player);
  if (from.row !== row) return [];
  const out: Move[] = [];
  const line = state.board[row];
  for (const side of ["king", "queen"] as CastleSide[]) {
    if (!state.castling[king.player][RIGHT[side]]) continue;
    const rookCol = state.extra.rookFiles[king.player][RIGHT[side]];
    if (rookCol === null) continue;
    const rook = line[rookCol];
    if (!rook || rook.kind !== "rook" || rook.player !== king.player) continue;
    const kingTo = KING_TO[side];
    const rookTo = ROOK_TO[side];
    const lo = Math.min(from.col, kingTo, rookCol, rookTo);
    const hi = Math.max(from.col, kingTo, rookCol, rookTo);
    let clear = true;
    for (let col = lo; col <= hi; col += 1) {
      const piece = line[col];
      if (piece && piece.id !== king.id && piece.id !== rook.id) clear = false;
    }
    if (!clear) continue;
    const rookSquare = { row, col: rookCol };
    out.push({
      id: `${squareName(from)}${squareName(rookSquare)}`,
      pieceId: king.id,
      pieceKind: "king",
      player: king.player,
      from: { ...from },
      // "King takes own rook": the square you tap. The king really ends on the g- or c-file.
      to: rookSquare,
      captures: [],
      castle: side,
      rook: { pieceId: rook.id, from: rookSquare, to: { row, col: rookTo } },
      tag: "castle960"
    });
  }
  return out;
}

// Where the king actually ends up after a castling move.
export function kingDestination(move: Move) {
  return move.castle ? { row: move.from.row, col: KING_TO[move.castle] } : move.to;
}

function castleBoard(state: GameState, move: Move): Board {
  const row = move.from.row;
  const board = state.board.slice();
  const line = board[row].slice();
  const king = line[move.from.col]!;
  const rook = line[move.rook!.from.col]!;
  line[move.from.col] = null;
  line[move.rook!.from.col] = null;
  line[KING_TO[move.castle!]] = king;
  line[move.rook!.to.col] = rook;
  board[row] = line;
  return board;
}

function castleIsLegal(state: GameState, move: Move, std: StdRules): boolean {
  const enemy = opponentOf(move.player);
  const row = move.from.row;
  const kingTo = KING_TO[move.castle!];
  // Not out of check, not through attacked squares (with the current pieces in place)...
  const step = Math.sign(kingTo - move.from.col);
  for (let col = move.from.col; ; col += step) {
    if (std.isSquareAttacked(state, { row, col }, enemy)) return false;
    if (col === kingTo || step === 0) break;
  }
  // ...and not into check once the rook has moved (it may have been blocking an attacker).
  const next = { ...state, board: castleBoard(state, move) };
  return !std.isInCheck(next, move.player);
}

// Castling rights after a move: a king move ends both, and anything leaving, landing on or
// capturing on a castling rook's home square ends that side.
function updateRights(state: GameState<Chess960Extra>, move: Move): GameState["castling"] {
  let castling = state.castling;
  const lose = (player: Player, right: "kingSide" | "queenSide") => {
    if (castling[player][right]) castling = { ...castling, [player]: { ...castling[player], [right]: false } };
  };
  if (move.pieceKind === "king") {
    lose(move.player, "kingSide");
    lose(move.player, "queenSide");
  }
  for (const square of [move.from, move.to, ...move.captures]) {
    for (const player of ["white", "black"] as Player[]) {
      if (square.row !== homeRow(player)) continue;
      const files = state.extra.rookFiles[player];
      if (files.kingSide === square.col) lose(player, "kingSide");
      if (files.queenSide === square.col) lose(player, "queenSide");
    }
  }
  return castling;
}

export const chess960 = defineVariant<Chess960Extra>({
  id: "chess-960",
  name: "Chess 960",
  tagline: "Foundry Chess",
  summary: "Fischer Random: the back rank is shuffled into one of 960 starting positions, so opening theory goes out the window.",
  rules: [
    {
      title: "The shuffle",
      text: "Each new game shuffles the pieces on the back rank into one of 960 positions. Black mirrors White. The bishops always stand on opposite colours and the king always starts somewhere between the two rooks. Pawns start as normal."
    },
    {
      title: "Castling",
      text: "Castling still exists. Kingside (O-O), the king ends on g1 and the rook on f1; queenside (O-O-O), the king ends on c1 and the rook on d1 (g8/f8 and c8/d8 for Black). To castle in this app, tap your king, then tap the rook you want to castle with."
    },
    {
      title: "When you can castle",
      text: "Neither the king nor that rook has moved; every square the king and the rook travel across, and their end squares, are empty apart from the two of them; the king is not in check, does not pass through an attacked square and does not end in check. Sometimes only the rook moves, or only the king."
    },
    { title: "Everything else", text: "Every other rule is normal chess: checkmate wins, and stalemate, repetition, the fifty-move rule and insufficient material are draws." }
  ],
  credit: "Chess960 was proposed by Bobby Fischer in 1996 (Fischer Random Chess). The position numbering is Reinhard Scharnagl's. This app is an independent implementation.",

  initExtra: (state) => ({ position: null, rookFiles: { white: rookFilesOf(state.board, "white"), black: rookFilesOf(state.board, "black") } }),

  setup(state) {
    return chess960Start(state, requestedPosition() ?? randomPosition());
  },

  pieceMoves(state, piece, from, std, options) {
    const moves = std.pieceMoves(state, piece, from, options);
    if (piece.kind !== "king") return moves;
    // Replace standard castling with Chess960 castling.
    const steps = moves.filter((move) => !move.castle);
    return options.tacticalOnly ? steps : [...steps, ...castlingMoves(state, piece, from)];
  },

  isLegal(state, move, std) {
    return move.tag === "castle960" ? castleIsLegal(state, move, std) : std.isLegal(state, move);
  },

  applyMove(state, move, std) {
    const castling = updateRights(state, move);
    if (move.tag !== "castle960") return { ...std.applyBoardMove(state, move), castling, extra: state.extra };
    return {
      ...state,
      board: castleBoard(state, move),
      castling,
      currentPlayer: opponentOf(move.player),
      enPassant: null,
      halfmoveClock: state.halfmoveClock + 1,
      fullmoveNumber: state.fullmoveNumber + (move.player === "black" ? 1 : 0),
      status: PLAYING_STATUS
    };
  },

  // The starting position number makes otherwise identical positions different games, but within
  // one game it never changes; rook files only matter while castling rights remain.
  positionKeyExtra: (state) => {
    const files = state.extra.rookFiles;
    return `${files.white.kingSide}${files.white.queenSide}${files.black.kingSide}${files.black.queenSide}`;
  }
});

// The opening state for start position `n` (used by setup and by tests).
export function chess960Start(state: GameState<Chess960Extra>, n: number): GameState<Chess960Extra> {
  const board = boardFor(n);
  return {
    ...state,
    board,
    castling: { white: { kingSide: true, queenSide: true }, black: { kingSide: true, queenSide: true } },
    extra: { position: n, rookFiles: { white: rookFilesOf(board, "white"), black: rookFilesOf(board, "black") } }
  };
}

// Reads a Shredder-FEN / X-FEN castling field ("HFhf", "KQkq", "GE", "-") into rights and rook
// files. Used by tests (published Chess960 perft positions); the app never loads FENs.
export function applyShredderCastling(state: GameState<Chess960Extra>, field: string): GameState<Chess960Extra> {
  const castling = { white: { kingSide: false, queenSide: false }, black: { kingSide: false, queenSide: false } };
  const rookFiles: Record<Player, RookFiles> = { white: { kingSide: null, queenSide: null }, black: { kingSide: null, queenSide: null } };
  for (const char of field === "-" ? "" : field) {
    const player: Player = char === char.toUpperCase() ? "white" : "black";
    const row = homeRow(player);
    const kingCol = state.board[row].findIndex((piece) => piece?.player === player && piece.kind === "king");
    const outer = rookFilesOf(state.board, player);
    let col: number | null;
    const upper = char.toUpperCase();
    if (upper === "K") col = outer.kingSide;
    else if (upper === "Q") col = outer.queenSide;
    else col = upper.charCodeAt(0) - 65;
    if (col === null || kingCol < 0) continue;
    const right = col > kingCol ? "kingSide" : "queenSide";
    castling[player][right] = true;
    rookFiles[player][right] = col;
  }
  return { ...state, castling, extra: { ...state.extra, rookFiles } };
}
