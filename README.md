# Chess 960

Fischer Random Chess: every game starts from one of 960 shuffled back ranks, mirrored for both sides, so you play chess instead of opening theory. Castling still works, from any setup.

**Live:** https://chess-960-foundry.vercel.app

**Mirror:** https://zach-shirley.github.io/chess-960/ (GitHub Pages, built by `.github/workflows/pages.yml` on every push to `main`)

**Status:** Playable v1.0 (2026-12-03): all 960 starts, full Chess960 castling, a bot at three strengths, pass-and-play and offline install.

![Start position #96 (BBQNRNKR) right after White castles kingside: the king stays on g1 and the rook jumps to f1](docs/screenshots/game.jpg)

## How to play

1. **New game, new shuffle.** The side panel shows the start position number and the back rank (for example `#96 BBQNRNKR`).
2. **Play normal chess.** Pieces move as usual and checkmate wins.
3. **To castle, tap your king, then the rook** you want to castle with. Kingside (O-O), the king lands on g1 and the rook on f1. Queenside (O-O-O), the king lands on c1 and the rook on d1 (g8/f8 and c8/d8 for Black). Sometimes only one of them moves.
4. You can castle if neither piece has moved, everything between them and their landing squares is empty, and the king isn't in check, doesn't cross an attacked square and doesn't land in check.

Open a specific start with `?position=N` in the address, for example https://chess-960-foundry.vercel.app/?position=518 (standard chess) or `?position=0` (BBQNNRKR).

## What it is

- **All 960 start positions** by Scharnagl number, picked uniformly at random (crypto RNG) for each new game. The bishops are on opposite colours and the king is between the rooks.
- **Chess960 castling** with the king-onto-rook input most chess sites use, so it's never ambiguous even when the king's landing square is also a normal king step.
- **Play modes:** vs bot (Easy, Medium, Hard) as either colour, or pass-and-play. Undo, resign, a move list in algebraic notation (`O-O`, `O-O-O`), material counts.
- **Installable and offline** (web app manifest and service worker). It works at a domain root or under any sub-path, so the Foundry Arcade can host it at `/play/chess-960/`. The game in progress is saved.

## Run it locally

```powershell
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # rules, perft (standard and Chess960), bot tests
npm run build      # type-check and build to dist/ (with the offline service worker)
```

Build for a sub-path (what the Foundry Arcade does): `npx vite build --base=/play/chess-960/`.

## How it works

Copied from the [Foundry chess starter](https://github.com/Zach-Shirley/chess-starter). All the variant's rules live in one file, `src/variant/chess960.ts`, written against the starter's Variant API:

- **`setup`** builds the shuffled back rank from a Scharnagl number.
- **`extra`** stores the position number and each side's castling-rook files.
- **`pieceMoves`** replaces standard castling with Chess960 castling, entered as king onto own rook.
- **`isLegal`** checks castling for check, attacked squares the king crosses, and a discovered check the rook was blocking.
- **`applyMove`** moves the king and rook to their g/f or c/d squares and keeps castling rights by rook file instead of by corner.
- **`positionKeyExtra`** keeps repetition detection exact.

The UI animates the king to its real landing square, and the panel shows the start position.

## Verification

- **Automated (`npm test`, 152 tests):**
  - Chess960 (`tests/chess960.test.ts`, 36 tests):
    - **Numbering:** Scharnagl numbering (518 = RNBQKBNR, 0 = BBQNNRKR, 959 = RKRNNQBB). All 960 starts are different and valid, and a new game is mirrored with full rights.
    - **Standard start:** position 518 gives standard perft counts.
    - **Castling:** kingside and queenside landing squares. A king already on g1 moves only the rook; a king on c1 stays while the rook comes over. Blocked paths, castling through, out of or into check, a discovered check behind the castling rook, and rights lost on king or rook moves are all covered.
    - **Perft:** seven positions from the Chess Programming Wiki's Chess960 perft table match the published node counts, to depth 3 for all and depth 4 for two (326,672 and 824,055 nodes).
    - **Bot:** legal bot-vs-bot games from shuffled starts, with state that stays plain JSON, and a mate in one.
  - The starter's standard perft, rules and bot suites still pass.
- **Browser:** a headless Playwright run opened `?position=96`, developed the f1 knight, tapped king g1 then rook h1, and got the rook on f1, the king on g1 and `O-O` in the log, with no console errors.
- **AI browser tester (Claude Haiku), live site:**
  - The rules card and credit are present.
  - Three fresh games gave three different valid shuffles (#188, #324, #515), each mirrored for Black with normal pawns. `?position=518` gave the standard setup.
  - The king-onto-rook castle worked at position 96.
  - 15 moves against the Easy bot all got replies.
  - No console errors and no bugs found.
- **Not tested:** real phones (emulated only), sound on real speakers, installing the app on iOS.

- **Polish pass (2026-12-04):**
  - An AI play-tester (Claude Haiku) found that `?position=N` was dropped when you opened the home URL and then started a game. The position is now remembered from page load.
  - The bot tests' shuffled-start helper kept the "draw" status of the bare-kings FEN it builds on, so those games never actually played. It is fixed: the games now play (at fixed search depths, so the result doesn't depend on machine speed; castling has its own tests), and a new test shows Hard (depth 3) ahead of Easy in at least 3 of 4 games.
  - The game-over dialog labels its totals as material.
  - Phone check (360x740 and 390x844): no horizontal overflow, and the board and status fit on screen.

- **Polish pass 2 (2026-12-04): move list, undo, rules, sound and animation.**
  - Earlier moves in the move list are buttons that go back to that position (against a bot, to the start of your turn).
  - Undo and going back now feed a **Redo** button. Ctrl+Z undoes, Ctrl+Y or Ctrl+Shift+Z redoes, and `?` opens the rules.
  - The rules open automatically the first time a device starts a game.
  - New sounds for a game starting and for undo. A ring bursts from the square of a capture, the newest move pops into the list, and moves within one turn are spaced apart.
  - `src/ui/timeline.ts` holds the undo/redo/go-back logic as pure functions, with 6 tests in `tests/timeline.test.ts`.
  - A headless browser check of the built app passed with no console errors. It covered the first-game rules overlay (shown once only), Ctrl+Z, Ctrl+Y, the Redo button, clicking an earlier move, `?`, and Undo/Redo against the bot.
  - AI play-testers (Claude Haiku, one per game, on local builds of this code) passed every game, with no functional bugs:
    - the rules overlay shows once only;
    - clicking a move jumps back, and Redo returns;
    - Ctrl+Z, Ctrl+Y and the buttons work, and a new move clears Redo;
    - Undo against the Medium bot returns to your turn;
    - all five footer buttons fit on a phone;
    - the capture burst was confirmed only through the page's code: screenshots came too late to see it.
  - Fixes from that run:
    - each move button now has its own label for screen readers ("Go back to after e4");
    - the key handler ignores key events that don't come from an element;
    - Shift+/ also opens the rules.

## Timed games (clock pass)

- **Chess clocks.** Pick a clock on the home screen: Off, 3+2, 5+3 or 10+5 (minutes each, plus seconds added per turn). The choice is remembered on this device and used for new Pass & Play and bot games.
- Each player bar shows its side's time. The clock of the side to move runs from the first move, and finishing a turn adds the increment. It pauses while the rules, a dialog or the promotion picker is open. Under 20 seconds it turns red, and under 10 it shows tenths.
- Running out of time loses the game. Undo, Redo and going back to a move are locked after a timeout. Undo during a game does not refund time.
- A reload or closing the tab mid-game keeps both clocks.
- Verified by a headless check of the built app (picker, increment, reload, flag, Off) and `tests/clock.test.ts`.

## Hints, records and move export

- **Hint** (lightbulb in the game panel, or the H key): the hard bot's pick for your position. The status box names the move, the piece is outlined and selected, and its target square pulses, so one click plays it. The hint disappears as soon as the position changes. When the best step is a button (such as a roll), the hint names the button and never reveals a random result.
- **Record against the bots:** the Play a Bot dialog shows your wins, draws and losses against the chosen level, with a Reset. A finished bot game counts once, and the game-over dialog shows the updated record and how many hints you used.
- **Copy moves** (clipboard button in the game panel, or in the game-over dialog): copies the game as PGN-style text with a header (players, date, time control, start position number, result) and numbered moves.
- **Start position picker** on the home screen: Shuffle (a new back rank every game), a number from 0 to 959, a random number, or 518 (the standard setup). A preview shows the back rank. The pick is remembered on this device; a `?position=N` link still wins.
- Verified by a headless check of the built app (hint, copy, record, game-over note, position picker), `tests/extras.test.ts` and a Haiku play-test.
- Play-test results: two Haiku testers played all five games with hints, copying, records, clocks, undo and Pass & Play. Fixed after their run: a bot game resigned before any move now counts toward the record; pressing H again on the same position no longer counts another hint; the hint stays shut while a dialog is open; an out-of-range start number (1000, -5) now says so and names the position still in use. A report of the clock running on the wrong side in Dice Chess did not reproduce (40 headless samples through rolls and bot turns).

## Known limitations

- The bot uses standard piece-square tables, which suit the standard setup better than odd ones. It still plays sound chess, but its opening play is generic.
- No online multiplayer. Copied moves use this game's own notation (castling is king-onto-rook), so standard chess apps may not import them. A timeout always wins for the other side, even when they could not checkmate.

## Story

Zach is building a family of chess variants for the Foundry Arcade, one repo per variant, each copied from a shared chess starter. Chess960 is the best-known chess variant and a good test of the starter's Variant API, because castling had to be rebuilt without touching the engine. Built in one session on 2026-12-03.

## AI assistance and Zach's role

Built by Claude (Anthropic) coding agents in Zach's Foundry workflow. Zach picked the variant list and set the requirements and publication standard. The agent wrote the variant, tests and docs, and an AI browser tester (Claude Haiku) played the live build.

## Attribution

- **Chess960** (Fischer Random Chess) was proposed by Bobby Fischer in 1996. The start-position numbering (0 to 959, standard chess = 518) is Reinhard Scharnagl's. This app is an independent implementation.
- Chess960 perft reference counts: Chess Programming Wiki, "Chess960 Perft Results" (Andrew Grant's positions).

- Piece, board and home-screen art are original renders from this repo's three.js studio (`art/`).
- Fonts: Inter and Unbounded (SIL Open Font License), bundled via Fontsource.
- Icons: Lucide (ISC License).
- Bot evaluation tables: Tomasz Michniewski's "Simplified Evaluation Function" (Chess Programming Wiki).
- Perft reference counts: Chess Programming Wiki, "Perft Results".

## License

None. All rights reserved; source is public to read.
