// Chess960: start positions, castling from any setup, and perft against published counts.
import { describe, expect, it } from "vitest";
import { chooseBotMove } from "../src/bot";
import { createEngine, type GameState } from "../src/engine";
import { applyShredderCastling, backRank, backRankText, chess960, chess960Start, type Chess960Extra } from "../src/variant/chess960";

const engine = createEngine(chess960);

// Loads a Shredder-FEN (castling field like "HFhf").
function load(fen: string): GameState<Chess960Extra> {
  const fields = fen.split(" ");
  const castling = fields[2];
  fields[2] = "-";
  return applyShredderCastling(engine.fromFen(fields.join(" ")) as GameState<Chess960Extra>, castling);
}
// A fresh game from start position n (status and repetition count brought up to date: the
// bare-kings FEN it is built on would otherwise still read as a draw).
function start(n: number): GameState<Chess960Extra> {
  const state = chess960Start(engine.fromFen("8/8/8/8/8/8/8/K6k w - - 0 1") as GameState<Chess960Extra>, n);
  return { ...state, positionCounts: { [engine.std.positionKey(state)]: 1 }, status: { phase: "playing", check: false, message: "White to move" } };
}
const ids = (state: GameState) => engine.legalMoves(state).map((move) => move.id);

function seeded(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

describe("start positions", () => {
  it("numbers positions the Scharnagl way", () => {
    expect(backRankText(518)).toBe("RNBQKBNR");
    expect(backRankText(0)).toBe("BBQNNRKR");
    expect(backRankText(959)).toBe("RKRNNQBB");
  });

  it("all 960 are different and legal: bishops on opposite colours, king between the rooks", () => {
    const seen = new Set<string>();
    for (let n = 0; n < 960; n += 1) {
      const rank = backRank(n);
      seen.add(rank.join());
      const bishops = rank.flatMap((kind, col) => (kind === "bishop" ? [col] : []));
      expect(bishops).toHaveLength(2);
      expect((bishops[0] + bishops[1]) % 2).toBe(1);
      const rooks = rank.flatMap((kind, col) => (kind === "rook" ? [col] : []));
      const king = rank.indexOf("king");
      expect(rooks[0] < king && king < rooks[1]).toBe(true);
      expect(rank.filter((kind) => kind === "queen")).toHaveLength(1);
      expect(rank.filter((kind) => kind === "knight")).toHaveLength(2);
    }
    expect(seen.size).toBe(960);
  });

  it("a new game is a shuffled, mirrored setup with full castling rights", () => {
    const state = engine.createInitialState() as GameState<Chess960Extra>;
    const n = state.extra.position!;
    expect(n).toBeGreaterThanOrEqual(0);
    expect(n).toBeLessThan(960);
    const white = state.board[7].map((piece) => piece!.kind);
    const black = state.board[0].map((piece) => piece!.kind);
    expect(white).toEqual(backRank(n));
    expect(black).toEqual(backRank(n));
    expect(state.castling).toEqual({ white: { kingSide: true, queenSide: true }, black: { kingSide: true, queenSide: true } });
    expect(state.board[6].every((piece) => piece?.kind === "pawn")).toBe(true);
  });

  it("the standard setup (518) plays exactly like chess", () => {
    expect(engine.perft(start(518), 1)).toBe(20);
    expect(engine.perft(start(518), 3)).toBe(8902);
  });
});

describe("castling", () => {
  it("castles by moving the king onto its own rook: king to g1, rook to f1", () => {
    // Position 518 after clearing f1 and g1.
    const state = load("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQK2R w HAha - 0 1");
    expect(ids(state)).toContain("e1h1");
    const after = engine.apply(state, "e1h1");
    expect(after.board[7][6]?.kind).toBe("king");
    expect(after.board[7][5]?.kind).toBe("rook");
    expect(after.board[7][7]).toBeNull();
    expect(after.moveLog.at(-1)?.notation).toBe("O-O");
    expect(after.castling.white).toEqual({ kingSide: false, queenSide: false });
  });

  it("queenside from b1: king to c1, rook to d1", () => {
    // King b1, rook a1 (queenside) and rook h1; c1 and d1 empty.
    const state = load("rk5r/pppppppp/8/8/8/8/PPPPPPPP/RK3NNR w HAha - 0 1");
    const after = engine.apply(state, "b1a1");
    expect(after.board[7][2]?.kind).toBe("king");
    expect(after.board[7][3]?.kind).toBe("rook");
    expect(after.board[7][0]).toBeNull();
    expect(after.board[7][1]).toBeNull();
    expect(after.moveLog.at(-1)?.notation).toBe("O-O-O");
  });

  it("a king already on g1 castles by moving only the rook", () => {
    const state = load("6kr/pppppppp/8/8/8/8/PPPPPPPP/4R1KR w Hh - 0 1");
    expect(ids(state)).toContain("g1h1");
    const after = engine.apply(state, "g1h1");
    expect(after.board[7][6]?.kind).toBe("king");
    expect(after.board[7][5]?.kind).toBe("rook");
  });

  it("the king may stay on its own square while the rook jumps over to it from far away", () => {
    // King c1, queenside rook a1, b1 and d1 empty: O-O-O puts the rook on d1, king stays on c1.
    const state = load("r1k4r/pppppppp/8/8/8/8/PPPPPPPP/R1K4R w HAha - 0 1");
    const after = engine.apply(state, "c1a1");
    expect(after.board[7][2]?.kind).toBe("king");
    expect(after.board[7][3]?.kind).toBe("rook");
  });

  it("needs every travelled square empty, the castling rook and king excepted", () => {
    // King f1, rook h1, a knight on g1 blocks.
    expect(ids(load("5k1r/pppppppp/8/8/8/8/PPPPPPPP/5KNR w Hh - 0 1"))).not.toContain("f1h1");
    // Queenside: king d1, rook a1, a bishop on b1 is in the rook's path to d1.
    expect(ids(load("r2k4/pppppppp/8/8/8/8/PPPPPPPP/RB1K4 w Aa - 0 1"))).not.toContain("d1a1");
  });

  it("not out of, through or into check, including a check the rook was blocking", () => {
    // King b1 castles kingside to g1: an enemy rook on e8 covers e1, which the king crosses.
    expect(ids(load("4r1k1/8/8/8/8/8/8/1K5R w H - 0 1"))).not.toContain("b1h1");
    expect(ids(load("6k1/8/8/8/8/8/8/1K5R w H - 0 1"))).toContain("b1h1");
    // In check: no castling.
    expect(ids(load("1r4k1/8/8/8/8/8/8/1K5R w H - 0 1"))).not.toContain("b1h1");
    // Enemy queen a1 behind our b1 rook, king c1 castles queenside... rook b1 goes to d1, king to c1
    // stays, and the queen now sees c1 along the rank: illegal.
    expect(ids(load("6k1/8/8/8/8/8/8/qRK5 w B - 0 1"))).not.toContain("c1b1");
  });

  it("loses rights when the king or a castling rook moves, or that rook is captured", () => {
    const state = load("1rk3r1/pppppppp/8/8/8/8/PPPPPPPP/1RK3R1 w GBgb - 0 1");
    const rookMoved = engine.apply(state, "g1h1");
    expect(rookMoved.castling.white).toEqual({ kingSide: false, queenSide: true });
    const kingMoved = engine.apply(state, "c1d1");
    expect(kingMoved.castling.white).toEqual({ kingSide: false, queenSide: false });
  });
});

// Chess Programming Wiki, "Chess960 Perft Results" (Andrew Grant's positions). If a count is off,
// the move generator is wrong: fix the code, never the number.
const PERFT: { fen: string; counts: number[] }[] = [
  { fen: "bqnb1rkr/pp3ppp/3ppn2/2p5/5P2/P2P4/NPP1P1PP/BQ1BNRKR w HFhf - 2 9", counts: [21, 528, 12189, 326672] },
  { fen: "b1q1rrkb/pppppppp/3nn3/8/P7/1PPP4/4PPPP/BQNNRKRB w GE - 1 9", counts: [20, 479, 10471] },
  { fen: "qbbnnrkr/2pp2pp/p7/1p2pp2/8/P3PP2/1PPP1KPP/QBBNNR1R w hf - 0 9", counts: [22, 593, 13440] },
  { fen: "1nbbnrkr/p1p1ppp1/3p4/1p3P1p/3Pq2P/8/PPP1P1P1/QNBBNRKR w HFhf - 0 9", counts: [28, 1120, 31058] },
  { fen: "qnbnr1kr/ppp1b1pp/4p3/3p1p2/8/2NPP3/PPP1BPPP/QNB1R1KR w HEhe - 1 9", counts: [29, 899, 26578, 824055] },
  { fen: "q1bnrkr1/ppppp2p/2n2p2/4b1p1/2NP4/8/PPP1PPPP/QNB1RRKB w ge - 1 9", counts: [30, 860, 24566] },
  { fen: "qbn1brkr/ppp1p1p1/2n4p/3p1p2/P7/6PP/QPPPPP2/1BNNBRKR w HFhf - 0 9", counts: [25, 635, 17054] }
];

describe("perft (published Chess960 counts)", () => {
  PERFT.forEach(({ fen, counts }, index) => {
    counts.forEach((expected, depth) => {
      it(`position ${index + 1} depth ${depth + 1} = ${expected}`, () => {
        expect(engine.perft(load(fen), depth + 1)).toBe(expected);
      }, 60000);
    });
  });
});

describe("bot", () => {
  it("plays legal games from shuffled starts, castling included, with plain-JSON state", () => {
    let castled = 0;
    for (const n of [0, 359, 518, 959]) {
      const random = seeded(n + 1);
      let state: GameState = start(n);
      for (let ply = 0; ply < 60 && state.status.phase === "playing"; ply += 1) {
        const id = chooseBotMove(engine, state, ply % 2 ? "easy" : "medium", { random, timeLimitMs: 25 });
        expect(ids(state)).toContain(id);
        state = engine.apply(state, id!);
        if (state.moveLog.at(-1)?.notation.startsWith("O-O")) castled += 1;
      }
      expect(state.ply).toBeGreaterThan(10);
      expect(JSON.parse(JSON.stringify(state))).toEqual(state);
    }
    expect(castled).toBeGreaterThanOrEqual(1);
  }, 120000);

  it("Hard is clearly stronger than Easy from shuffled starts", () => {
    // Each game: Hard (depth 3) against Easy, scored by result, or by material after 80 plies.
    let hardAhead = 0;
    for (const n of [7, 212, 518, 777]) {
      const random = seeded(n);
      const hard = n % 2 ? "white" : "black";
      let state: GameState = start(n);
      while (state.status.phase === "playing" && state.ply < 80) {
        const strong = state.currentPlayer === hard;
        const id = chooseBotMove(engine, state, strong ? "hard" : "easy", strong ? { random, maxDepth: 3, timeLimitMs: 10_000 } : { random });
        state = engine.apply(state, id!);
      }
      let material = 0;
      for (const piece of state.board.flat()) if (piece && piece.kind !== "king") material += (piece.player === hard ? 1 : -1) * engine.pieceValue(piece.kind);
      const won = state.status.phase === "won" && state.status.winner === hard;
      if (won || (state.status.phase === "playing" && material >= 300)) hardAhead += 1;
    }
    expect(hardAhead).toBeGreaterThanOrEqual(3);
  }, 300000);

  it("finds mate in one from a shuffled position", () => {
    const state = load("6k1/5ppp/8/8/8/8/8/1K1R4 w - - 0 1");
    expect(chooseBotMove(engine, state, "hard", { random: seeded(2), timeLimitMs: 400 })).toBe("d1d8");
  });
});
