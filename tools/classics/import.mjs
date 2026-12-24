/**
 * Turns scorecards from cricsheet.org into the files the API plays from:
 *
 *   apps/api/src/classics/matches/*.json  every ball of the matches listed in matches.mjs
 *   apps/api/src/classics/skills.json     how good each player is, from all of their T20 matches
 *   apps/api/src/classics/almanac.json    records for the fact checker in the chat
 *
 * Download "Indian Premier League" and "T20 internationals" (men, JSON) from
 * https://cricsheet.org/downloads/, unzip them into folders called `ipl` and `t20s`, and run
 *
 *   npx tsx tools/classics/import.mjs path/to/the/folder
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyDelivery,
  currentInnings,
  formatOvers,
  replay,
  runRate,
  startInnings,
  SUBSTITUTE,
  surname,
} from '../../packages/shared/src/index.ts';
import { deliveriesOf, writeBall } from '../../apps/api/src/classics/scorebook.ts';
import { MATCHES } from './matches.mjs';

const source = process.argv[2];
if (!source) throw new Error('Say where the unzipped folders "ipl" and "t20s" are');
const root = join(import.meta.dirname, '../..');
const target = join(root, 'apps/api/src/classics');
const PLAYERS = JSON.parse(readFileSync(join(import.meta.dirname, 'players.json'), 'utf8'));

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const save = (file, value) =>
  writeFileSync(join(target, file), JSON.stringify(value, null, 2) + '\n');
const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);

/* ------------------------------------------------------------------ The matches */

const KINDS = { 'caught and bowled': 'caught' };
const EXTRAS = { wides: 'wide', noballs: 'noball', byes: 'bye', legbyes: 'legbye' };

