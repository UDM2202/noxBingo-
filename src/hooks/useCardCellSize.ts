import { useEffect, useState } from 'react';

// Card geometry, matching HoloCard: 5 cells + 4 gaps (gap = 6/44 of a
// cell), plus 10px padding and a 1px border on each side.
const GAP_RATIO = 6 / 44;
const GRID_UNITS = 5 + 4 * GAP_RATIO;
const CARD_CHROME = 22;
const ROW_GAP = 12; // gap-3 between cards
// Slack for HoloCard rounding its gaps to whole pixels.
const ROUNDING_SLACK = 4;
const MIN_CELL = 44; // smallest size picked to fill the width
const MIN_FIT_CELL = 42; // smallest size used to fit the screen's height (numbers stay readable)
const MAX_CELL = 60; // above this a single card no longer fits an iPhone SE screen
const DEFAULT_CELL = 44;
// Space kept free under the cards.
const BOTTOM_SPACE = 12;
// Card height besides the grid (header, label, bonus line, padding),
// used until a real card has been measured.
const DEFAULT_CARD_EXTRA = 100;

/**
 * Picks the bingo cell size so the player's cards fill the space they
 * have without scrolling: as few rows as possible, cards spread evenly
 * across them (5 cards become 3 + 2, not 4 + 1), never bigger than
 * MAX_CELL (or the given maxCell). The cards fit the screen's width and, down to MIN_FIT_CELL,
 * the height left below the caller, so phones and laptops see every card
 * without scrolling. Attach the returned ref to the cards' row container
 * (a callback ref, so it also works when the row mounts later).
 */
export function useCardCellSize(cardCount: number, maxCell: number = MAX_CELL) {
  const [el, ref] = useState<HTMLDivElement | null>(null);
  const [cell, setCell] = useState(DEFAULT_CELL);
  // Cards per row the size was picked for (null: as many as fit).
  const [perRowPicked, setPerRowPicked] = useState<number | null>(null);

  useEffect(() => {
    if (!el || cardCount === 0) return;

    const widthCell = (perRow: number, width: number) =>
      ((width - ROUNDING_SLACK - ROW_GAP * (perRow - 1)) / perRow - CARD_CHROME) / GRID_UNITS;

    // How tall a card is besides its grid, measured from a real card.
    const cardExtra = (current: number) => {
      const card = el.firstElementChild as HTMLElement | null;
      if (!card || card.offsetHeight === 0) return DEFAULT_CARD_EXTRA;
      return Math.max(0, card.offsetHeight - current * GRID_UNITS);
    };

    // Height (in the page's own px) from the top of the cards to the
    // bottom of the screen. The page is zoomed (index.css), so screen px
    // are converted with the ratio between the drawn and layout widths.
    const heightLeft = () => {
      const rect = el.getBoundingClientRect();
      const zoom = el.offsetWidth > 0 ? rect.width / el.offsetWidth || 1 : 1;
      const top = rect.top + window.scrollY;
      return (window.innerHeight - top) / zoom - BOTTOM_SPACE;
    };

    const update = (current: number) => {
      const width = el.clientWidth - 8; // px-1 on the container
      const height = heightLeft();
      const extra = cardExtra(current);
      const heightCell = (rows: number) => ((height - ROW_GAP * (rows - 1)) / rows - extra) / GRID_UNITS;

      // Try every number of cards per row; keep the biggest size that fits
      // both ways (fewest rows on a tie).
      let best = 0;
      let bestPerRow = cardCount;
      for (let perRow = 1; perRow <= cardCount; perRow++) {
        const rows = Math.ceil(cardCount / perRow);
        const even = Math.ceil(cardCount / rows);
        const size = Math.min(maxCell, widthCell(even, width), heightCell(rows));
        if (size >= best) {
          best = size;
          bestPerRow = even;
        }
      }

      let size: number;
      let picked: number | null = null;
      if (best >= MIN_FIT_CELL) {
        size = best;
        picked = bestPerRow;
      } else {
        // The screen is too short to fit every card: fill the width
        // instead (the old behaviour) and let the page scroll.
        let perRow = cardCount;
        while (perRow > 1 && widthCell(perRow, width) < MIN_CELL) perRow--;
        const rows = Math.ceil(cardCount / perRow);
        perRow = Math.ceil(cardCount / rows);
        size = Math.max(MIN_CELL, widthCell(perRow, width));
      }
      const next = Math.floor(Math.min(maxCell, size));
      setCell(prev => (prev === next ? prev : next));
      setPerRowPicked(prev => (prev === picked ? prev : picked));
      return next;
    };

    let current = cell;
    current = update(current);
    const rerun = () => { current = update(current); };
    const observer = new ResizeObserver(rerun);
    observer.observe(el);
    // The caller above can change height (e.g. the manual daub hint).
    observer.observe(document.body);
    window.addEventListener('resize', rerun);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', rerun);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [el, cardCount, maxCell]);

  // Widest the cards' row may be, so the cards wrap evenly (5 cards as
  // 3 + 2) even when they were made smaller to fit the height.
  const maxRowWidth = perRowPicked === null
    ? undefined
    : perRowPicked * (Math.ceil(cell * GRID_UNITS) + CARD_CHROME + ROUNDING_SLACK) + ROW_GAP * (perRowPicked - 1) + 8;

  return { ref, cell, maxRowWidth };
}
