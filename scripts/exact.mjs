// Exact calculation for one rule set, dealt from a full shoe with every seen card removed.
// 1. Finds the best strategy that looks only at the player's total and the dealer's upcard.
// 2. Returns the exact expectation of that strategy for every starting hand.
// Split hands are the one approximation: the other half of the pair is removed from the
// shoe, but resplits are left out. That does not change whether splitting beats not splitting.
import { idx, canDouble, PAIR_SPLIT, PAIR_SURRENDER } from './rules.mjs';

const handTotal = (sum, aces) => (aces && sum <= 11 ? [1, sum + 10] : [0, sum]);

// Probabilities of dealer 17, 18, 19, 20, 21, bust and blackjack.
// c: cards left after removing the upcard and the player's cards. With noBj the hole card
// is known not to complete a blackjack.
export function dealerOutcomes(c, up, h17, noBj) {
  const out = new Float64Array(7);
  const shoe = Int32Array.from(c);
  let n = 0;
  for (let k = 1; k <= 10; k++) n += shoe[k];
  const bjHole = up === 1 ? 10 : up === 10 ? 1 : 0;

  const draw = (sum, aces, left, p) => {
    const [soft, total] = handTotal(sum, aces);
    if (total > 21) { out[5] += p; return; }
    if (total > 17 || (total === 17 && !(h17 && soft))) { out[total - 17] += p; return; }
    for (let k = 1; k <= 10; k++) {
      if (!shoe[k]) continue;
      const q = (p * shoe[k]) / left;
      shoe[k]--;
      draw(sum + k, aces + (k === 1), left - 1, q);
      shoe[k]++;
    }
  };

  const denom = noBj && bjHole ? n - shoe[bjHole] : n;
  for (let k = 1; k <= 10; k++) {
    if (!shoe[k]) continue;
    const q = shoe[k] / denom;
    if (k === bjHole) {
      if (!noBj) out[6] += q;
      continue;
    }
    shoe[k]--;
    draw(up + k, (up === 1) + (k === 1), n - 1, q);
    shoe[k]++;
  }
  return out;
}

