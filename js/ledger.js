// Ledger arithmetic and scenario validation. No page code here, so tests can import it.

export const ERROR_TYPES = {
  wrong_mapping: 'Wrong account mapping',
  missing_record: 'Missing record',
  wrong_attribute: 'Wrong attribute',
  duplicate_record: 'Duplicate record',
};

export const ATTRIBUTES = ['dept', 'mainAccount', 'bpoa', 'epoa'];
const FIELDS = [...ATTRIBUTES, 'account', 'drcr', 'amount'];

/** Applies the scenario's default attributes to each line. */
export function expandLines(scenario, side) {
  return scenario[side].map((line) => ({ ...scenario.defaults, ...line }));
}

/** Totals in dollars. Adds in whole cents to avoid floating-point drift. */
export function totals(lines) {
  let dr = 0;
  let cr = 0;
  for (const line of lines) {
    const cents = Math.round(line.amount * 100);
    if (line.drcr === 'Dr') dr += cents;
    else cr += cents;
  }
  return { dr: dr / 100, cr: cr / 100, difference: (dr - cr) / 100 };
}

/**
 * Compares the two ledgers line by line (matched on ID).
 * Returns [{ lineId, type }]. Differences that fit none of the four error
 * types come back with type "unsupported".
 */
export function diffLedgers(legacy, erp) {
  const found = [];
  const same = (a, b) => FIELDS.every((f) => a[f] === b[f]);
  for (const old of legacy) {
    const matches = erp.filter((line) => line.id === old.id);
    let type = null;
    if (matches.length === 0) {
      type = 'missing_record';
    } else if (matches.length > 1) {
      type = matches.length === 2 && matches.every((m) => same(old, m))
        ? 'duplicate_record' : 'unsupported';
    } else {
      const changed = FIELDS.filter((f) => old[f] !== matches[0][f]);
      if (changed.length === 1 && changed[0] === 'account') type = 'wrong_mapping';
      else if (changed.length && changed.every((f) => ATTRIBUTES.includes(f))) type = 'wrong_attribute';
      else if (changed.length) type = 'unsupported';
    }
    if (type) found.push({ lineId: old.id, type });
  }
  const known = new Set(legacy.map((l) => l.id));
  for (const line of erp) {
    if (!known.has(line.id)) found.push({ lineId: line.id, type: 'unsupported' });
  }
  return found;
}

/** Returns a list of problems with a scenario file. Empty means it is sound. */
export function validateScenario(scenario) {
  const problems = [];
  for (const key of ['id', 'title', 'level', 'description', 'defaults', 'accounts', 'legacy', 'erp', 'expected', 'errors']) {
    if (scenario[key] === undefined) problems.push(`Missing "${key}"`);
  }
  if (problems.length) return problems;

  const legacy = expandLines(scenario, 'legacy');
  const erp = expandLines(scenario, 'erp');

  for (const [side, lines] of [['legacy', legacy], ['erp', erp]]) {
    for (const line of lines) {
      const where = `${side} ${line.id}`;
      for (const f of ['id', ...FIELDS]) {
        if (line[f] === undefined) problems.push(`${where}: missing "${f}"`);
      }
      if (line.drcr !== 'Dr' && line.drcr !== 'Cr') problems.push(`${where}: drcr must be "Dr" or "Cr"`);
      if (!(typeof line.amount === 'number' && line.amount > 0)) problems.push(`${where}: amount must be a positive number`);
      if (!scenario.accounts[line.account]) problems.push(`${where}: account ${line.account} is not listed in "accounts"`);
    }
    const t = totals(lines);
    const want = scenario.expected[side];
    if (t.dr !== want.dr || t.cr !== want.cr) {
      problems.push(`${side} totals are Dr ${t.dr} / Cr ${t.cr}, expected Dr ${want.dr} / Cr ${want.cr}`);
    }
  }

  if (new Set(legacy.map((l) => l.id)).size !== legacy.length) problems.push('Legacy line IDs must be unique');
  if (totals(legacy).difference !== 0) problems.push('Legacy ledger does not balance');
  // Each funding string balances by itself, budgetary (4xxxxx) apart from proprietary.
  const groups = {};
  for (const line of legacy) {
    const name = [...ATTRIBUTES.map((a) => line[a]), String(line.account).startsWith('4') ? 'budgetary' : 'proprietary'].join(' ');
    (groups[name] ||= []).push(line);
  }
  for (const [name, lines] of Object.entries(groups)) {
    if (totals(lines).difference !== 0) problems.push(`Legacy does not balance for ${name}`);
  }
  if (!scenario.errors.length) problems.push('A scenario needs at least one planted error');

  const key = (e) => `${e.lineId}:${e.type}`;
  const actual = diffLedgers(legacy, erp).map(key).sort();
  const declared = scenario.errors.map(key).sort();
  if (actual.join() !== declared.join()) {
    problems.push(`Answer key [${declared}] does not match ledger differences [${actual}]`);
  }
  for (const e of scenario.errors) {
    if (!e.what || !e.why) problems.push(`Error on ${e.lineId}: needs "what" and "why"`);
  }
  return problems;
}
