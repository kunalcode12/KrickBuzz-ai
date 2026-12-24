import type { ClassicStory, ClassicSummary, FixtureTeam, TeamSummary } from '@krikbuzz/shared';
import { battersByRuns, bowlersByWickets, figures } from '../matches/stats';
import ipl2008Final from './matches/ipl-2008-final.json';
import ipl2014Final from './matches/ipl-2014-final.json';
import ipl2016Final from './matches/ipl-2016-final.json';
import ipl2018Final from './matches/ipl-2018-final.json';
import ipl2019Final from './matches/ipl-2019-final.json';
import ipl2020Final from './matches/ipl-2020-final.json';
import ipl2023RcbLsg from './matches/ipl-2023-rcb-lsg.json';
import ipl2025Final from './matches/ipl-2025-final.json';
import ipl2026Final from './matches/ipl-2026-final.json';
import wc2007Final from './matches/wc-2007-final.json';
import wc2007IndEng from './matches/wc-2007-ind-eng.json';
import wc2016Final from './matches/wc-2016-final.json';
import wc2016IndAus from './matches/wc-2016-ind-aus.json';
import wc2022IndPak from './matches/wc-2022-ind-pak.json';
import wc2024Final from './matches/wc-2024-final.json';
import wc2026Final from './matches/wc-2026-final.json';
import wc2026Semi from './matches/wc-2026-semi.json';
import { playMatch, type PlayedMatch } from './recording';
import type { Classic } from './scorebook';

/** Neighbours are never the same competition twice in a row, so the live match keeps changing. */
export const CLASSICS = [
  ipl2019Final,
  wc2024Final,
  ipl2026Final,
  wc2022IndPak,
  ipl2025Final,
  wc2026Final,
  ipl2016Final,
  wc2007Final,
  ipl2018Final,
  wc2026Semi,
  ipl2008Final,
  wc2016Final,
  ipl2020Final,
  wc2016IndAus,
  ipl2014Final,
  wc2007IndEng,
  ipl2023RcbLsg,
] as unknown as Classic[];

export const classicById = (id: string): Classic | undefined => CLASSICS.find((c) => c.id === id);

export const teamSummary = ({ code, name, city, colour }: FixtureTeam): TeamSummary => ({
  code,
  name,
  city,
  colour,
});

export const summaryOf = (classic: Classic): ClassicSummary => ({
  id: classic.id,
  competition: classic.competition,
  title: classic.title,
  date: classic.date,
  venue: classic.venue,
  tagline: classic.tagline,
  stars: classic.stars,
  teams: [teamSummary(classic.teams[0]), teamSummary(classic.teams[1])],
});

const played = new Map<string, PlayedMatch>();

/** The full scorecard of what really happened. Worked out once, the first time somebody asks. */
export function realMatch(classic: Classic): PlayedMatch {
  let match = played.get(classic.id);
  if (!match) {
    match = playMatch(classic, 'replay', Math.random);
    played.set(classic.id, match);
  }
  return match;
}

export function storyOf(classic: Classic): ClassicStory {
  const { innings } = realMatch(classic).state;
  const worm = (i: 0 | 1) => innings[i]!.overs.map((over) => over.total.runs);
  return {
    id: classic.id,
    title: classic.title,
    result: classic.result,
    teams: [innings[0]!.batting.code, innings[1]!.batting.code],
    scores: classic.scores,
    worms: [worm(0), worm(1)],
    heroes: innings.flatMap((side) => {
      const bat = battersByRuns(side)[0]!;
      const ball = bowlersByWickets(side)[0]!;
      return [`${bat.name} ${bat.runs} (${bat.balls})`, `${ball.name} ${figures(ball)}`];
    }),
  };
}
