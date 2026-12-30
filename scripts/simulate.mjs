// Monte Carlo simulation behind the study. No dependencies, Node 20+.
//   node scripts/simulate.mjs                 100,000,000 rounds for each of the 10 rule sets
//   node scripts/simulate.mjs --rounds 1e6 --out somewhere
// Every round is dealt without replacement from a freshly shuffled full shoe, one player,
// one-unit bet, strategy from exact.mjs. Work is cut into chunks of 1,000,000 rounds and each
// chunk has its own seed, so the output is identical on any machine and any number of threads.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { RULES, idx, PAIR_SPLIT, PAIR_SURRENDER } from './rules.mjs';
import { solve } from './exact.mjs';

const CHUNK = 1_000_000;
const SEED = 20261230;
const NET_OFFSET = 80; // results are kept in tenths of a unit, from -80 to +80
const NET_SIZE = 161;
const startIndex = (a, b) => (Math.min(a, b) - 1) * 10 + Math.max(a, b) - 1;

function simulateChunk(rule, policy, seed, rounds) {
  // xoshiro128**, state filled by splitmix32
  let z = seed | 0;
  const mix = () => {
    z = (z + 0x9e3779b9) | 0;
    let t = z ^ (z >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t ^= t >>> 15;
    t = Math.imul(t, 0x735a2d97);
    return t ^ (t >>> 15);
  };
  let s0 = mix(), s1 = mix(), s2 = mix(), s3 = mix();
  const rand = () => {
    let r = Math.imul(s1, 5);
    r = Math.imul((r << 7) | (r >>> 25), 9);
    const t = s1 << 9;
    s2 ^= s0; s3 ^= s1; s1 ^= s2; s0 ^= s3; s2 ^= t;
    s3 = (s3 << 11) | (s3 >>> 21);
    return (r >>> 0) / 4294967296;
  };

  const { hit, dbl, sur, pair } = policy;
  const { decks, h17, das, rsa, peek } = rule;
  const pay = Math.round(rule.pay * 10);
  const size = 52 * decks;
  const shoe = new Uint8Array(size);
  for (let i = 0; i < size; i++) shoe[i] = Math.min((i % 13) + 1, 10);

  const net = new Float64Array(NET_SIZE);
  const dealer = new Float64Array(11 * 7);
  const starts = new Float64Array(100 * 11 * 3);
  let wagered = 0, splits = 0, doubles = 0;

  // A partial Fisher-Yates step per card: any order of the array is a valid start for the next round.
  let dealt = 0;
  const draw = () => {
    const j = dealt + Math.floor(rand() * (size - dealt));
    const card = shoe[j];
    shoe[j] = shoe[dealt];
    shoe[dealt++] = card;
    return card;
  };

  const total = new Int32Array(8), bet = new Int32Array(8);
  let hands = 0;
  const finish = (sum, ace, up) => {
    for (;;) {
      const soft = ace && sum <= 11 ? 1 : 0;
      const t = soft ? sum + 10 : sum;
      if (t > 21 || !hit[idx(soft, t, up)]) return t;
      const c = draw();
      sum += c;
      if (c === 1) ace = true;
    }
  };
  const playTwo = (a, b, up, mayDouble) => {
    let sum = a + b, ace = a === 1 || b === 1;
    const soft = ace ? 1 : 0;
    if (mayDouble && dbl[idx(soft, soft ? sum + 10 : sum, up)]) {
      const c = draw();
      sum += c;
      ace = ace || c === 1;
      total[hands] = ace && sum <= 11 ? sum + 10 : sum;
      bet[hands++] = 20;
      doubles++;
    } else {
      total[hands] = finish(sum, ace, up);
      bet[hands++] = 10;
    }
  };

  for (let n = 0; n < rounds; n++) {
    dealt = 0;
    hands = 0;
    const a = draw(), up = draw(), b = draw(), hole = draw();
    const dealerBj = (up === 1 && hole === 10) || (up === 10 && hole === 1);
    const natural = (a === 1 && b === 10) || (a === 10 && b === 1);
    let result = 0, stake = 10;

    if (natural) {
      result = dealerBj ? 0 : pay;
    } else if (peek && dealerBj) {
      result = -10;
    } else {
      const soft = a === 1 || b === 1 ? 1 : 0;
      const move = a === b ? pair[a * 11 + up] : 0;
      if (move === PAIR_SURRENDER || (!move && sur[idx(soft, soft ? a + b + 10 : a + b, up)])) {
        result = -5;
      } else if (move === PAIR_SPLIT) {
        let open = 2, count = 2;
        while (open > 0) {
          open--;
          const c = draw();
          if (c === a && count < 4 && (a !== 1 || rsa)) { count++; open += 2; continue; }
          if (a === 1) { total[hands] = 11 + c; if (c === 1) total[hands] = 12; bet[hands++] = 10; }
          else playTwo(a, c, up, das);
        }
        splits += count - 1;
      } else {
        playTwo(a, b, up, true);
      }
    }

    // The dealer hand is always completed, so its distribution does not depend on the player.
    let outcome;
    if (dealerBj) {
      outcome = 6;
    } else {
      let sum = up + hole, ace = up === 1 || hole === 1, t;
      for (;;) {
        const soft = ace && sum <= 11;
        t = soft ? sum + 10 : sum;
        if (t > 17 || (t === 17 && !(h17 && soft))) break;
        const c = draw();
        sum += c;
        if (c === 1) ace = true;
      }
      outcome = t > 21 ? 5 : t - 17;
    }
    dealer[up * 7 + outcome]++;

    if (hands) {
      stake = 0;
      for (let h = 0; h < hands; h++) {
        stake += bet[h];
        if (total[h] > 21 || outcome === 6) result -= bet[h];
        else if (outcome === 5 || total[h] > outcome + 17) result += bet[h];
        else if (total[h] < outcome + 17) result -= bet[h];
      }
    }
    wagered += stake;
    net[result + NET_OFFSET]++;
    const s = (startIndex(a, b) * 11 + up) * 3;
    starts[s]++;
    starts[s + 1] += result;
    starts[s + 2] += result * result;
  }
  return { net, dealer, starts, wagered, splits, doubles };
}

if (!isMainThread && workerData.solve !== undefined) {
  parentPort.postMessage(solve(RULES[workerData.solve]));
} else if (!isMainThread) {
  const policies = workerData.policies;
  parentPort.on('message', ({ r, chunk, rounds }) => {
    const seed = Math.imul(SEED + r * 1000003, 0x9e3779b1) ^ Math.imul(chunk + 1, 0x85ebca6b);
    parentPort.postMessage({ r, ...simulateChunk(RULES[r], policies[r], seed, rounds) });
  });
} else {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 ? process.argv[i + 1] : fallback;
  };
  const rounds = Number(arg('rounds', 1e8));
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const out = path.resolve(arg('out', path.join(root, 'data', 'simulation')));
  mkdirSync(out, { recursive: true });

  const started = Date.now();
  const solved = await Promise.all(RULES.map((_, r) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { solve: r } });
    worker.on('message', resolve);
    worker.on('error', reject);
  })));
  console.log(`strategies solved in ${((Date.now() - started) / 1000).toFixed(1)} s`);

  const jobs = [];
  RULES.forEach((_, r) => {
    for (let chunk = 0, done = 0; done < rounds; chunk++, done += CHUNK) {
      jobs.push({ r, chunk, rounds: Math.min(CHUNK, rounds - done) });
    }
  });
  const sums = RULES.map(() => null);
  const add = (acc, x) => { for (let i = 0; i < x.length; i++) acc[i] += x[i]; };
  let next = 0, finished = 0;
  await new Promise((resolve, reject) => {
    for (let w = 0; w < Math.min(availableParallelism(), jobs.length); w++) {
      const worker = new Worker(new URL(import.meta.url), { workerData: { policies: solved.map((s) => s.policy) } });
      worker.on('error', reject);
      worker.on('message', ({ r, ...part }) => {
        const acc = sums[r];
        if (!acc) sums[r] = part;
        else {
          add(acc.net, part.net);
          add(acc.dealer, part.dealer);
          add(acc.starts, part.starts);
          acc.wagered += part.wagered;
          acc.splits += part.splits;
          acc.doubles += part.doubles;
        }
        if (++finished === jobs.length) resolve();
        if (next < jobs.length) worker.postMessage(jobs[next++]);
        else worker.terminate();
      });
      worker.postMessage(jobs[next++]);
    }
  });
  console.log(`${(rounds * RULES.length).toLocaleString('en-US')} rounds in ${((Date.now() - started) / 1000).toFixed(1)} s`);

  const csv = (name, head, rows) => writeFileSync(path.join(out, name), [head, ...rows].map((r) => r.join(',')).join('\n') + '\n');
  const card = (k) => (k === 1 ? 'A' : String(k));

  // house_edge_pct is the plain simulated average. combined_edge_pct uses the exact expectation for
  // hands that are not split and the simulated average for split hands, which cuts the error to a third.
  csv('results.csv', ['rule_key', 'rounds', 'net_units', 'house_edge_pct', 'std_error_pct', 'combined_edge_pct',
    'combined_error_pct', 'variance', 'std_dev', 'wagered_units', 'splits', 'doubles', 'exact_part_check_z'],
  sums.map((s, r) => {
    let sum = 0, sq = 0;
    s.net.forEach((c, i) => { const v = i - NET_OFFSET; sum += c * v; sq += c * v * v; });
    const mean = sum / rounds / 10;
    const variance = sq / rounds / 100 - mean * mean;
    // Compare the simulated total with the exact expectation on all hands that are not split.
    let diff = 0, err = 0, combined = 0, combinedVar = 0;
    for (const e of solved[r].exact) {
      const k = (startIndex(e.a, e.b) * 11 + e.up) * 3;
      const n = s.starts[k];
      const m = n ? s.starts[k + 1] / n : e.ev * 10;
      const spread = n ? s.starts[k + 2] - n * m * m : 0;
      if (e.approx) {
        combined += (e.prob * m) / 10;
        if (n) combinedVar += (e.prob * e.prob * spread) / n / n / 100;
        continue;
      }
      combined += e.prob * e.ev;
      diff += s.starts[k + 1] - n * e.ev * 10;
      err += spread;
    }
    return [RULES[r].key, rounds, (sum / 10).toFixed(1), (-100 * mean).toFixed(4), (100 * Math.sqrt(variance / rounds)).toFixed(4),
      (-100 * combined).toFixed(4), (100 * Math.sqrt(combinedVar)).toFixed(4), variance.toFixed(4), Math.sqrt(variance).toFixed(4), (s.wagered / 10).toFixed(1), s.splits, s.doubles, (diff / Math.sqrt(err)).toFixed(2)];
  }));

  csv('net_results.csv', ['rule_key', 'net_units', 'rounds'],
    sums.flatMap((s, r) => [...s.net].map((c, i) => [RULES[r].key, ((i - NET_OFFSET) / 10).toFixed(1), c]).filter((x) => x[2] > 0)));

  csv('dealer_outcomes.csv', ['rule_key', 'dealer_upcard', 'n_17', 'n_18', 'n_19', 'n_20', 'n_21', 'n_bust', 'n_blackjack'],
    sums.flatMap((s, r) => [2, 3, 4, 5, 6, 7, 8, 9, 10, 1].map((up) => [RULES[r].key, card(up), ...s.dealer.slice(up * 7, up * 7 + 7)])));

  csv('starting_hands.csv', ['rule_key', 'player_cards', 'dealer_upcard', 'rounds', 'net_units', 'mean', 'std_error', 'exact_ev', 'exact_is_split_estimate'],
    sums.flatMap((s, r) => solved[r].exact.map((e) => {
      const k = (startIndex(e.a, e.b) * 11 + e.up) * 3;
      const n = s.starts[k], m = n ? s.starts[k + 1] / n / 10 : 0;
      const v = n ? s.starts[k + 2] / n / 100 - m * m : 0;
      return [RULES[r].key, `${card(e.a)}-${card(e.b)}`, card(e.up), n, (s.starts[k + 1] / 10).toFixed(1), m.toFixed(5),
        (n ? Math.sqrt(v / n) : 0).toFixed(5), e.ev.toFixed(5), e.approx ? 1 : 0];
    })));

  // H hit, S stand, DH/DS double, otherwise hit/stand, RH/RS surrender, otherwise hit/stand,
  // R surrender the pair, P split.
  csv('strategy.csv', ['rule_key', 'hand', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'],
    solved.flatMap(({ policy: p }, r) => {
      const ups = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1];
      const base = (soft, t, up) => {
        const i = idx(soft, t, up);
        const h = p.hit[i] ? 'H' : 'S';
        return p.sur[i] ? `R${h}` : p.dbl[i] ? `D${h}` : h;
      };
      const rows = [];
      for (let t = 5; t <= 20; t++) rows.push([`hard ${t}`, ...ups.map((u) => base(0, t, u))]);
      for (let t = 13; t <= 20; t++) rows.push([`soft ${t}`, ...ups.map((u) => base(1, t, u))]);
      for (let k = 1; k <= 10; k++) {
        const t = k === 1 ? 12 : 2 * k;
        rows.push([`${card(k)}-${card(k)}`, ...ups.map((u) => {
          const m = p.pair[k * 11 + u];
          return m === PAIR_SPLIT ? 'P' : m === PAIR_SURRENDER ? 'R' : base(k === 1 ? 1 : 0, t, u);
        })]);
      }
      return rows.map((row) => [RULES[r].key, ...row]);
    }));
}
