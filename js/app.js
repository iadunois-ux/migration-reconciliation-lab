import { ERROR_TYPES, expandLines, totals, validateScenario } from './ledger.js';
import { scoreAttempt } from './scoring.js';
import { generateScenario } from './generate.js';
import { loadBest, saveBest } from './progress.js';

const app = document.getElementById('app');
const dialog = document.getElementById('flag-dialog');
const money = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

const state = { list: [], file: null, scenario: null, flags: {}, side: 'legacy', sort: 'loaded' };

/** Builds an element. Text is always inserted as text, never as HTML. */
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (name.startsWith('on')) el.addEventListener(name.slice(2), value);
    else if (value !== false && value != null) el.setAttribute(name, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

function show(...nodes) {
  app.replaceChildren(...nodes);
  window.scrollTo(0, 0);
  app.focus({ preventScroll: true });
}

async function getJson(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.json();
}

function fail(error) {
  show(h('p', { class: 'notice', role: 'alert' }, `Could not load the lab. ${error.message}`));
}

const verifyTag = () => h('span', { class: 'verify' }, 'VERIFY');

// ---------- Screen 1: introduction ----------

const LEVELS = { 1: 'Foundations', 2: 'Intermediate', 3: 'Advanced' };

function scenarioPicker() {
  const best = loadBest();
  const groups = Object.entries(LEVELS).map(([level, name]) =>
    h('optgroup', { label: `Level ${level}: ${name}` },
      state.list.filter((s) => String(s.level) === level).map((s) => h('option', { value: s.file, selected: s.file === state.file },
        best[s.id] === undefined ? s.title : `${s.title} (best ${best[s.id]}%)`))));
  const random = h('optgroup', { label: 'Random practice: a new ledger every time' },
    Object.entries(LEVELS).map(([level, name]) =>
      h('option', { value: `random:${level}`, selected: state.file === `random:${level}` }, `Random ${name.toLowerCase()} ledger`)));
  return h('select', { id: 'scenario' }, groups, random);
}

function progressLine() {
  const best = loadBest();
  const done = state.list.filter((s) => best[s.id] !== undefined).length;
  const perfect = state.list.filter((s) => best[s.id] === 100).length;
  return h('p', { class: 'progress' }, `Completed ${done} of ${state.list.length} scenarios, ${perfect} with a perfect score. Progress is saved only in this browser.`);
}

function renderIntro() {
  const picker = scenarioPicker();

  show(
    h('section', { class: 'card' },
      h('h2', {}, 'Did everything survive the migration?'),
      h('p', { class: 'small-screen-tip' }, 'Tip: use a computer if you can. A wide screen shows the legacy and ERP ledgers side by side, which is easier than switching between them.'),
      h('p', {}, 'You have a legacy ledger and the version now in the new ERP. Find the lines that broke and say how.'),
      h('ol', {},
        h('li', {}, 'Compare the two ledgers, including every attribute.'),
        h('li', {}, 'Flag each broken line and choose an error type. If a line is absent from the ERP, flag it in the legacy ledger.'),
        h('li', {}, 'Submit to see your score and why each error matters.')),
      h('h3', {}, 'Error types'),
      h('dl', {},
        h('dt', {}, ERROR_TYPES.wrong_mapping), h('dd', {}, 'The line landed in a different USSGL account.'),
        h('dt', {}, ERROR_TYPES.missing_record), h('dd', {}, 'A legacy line did not arrive in the ERP.'),
        h('dt', {}, ERROR_TYPES.wrong_attribute), h('dd', {}, 'Dept, Main Account, BPOA or EPOA changed.'),
        h('dt', {}, ERROR_TYPES.duplicate_record), h('dd', {}, 'A line arrived in the ERP more than once.')),
      h('p', { class: 'hint' }, 'Scoring: 1 point for each broken line you flag, 1 more for the right type, minus 1 for each line you flag that is not broken. The lowest score is 0.'),
      progressLine(),
      h('label', { for: 'scenario' }, 'Scenario'),
      picker,
      h('button', { class: 'primary', type: 'button', onclick: () => start(picker.value) }, 'Start')));
}

async function start(file) {
  try {
    const level = file.startsWith('random:') ? Number(file.split(':')[1]) : 0;
    const scenario = level
      ? generateScenario(Math.floor(Math.random() * 1e6), level)
      : await getJson(`scenarios/${file}`);
    const problems = validateScenario(scenario);
    if (problems.length) throw new Error(`${file} has problems: ${problems.join('; ')}`);
    Object.assign(state, { file, scenario, flags: {}, side: 'legacy', sort: 'loaded' });
    renderLedgers();
  } catch (error) {
    fail(error);
  }
}

// ---------- Screens 2 and 3: ledgers and flagging ----------

const COLUMNS = ['Line', 'USSGL', 'Dept', 'Main Acct', 'BPOA', 'EPOA', 'Dr', 'Cr'];

function cell(label, value, className) {
  return h('td', { 'data-label': label, class: className }, value);
}

function ledgerTable(side, title) {
  const lines = expandLines(state.scenario, side);
  if (state.sort !== 'loaded') lines.sort((x, y) => x[state.sort].localeCompare(y[state.sort]) || x.id.localeCompare(y.id));
  const t = totals(lines);
  const rows = lines.map((line) => {
    const flag = state.flags[line.id];
    const open = () => openFlagDialog(line.id);
    return h('tr', { class: flag ? 'flagged' : false, 'data-id': line.id, onclick: open },
      cell('Line', line.id, 'id'),
      cell('USSGL', line.account),
      cell('Dept', line.dept),
      cell('Main Acct', line.mainAccount),
      cell('BPOA', line.bpoa),
      cell('EPOA', line.epoa),
      cell('Dr', line.drcr === 'Dr' ? money.format(line.amount) : '', 'num'),
      cell('Cr', line.drcr === 'Cr' ? money.format(line.amount) : '', 'num'),
      h('td', { class: 'action' },
        h('button', {
          type: 'button',
          class: 'flag',
          'aria-label': flag ? `${line.id} flagged: ${ERROR_TYPES[flag]}. Change` : `Flag ${line.id}`,
        }, flag ? ERROR_TYPES[flag] : 'Flag')));
  });

  return h('section', { class: `ledger ${side}`, 'aria-label': title },
    h('h2', {}, title),
    h('table', {},
      h('thead', {}, h('tr', {}, [...COLUMNS, 'Flag'].map((c) => h('th', { scope: 'col', class: c === 'Dr' || c === 'Cr' ? 'num' : false }, c)))),
      h('tbody', {}, rows),
      h('tfoot', {}, h('tr', {},
        h('th', { scope: 'row', colspan: '6' }, 'Totals'),
        cell('Total Dr', money.format(t.dr), 'num'),
        cell('Total Cr', money.format(t.cr), 'num'),
        h('td', { class: 'spacer' })))));
}

function totalsSummary() {
  const row = (name, side) => {
    const t = totals(expandLines(state.scenario, side));
    return h('tr', {},
      h('th', { scope: 'row' }, name),
      h('td', { class: 'num' }, money.format(t.dr)),
      h('td', { class: 'num' }, money.format(t.cr)),
      h('td', { class: t.difference ? 'num bad' : 'num' }, money.format(Math.abs(t.difference))));
  };
  return h('table', { class: 'summary' },
    h('caption', {}, 'Computed totals'),
    h('thead', {}, h('tr', {}, ['Ledger', 'Debits', 'Credits', 'Difference'].map((c, i) => h('th', { scope: 'col', class: i ? 'num' : false }, c)))),
    h('tbody', {}, row('Legacy', 'legacy'), row('ERP', 'erp')));
}

function accountKey() {
  const entries = Object.entries(state.scenario.accounts).sort();
  return h('details', { class: 'card' },
    h('summary', {}, 'USSGL account titles used here'),
    h('ul', {}, entries.map(([number, a]) => h('li', {}, `${number} ${a.name} `, a.verify && verifyTag()))));
}

function sortControl() {
  const choices = [['loaded', 'As loaded'], ['id', 'Line ID'], ['account', 'USSGL account']];
  return h('label', { class: 'sort' }, 'Sort both ledgers by ',
    h('select', { onchange: (event) => { state.sort = event.target.value; refresh(null, '.sort select'); } },
      choices.map(([value, label]) => h('option', { value, selected: state.sort === value }, label))));
}

function renderLedgers() {
  const count = Object.keys(state.flags).length;
  const tab = (side, label) => h('button', {
    type: 'button',
    'aria-pressed': String(state.side === side),
    onclick: () => { state.side = side; refresh(); },
  }, label);

  show(
    h('h2', { class: 'scenario-title' }, state.scenario.title),
    h('p', {}, state.scenario.description),
    totalsSummary(),
    sortControl(),
    h('div', { class: 'tabs', role: 'group', 'aria-label': 'Ledger shown' }, tab('legacy', 'Legacy'), tab('erp', 'ERP')),
    h('div', { class: 'ledgers', 'data-side': state.side },
      ledgerTable('legacy', 'Legacy ledger'),
      ledgerTable('erp', 'ERP ledger')),
    accountKey(),
    h('div', { class: 'submit-bar' },
      h('p', { 'aria-live': 'polite' }, `${count} line${count === 1 ? '' : 's'} flagged`),
      h('button', { type: 'button', onclick: renderIntro }, 'Instructions'),
      h('button', { type: 'button', class: 'primary', onclick: submit }, 'Submit')));
}

/** Re-renders the ledgers without losing the scroll position or focus. */
function refresh(focusId, focusSelector = '.tabs [aria-pressed="true"]') {
  const y = window.scrollY;
  renderLedgers();
  window.scrollTo(0, y);
  const target = focusId
    ? [...app.querySelectorAll(`tr[data-id="${focusId}"] button`)].find((b) => b.offsetParent)
    : app.querySelector(focusSelector);
  target?.focus({ preventScroll: true });
}

function openFlagDialog(lineId) {
  const current = state.flags[lineId];
  const choose = (type) => {
    if (type) state.flags[lineId] = type;
    else delete state.flags[lineId];
    dialog.close();
    refresh(lineId);
  };
  dialog.replaceChildren(
    h('h2', { id: 'flag-title' }, `What is wrong with ${lineId}?`),
    ...Object.entries(ERROR_TYPES).map(([type, label]) =>
      h('button', { type: 'button', class: 'choice', 'aria-pressed': String(current === type), onclick: () => choose(type) }, label)),
    current ? h('button', { type: 'button', class: 'choice remove', onclick: () => choose(null) }, 'Remove flag') : '',
    h('button', { type: 'button', class: 'choice cancel', onclick: () => dialog.close() }, 'Cancel'));
  dialog.showModal();
}

function submit() {
  if (!Object.keys(state.flags).length && !window.confirm('You have not flagged any lines. Submit anyway?')) return;
  renderResults();
}

// ---------- Screen 4: results ----------

const STATUS = { correct: 'Found', wrong_type: 'Right line, wrong type', missed: 'Missed' };

function describe(line) {
  return `${line.account} ${line.drcr} ${money.format(line.amount)}, Dept ${line.dept}, Main ${line.mainAccount}, BPOA ${line.bpoa}, EPOA ${line.epoa}`;
}

function errorCard(result) {
  const find = (side) => expandLines(state.scenario, side).filter((l) => l.id === result.lineId);
  const erp = find('erp');
  return h('article', { class: `card result ${result.status}` },
    h('p', { class: 'status' }, STATUS[result.status]),
    h('h3', {}, `${result.lineId}: ${ERROR_TYPES[result.type]}`),
    result.status === 'wrong_type' && h('p', {}, `You chose: ${ERROR_TYPES[result.chosen]}.`),
    h('p', { class: 'compare' }, h('strong', {}, 'Legacy: '), describe(find('legacy')[0])),
    h('p', { class: 'compare' }, h('strong', {}, 'ERP: '),
      erp.length ? erp.map(describe).join(' | and again | ') : 'no record'),
    h('p', {}, result.what),
    h('h4', {}, 'Why it matters'),
    h('p', {}, result.why),
    (result.verify || []).map((note) => h('p', { class: 'note' }, verifyTag(), ` ${note}`)));
}

/** Says what the debit and credit totals could not reveal. */
function takeaway() {
  const changesTotals = (e) => e.type === 'missing_record' || e.type === 'duplicate_record';
  const silent = state.scenario.errors.filter((e) => !changesTotals(e)).map((e) => e.lineId);
  const offset = totals(expandLines(state.scenario, 'erp')).difference === 0
    && state.scenario.errors.some(changesTotals);
  if (!silent.length && !offset) return null;
  return h('div', { class: 'card takeaway' },
    h('h3', {}, 'Matching totals do not prove a clean migration'),
    offset && h('p', {}, 'The ERP ledger balanced even though records were missing or repeated, because the errors offset each other.'),
    silent.length > 0 && h('p', {}, `${silent.join(' and ')} could not change the debit and credit totals. Only a line-by-line, attribute-level comparison finds errors like these.`));
}

function renderResults() {
  const score = scoreAttempt(state.flags, state.scenario.errors);
  const listed = state.list.findIndex((s) => s.file === state.file);
  if (listed >= 0) saveBest(state.list[listed].id, score.percent);
  const next = listed >= 0 ? state.list[listed + 1] : null;
  const missed = score.results.filter((r) => r.status === 'missed').length;

  show(
    h('section', { class: 'card score' },
      h('h2', {}, 'Your score'),
      h('p', { class: 'big' }, `${score.points} of ${score.max} (${score.percent}%)`),
      h('p', {}, `Missed errors: ${missed}. False flags: ${score.falseFlags.length}.`)),
    takeaway(),
    h('h2', {}, 'Planted errors'),
    ...score.results.map(errorCard),
    h('h2', {}, 'False flags'),
    score.falseFlags.length
      ? h('div', { class: 'card' },
        h('ul', {}, score.falseFlags.map((f) => h('li', {}, `${f.lineId}: you chose ${ERROR_TYPES[f.chosen]}, but this line matches in both ledgers.`))),
        h('p', {}, 'Why it matters: each false flag is research time spent on a sound record, and a "correction" to it could create a new error.'))
      : h('p', {}, 'None.'),
    // EMAIL SIGNUP PLACEHOLDER: replace the contents of this block with your
    // provider's form. Nothing is collected or sent today.
    h('section', { class: 'card signup', id: 'email-signup' },
      h('h2', {}, 'Get new scenarios'),
      h('p', {}, 'Email signup is coming soon.')),
    h('div', { class: 'actions' },
      next && h('button', { type: 'button', class: 'primary', onclick: () => start(next.file) }, 'Next scenario'),
      listed < 0 && h('button', { type: 'button', class: 'primary', onclick: () => start(state.file) }, 'New random ledger'),
      h('button', { type: 'button', onclick: retry }, 'Try again'),
      h('button', { type: 'button', onclick: renderIntro }, 'Choose a scenario')));
}

/** Same ledger, flags cleared. */
function retry() {
  Object.assign(state, { flags: {}, side: 'legacy' });
  renderLedgers();
}

// ---------- Start ----------

try {
  state.list = (await getJson('scenarios/index.json')).scenarios;
  state.file = state.list[0].file;
  renderIntro();
} catch (error) {
  fail(error);
}
