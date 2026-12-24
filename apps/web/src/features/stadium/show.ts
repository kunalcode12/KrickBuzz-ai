import {
  currentInnings,
  formatOvers,
  playerInfo,
  type Ball,
  type MatchState,
} from '@krikbuzz/shared';
import type { StoreApi } from 'zustand';
import { useMySide } from '@/features/cheering/cheering';
import { useFloating } from '@/features/cheering/floating';
import { milestoneOf, type Milestone } from '@/features/commentators/event';
import type { LiveData } from '@/features/live/live-data';
import type { LiveStore } from '@/features/live/store';
import { situation } from '@/features/scoreboard/situation';
import type { Tint } from './capsules';
import type { ScreenText } from './ground';
import { teamHex, teamTint } from './look';
import type { Plan } from './plan';
import type { Scene } from './scene';
import { useStadium } from './settings';
import { StadiumSound } from './sound';
import { LIVE_PACE, SECONDS_BETWEEN } from './timing';

/** How long the boards and the big screen shout about a six or a wicket. */
const SHOUT_SECONDS = 1.9;

const INK = '#17181a';
const BUTTER = '#ffd069';
const PAPER: Tint = [1, 1, 1];

const BIG = {
  six: { word: 'Six!', background: BUTTER },
  four: { word: 'Four!', background: '#bff0fa' },
  wicket: { word: 'Out!', background: '#ff6f5b' },
  fifty: { word: 'Fifty!', background: '#8e8bff' },
  hundred: { word: 'Hundred!', background: '#8e8bff' },
} as const;

/** Nobody touched it, so there is no crack of the bat to hear. */
const isMissed = ({ detail, extraType }: Ball) =>
  extraType === 'wide' ||
  extraType === 'bye' ||
  ['left alone', 'missed', 'swung at and missed', 'ducked under'].includes(detail.shot);

/** Which of the two teams of the fixture is batting. */
const battingSide = ({ fixture, innings }: MatchState, number = innings.length): 0 | 1 =>
  innings[number - 1]?.batting.code === fixture.teams[1].code ? 1 : 0;

/**
 * Runs the stadium. It listens to the match and turns what happens there into pictures and noise,
 * and it makes the score wait until a ball has been bowled and hit.
 */
export class Show {
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly undo: (() => void)[];
  private sound: StadiumSound | null = null;
  private isWatched = true;
  private shout: ScreenText['big'] = null;

  constructor(
    private readonly scene: Scene,
    private readonly source: StoreApi<LiveStore>,
  ) {
    const { data } = source.getState();
    if (data) this.update(data, null);
    scene.setCamera(useStadium.getState().camera);
    this.expectBall();
    source.setState({ bowl: this.bowl });

    const listenForSpeech = setInterval(() => this.mix(), 250);
    this.undo = [
      () => source.setState({ bowl: null }),
      () => clearInterval(listenForSpeech),
      source.subscribe((now, before) => {
        if (now.data && now.data !== before.data) this.update(now.data, before.data);
        // A replay that was paused or got another speed starts counting again.
        if (now.pace !== before.pace) this.expectBall();
      }),
      useStadium.subscribe((now, before) => {
        if (now.camera !== before.camera) scene.setCamera(now.camera);
        if (now.hasSound !== before.hasSound) this.turnSound(now.hasSound);
      }),
      useMySide.subscribe(({ side }) => {
        if (side === null) return;
        scene.cheer(side, 0.8);
        this.sound?.applause(1, 0.8);
      }),
      useFloating.subscribe(({ items }, before) => {
        const newest = items.at(-1);
        if (newest && newest.id !== before.items.at(-1)?.id) this.sound?.react(newest.emoji);
      }),
    ];
  }

  /** Nothing is drawn, and nothing has to wait, while the stadium is out of sight. */
  setWatched(isWatched: boolean): void {
    this.isWatched = isWatched;
    if (isWatched) this.scene.start();
    else {
      this.scene.stop();
      this.scene.reset();
      this.land();
    }
  }

  setHidden(isHidden: boolean): void {
    if (isHidden) this.sound?.pause();
    else this.sound?.resume();
  }

  stop(): void {
    for (const undo of this.undo) undo();
    this.forget();
    this.sound?.stop();
    useStadium.setState({ hasSound: false, inTheAir: null });
  }

  /** How fast the clock goes. A paused replay still finishes the ball that is in the air. */
  private get pace(): number {
    const { kind, pace } = this.source.getState();
    return kind === 'live' ? LIVE_PACE : pace || 1;
  }

  private expectBall(): void {
    const isPaused = this.source.getState().pace === 0;
    this.scene.expectBall(isPaused ? Infinity : SECONDS_BETWEEN, this.pace);
  }

  /** Bowls the ball, and says how many milliseconds the score has to wait for it. */
  private readonly bowl = (ball: Ball): number => {
    const { data } = this.source.getState();
    if (!data) return 0;
    const line = data.match.innings[ball.innings - 1]?.batters.find((b) => b.name === ball.batter);
    const milestone = line ? milestoneOf(ball, line.runs + ball.batRuns, line.balls + 1) : null;
    if (!this.isWatched) {
      if (!document.hidden) this.react(ball, milestone, null);
      return 0;
    }

    const { pace } = this;
    const plan = this.scene.bowl(ball, milestone !== null);
    this.expectBall();
    useStadium.setState({ inTheAir: ball.seq });

    const { contact, settled, stumps } = plan;
    if (!isMissed(ball))
      this.later(contact / pace, () => this.sound?.hit(ball.batRuns >= 4 || !!plan.fielder));
    if (stumps) this.later(stumps.at / pace, () => this.sound?.stumps());
    this.later(settled / pace, () => {
      this.land();
      this.react(ball, milestone, plan);
    });
    return (plan.decided * 1000) / pace;
  };

