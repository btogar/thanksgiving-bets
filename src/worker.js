// Thanksgiving bet board: static site + tiny API backed by D1.

const PLAYERS = ['annie', 'maddie', 'mary', 'brady', 'joe', 'ryan', 'noreen'];
const BABIES = ['Patrick', 'James', 'George', 'Cora Marie'];
const GROWNUPS = ['Annie', 'Maddie', 'Mary', 'Brady', 'Joe', 'Ryan', 'Noreen', 'Someone else'];
const YN = ['Yes', 'No'];

const BETS = [
  { id: 'pregnancy', emoji: '🤰', q: 'Does someone announce a pregnancy?', options: ['Yes', 'No way'] },
  { id: 'jb', emoji: '🚨', q: 'Does JB get in trouble?', options: YN },
  { id: 'drunk', emoji: '🥴', q: 'Does someone get drunk?', options: YN },
  { id: 'andrew', emoji: '🤢', q: 'Does Andrew vomit?', options: YN },
  { id: 'troy', emoji: '🥂', q: 'Does Troy make a toast at the table?', options: YN },
  { id: 'blowout', emoji: '💩', q: 'Which baby has the first blowout?', options: [...BABIES, 'Nobody (a miracle)'] },
  { id: 'firstnap', emoji: '😴', q: 'First grown-up asleep after the meal?', options: GROWNUPS },
  { id: 'napcount', emoji: '🛋️', q: 'How many grown-ups end up napping?', options: ['0 to 2', '3 to 5', '6 or more'] },
  { id: 'firstcry', emoji: '😭', q: 'First baby to melt down at the table?', options: [...BABIES, 'All angels'] },
  { id: 'babysleep', emoji: '🍼', q: 'Which baby falls asleep first?', options: BABIES },
  { id: 'late', emoji: '⏰', q: 'When does the food actually hit the table?', options: ['On time', '15 to 45 min late', '45+ min late'] },
  { id: 'headcount', emoji: '🪑', q: 'Final headcount at the meal?', options: ['Under 30', 'Exactly 30', 'Over 30'] },
  { id: 'spill', emoji: '🍷', q: 'First spill of the day?', options: ['Wine', 'Gravy', "A kid's cup", 'Nothing spills'] },
  { id: 'dry', emoji: '🦃', q: 'Does anyone call the turkey dry out loud?', options: YN },
  { id: 'politics', emoji: '🗳️', q: 'Do politics come up before pie?', options: YN },
  { id: 'break', emoji: '🍽️', q: 'Does a plate or glass break?', options: YN },
  { id: 'pie', emoji: '🥧', q: 'Which pie runs out first?', options: ['Pumpkin', 'Apple', 'Pecan', 'Something else'] },
  { id: 'pants', emoji: '👖', q: 'Does someone unbutton their pants at the table?', options: YN },
  { id: 'photo', emoji: '📸', q: 'Family photo: all four babies looking at the camera?', options: ['Yes', 'Not a chance'] },
  { id: 'tv', emoji: '🏈', q: 'Does someone yell at the TV during football?', options: YN },
  { id: 'dishes', emoji: '🧽', q: 'Who gets stuck doing the most dishes?', options: GROWNUPS },
];

const TIEBREAK = { id: 'tiebreak', emoji: '🎯', q: 'Tiebreaker: total baby blowouts today (closest wins)' };

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

async function allBets(db) {
  const { results } = await db.prepare('SELECT id, emoji, q, options FROM custom_bets ORDER BY created_at').all();
  const custom = results.map((r) => ({ id: r.id, emoji: r.emoji, q: r.q, options: JSON.parse(r.options), custom: true }));
  return [...BETS, ...custom];
}

async function getSetting(db, key) {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
  return row ? row.value : null;
}

async function state(db) {
  const [bets, picks, results, locked] = await Promise.all([
    allBets(db),
    db.prepare('SELECT player, bet_id, choice FROM picks').all(),
    db.prepare('SELECT bet_id, choice FROM results').all(),
    getSetting(db, 'locked'),
  ]);
  return {
    players: PLAYERS,
    bets,
    tiebreak: TIEBREAK,
    picks: picks.results,
    results: Object.fromEntries(results.results.map((r) => [r.bet_id, r.choice])),
    locked: locked === '1',
    buyIn: 5,
  };
}

