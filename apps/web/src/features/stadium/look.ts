import type { TeamColour } from '@krikbuzz/shared';
import { tint, type Tint } from './capsules';

/** The same colours as in globals.css, which can't be read from inside a WebGL scene. */
const TEAMS: Record<TeamColour, string> = {
  coral: '#ff6f5b',
  violet: '#8e8bff',
  sky: '#62bfff',
  mint: '#6fd9a4',
  rose: '#ff8fbe',
  lime: '#c3e356',
  teal: '#3ecfc0',
  orange: '#ffa24a',
  gold: '#ffd54a',
};

export const teamHex = (colour: TeamColour) => TEAMS[colour];
export const teamTint = (colour: TeamColour): Tint => tint(TEAMS[colour]);

/** Everything that is different at night. */
export interface Look {
  isNight: boolean;
  /** Behind the canvas, from the top of the sky down to the roofs. */
  sky: string;
  haze: string;
  grass: readonly [string, string];
  /** Between the rope and the stands. */
  edge: string;
  pitch: string;
  lines: string;
  wall: string;
  /** The rows of seats, one light and one dark. */
  steps: readonly [string, string];
  roof: string;
  /** How bright shirts and faces in the stands are. */
  crowd: number;
  shadow: number;
}

/** A sunny afternoon for the light theme. */
export const DAY: Look = {
  isNight: false,
  sky: 'linear-gradient(#7fcdf0, #c9f0fa 42%, #fff0c4 62%)',
  haze: '#e8f3ea',
  grass: ['#8fd9a3', '#7fcd95'],
  edge: '#6dbd85',
  pitch: '#f1dba6',
  lines: '#ffffff',
  wall: '#dad2ff',
  steps: ['#cdc4f7', '#b8adee'],
  roof: '#f6f5f1',
  crowd: 1,
  shadow: 0.2,
};

/** Under the floodlights for the dark one. */
export const NIGHT: Look = {
  isNight: true,
  sky: 'linear-gradient(#0c0c14, #1b1834 45%, #3b3266 66%)',
  haze: '#1b1a2c',
  grass: ['#379a6c', '#2f8a60'],
  edge: '#256d4d',
  pitch: '#e0c794',
  lines: '#f6f5f1',
  wall: '#35324f',
  steps: ['#2c2942', '#211f33'],
  roof: '#17181a',
  crowd: 0.82,
  shadow: 0.34,
};