function importMatch(match) {
  const { info, innings } = read(join(source, `${match.file}.json`));
  const nameOf = (name) => {
    const known = PLAYERS[info.registry.people[name]];
    if (!known) throw new Error(`${match.id}: who is ${name}?`);
    return known;
  };
  const lookOf = Object.fromEntries(match.teams.map((team) => [team.name, team]));

  const teams = innings.map(({ team, overs }) => {
    const balls = overs.flatMap((over) => over.deliveries);
    const batted = [...new Set(balls.flatMap((ball) => [ball.batter, ball.non_striker]))];
    const rest = info.players[team].filter((name) => !batted.includes(name));
    if (!lookOf[team]) throw new Error(`${match.id}: ${team} is not described in matches.mjs`);
    return { ...lookOf[team], lineup: [...batted, ...rest].map(nameOf) };
  });

  const wicketOf = (ball, bowling) => {
    const [wicket, second] = ball.wickets ?? [];
    if (!wicket) return null;
    if (second) throw new Error(`${match.id}: two wickets with one ball`);
    const [fielder] = wicket.fielders ?? [];
    const by =
      wicket.kind === 'caught and bowled'
        ? nameOf(ball.bowler)
        : fielder && (fielder.substitute ? SUBSTITUTE : nameOf(fielder.name));
    if (by && by !== SUBSTITUTE && !bowling.lineup.includes(by)) throw new Error(`${by} fielded?`);
    return {
      kind: KINDS[wicket.kind] ?? wicket.kind,
      player: nameOf(wicket.player_out),
      ...(by && { fielder: by }),
    };
  };

  let toWin = null;
  const written = innings.map(({ overs }, i) => {
    const [batting, bowling] = i === 0 ? teams : [teams[1], teams[0]];
    let state = startInnings(i + 1, batting, bowling, toWin);
    const lines = overs.map(({ over, deliveries }, o) => {
      const next = overs[o + 1]?.deliveries[0];
      const labels = deliveries.map((ball, b) => {
        const kinds = Object.keys(ball.extras ?? {});
        if (kinds.length > 1) throw new Error(`${match.id}: ${kinds.join(' and ')} together`);
        const delivery = {
          fixture: 1,
          innings: i + 1,
          over,
          ball: (state.legalBalls % 6) + 1,
          batter: nameOf(ball.batter),
          nonStriker: nameOf(ball.non_striker),
          bowler: nameOf(ball.bowler),
          batRuns: ball.runs.batter,
          extras: ball.runs.extras,
          extraType: EXTRAS[kinds[0]] ?? null,
          wicket: wicketOf(ball, bowling),
          detail: {},
        };
        // Whoever really faces the next ball tells us whether the batters crossed on this one.
        const facesNext = deliveries[b + 1] ?? next;
        let after = applyDelivery(state, delivery);
        if (facesNext && nameOf(facesNext.batter) !== after.striker) {
          delivery.detail.crossed = true;
          after = applyDelivery(state, delivery);
          if (nameOf(facesNext.batter) !== after.striker) {
            throw new Error(`${match.id}: ${over}.${b + 1}, who is on strike?`);
          }
        }
        state = after;
        return writeBall(delivery);
      });
      const bowlers = new Set(deliveries.map((ball) => ball.bowler));
      if (bowlers.size > 1) throw new Error(`${match.id}: over ${over} has two bowlers`);
      if (!state.overs.at(-1).complete && !state.closed) {
        console.warn(`${match.id}: over ${over} is short`);
      }
      return `${surname(nameOf(deliveries[0].bowler))}: ${labels.join(', ')}`;
    });
    toWin = state.runs + 1;
    return { lines, state };
  });

  const [winner] = match.teams.filter((team) => team.name === info.outcome.winner);
  const tossWinner = match.teams.find((team) => team.name === info.toss.winner);
  const classic = {
    id: match.id,
    competition: match.competition,
    title: match.title,
    date: info.dates[0],
    venue: match.venue,
    tagline: match.tagline,
    stars: match.stars,
    toss: { wonBy: tossWinner.code, chose: info.toss.decision },
    teams,
    scores: written.map(({ state }) => ({
      runs: state.runs,
      wickets: state.wickets,
      overs: formatOvers(state.legalBalls),
      legalBalls: state.legalBalls,
      runRate: runRate(state.runs, state.legalBalls),
    })),
    result: '',
    innings: written.map(({ lines }) => lines),
  };

  // Play it from the file that was just made, and compare the end with the real one.
  const fixture = { matchId: 'check', number: 1, teams, toss: classic.toss };
  const balls = deliveriesOf(classic, 1).map((ball, seq) => ({ ...ball, seq: seq + 1 }));
  const played = replay(fixture, balls);
  const { runs, wickets } = info.outcome.by;
  const real = runs
    ? `${winner.name} won by ${runs} run${runs === 1 ? '' : 's'}`
    : `${winner.name} won by ${wickets} wicket${wickets === 1 ? '' : 's'}`;
  const totals = innings.map(({ overs }) =>
    sum(overs.flatMap((over) => over.deliveries.map((ball) => ball.runs.total))),
  );
  if (played.result?.text !== real)
    throw new Error(`${match.id}: ${played.result?.text}, not ${real}`);
  if (played.innings.some((side, i) => side.runs !== totals[i]))
    throw new Error(`${match.id}: runs`);
  if (balls.length !== sum(innings.flatMap((i) => i.overs.map((o) => o.deliveries.length)))) {
    throw new Error(`${match.id}: lost a ball`);
  }
  for (const star of match.stars) {
    if (!teams.some((team) => team.lineup.includes(star))) throw new Error(`${star} did not play`);
  }
  classic.result = real;
  save(`matches/${match.id}.json`, classic);

  const last = currentInnings(played);
  const facts = played.innings.map((side) => {
    const best = side.batters.toSorted((a, b) => b.runs - a.runs)[0];
    return `${side.batting.code} ${side.runs}/${side.wickets} (${formatOvers(side.legalBalls)}), ${best.name} ${best.runs} (${best.balls})`;
  });
  console.log(`${match.id}: ${facts.join('; ')}; ${real}; last over ${last.overs.at(-1).runs}`);
  return classic;
}

/* ------------------------------------------------------------------ Every T20 of every player */

const emptyRecord = () => ({
  matches: 0,
  runs: 0,
  balls: 0,
  outs: 0,
  best: 0,
  bestNotOut: false,
  fifties: 0,
  hundreds: 0,
  fours: 0,
  sixes: 0,
  positions: [],
  bowled: 0,
  conceded: 0,
  wickets: 0,
  bestBowling: [0, 0],
  fiveWickets: 0,
});

/** record.get('ipl').get(id) */
const records = { ipl: new Map(), t20i: new Map(), worldcup: new Map() };
const names = new Map();
const titles = { ipl: {}, worldcup: {} };
const latest = { ipl: '', t20i: '' };

