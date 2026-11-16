// Run with `npm run test:split` (Node's own test runner on the compiled file).
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  allocate, billDebts, debtsFromPairs, diffPairs, equalSplit, fromMinor, memberTotals, pairBalances, toMinor,
  type BillInput, type SettlementInput,
} from './split-math';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Per-member position worked out from the pair balances; must match memberTotals().net. */
function netFromPairs(bills: BillInput[], settlements: SettlementInput[]) {
  const net = new Map<number, number>();
  for (const d of debtsFromPairs(pairBalances(bills, settlements))) {
    net.set(d.fromMemberId, (net.get(d.fromMemberId) ?? 0) - d.amount);
    net.set(d.toMemberId, (net.get(d.toMemberId) ?? 0) + d.amount);
  }
  return net;
}

test('money converts to paisa and back without drift', () => {
  assert.equal(toMinor('20000'), 2000000);
  assert.equal(toMinor(0.1 + 0.2), 30);
  assert.equal(toMinor('33.335'), 3334);
  assert.equal(fromMinor(2000000), '20000.00');
  assert.equal(fromMinor(5), '0.05');
});

test('equal split always adds up, leftover paisa go to the lowest ids', () => {
  const s = equalSplit(10000, [3, 1, 2]);
  assert.deepEqual([...s.entries()], [[1, 3334], [2, 3333], [3, 3333]]);
  assert.equal(sum([...s.values()]), 10000);
  assert.equal(sum([...equalSplit(1, [5, 6, 7]).values()]), 1);
  assert.deepEqual([...equalSplit(100, [4, 4]).entries()], [[4, 100]]);
  assert.equal(equalSplit(100, []).size, 0);
});

test('the 20,000 example: one pays, four share, three owe 5,000 each', () => {
  const bill: BillInput = {
    id: 1,
    payers: [{ memberId: 1, amount: 2000000 }],
    shares: [1, 2, 3, 4].map((memberId) => ({ memberId, amount: 500000 })),
  };
  assert.deepEqual(billDebts(bill), [
    { fromMemberId: 2, toMemberId: 1, amount: 500000 },
    { fromMemberId: 3, toMemberId: 1, amount: 500000 },
    { fromMemberId: 4, toMemberId: 1, amount: 500000 },
  ]);
  const totals = memberTotals([bill], []);
  assert.deepEqual(totals.get(1), { paid: 2000000, share: 500000, net: 1500000 });
  assert.deepEqual(totals.get(2), { paid: 0, share: 500000, net: -500000 });

  // one of them pays back 5,000
  const after = debtsFromPairs(pairBalances([bill], [{ id: 1, fromMemberId: 2, toMemberId: 1, amount: 500000 }]));
  assert.deepEqual(after, [
    { fromMemberId: 3, toMemberId: 1, amount: 500000 },
    { fromMemberId: 4, toMemberId: 1, amount: 500000 },
  ]);
});

test('a payer who is not part of the split is owed the whole amount', () => {
  const debts = billDebts({ id: 1, payers: [{ memberId: 9, amount: 900 }], shares: [{ memberId: 1, amount: 450 }, { memberId: 2, amount: 450 }] });
  assert.deepEqual(debts, [
    { fromMemberId: 1, toMemberId: 9, amount: 450 },
    { fromMemberId: 2, toMemberId: 9, amount: 450 },
  ]);
});

test('nobody owes anything when everyone paid exactly their share', () => {
  assert.deepEqual(billDebts({ id: 1, payers: [{ memberId: 1, amount: 50 }, { memberId: 2, amount: 50 }], shares: [{ memberId: 1, amount: 50 }, { memberId: 2, amount: 50 }] }), []);
});

