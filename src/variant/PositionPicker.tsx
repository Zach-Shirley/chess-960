// Home screen: shuffle the back rank every game, or pick one of the 960 start positions by number
// (518 is the standard chess setup). The pick is kept on this device.
import { useState } from "react";
import { Shuffle } from "lucide-react";
import { backRankText, pickedPosition, randomPosition, setPickedPosition } from "./chess960";

const GLYPHS: Record<string, string> = { K: "♚", Q: "♛", R: "♜", B: "♝", N: "♞", P: "♟" };

export function PositionPicker() {
  const [picked, setPicked] = useState<number | null>(pickedPosition);
  const [draft, setDraft] = useState(picked === null ? "" : String(picked));

  function choose(n: number | null) {
    setPicked(n);
    setPickedPosition(n);
    setDraft(n === null ? "" : String(n));
  }

  const draftNumber = /^\d{1,3}$/.test(draft) && Number(draft) <= 959 ? Number(draft) : null;
  const preview = picked ?? draftNumber;
  // A typed value that is not a position (1000, -5): say so, and say which position still applies.
  const invalid = draft !== "" && draftNumber === null;

  return (
    <div className="position-pick" role="group" aria-label="Start position for new games">
      <span className="clock-pick-label">Start</span>
      <button type="button" aria-pressed={picked === null} data-testid="position-shuffle" onClick={() => choose(null)}>
        <Shuffle aria-hidden="true" size={15} />
        Shuffle
      </button>
      <label className={`position-number ${picked !== null ? "active" : ""}`}>
        <span>No.</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={959}
          placeholder="0-959"
          value={draft}
          aria-label="Start position number, 0 to 959"
          data-testid="position-input"
          onChange={(event) => {
            const value = event.target.value;
            setDraft(value);
            const n = /^\d{1,3}$/.test(value) && Number(value) <= 959 ? Number(value) : null;
            if (n !== null) {
              setPicked(n);
              setPickedPosition(n);
            }
          }}
        />
      </label>
      <button type="button" title="Pick a random number" aria-label="Random position number" onClick={() => choose(randomPosition())}>
        <span aria-hidden="true">?</span>
      </button>
      <button type="button" aria-pressed={picked === 518} title="The standard chess setup" onClick={() => choose(518)}>
        518
      </button>
      <span className="position-preview" aria-live="polite" data-testid="position-preview">
        {invalid ? (
          <span className="position-error" role="alert">
            Positions run from 0 to 959. {picked === null ? "New games shuffle." : `New games use No. ${picked}.`}
          </span>
        ) : preview === null ? (
          "A new back rank every game"
        ) : (
          <>
            <span className="position-glyphs" aria-hidden="true">
              {backRankText(preview)
                .split("")
                .map((letter, index) => (
                  <i key={index}>{GLYPHS[letter.toUpperCase()] ?? letter}</i>
                ))}
            </span>
            <span>
              No. {preview} · {backRankText(preview)}
              {preview === 518 ? " (standard)" : ""}
            </span>
          </>
        )}
      </span>
    </div>
  );
}
