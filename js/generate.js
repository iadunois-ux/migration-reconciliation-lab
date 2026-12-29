// Builds a random practice ledger in the same shape as a scenario file.
// The same seed and level always give the same ledger.

const ACCOUNTS = {
  101000: { name: 'Fund Balance With Treasury', side: 'Dr' },
  131000: { name: 'Accounts Receivable', side: 'Dr' },
  141000: { name: 'Advances and Prepayments', side: 'Dr' },
  152100: { name: 'Inventory Purchased for Resale', side: 'Dr' },
  175000: { name: 'Equipment', side: 'Dr' },
  183000: { name: 'Internal-Use Software', side: 'Dr' },
  610000: { name: 'Operating Expenses/Program Costs', side: 'Dr', verify: true },
  211000: { name: 'Accounts Payable', side: 'Cr', verify: true },
  221000: { name: 'Accrued Funded Payroll and Leave', side: 'Cr', verify: true },
  310000: { name: 'Unexpended Appropriations - Cumulative', side: 'Cr', verify: true },
  331000: { name: 'Cumulative Results of Operations', side: 'Cr', verify: true },
};

const FUNDS = [
  { dept: '017', mainAccount: '1804', bpoa: '2026', epoa: '2026' },
  { dept: '017', mainAccount: '1319', bpoa: '2026', epoa: '2027' },
  { dept: '021', mainAccount: '2020', bpoa: '2026', epoa: '2026' },
];

const SHAPES = {
  1: { funds: 1, debits: 4, credits: 2, errors: 2, name: 'foundations' },
  2: { funds: 2, debits: 4, credits: 2, errors: 3, name: 'intermediate' },
  3: { funds: 3, debits: 4, credits: 3, errors: 5, name: 'advanced' },
};

const LABELS = { dept: 'Dept', mainAccount: 'Main Account', bpoa: 'BPOA', epoa: 'EPOA' };
const money = (n) => n.toLocaleString('en-US');
const withArticle = (n) => (/^(8|(11|18)(,|$))/.test(money(n)) ? 'an ' : 'a ') + money(n);

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateScenario(seed, level) {
  const shape = SHAPES[level];
  const next = random(seed * 10 + level);
  const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  const shuffle = (list) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = int(0, i);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const title = (number) => `${number} (${ACCOUNTS[number].name})`;
  const sideOf = (side) => Object.keys(ACCOUNTS).filter((n) => ACCOUNTS[n].side === side);

  const legacy = [];
  for (const fund of shuffle(FUNDS).slice(0, shape.funds)) {
    const debits = shuffle(sideOf('Dr')).slice(0, shape.debits)
      .map((account) => ({ account, drcr: 'Dr', amount: int(40, 400) * 500, ...fund }));
    const total = debits.reduce((sum, l) => sum + l.amount, 0);
    // Credits share the debit total, so each funding string balances.
    const [plug, ...others] = shuffle(sideOf('Cr')).slice(0, shape.credits);
    const credits = others.map((account) => ({
      account, drcr: 'Cr', amount: Math.round((total * (0.1 + next() * 0.25)) / 500) * 500, ...fund,
    }));
    const rest = total - credits.reduce((sum, l) => sum + l.amount, 0);
    legacy.push(...debits, ...credits, { account: plug, drcr: 'Cr', amount: rest, ...fund });
  }

  const numbers = new Set();
  while (numbers.size < legacy.length) numbers.add(int(1000, 9999));
  const ids = [...numbers].sort((a, b) => a - b);
  legacy.forEach((line, i) => {
    line.id = level === 3 ? `D${ids[i]}` : `L${String(i + 1).padStart(2, '0')}`;
  });

  let erp = legacy.map((line) => ({ ...line }));
  const targets = shuffle(legacy).slice(0, shape.errors);
  const types = shuffle(['wrong_mapping', 'missing_record', 'wrong_attribute', 'duplicate_record']);
  const errors = targets.map((old, i) => {
    const type = types[i % types.length];
    const at = erp.findIndex((l) => l.id === old.id);
    const side = old.drcr === 'Dr' ? 'debit' : 'credit';
    const what = `${money(old.amount)} ${side}`;
    const error = { lineId: old.id, type };
    if (type === 'wrong_mapping') {
      const account = shuffle(sideOf(old.drcr).filter((n) => n !== old.account))[0];
      erp[at].account = account;
      error.what = `The legacy ledger records ${withArticle(old.amount)} ${side} in ${title(old.account)}. The ERP records it in ${title(account)}.`;
      error.why = `${title(old.account)} is understated and ${title(account)} is overstated by ${money(old.amount)}. Debit and credit totals do not change. Check the crosswalk rule, because it may affect other lines too.`;
    } else if (type === 'wrong_attribute') {
      const field = shuffle(['mainAccount', 'bpoa', 'dept'])[0];
      const value = {
        mainAccount: old.mainAccount === '1804' ? '1806' : '1804',
        bpoa: String(Number(old.bpoa) - 1),
        dept: old.dept === '017' ? '021' : '017',
      }[field];
      erp[at][field] = value;
      error.what = `The ERP changed ${LABELS[field]} from ${old[field]} to ${value} on this ${what} to ${title(old.account)}.`;
      error.why = `The ${money(old.amount)} now sits under a different funding string. Totals for the whole ledger do not change, but subtotals by Treasury account symbol would.`;
    } else if (type === 'missing_record') {
      erp.splice(at, 1);
      error.what = `The ${what} to ${title(old.account)} is in the legacy ledger but not in the ERP.`;
      error.why = `${title(old.account)} is understated by ${money(old.amount)}. Find where the record dropped and reload it instead of posting a plug entry.`;
    } else {
      erp.splice(at + 1, 0, { ...erp[at] });
      error.what = `The ${what} to ${title(old.account)} appears once in the legacy ledger and twice in the ERP.`;
      error.why = `${title(old.account)} is overstated by ${money(old.amount)}. Check whether a file or batch was loaded more than once before removing the extra record.`;
    }
    return error;
  });
  errors.sort((a, b) => a.lineId.localeCompare(b.lineId));
  if (level === 3) erp = shuffle(erp);

  const sum = (lines, drcr) => lines.filter((l) => l.drcr === drcr).reduce((s, l) => s + l.amount, 0);
  const used = [...new Set([...legacy, ...erp].map((l) => l.account))].sort();
  return {
    id: `random-${level}-${seed}`,
    title: `Random ${shape.name} ledger #${seed}`,
    level,
    description: 'A practice ledger generated just now. All data is fictitious.',
    defaults: {},
    accounts: Object.fromEntries(used.map((n) => [n, {
      name: ACCOUNTS[n].name, ...(ACCOUNTS[n].verify && { verify: true }),
    }])),
    legacy,
    erp,
    expected: {
      legacy: { dr: sum(legacy, 'Dr'), cr: sum(legacy, 'Cr') },
      erp: { dr: sum(erp, 'Dr'), cr: sum(erp, 'Cr') },
    },
    errors,
  };
}