const NOT_THE_BOWLER = new Set(['run out', 'retired hurt', 'retired out', 'obstructing the field']);
const isWorldCup = (info) =>
  /^(ICC )?(Men's )?(World Twenty20|World T20|T20 World Cup)$/i.test(info.event?.name ?? '') ||
  /^ICC Men's T20 World Cup$/i.test(info.event?.name ?? '');

function addMatch(file, kind) {
  const { info, innings } = read(file);
  if (info.gender !== 'male') return;
  const ids = info.registry.people;
  const books = [records[kind], ...(kind === 't20i' && isWorldCup(info) ? [records.worldcup] : [])];
  latest[kind] = latest[kind] > info.dates.at(-1) ? latest[kind] : info.dates.at(-1);
  if (info.event?.stage === 'Final' && info.outcome.winner) {
    const year = info.dates[0].slice(0, 4);
    const final = {
      winner: info.outcome.winner,
      loser: info.teams.find((team) => team !== info.outcome.winner),
      by: info.outcome.by ?? null,
    };
    if (kind === 'ipl') titles.ipl[year] = final;
    else if (isWorldCup(info)) titles.worldcup[year] = final;
  }

  const lines = new Map();
  const lineOf = (name) => {
    const id = ids[name];
    if (!lines.has(id)) {
      names.set(id, PLAYERS[id] ?? name);
      lines.set(id, {
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        batted: false,
        bowled: 0,
        conceded: 0,
        wickets: 0,
      });
    }
    return lines.get(id);
  };
  for (const name of Object.values(info.players).flat()) lineOf(name);

  for (const { overs, super_over: superOver } of innings) {
    if (superOver) continue;
    let position = 0;
    const seen = new Set();
    for (const ball of overs.flatMap((over) => over.deliveries)) {
      for (const name of [ball.batter, ball.non_striker]) {
        if (seen.has(name)) continue;
        seen.add(name);
        const line = lineOf(name);
        line.batted = true;
        line.position = ++position;
      }
      const batter = lineOf(ball.batter);
      const bowler = lineOf(ball.bowler);
      const { wides = 0, noballs = 0 } = ball.extras ?? {};
      batter.runs += ball.runs.batter;
      if (!wides) batter.balls++;
      if (ball.runs.batter === 4 && !ball.runs.non_boundary) batter.fours++;
      if (ball.runs.batter === 6 && !ball.runs.non_boundary) batter.sixes++;
      if (!wides && !noballs) bowler.bowled++;
      bowler.conceded += ball.runs.batter + wides + noballs;
      for (const wicket of ball.wickets ?? []) {
        if (wicket.kind !== 'retired hurt') lineOf(wicket.player_out).out = true;
        if (!NOT_THE_BOWLER.has(wicket.kind)) bowler.wickets++;
      }
    }
  }

  for (const book of books) {
    for (const [id, line] of lines) {
      if (!book.has(id)) book.set(id, emptyRecord());
      const record = book.get(id);
      record.matches++;
      record.runs += line.runs;
      record.balls += line.balls;
      record.fours += line.fours;
      record.sixes += line.sixes;
      record.bowled += line.bowled;
      record.conceded += line.conceded;
      record.wickets += line.wickets;
      if (line.batted) {
        record.positions.push(line.position);
        if (line.out) record.outs++;
        if (line.runs > record.best || (line.runs === record.best && !line.out)) {
          record.best = line.runs;
          record.bestNotOut = !line.out;
        }
        if (line.runs >= 100) record.hundreds++;
        else if (line.runs >= 50) record.fifties++;
      }
      const [w, r] = record.bestBowling;
      if (
        line.bowled &&
        (line.wickets > w || (line.wickets === w && line.conceded < r) || !record.bowledBefore)
      ) {
        record.bestBowling = [line.wickets, line.conceded];
        record.bowledBefore = true;
      }
      if (line.wickets >= 5) record.fiveWickets++;
    }
  }
}

/* ------------------------------------------------------------------ Skills */

const clamp = (n, low, high) => Math.round(Math.min(high, Math.max(low, n)));

/** What to expect from somebody who bats at this position, before looking at their record. */
const POSITION_SKILL = [72, 72, 72, 69, 66, 61, 54, 41, 28, 18, 12, 10];

/**
 * Batting and bowling from 0 to 100. A few good matches prove little, so everybody starts from
 * what is usual for their place in the side and moves towards their own record as it grows.
 */
function skillsOf(id, bowledInClassic) {
  const all = [records.ipl.get(id), records.t20i.get(id)].filter(Boolean);
  const total = (key) => sum(all.map((record) => record[key]));
  const [runs, balls, outs] = [total('runs'), total('balls'), total('outs')];
  const positions = all.flatMap((record) => record.positions).sort((a, b) => a - b);
  const usual = POSITION_SKILL[(positions[Math.floor(positions.length / 2)] ?? 9) - 1] ?? 10;
  const batted = balls ? 63 + 85 * (runs / balls - 1.3) + 480 * (0.05 - outs / balls) : usual;
  const batting = (usual * 150 + batted * balls) / (150 + balls);

  const [bowled, conceded, wickets] = [total('bowled'), total('conceded'), total('wickets')];
  const bowls = bowledInClassic || bowled / total('matches') >= 6;
  const did = bowled ? 69 + 42 * (1.35 - conceded / bowled) + 420 * (wickets / bowled - 0.048) : 60;
  const bowling = bowls ? clamp((62 * 120 + did * bowled) / (120 + bowled), 40, 92) : 0;
  return [clamp(batting, 5, 92), bowling];
}

/* ------------------------------------------------------------------ Records */

const round = (n) => Math.round(n * 100) / 100;

function publicRecord(record) {
  if (!record) return undefined;
  const out = { matches: record.matches };
  if (record.balls) {
    Object.assign(out, {
      runs: record.runs,
      balls: record.balls,
      highest: `${record.best}${record.bestNotOut ? '*' : ''}`,
      ...(record.outs && { average: round(record.runs / record.outs) }),
      strikeRate: round((100 * record.runs) / record.balls),
      fifties: record.fifties,
      hundreds: record.hundreds,
      fours: record.fours,
      sixes: record.sixes,
    });
  }
  if (record.bowled) {
    Object.assign(out, {
      wickets: record.wickets,
      economy: round((6 * record.conceded) / record.bowled),
      best: record.bestBowling.join('/'),
    });
  }
  return out;
}

const LEADERS = 10;

function leadersOf(book) {
  const top = (value, enough = () => true) =>
    [...book]
      .filter(([, record]) => enough(record))
      .toSorted((a, b) => value(b[1]) - value(a[1]))
      .slice(0, LEADERS);
  const table = (key) => top((r) => r[key]).map(([id, r]) => [names.get(id), r[key]]);
  return {
    runs: table('runs'),
    wickets: table('wickets'),
    sixes: table('sixes'),
    fours: table('fours'),
    hundreds: table('hundreds'),
    matches: table('matches'),
    highest: top((r) => r.best).map(([id, r]) => [
      names.get(id),
      `${r.best}${r.bestNotOut ? '*' : ''}`,
    ]),
    bestBowling: top((r) => r.bestBowling[0] * 1000 - r.bestBowling[1]).map(([id, r]) => [
      names.get(id),
      r.bestBowling.join('/'),
    ]),
  };
}

/* ------------------------------------------------------------------ Run */

const started = Date.now();
const classics = MATCHES.map(importMatch);

for (const [kind, folder] of [
  ['ipl', 'ipl'],
  ['t20i', 't20s'],
]) {
  for (const file of readdirSync(join(source, folder))) {
    if (file.endsWith('.json')) addMatch(join(source, folder, file), kind);
  }
}

const bowledInClassic = new Set(
  classics.flatMap((classic) =>
    classic.innings.flatMap((overs, i) => {
      const { lineup } = classic.teams[i === 0 ? 1 : 0];
      return overs.map((line) => lineup.find((name) => surname(name) === line.split(': ')[0]));
    }),
  ),
);
const players = Object.entries(PLAYERS).toSorted((a, b) => a[1].localeCompare(b[1]));
const skills = Object.fromEntries(
  players.map(([id, name]) => [name, skillsOf(id, bowledInClassic.has(name))]),
);
writeFileSync(
  join(target, 'skills.json'),
  `{\n${Object.entries(skills)
    .map(([name, pair]) => `  ${JSON.stringify(name)}: [${pair.join(', ')}]`)
    .join(',\n')}\n}\n`,
);

const almanac = {
  upTo: { ipl: latest.ipl, t20i: latest.t20i },
  titles,
  leaders: {
    ipl: leadersOf(records.ipl),
    t20i: leadersOf(records.t20i),
    worldcup: leadersOf(records.worldcup),
  },
  players: Object.fromEntries(
    players.map(([id, name]) => [
      name,
      {
        ipl: publicRecord(records.ipl.get(id)),
        t20i: publicRecord(records.t20i.get(id)),
        worldcup: publicRecord(records.worldcup.get(id)),
      },
    ]),
  ),
};
writeFileSync(join(target, 'almanac.json'), JSON.stringify(almanac) + '\n');
console.log(`Done in ${Math.round((Date.now() - started) / 1000)} s, records up to`, latest);
