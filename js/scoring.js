// Scoring: +1 for flagging a broken line, +1 more for the right error type,
// -1 for each false flag. The score never drops below zero.

/**
 * @param {Object<string,string>} flags  lineId -> chosen error type
 * @param {{lineId:string,type:string}[]} errors  the answer key
 */
export function scoreAttempt(flags, errors) {
  const results = errors.map((error) => {
    const chosen = Object.hasOwn(flags, error.lineId) ? flags[error.lineId] : null;
    let status = 'missed';
    if (chosen) status = chosen === error.type ? 'correct' : 'wrong_type';
    return { ...error, chosen, status };
  });

  const broken = new Set(errors.map((e) => e.lineId));
  const falseFlags = Object.entries(flags)
    .filter(([lineId]) => !broken.has(lineId))
    .map(([lineId, chosen]) => ({ lineId, chosen }));

  const found = results.filter((r) => r.status !== 'missed').length;
  const rightType = results.filter((r) => r.status === 'correct').length;
  const points = Math.max(0, found + rightType - falseFlags.length);
  const max = errors.length * 2;

  return { points, max, percent: max ? Math.round((points / max) * 100) : 0, results, falseFlags };
}