test('allocate keeps every row and column total, even when nothing divides evenly', () => {
  const cases: [number[], number[]][] = [
    [[1, 1, 1], [2, 1]],
    [[100, 1], [34, 33, 34]],
    [[7], [3, 4]],
    [[333333333333, 333333333334], [111111111111, 555555555556]],
    [[0, 5], [5]],
  ];
  for (const [rows, cols] of cases) {
    const cells = allocate(rows, cols);
    rows.forEach((r, i) => assert.equal(sum(cells[i]), r, `row ${i} of ${JSON.stringify([rows, cols])}`));
    cols.forEach((c, j) => assert.equal(sum(cells.map((row) => row[j])), c, `col ${j} of ${JSON.stringify([rows, cols])}`));
    assert.ok(cells.flat().every((x) => x >= 0 && Number.isInteger(x)));
  }
  assert.throws(() => allocate([1], [2]));
});

test('two payers: the short members owe each payer in proportion to what each overpaid', () => {
  // 900 split three ways (300 each). A paid 600, B paid 300, C paid nothing.
  const debts = billDebts({
    id: 1,
    payers: [{ memberId: 1, amount: 600 }, { memberId: 2, amount: 300 }],
    shares: [1, 2, 3].map((memberId) => ({ memberId, amount: 300 })),
  });
  assert.deepEqual(debts, [{ fromMemberId: 3, toMemberId: 1, amount: 300 }]);
});

test('pair balances always agree with each member’s net, and everything sums to zero', () => {
  // deterministic pseudo-random bills between 5 members
  let seed = 42;
  const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  const bills: BillInput[] = [];
  for (let id = 1; id <= 200; id++) {
    const total = 1 + rnd(5000000);
    const payerIds = rnd(4) === 0 ? [1 + rnd(5), 1 + rnd(5)] : [1 + rnd(5)];
    const uniquePayers = [...new Set(payerIds)];
    const first = uniquePayers.length === 2 ? rnd(total + 1) : total;
    const payers = uniquePayers.length === 2
      ? [{ memberId: uniquePayers[0], amount: first }, { memberId: uniquePayers[1], amount: total - first }]
      : [{ memberId: uniquePayers[0], amount: total }];
    const among = [1, 2, 3, 4, 5].filter(() => rnd(3) !== 0);
    const shares = [...equalSplit(total, among.length ? among : [1 + rnd(5)]).entries()].map(([memberId, amount]) => ({ memberId, amount }));
    bills.push({ id, payers, shares });
  }
  const settlements: SettlementInput[] = Array.from({ length: 40 }, (_, i) => {
    const from = 1 + rnd(5);
    return { id: i + 1, fromMemberId: from, toMemberId: 1 + ((from + rnd(4)) % 5), amount: 1 + rnd(100000) };
  });

  const totals = memberTotals(bills, settlements);
  assert.equal(sum([...totals.values()].map((t) => t.net)), 0, 'all balances sum to zero');
  assert.equal(sum([...totals.values()].map((t) => t.paid)), sum([...totals.values()].map((t) => t.share)), 'paid equals shares');
  const fromPairs = netFromPairs(bills, settlements);
  for (const [id, t] of totals) assert.equal(fromPairs.get(id) ?? 0, t.net, `member ${id}`);
});

test('paying back more than owed flips the direction', () => {
  const bill: BillInput = { id: 1, payers: [{ memberId: 1, amount: 1000 }], shares: [{ memberId: 1, amount: 500 }, { memberId: 2, amount: 500 }] };
  const debts = debtsFromPairs(pairBalances([bill], [{ id: 1, fromMemberId: 2, toMemberId: 1, amount: 800 }]));
  assert.deepEqual(debts, [{ fromMemberId: 1, toMemberId: 2, amount: 300 }]);
});

test('diffPairs reports only the pairs that moved', () => {
  const bill: BillInput = { id: 1, payers: [{ memberId: 1, amount: 900 }], shares: [1, 2, 3].map((memberId) => ({ memberId, amount: 300 })) };
  const before = pairBalances([bill], []);
  const after = pairBalances([bill], [{ id: 1, fromMemberId: 2, toMemberId: 1, amount: 300 }]);
  assert.deepEqual(diffPairs(before, after), [{ a: 1, b: 2, before: -300, after: 0 }]);
  assert.deepEqual(diffPairs(before, before), []);
});
