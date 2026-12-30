# @blackjackmath/research-papers

[![License: CC-BY-4.0](https://img.shields.io/badge/License-CC--BY--4.0-lightgrey.svg)](https://creativecommons.org/licenses/by/4.0/)
[![Data: Open Access](https://img.shields.io/badge/Data-Open%20Access-purple.svg)](https://github.com/blackjackmath-research/research-papers)
[![Portal: blackjackmath.org](https://img.shields.io/badge/Portal-blackjackmath.org-00E5FF.svg)](https://blackjackmath.org)

Preprints, datasets, simulation code and checks of the **BlackjackMath Research Group** under the **Applied Probability Institute**.

---

## The 100M-hand simulation

Ten rule sets, 100,000,000 rounds each, one player, every round dealt from a freshly shuffled shoe. The player follows the best strategy based on the hand total and the dealer's upcard, which the code works out for each rule set.

| Rule set | Decks | Soft 17 | Payout | House edge | Simulated average ± standard error |
|---|---|---|---|---|---|
| Six decks, late surrender | 6 | S17 | 3:2 | 0.33% | 0.343% ± 0.011% |
| Six decks, late surrender | 6 | H17 | 3:2 | 0.53% | 0.515% ± 0.011% |
| Six decks, 6:5 | 6 | H17 | 6:5 | 1.98% | 1.979% ± 0.011% |
| Single deck, late surrender | 1 | S17 | 3:2 | −0.18% | −0.185% ± 0.012% |
| Single deck, 6:5, double on 10-11 only, no DAS | 1 | H17 | 6:5 | 1.86% | 1.854% ± 0.011% |
| Eight decks, late surrender | 8 | S17 | 3:2 | 0.36% | 0.357% ± 0.011% |
| Eight decks, late surrender | 8 | H17 | 3:2 | 0.56% | 0.550% ± 0.011% |
| European, no hole card | 6 | S17 | 3:2 | 0.52% | 0.548% ± 0.011% |
| Six decks, late surrender, resplit aces | 6 | H17 | 3:2 | 0.46% | 0.467% ± 0.011% |
| Two decks | 2 | H17 | 3:2 | 0.39% | 0.382% ± 0.012% |

The house edge column combines the exact expectation for hands that are not split with the simulated average for split hands. Its standard error is about 0.003%. The last column is the plain average of the 100 million rounds.

A cut card changes these figures slightly, because the shoe is then not reshuffled after every round. The simulation does not model it.

---

## Repository structure

```text
├── data/
│   ├── dealer_upcard_probabilities.csv        # Exact six-deck dealer outcomes, S17 and H17
│   ├── blackjack_rules_house_edge_matrix.csv  # House edge of the ten rule sets
│   └── simulation/
│       ├── results.csv          # Edge, standard error, variance, amount wagered, splits, doubles
│       ├── net_results.csv      # How many rounds ended with each net result
│       ├── dealer_outcomes.csv  # Dealer totals by upcard, counts
│       ├── starting_hands.csv   # Result of every starting hand against every upcard, next to the exact value
│       └── strategy.csv         # Strategy used for each rule set
├── papers/
│   └── blackjack-100m-simulation-study.md
└── scripts/
    ├── rules.mjs                # The ten rule sets
    ├── exact.mjs                # Exact calculation and strategy
    ├── simulate.mjs             # The simulation
    └── verify_simulations.py    # Checks of the data
```

Codes in `strategy.csv`: H hit, S stand, DH / DS double, otherwise hit / stand, RH / RS surrender, otherwise hit / stand, R surrender the pair, P split.

---

## Reproduce

Node 20+ for the simulation, Python 3.11+ for the checks. No packages to install.

```bash
node scripts/simulate.mjs              # about a minute on 16 threads, writes data/simulation/
python scripts/verify_simulations.py
```

The seeds are fixed, so the simulation writes the same files on any machine and with any number of threads. A quick trial run: `node scripts/simulate.mjs --rounds 1e6 --out trial`.

The checks recompute the house edge from the distribution of results, compare the simulated dealer totals with a separate exact calculation, and compare every starting hand that is not split with its exact expectation.

---

## Affiliation and interactive tools

Published openly by the **BlackjackMath Research Group** at the **Applied Probability Institute**.

- **Tools**: [blackjackmath.org/en/tools/](https://blackjackmath.org/en/tools/)
- **About**: [blackjackmath.org/en/about/](https://blackjackmath.org/en/about/)

---

## Changes

- **2026-12-30**: added the simulation code and its full output. The first release contained only summary tables without the code behind them. The house edge matrix and the dealer probability table are corrected: the earlier house edges were up to 0.14 percentage points too high.

## License

Creative Commons Attribution 4.0 International (CC-BY-4.0) © 2026 [BlackjackMath Research Group](https://blackjackmath.org)
