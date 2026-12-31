const ids = new Set(['street', 'bay', 'rain', 'drain']);
const next = new Map([
  ['plan', 'ask'],
  ['ask', 'allow'],
  ['allow', 'record'],
  ['record', 'answer'],
]);

const row = (state, summary = '') => ({ state, summary });
const empty = (turn = '') => ({ turn, done: false, rows: {}, count: 0 });

export function canRead(previous, id) {
  if (!previous || previous.done || !ids.has(id)) return false;
  return previous.rows[id]?.state === 'allow' || previous.rows[id]?.state === 'record';
}

function cleanSummary(value) {
  const stripped = (typeof value === 'string' ? value.trim() : '')
    .replace(/https?:\/\/[^\s<>"']{80,}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const chars = Array.from(stripped);
  if (chars.length <= 160) return stripped;
  const cut = chars.slice(0, 159).join('');
  const boundary = cut.lastIndexOf(' ');
  const head = (boundary >= 90 ? cut.slice(0, boundary) : cut).replace(/[,;:\-–—(\s]+$/, '');
  return head + '…';
}

export function advance(previous, event) {
  const current = previous ?? empty();
  const { type, turn, id, summary } = event ?? {};
  if (typeof turn !== 'string' || !turn.trim()) return current;
  // TraceBus issues strictly increasing sN span IDs for the life of the page.
  if (type === 'start') {
    const seq=Number(turn.slice(1));
    if(!/^s(?:0|[1-9][0-9]*)$/.test(turn)||!Number.isSafeInteger(seq))return current;
    return current.turn && seq<=Number(current.turn.slice(1)) ? current : empty(turn);
  }
  if (turn !== current.turn || (current.done && type !== 'withdraw')) return current;

  if (type === 'end') {
    const rows = Object.fromEntries(Object.entries(current.rows).map(([id, entry]) => [
      id, next.has(entry.state) ? row('fail') : entry,
    ]));
    return { ...current, done: true, rows };
  }

  if (!ids.has(id)) return current;
  const state = current.rows[id]?.state;
  let replacement;
  if (type === 'plan' && state === undefined) {
    replacement = row(type);
  } else if (type === 'withdraw' && state !== undefined && state !== 'withdraw') {
    replacement = row(type);
  } else if (next.has(state) && (type === 'deny' || type === 'fail')) {
    replacement = row(type);
  } else if (next.has(state) && next.get(state) === type) {
    if (type === 'answer') {
      const trimmed = cleanSummary(summary);
      if (!trimmed) return current;
      replacement = row(type, trimmed);
    } else {
      replacement = row(type);
    }
  } else {
    return current;
  }

  return {
    ...current,
    rows: { ...current.rows, [id]: replacement },
    count: current.count + Number(type === 'answer') - Number(state === 'answer'),
  };
}