async function handlePick(db, body) {
  const player = String(body.player || '').toLowerCase();
  const betId = String(body.betId || '');
  let choice = body.choice;
  if (!PLAYERS.includes(player)) return json({ error: 'Pick who you are first.' }, 400);
  if ((await getSetting(db, 'locked')) === '1') return json({ error: 'Bets are locked.' }, 403);

  if (betId === TIEBREAK.id) {
    const n = Number(choice);
    if (!Number.isInteger(n) || n < 0 || n > 99) return json({ error: 'Enter a number from 0 to 99.' }, 400);
    choice = String(n);
  } else {
    const bet = (await allBets(db)).find((b) => b.id === betId);
    if (!bet) return json({ error: 'That bet does not exist.' }, 404);
    if (!bet.options.includes(choice)) return json({ error: 'Not an option.' }, 400);
    const settled = await db.prepare('SELECT 1 FROM results WHERE bet_id = ?').bind(betId).first();
    if (settled) return json({ error: 'That one is already settled.' }, 403);
  }

  await db
    .prepare(
      'INSERT INTO picks (player, bet_id, choice, updated_at) VALUES (?, ?, ?, ?) ' +
        'ON CONFLICT(player, bet_id) DO UPDATE SET choice = excluded.choice, updated_at = excluded.updated_at'
    )
    .bind(player, betId, choice, new Date().toISOString())
    .run();
  return json(await state(db));
}

async function handleAdmin(db, body) {
  const pin = await getSetting(db, 'pin');
  if (!pin || String(body.pin || '') !== pin) return json({ error: 'Wrong PIN.' }, 401);
  const action = body.action;

  if (action === 'check') {
    // PIN check only
  } else if (action === 'lock' || action === 'unlock') {
    await db
      .prepare("INSERT INTO settings (key, value) VALUES ('locked', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind(action === 'lock' ? '1' : '0')
      .run();
  } else if (action === 'settle') {
    const betId = String(body.betId || '');
    if (betId === TIEBREAK.id) {
      const n = Number(body.choice);
      if (!Number.isInteger(n) || n < 0 || n > 99) return json({ error: 'Enter a number from 0 to 99.' }, 400);
      body.choice = String(n);
    } else {
      const bet = (await allBets(db)).find((b) => b.id === betId);
      if (!bet || !bet.options.includes(body.choice)) return json({ error: 'Not an option.' }, 400);
    }
    await db
      .prepare('INSERT INTO results (bet_id, choice) VALUES (?, ?) ON CONFLICT(bet_id) DO UPDATE SET choice = excluded.choice')
      .bind(betId, body.choice)
      .run();
  } else if (action === 'unsettle') {
    await db.prepare('DELETE FROM results WHERE bet_id = ?').bind(String(body.betId || '')).run();
  } else if (action === 'addBet') {
    const q = String(body.q || '').trim().slice(0, 140);
    const emoji = String(body.emoji || '🎲').trim().slice(0, 8) || '🎲';
    const options = [...new Set((body.options || []).map((o) => String(o).trim().slice(0, 40)).filter(Boolean))];
    if (!q || options.length < 2 || options.length > 10) return json({ error: 'Need a question and 2 to 10 options.' }, 400);
    await db
      .prepare('INSERT INTO custom_bets (id, emoji, q, options, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind('c_' + crypto.randomUUID().slice(0, 8), emoji, q, JSON.stringify(options), new Date().toISOString())
      .run();
  } else if (action === 'removeBet') {
    const betId = String(body.betId || '');
    if (!betId.startsWith('c_')) return json({ error: 'Only added bets can be removed.' }, 400);
    await db.batch([
      db.prepare('DELETE FROM custom_bets WHERE id = ?').bind(betId),
      db.prepare('DELETE FROM picks WHERE bet_id = ?').bind(betId),
      db.prepare('DELETE FROM results WHERE bet_id = ?').bind(betId),
    ]);
  } else {
    return json({ error: 'Unknown action.' }, 400);
  }
  return json(await state(db));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      if (url.pathname === '/api/state' && request.method === 'GET') return json(await state(env.DB));
      if (request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        if (url.pathname === '/api/pick') return handlePick(env.DB, body);
        if (url.pathname === '/api/admin') return handleAdmin(env.DB, body);
      }
      return json({ error: 'Not found' }, 404);
    } catch (err) {
      return json({ error: 'Something broke: ' + err.message }, 500);
    }
  },
};
