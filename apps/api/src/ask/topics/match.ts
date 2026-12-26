import {
  BALLS_PER_OVER,
  chaseOf,
  formatOvers,
  OVERS_PER_SIDE,
  runRate,
  WICKETS_PER_SIDE,
} from '@krikbuzz/shared';
import {
  battersByRuns,
  bowlersByWickets,
  figures,
  oversText,
  plural,
  scoreOf,
} from '../../matches/stats';
import {
  asksHowTheyDid,
  batted,
  chosen,
  list,
  notYet,
  one,
  present,
  says,
  type Topic,
} from './topic';

export const toss: Topic = {
  step: 'Checking the toss',
  matches: says(
    /\b(toss|chose|choose|elected|opted)\b|\b(bat|batted|batting|bowl|bowled|bowling|field|fielded|fielding) first\b/,
  ),
  find: (m, q) => {
    const fact = m.toss();
    if (/\btoss\b/.test(q.text) || !/\bfirst\b/.test(q.text)) {
      return { answer: fact.text, facts: [fact], mustName: fact.about };
    }
    const { teams, toss } = m.state.fixture;
    const [first, second] = teams;
    const why =
      toss.chose === 'bat'
        ? 'They won the toss and chose to bat.'
        : `${second.name} won the toss and chose to field.`;
    return { answer: `${first.name} batted first. ${why}`, facts: [fact], mustName: [first.name] };
  },
};

export const standing: Topic = {
  step: 'Lining up both innings',
  matches: says(
    /\b(compar\w*|same stage|this stage|this point|ahead|behind|on top|winning)\b|\bwho( is|s)? leading\b/,
  ),
  find: (m) => {
    const { result, innings } = m.state;
    const scores = innings.map((i) => m.score(i));
    if (result) return { answer: `${result.text}.`, facts: scores };
    const facts = present([m.comparison(), m.chase()]);
    if (facts.length > 0) {
      return { answer: facts.map((f) => f.text).join(' '), facts: [...facts, ...scores] };
    }
    const [score] = scores;
    return { answer: `${score!.text} The other side has not batted yet.`, facts: scores };
  },
};

export const result: Topic = {
  step: 'Checking the result',
  matches: says(
    /\bwho (has |is |are |will |do you think |is going to )*(won|win|wins)\b|\b(will|can|could|going to) .*\bwin\b|\b(chances?|probability|winner|predict\w*|jeet\w*|favou?rites|the favou?rite)\b|\bis (it|the (match|game)) (all )?over\b/,
  ),
  find: (m, q) => {
    const { result } = m.state;
    if (result) {
      const fact = { about: [], text: `Result: ${result.text}.` };
      return { answer: `${result.text}.`, facts: [fact] };
    }
    const now = m.chase() ?? m.score(m.now);
    const aboutTheFuture = !/\b(won|over)\b/.test(q.text);
    return {
      answer: `The match is still on${aboutTheFuture ? ', and I only report what has happened' : ''}. ${now.text}`,
      facts: m.situation(),
      refused: aboutTheFuture,
    };
  },
};

export const whatIsLeft: Topic = {
  step: 'Counting the balls left',
  matches: says(
    /\b(balls?|overs?|deliveries)\b.*\b(left|remain\w*|to go)\b|\b(left|remaining) (balls?|overs?)\b/,
  ),
  find: (m) => {
    if (m.state.result) return { answer: `The match is over: ${m.state.result.text}.`, facts: [] };
    const { legalBalls, batting } = m.now;
    const left = OVERS_PER_SIDE * BALLS_PER_OVER - legalBalls;
    const chase = m.chase();
    return {
      answer: present<string>([
        `There are ${plural(left, 'ball')} left in the ${batting.name} innings, or ${oversText(left)}.`,
        chase?.text,
      ]).join(' '),
      facts: present([chase]),
    };
  },
};

export const theChase: Topic = {
  step: 'Working out the chase',
  matches: says(
    /\b(needs?|needed|required?|target|chas(e|ing)|equation|rrr|chahiye|left to (win|get)|to win)\b/,
  ),
  find: (m) => {
    const fact = m.chase();
    const chase = chaseOf(m.now);
    if (!fact || !chase) {
      const score = m.score(m.now);
      const answer = m.state.result
        ? `The match is over: ${m.state.result.text}.`
        : `This is the first innings, so there is no target yet. ${score.text}`;
      return { answer, facts: [score] };
    }
    return {
      answer: fact.text,
      facts: [fact],
      card: {
        kind: 'stats',
        title: `${m.now.batting.code} chasing ${m.now.target}`,
        items: [
          { label: 'Need', value: String(chase.need) },
          { label: 'Balls', value: String(chase.ballsLeft) },
          { label: 'Required rate', value: String(chase.requiredRate) },
          { label: 'Wickets left', value: String(WICKETS_PER_SIDE - m.now.wickets) },
        ],
      },
    };
  },
};

export const projection: Topic = {
  step: 'Projecting the total',
  matches: says(
    /\b(project\w*|expected|likely|estimated) (score|total|finish)\b|\b(end up|finish) (on|with|at)\b|\bhow (many|much) (runs )?(will|can|could)\b/,
  ),
  find: (m) => {
    const fact = m.projection();
    return fact && { answer: fact.text, facts: [fact] };
  },
};

