"""
Verification suite for the blackjack simulation datasets.
BlackjackMath Research Group / Applied Probability Institute

Checks the output of simulate.mjs against calculations written separately in this file
and against its own totals. Python 3.11+, no dependencies.
"""

import csv
import math
import sys
from collections import defaultdict
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

DATA = Path(__file__).resolve().parent.parent / "data"
SIM = DATA / "simulation"
OUTCOMES = ["n_17", "n_18", "n_19", "n_20", "n_21", "n_bust", "n_blackjack"]
failures = 0


def rows(path):
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def check(ok, text):
    global failures
    failures += not ok
    print(f"{'PASS' if ok else 'FAIL'}  {text}")


def dealer_exact(decks, h17, upcard):
    """Dealer outcome probabilities from a full shoe without the upcard, before any peek."""
    shoe = [0] + [4 * decks] * 9 + [16 * decks]
    up = 1 if upcard == "A" else int(upcard)
    shoe[up] -= 1
    out = [0.0] * 7

    def draw(total, ace, cards, left, p):
        soft = ace and total + 10 <= 21
        value = total + 10 if soft else total
        if cards >= 2 and (value > 17 or (value == 17 and not (h17 and soft))):
            if value > 21:
                out[5] += p
            elif cards == 2 and value == 21:
                out[6] += p
            else:
                out[value - 17] += p
            return
        for rank in range(1, 11):
            if shoe[rank]:
                q = p * shoe[rank] / left
                shoe[rank] -= 1
                draw(total + rank, ace or rank == 1, cards + 1, left - 1, q)
                shoe[rank] += 1

    draw(up, up == 1, 1, 52 * decks - 1, 1.0)
    return out


def z_of_chi2(chi2, df):
    return (chi2 - df) / math.sqrt(2 * df)


def main():
    rules = {r["rule_key"]: r for r in rows(DATA / "blackjack_rules_house_edge_matrix.csv")}
    results = {r["rule_key"]: r for r in rows(SIM / "results.csv")}
    check(set(rules) == set(results), f"{len(results)} rule sets simulated, same keys as the house edge matrix")

    # Totals recomputed from the distribution of round results.
    net = defaultdict(list)
    for r in rows(SIM / "net_results.csv"):
        net[r["rule_key"]].append((float(r["net_units"]), int(r["rounds"])))
    ok = True
    for key, r in results.items():
        n = sum(c for _, c in net[key])
        mean = sum(v * c for v, c in net[key]) / n
        var = sum(v * v * c for v, c in net[key]) / n - mean * mean
        ok &= n == int(r["rounds"])
        ok &= abs(-100 * mean - float(r["house_edge_pct"])) < 6e-5
        ok &= abs(100 * math.sqrt(var / n) - float(r["std_error_pct"])) < 6e-5
    total = sum(int(r["rounds"]) for r in results.values())
    check(ok, f"house edge and standard error recomputed from {total:,} round results")

    ok = all(
        abs(float(r["house_edge_pct"]) - float(results[k]["combined_edge_pct"])) < 0.00501
        and abs(float(r["house_edge_pct"]) + float(r["player_rtp_pct"]) - 100) < 0.001
        for k, r in rules.items()
    )
    check(ok, "house edge matrix equals the combined estimates rounded to 0.01%")

    gap = {k: abs(float(r["house_edge_pct"]) - float(r["combined_edge_pct"])) / float(r["std_error_pct"]) for k, r in results.items()}
    worst = max(gap, key=gap.get)
    check(gap[worst] < 4, f"plain simulated averages agree with the combined estimates, largest gap {gap[worst]:.1f} standard errors ({worst})")

    # Dealer outcomes against the exact calculation above.
    cache = {}

    def exact(*key):
        if key not in cache:
            cache[key] = dealer_exact(*key)
        return cache[key]

    chi2 = df = 0
    for r in rows(SIM / "dealer_outcomes.csv"):
        rule = rules[r["rule_key"]]
        probs = exact(int(rule["decks"]), rule["s17_rule"] == "H17", r["dealer_upcard"])
        counts = [int(r[c]) for c in OUTCOMES]
        n = sum(counts)
        cells = [(c, n * p) for c, p in zip(counts, probs) if p > 0]
        chi2 += sum((c - e) ** 2 / e for c, e in cells)
        df += len(cells) - 1
    z = z_of_chi2(chi2, df)
    check(abs(z) < 4, f"simulated dealer outcomes match the exact ones: chi2 {chi2:.0f} on {df} degrees of freedom, z {z:+.2f}")

    ok = True
    for r in rows(DATA / "dealer_upcard_probabilities.csv"):
        p = exact(6, r["rule"] == "H17", r["dealer_upcard"])
        table = [float(r[c]) for c in ("prob_17", "prob_18", "prob_19", "prob_20", "prob_21", "prob_bust")]
        ok &= all(abs(a - b) < 6e-5 for a, b in zip(table, p[:4] + [p[4] + p[6], p[5]]))
    check(ok, "dealer probability table equals the exact six-deck calculation to 0.01%")

    # Starting hands against the exact expectation stored next to them (split hands are estimates, skipped).
    chi2 = df = 0
    constant_ok = True
    counted = defaultdict(int)
    for r in rows(SIM / "starting_hands.csv"):
        counted[r["rule_key"]] += int(r["rounds"])
        se = float(r["std_error"])
        if r["exact_is_split_estimate"] == "1":
            continue
        if se < 1e-4:  # the result of the hand is constant, so it must match outright
            constant_ok &= abs(float(r["mean"]) - float(r["exact_ev"])) < 1e-5
            continue
        chi2 += ((float(r["mean"]) - float(r["exact_ev"])) / se) ** 2
        df += 1
    z = z_of_chi2(chi2, df)
    check(all(counted[k] == int(r["rounds"]) for k, r in results.items()), "every round belongs to exactly one starting hand")
    check(abs(z) < 4, f"simulated starting hands match the exact expectation: chi2 {chi2:.0f} on {df} hands, z {z:+.2f}")

    check(constant_ok, "starting hands with a constant result equal the exact value")

    print("All checks passed." if not failures else f"{failures} check(s) failed.")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