  /** What the crowd, the boards and the big screen make of it. */
  private react(ball: Ball, milestone: Milestone | null, plan: Plan | null): void {
    const { data } = this.source.getState();
    if (!data) return;
    const { scene, sound } = this;
    const batting = battingSide(data.match, ball.innings);
    const bowling = batting === 0 ? 1 : 0;
    const colour = (side: 0 | 1) => teamTint(data.match.fixture.teams[side].colour);

    if (ball.wicket) {
      scene.cheer(bowling, 1);
      const at =
        plan?.fielder && !plan.stumps ? { ...plan.fielder.to, y: 2.5 } : { x: -1, y: 2, z: -5 };
      scene.celebrate(at, [colour(bowling), PAPER], false);
      this.announce('wicket');
      sound?.roar('wicket');
      sound?.drums();
      return;
    }
    if (milestone) {
      scene.cheer(0, 1);
      scene.cheer(1, 0.6);
      scene.celebrate({ x: 0, y: 3, z: 0 }, [colour(batting), PAPER], false);
      this.announce(milestone.mark === 100 ? 'hundred' : 'fifty');
      sound?.roar('six');
      sound?.fanfare();
      return;
    }
    if (ball.batRuns === 6) {
      scene.cheer(batting, 1);
      if (plan) scene.celebrate(plan.path.at(-1)!.to, [colour(batting), PAPER], true);
      this.announce('six');
      sound?.roar('six');
      sound?.drums();
    } else if (ball.batRuns === 4) {
      scene.cheer(batting, 0.75);
      this.announce('four');
      sound?.roar('four');
    } else if (ball.extraType === 'wide' || ball.extraType === 'noball') {
      scene.cheer(batting, 0.3);
      sound?.boo();
    } else if (ball.detail.shot === 'swung at and missed' || ball.detail.shot === 'edged') {
      sound?.roar('gasp');
    } else if (ball.batRuns > 1) {
      scene.cheer(batting, 0.45);
      sound?.roar('murmur');
      sound?.applause(1.3, 0.6);
    } else if (ball.batRuns === 1) {
      sound?.applause(0.8, 0.35);
    }
  }

  private announce(what: keyof typeof BIG): void {
    const { word, background } = BIG[what];
    this.shout = { word, background };
    this.scene.setBoards(
      Array.from({ length: 5 }, () => word),
      background,
      INK,
    );
    this.drawScreen();
    this.later(SHOUT_SECONDS / this.pace, () => {
      this.shout = null;
      this.drawBoards();
      this.drawScreen();
    });
  }

  private update(data: LiveData, before: LiveData | null): void {
    const { scene } = this;
    const { match } = data;
    const { fixture } = match;
    const innings = currentInnings(match);
    const isOtherMatch = fixture !== before?.match.fixture;
    const isOneBallOn = match.lastSeq === (before?.match.lastSeq ?? -1) + 1;
    if (isOtherMatch || innings.number !== before.match.innings.length) {
      const [home, away] = fixture.teams;
      scene.setSides({
        home: teamTint(home.colour),
        away: teamTint(away.colour),
        batting: battingSide(match),
      });
    }
    if (before && match.lastSeq !== before.match.lastSeq && !isOneBallOn) {
      // Somebody jumped to another part of a replay, or the match was loaded again.
      this.forget();
      this.land();
      this.drawBoards();
      scene.reset();
      this.expectBall();
    }
    if (isOtherMatch) this.drawBoards();
    if (match !== before?.match) {
      this.drawScreen();
      const bowler = innings.bowler ? playerInfo(innings.bowler) : null;
      scene.setNext({
        leftHanded: innings.striker !== null && playerInfo(innings.striker).leftHanded,
        leftArm: bowler?.leftArm ?? false,
        style: bowler?.bowls ?? 'pace',
      });
      if (match.result && before && !before.match.result) this.sound?.fanfare();
    }
    if (before && data.cheers !== before.cheers && !isOtherMatch) {
      for (const side of [0, 1] as const) {
        const louder = data.cheers[side] - before.cheers[side];
        if (louder > 0) scene.cheer(side, Math.min(0.75, 0.3 + louder * 0.05));
      }
    }
  }

  private drawBoards(): void {
    const { data } = this.source.getState();
    if (!data || this.shout) return;
    const [home, away] = data.match.fixture.teams;
    this.scene.setBoards(['Krikbuzz Live', home.city, 'Krikbuzz Live', away.city], INK, BUTTER);
  }

  private drawScreen(): void {
    const { data } = this.source.getState();
    if (!data) return;
    const innings = currentInnings(data.match);
    this.scene.setScreen({
      title: `${innings.batting.city}, ${formatOvers(innings.legalBalls)} overs`,
      score: `${innings.runs}/${innings.wickets}`,
      detail: situation(data.match),
      big: this.shout,
      colour: teamHex(innings.batting.colour),
    });
  }

  private turnSound(isOn: boolean): void {
    this.sound?.stop();
    this.sound = isOn ? new StadiumSound() : null;
    this.sound?.resume();
    this.mix();
  }

  private mix(): void {
    const isSpeaking = 'speechSynthesis' in window && window.speechSynthesis.speaking;
    this.sound?.mix(isSpeaking, useStadium.getState().camera === 'stands');
  }

  private land(): void {
    if (useStadium.getState().inTheAir !== null) useStadium.setState({ inTheAir: null });
  }

  private later(seconds: number, act: () => void): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      act();
    }, seconds * 1000);
    this.timers.add(timer);
  }

  private forget(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.shout = null;
  }
}
