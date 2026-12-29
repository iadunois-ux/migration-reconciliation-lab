# Migration Reconciliation Lab

A training tool for federal financial management professionals, published by
N.E.R.D. (Never Ending Research Department). The learner compares a legacy
ledger with its migrated ERP version, flags the broken lines and gets a scored
explanation. All data is fictitious.

Static HTML, CSS and JavaScript. No build step, backend, keys or logins.

## Run it on your computer

Opening `index.html` directly from disk will not work (browsers block the data
loading). Start a local server in this folder, then open http://localhost:8000.

```bash
python3 -m http.server 8000
```

## Test it

Needs Node.js 20 or later. Nothing to install.

```bash
npm test
```

## Publish to GitHub Pages

1. Create a repository on GitHub (public, unless your plan allows Pages on private ones).
2. Upload the **contents** of this folder so `index.html` is at the top level.
3. Go to **Settings > Pages**. Under **Build and deployment**, choose
   **Deploy from a branch**, then branch `main`, folder `/ (root)`, and **Save**.
4. After a minute or two the site is at `https://<your-username>.github.io/<repository>/`.

## What learners get

- 18 written scenarios in three levels, each with an explanation for every error.
- Random practice at each level, so there is always a new ledger (`js/generate.js`).
- Best score per scenario, saved in the learner's own browser only.

It works on a phone, but a computer is recommended: windows at least 1150 pixels
wide show both ledgers side by side.

## Add a scenario

1. Copy `scenarios/scenario-01.json` to a new file and edit it.
2. Add its file name, id, level (1 to 3) and title to `scenarios/index.json`.
3. Run `npm test`.

Rules the tests enforce:

- `expected` holds the totals you intend; they must match the lines.
- The legacy ledger balances, each funding string balances by itself (budgetary
  apart from proprietary), and line IDs are unique.
- `errors` lists exactly the differences between the two ledgers, one per line ID.
- Each difference is one of these:

| `type` | How to plant it in `erp` |
|---|---|
| `wrong_mapping` | change only `account` |
| `wrong_attribute` | change `dept`, `mainAccount`, `bpoa` and/or `epoa` |
| `missing_record` | remove the line |
| `duplicate_record` | repeat the line, identical, with the same `id` |

A changed amount or Dr/Cr side is not one of the four types, so the tests reject it.

A line inherits `defaults` unless it sets its own value. Every account used must
appear in `accounts`; `"verify": true` shows a VERIFY tag beside its title.
Each error needs `what` and `why`; `verify` is an optional list of open points.

## Open VERIFY items

Account titles and normal balances for every account used were checked against
the chart of accounts in the Treasury Financial Manual USSGL supplement
(Bulletin No. 2025-08, FY 2025 and FY 2026). Recheck them when Treasury revises it.

Still open, and tagged VERIFY in the app:

- The points listed under `verify` in the scenario files. Search for `"verify": [`.

Also confirm the Treasury account symbols and periods used (017-1319, 1506, 1804,
1806 and 021-2020). All balances on them are invented.

## Email signup

A placeholder sits on the results screen. Search `EMAIL SIGNUP PLACEHOLDER` in
`js/app.js`. Nothing is collected today.