export const scoringRate: Topic = {
  step: 'Working out the run rate',
  matches: says(/\b(run ?rate|crr|per over|scoring rate)\b/),
  find: (m, q) => {
    const innings = chosen(m, q, 'batting');
    if (innings.length === 0) return notYet(q);
    const rates = innings.map(
      (i) =>
        `${i.batting.name} ${i.closed ? 'scored' : 'are scoring'} at ${runRate(i.runs, i.legalBalls)} an over`,
    );
    return { answer: `${rates.join(', and ')}.`, facts: innings.map((i) => m.score(i)) };
  },
};

export const atTheCrease: Topic = {
  step: 'Seeing who is in the middle',
  matches: says(
    /\b(at the crease|(batting|bowling|playing) (right )?now|currently (batting|bowling|in)|who( is|s| are)? (batting|bowling|in)|on strike|striker|at bat|in the middle|current (batters?|batsm[ae]n|bowler)|kaun (khel|batting|bowling))\b/,
  ),
  find: (m) => {
    const facts = m.atTheCrease();
    return facts.length > 0 ? { answer: facts.map((f) => f.text).join(' '), facts } : null;
  },
};

export const nextIn: Topic = {
  step: 'Checking who is left to bat',
  matches: says(
    /\b(yet to bat|still to bat|left to bat|next (batter|batsman|man|in|to bat)|who( is|s) next|comes? in next|(not|t|yet) (yet )?bat(ted)?|everyone batted)\b/,
  ),
  find: (m, q) => {
    const innings = one(m, q);
    if (!innings) return notYet(q);
    const fact = m.yetToBat(innings);
    return { answer: fact.text, facts: [fact] };
  },
};

export const teamSheets: Topic = {
  step: 'Reading the team sheets',
  matches: says(
    /\b(line ?ups?|playing (eleven|11|xi)|squads?|team sheets?|(which|what) teams|who is playing|who are playing|keepers?|wicket ?keepers?)\b/,
  ),
  find: (m, q) => {
    const { teams, venue } = m.state.fixture;
    const all = m.lineups();
    const facts = q.teams.length === 1 ? all.filter((f) => f.about[0] === q.teams[0]!.name) : all;
    if (/keepers?\b/.test(q.text)) {
      const keepers = teams.map((t) => `${t.keeper} keeps wicket for ${t.name}`);
      return { answer: `${list(keepers)}.`, facts };
    }
    if (/\bteams\b|\bplaying$/.test(q.text)) {
      return { answer: `${teams[0].name} are playing ${teams[1].name} at ${venue}.`, facts };
    }
    return { answer: facts.map((f) => f.text).join(' '), facts };
  },
};

export const venue: Topic = {
  step: 'Checking the venue',
  matches: says(
    /\b(venue|ground|stadium|(which|what) city|where is (it|this)|match kahan)\b|\b(where|kahan)\b.*\b(play\w*|match|game|held|khel\w*)\b/,
  ),
  find: (m) => {
    const fact = m.venue();
    return { answer: fact.text, facts: [fact] };
  },
};

export const recap: Topic = {
  step: 'Going back over the match',
  matches: says(
    /\b(summar\w*|recap|so far|catch (me )?up|did i miss|missed|overview|happening|situation|update me|key moments?|highlights?|kya (hua|chal)|how is (the|this) (match|game)|story)\b/,
  ),
  find: (m) => {
    const innings = m.now;
    const [top] = battersByRuns(innings);
    const [best] = bowlersByWickets(innings);
    const answer = present<string>([
      m.score(innings).text,
      m.chase()?.text,
      top && top.runs > 0 && `${top.name} leads the scoring with ${batted(top)}.`,
      best && best.wickets > 0 && `${best.name} has ${figures(best)} with the ball.`,
    ]).join(' ');
    return {
      answer,
      facts: [
        ...m.situation(),
        ...m.state.innings.flatMap((i) => [
          ...battersByRuns(i)
            .slice(0, 3)
            .map((b) => m.batter(b)),
          ...bowlersByWickets(i)
            .slice(0, 2)
            .map((b) => m.bowler(b)),
        ]),
        ...m.atTheCrease(),
      ],
    };
  },
};

export const scoreboard: Topic = {
  step: 'Reading the scoreboard',
  matches: (q) =>
    q.players.length === 0 &&
    (/\b(score\w*|total|runs?|how much|kitn[ae]|position|doing)\b/.test(q.text) ||
      (q.teams.length > 0 && asksHowTheyDid(q))),
  find: (m, q) => {
    const innings = q.teams.length === 1 || q.innings ? chosen(m, q, 'batting') : [m.now];
    if (innings.length === 0) {
      const now = m.score(m.now);
      return { answer: `${notYet(q).answer} ${now.text}`, facts: [now] };
    }
    const chase = innings.includes(m.now) ? m.chase() : null;
    const facts = present([...innings.map((i) => m.score(i)), chase]);
    const latest = innings.at(-1)!;
    return {
      answer: facts.map((f) => f.text).join(' '),
      facts,
      card: {
        kind: 'stats',
        title: latest.batting.name,
        items: [
          { label: 'Score', value: scoreOf(latest) },
          { label: 'Overs', value: formatOvers(latest.legalBalls) },
          { label: 'Run rate', value: String(runRate(latest.runs, latest.legalBalls)) },
        ],
      },
    };
  },
};
