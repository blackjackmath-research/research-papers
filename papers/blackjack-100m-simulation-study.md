# Empirical Distribution of Player Expectations, Variance, and Dealer Outcome Distributions Across 100 Million Simulated Hands

**Authors**: *BJM Card Probability Division* & *BJM Statistical Advantage Lab*  
**Affiliation**: Applied Probability Institute (API) / BlackjackMath Research Group  
**Data and code**: `data/`, `data/simulation/` and `scripts/` in the [research-papers repository](https://github.com/blackjackmath-research/research-papers)  
**License**: Creative Commons Attribution 4.0 International (CC-BY-4.0)

---

## Abstract

We simulate $10^8$ ($100,000,000$) rounds of blackjack for each of ten rule sets with one, two, six and eight decks, and check the result against an exact calculation. With six decks, late surrender and a 3:2 payout the house edge is $0.33\%$ when the dealer stands on soft 17 and $0.53\%$ when the dealer hits it. Paying naturals 6:5 instead of 3:2 costs the player another $1.36\%$, more than any other rule in the study. The standard deviation of one round is close to $1.14$ bets. The simulation code, its seeds and its full output are published with the paper.

---

## 1. Method

**Dealing.** Every round starts from a freshly shuffled full shoe and is dealt without replacement to one player. The cut card effect is therefore not included.

**Strategy.** For each rule set the code finds the best strategy that depends on the player's total and the dealer's upcard. The value of standing, hitting and doubling is calculated exactly for every combination of cards, with those cards removed from the shoe. The choice to split is made from an estimate that leaves out resplits, while the simulation itself plays them. Let the remaining shoe be

$$\mathbf{C} = (c_1, c_2, \dots, c_{10}), \quad N = \sum_{i=1}^{10} c_i, \quad \mathbb{P}(k \mid \mathbf{C}) = \frac{c_k}{N}$$

When the dealer has checked for blackjack, the probabilities are conditional on the hole card not completing it. For a final player total $T \le 21$ and the dealer's outcome distribution $\mathbf{p}_d$:

$$\mathbb{E}[V \mid T, d] = p_{\text{bust}} + \sum_{j=17}^{T-1} p_j - \sum_{j=T+1}^{21} p_j$$

In the ENHC game the probability of a dealer blackjack is subtracted as well.

**Rules common to all sets.** Pairs can be split up to four hands, split aces receive one card each, and surrender is not allowed after a split.

**Estimate.** The simulated average of $10^8$ rounds has a standard error of about $0.011\%$. We reduce it by using the exact expectation for hands that are not split and the simulated average for split hands. The combined estimate has a standard error of about $0.003\%$ and is the one reported below.

---

## 2. House edge by rule set

| Decks | Soft 17 | Payout | Double | DAS | LS | RSA | House edge | Standard deviation |
|---|---|---|---|---|---|---|---|---|
| 6 | S17 | 3:2 | any two cards | yes | yes | no | $0.33\%$ | 1.14 |
| 6 | H17 | 3:2 | any two cards | yes | yes | no | $0.53\%$ | 1.14 |
| 6 | H17 | 6:5 | any two cards | yes | no | no | $1.98\%$ | 1.14 |
| 1 | S17 | 3:2 | any two cards | yes | yes | no | $-0.18\%$ | 1.16 |
| 1 | H17 | 6:5 | 10-11 only | no | no | no | $1.86\%$ | 1.08 |
| 8 | S17 | 3:2 | any two cards | yes | yes | no | $0.36\%$ | 1.14 |
| 8 | H17 | 3:2 | any two cards | yes | yes | no | $0.56\%$ | 1.15 |
| 6 (ENHC) | S17 | 3:2 | any two cards | yes | no | no | $0.52\%$ | 1.13 |
| 6 | H17 | 3:2 | any two cards | yes | yes | yes | $0.46\%$ | 1.15 |
| 2 | H17 | 3:2 | any two cards | yes | no | no | $0.39\%$ | 1.16 |

A negative edge means the rules favour the player. LS is late surrender, DAS is double after split, RSA is resplitting aces, ENHC is the European game without a hole card, where the player loses doubled and split bets to a dealer blackjack.

---

## 3. Findings

1. **6:5 payout.** In a six-deck shoe a natural comes with probability $2 \cdot \frac{24}{312} \cdot \frac{96}{311} \approx 4.75\%$. The dealer ties it in $4.56\%$ of cases, so the lower payout costs $0.3 \times 0.0475 \times (1 - 0.0456) \approx 1.36\%$.
2. **Soft 17.** Hitting soft 17 raises the six-deck house edge from $0.33\%$ to $0.53\%$, by $0.20$ percentage points. The dealer busts more often with an ace up ($13.91\%$ instead of $11.55\%$) but also turns weak 17s into stronger totals.
3. **Dealer upcards.** With six decks under S17 the dealer busts most often with a 5 or a 6 up: $41.84\%$ and $42.28\%$. The exact distribution for every upcard is in `data/dealer_upcard_probabilities.csv`.
4. **Results of a round.** In the six-deck S17 game the player wins $42.5\%$ of rounds, ties $8.4\%$ and loses $49.1\%$. The standard deviation is $1.14$ bets per round.

---

## 4. Checks

`scripts/verify_simulations.py` recomputes the house edge from the distribution of round results, compares the dealer totals of all $10^9$ rounds with a separate exact calculation, and compares every starting hand that is not split with its exact expectation. The simulated values stay within the expected statistical error.

---

## Citation (BibTeX)

```bibtex
@article{bjm2026hundredmillion,
  title={Empirical Distribution of Player Expectations, Variance, and Dealer Outcome Distributions Across 100 Million Simulated Hands},
  author={{BlackjackMath Research Group}},
  journal={Applied Probability Institute Research Hub},
  year={2026},
  url={https://blackjackmath.org/en/research/blackjack-100m-simulation-study/}
}
```