export function solve(rule) {
  const { decks, h17, das, ls, peek } = rule;
  const full = new Int32Array(11);
  for (let k = 1; k <= 10; k++) full[k] = (k === 10 ? 16 : 4) * decks;

  const policy = {
    hit: new Uint8Array(2 * 22 * 11),
    dbl: new Uint8Array(2 * 22 * 11),
    sur: new Uint8Array(2 * 22 * 11),
    pair: new Uint8Array(11 * 11),
  };
  const exact = [];

  for (let up = 1; up <= 10; up++) {
    const bjHole = up === 1 ? 10 : up === 10 ? 1 : 0;
    const noBj = peek && bjHole > 0;
    const shoe = Int32Array.from(full);
    shoe[up]--;
    let left = 52 * decks - 1;

    // Chance that the next player card is k; under a peek it is conditional on no dealer blackjack.
    const pDraw = (k) => {
      const p = shoe[k] / left;
      if (!noBj) return p;
      const h = shoe[bjHole];
      return (p * (1 - (h - (k === bjHole)) / (left - 1))) / (1 - h / left);
    };
    const take = (k) => { shoe[k]--; left--; };
    const give = (k) => { shoe[k]++; left++; };

    const standCache = new Map();
    const shoeKey = () => {
      let key = 0;
      for (let k = 1; k <= 10; k++) key = key * 23 + (full[k] - shoe[k]);
      return key;
    };
    const stand = (sum, aces) => {
      const [, total] = handTotal(sum, aces);
      const key = shoeKey();
      let d = standCache.get(key);
      if (!d) { d = dealerOutcomes(shoe, up, h17, noBj); standCache.set(key, d); }
      let ev = d[5] - d[6];
      for (let j = 0; j < 5; j++) ev += total > 17 + j ? d[j] : total < 17 + j ? -d[j] : 0;
      return ev;
    };
    const doubled = (sum, aces) => {
      let ev = 0;
      for (let k = 1; k <= 10; k++) {
        if (!shoe[k]) continue;
        const p = pDraw(k);
        take(k);
        ev += p * (sum + k > 21 ? -1 : stand(sum + k, aces + (k === 1)));
        give(k);
      }
      return 2 * ev;
    };

    // Start from "hit below 17" and improve the total-based policy until it stops changing.
    for (let t = 4; t <= 21; t++) {
      policy.hit[idx(0, t, up)] = t < 17 ? 1 : 0;
      policy.hit[idx(1, t, up)] = t < 18 ? 1 : 0;
    }

    let value; // expectation of hitting or standing by the current policy
    const freshValue = () => {
      const cache = new Map();
      const hitEv = (sum, aces) => {
        let ev = 0;
        for (let k = 1; k <= 10; k++) {
          if (!shoe[k]) continue;
          const p = pDraw(k);
          take(k);
          ev += p * (sum + k > 21 ? -1 : value(sum + k, aces + (k === 1)));
          give(k);
        }
        return ev;
      };
      value = (sum, aces) => {
        const key = shoeKey();
        const seen = cache.get(key);
        if (seen !== undefined) return seen;
        const [soft, total] = handTotal(sum, aces);
        const ev = policy.hit[idx(soft, total, up)] ? hitEv(sum, aces) : stand(sum, aces);
        cache.set(key, ev);
        return ev;
      };
      return hitEv;
    };

    // One half of a split pair, with the other half already out of the shoe.
    const splitHalf = (r, ev = 0) => {
      const cache = value;
      freshValue(); // same cards seen, but the hand itself is one card shorter
      for (let k = 1; k <= 10; k++) {
        if (!shoe[k]) continue;
        const p = pDraw(k);
        take(k);
        const sum = r + k, aces = (r === 1) + (k === 1);
        const [soft, total] = handTotal(sum, aces);
        if (r === 1) ev += p * stand(sum, aces);
        else if (das && policy.dbl[idx(soft, total, up)]) ev += p * doubled(sum, aces);
        else ev += p * value(sum, aces);
        give(k);
      }
      value = cache;
      return ev;
    };

    const eachStart = (fn) => {
      for (let a = 1; a <= 10; a++) {
        for (let b = a; b <= 10; b++) {
          if (a === 1 && b === 10) continue;
          const ways = (a === b ? shoe[a] * (shoe[a] - 1) : 2 * shoe[a] * shoe[b]) / (left * (left - 1));
          if (ways <= 0) continue;
          take(a); take(b);
          const noBjP = noBj ? 1 - shoe[bjHole] / left : 1;
          fn(a, b, a + b, (a === 1) + (b === 1), ways * noBjP, ways);
          give(b); give(a);
        }
      }
    };

    for (let round = 0; round < 12; round++) {
      const before = [policy.hit, policy.dbl, policy.sur, policy.pair].map((t) => t.join('')).join('|');
      const hitEv = freshValue();

      // Hit or stand: weigh every composition of a total by how often it is reached.
      const diff = new Float64Array(2 * 22 * 11);
      let layer = new Map();
      eachStart((a, b, sum, aces, w) => {
        const [soft, total] = handTotal(sum, aces);
        const i = idx(soft, total, up);
        if (a === b && policy.pair[a * 11 + up]) return;
        if (policy.sur[i] || policy.dbl[i]) return;
        const cards = new Uint8Array(11);
        cards[a]++; cards[b]++;
        layer.set(cards.join(), { cards, sum, aces, w });
      });
      while (layer.size) {
        const next = new Map();
        for (const { cards, sum, aces, w } of layer.values()) {
          for (let k = 1; k <= 10; k++) for (let m = 0; m < cards[k]; m++) take(k);
          const [soft, total] = handTotal(sum, aces);
          const i = idx(soft, total, up);
          if (total < 21) diff[i] += w * (hitEv(sum, aces) - stand(sum, aces));
          if (policy.hit[i]) {
            for (let k = 1; k <= 10; k++) {
              if (!shoe[k] || sum + k > 21) continue;
              const q = w * pDraw(k);
              const c2 = Uint8Array.from(cards);
              c2[k]++;
              const key = c2.join();
              const e = next.get(key);
              if (e) e.w += q;
              else next.set(key, { cards: c2, sum: sum + k, aces: aces + (k === 1), w: q });
            }
          }
          for (let k = 1; k <= 10; k++) for (let m = 0; m < cards[k]; m++) give(k);
        }
        layer = next;
      }
      for (let i = up; i < diff.length; i += 11) if (diff[i] !== 0) policy.hit[i] = diff[i] > 0 ? 1 : 0;

      // Double, surrender and split decisions on the first two cards.
      freshValue();
      const dblGain = new Float64Array(2 * 22 * 11);
      const surGain = new Float64Array(2 * 22 * 11);
      eachStart((a, b, sum, aces, w) => {
        if (a === b && policy.pair[a * 11 + up]) return;
        const [soft, total] = handTotal(sum, aces);
        const i = idx(soft, total, up);
        const play = value(sum, aces);
        const dbl = canDouble(rule, soft, total) ? doubled(sum, aces) : -Infinity;
        dblGain[i] += w * (dbl - play);
        surGain[i] += w * (-0.5 - Math.max(dbl, play));
      });
      for (let i = up; i < dblGain.length; i += 11) {
        policy.dbl[i] = dblGain[i] > 0 ? 1 : 0;
        policy.sur[i] = ls && surGain[i] > 0 ? 1 : 0;
      }
      eachStart((a, b, sum, aces) => {
        if (a !== b) return;
        const [soft, total] = handTotal(sum, aces);
        const i = idx(soft, total, up);
        const other = Math.max(policy.dbl[i] ? doubled(sum, aces) : value(sum, aces), policy.sur[i] ? -0.5 : -Infinity);
        const split = 2 * splitHalf(a);
        const best = Math.max(split, other);
        policy.pair[a * 11 + up] = ls && best < -0.5 ? PAIR_SURRENDER : split > other ? PAIR_SPLIT : 0;
      });

      if (before === [policy.hit, policy.dbl, policy.sur, policy.pair].map((t) => t.join('')).join('|')) break;
      if (round === 11) throw new Error(`${rule.key}: strategy did not settle against ${up}`);
    }

    // Expectation of the final strategy for every starting hand.
    freshValue();
    const pUp = full[up] / (52 * decks);
    eachStart((a, b, sum, aces, _w, ways) => {
      const [soft, total] = handTotal(sum, aces);
      const i = idx(soft, total, up);
      const pair = a === b ? policy.pair[a * 11 + up] : 0;
      let ev;
      if (pair === PAIR_SPLIT) ev = 2 * splitHalf(a);
      else if (pair === PAIR_SURRENDER || policy.sur[i]) ev = -0.5;
      else if (policy.dbl[i]) ev = doubled(sum, aces);
      else ev = value(sum, aces);
      if (noBj) {
        const pBj = shoe[bjHole] / left;
        ev = -pBj + (1 - pBj) * ev;
      }
      exact.push({ a, b, up, prob: pUp * ways, ev, approx: pair === PAIR_SPLIT });
    });
    const waysNat = (2 * shoe[1] * shoe[10]) / (left * (left - 1));
    take(1); take(10);
    const pBj = bjHole ? shoe[bjHole] / left : 0;
    give(1); give(10);
    exact.push({ a: 1, b: 10, up, prob: pUp * waysNat, ev: (1 - pBj) * rule.pay, approx: false });
  }
  return { policy, exact };
}
