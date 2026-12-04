// Presentation for Chess 960: the start position number and back rank, and a castling hint.
import type { ReactNode } from "react";
import type { GameState, Piece, Player, PlayerView, Square } from "../engine";
import { backRankText, type Chess960Extra } from "./chess960";

export type VariantUi = {
  pieceBadge?: (view: PlayerView, piece: Piece, square: Square) => ReactNode;
  squareClassName?: (view: PlayerView, square: Square, piece: Piece | null) => string;
  panel?: (state: GameState, view: PlayerView, viewer: Player | null) => ReactNode;
};

export const VARIANT_UI: VariantUi = {
  panel: (state) => {
    const extra = state.extra as Chess960Extra;
    const n = extra?.position;
    const canCastle = state.status.phase === "playing" && (state.castling[state.currentPlayer].kingSide || state.castling[state.currentPlayer].queenSide);
    return (
      <div className="c960-panel">
        {n !== null && n !== undefined ? (
          <p className="c960-position">
            <span className="c960-label">Start position</span>
            <strong>#{n}</strong>
            <span className="c960-rank" aria-label={`Back rank ${backRankText(n)}`}>
              {backRankText(n)
                .split("")
                .map((letter, index) => (
                  <span key={index}>{letter}</span>
                ))}
            </span>
          </p>
        ) : null}
        {canCastle ? <p className="c960-hint">To castle, tap your king, then the rook.</p> : null}
      </div>
    );
  }
};
