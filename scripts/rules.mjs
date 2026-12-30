// Rule sets covered by the study. Keys match data/blackjack_rules_house_edge_matrix.csv.
// h17: dealer hits soft 17. pay: natural payout. das: double after split.
// dbl: 'any' two cards or hard 10-11 only. ls: late surrender. rsa: resplit aces.
// peek: dealer checks for blackjack before the player acts (false = European no hole card).
// Common to all: split up to 4 hands, split aces receive one card, no surrender after a split.
export const RULES = [
  { key: 'BASE_6D_S17', decks: 6, h17: false, pay: 1.5, das: true, dbl: 'any', ls: true, rsa: false, peek: true },
  { key: 'BASE_6D_H17', decks: 6, h17: true, pay: 1.5, das: true, dbl: 'any', ls: true, rsa: false, peek: true },
  { key: 'POOR_6D_6TO5', decks: 6, h17: true, pay: 1.2, das: true, dbl: 'any', ls: false, rsa: false, peek: true },
  { key: 'PRED_1D_S17', decks: 1, h17: false, pay: 1.5, das: true, dbl: 'any', ls: true, rsa: false, peek: true },
  { key: 'PRED_1D_H17_6TO5', decks: 1, h17: true, pay: 1.2, das: false, dbl: 'hard10-11', ls: false, rsa: false, peek: true },
  { key: 'SHOE_8D_S17', decks: 8, h17: false, pay: 1.5, das: true, dbl: 'any', ls: true, rsa: false, peek: true },
  { key: 'SHOE_8D_H17', decks: 8, h17: true, pay: 1.5, das: true, dbl: 'any', ls: true, rsa: false, peek: true },
  { key: 'EUROPEAN_ENHC_6D', decks: 6, h17: false, pay: 1.5, das: true, dbl: 'any', ls: false, rsa: false, peek: false },
  { key: 'STRIP_TYPICAL_6D', decks: 6, h17: true, pay: 1.5, das: true, dbl: 'any', ls: true, rsa: true, peek: true },
  { key: 'DOWNTOWN_2D', decks: 2, h17: true, pay: 1.5, das: true, dbl: 'any', ls: false, rsa: false, peek: true },
];

// Policy tables are flat arrays indexed by (soft, total, upcard) or (rank, upcard).
// Cards are 1 (ace) to 10; soft totals count one ace as 11.
export const idx = (soft, total, up) => (soft * 22 + total) * 11 + up;
export const PAIR_SPLIT = 1;
export const PAIR_SURRENDER = 2;

export const canDouble = (rule, soft, total) =>
  rule.dbl === 'any' || (!soft && (total === 10 || total === 11));
