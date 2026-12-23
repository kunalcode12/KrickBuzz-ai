import type { FixtureTeam, TeamColour } from '@krikbuzz/shared';

/*
 * Every team and player is made up. That is deliberate: an AI model already "knows" things about
 * real cricketers, and could slip a real career stat into an answer about our simulated match.
 */

export type BowlingStyle = 'pace' | 'spin';

export interface Player {
  name: string;
  /** Skill from 0 to 100. */
  batting: number;
  /** Zero means the player never bowls. */
  bowling: number;
  style: BowlingStyle;
  keeper: boolean;
}

export interface Club {
  code: string;
  name: string;
  city: string;
  ground: string;
  colour: TeamColour;
  players: Player[];
}

const bat = (name: string, batting: number): Player => ({
  name,
  batting,
  bowling: 0,
  style: 'pace',
  keeper: false,
});
const keeper = (name: string, batting: number): Player => ({ ...bat(name, batting), keeper: true });
const bowler = (name: string, batting: number, bowling: number, style: BowlingStyle): Player => ({
  name,
  batting,
  bowling,
  style,
  keeper: false,
});

/** Players are listed in batting order. Each side has six bowling options. */
export const CLUBS: Club[] = [
  {
    code: 'KOK',
    name: 'Kochi Krakens',
    city: 'Kochi',
    ground: 'Harbour Ground, Kochi',
    colour: 'violet',
    players: [
      bat('Aarav Menon', 78),
      bat('Dev Pillai', 72),
      bat('Rohan Varkey', 80),
      bat('Nikhil Nambiar', 70),
      keeper('Unni Raghavan', 68),
      bowler('Joel Kurian', 64, 62, 'pace'),
      bowler('Sajan Kuruvilla', 55, 66, 'spin'),
      bowler('Adil Rahman', 34, 72, 'spin'),
      bowler('Vivek Warrier', 26, 82, 'pace'),
      bowler('Kiran Dasan', 18, 74, 'pace'),
      bowler('Basil Chacko', 10, 76, 'pace'),
    ],
  },
  {
    code: 'JAC',
    name: 'Jaipur Jackals',
    city: 'Jaipur',
    ground: 'Amber Road Oval, Jaipur',
    colour: 'coral',
    players: [
      bat('Manav Meena', 70),
      bat('Arjun Shekhawat', 76),
      bat('Veer Rathore', 84),
      bat('Kabir Solanki', 72),
      keeper('Harsh Choudhary', 66),
      bowler('Ishaan Purohit', 62, 60, 'spin'),
      bowler('Yash Bhati', 52, 68, 'pace'),
      bowler('Rudra Gehlot', 30, 76, 'pace'),
      bowler('Lakshya Saini', 22, 78, 'spin'),
      bowler('Tanmay Vyas', 16, 72, 'pace'),
      bowler('Samar Khangarot', 8, 80, 'pace'),
    ],
  },
  {
    code: 'PUN',
    name: 'Pune Peacocks',
    city: 'Pune',
    ground: 'Mula River Ground, Pune',
    colour: 'sky',
    players: [
      bat('Soham Joglekar', 77),
      bat('Nachiket Deo', 74),
      bat('Atharva Gokhale', 79),
      bat('Siddhesh Phadke', 69),
      keeper('Chinmay Bapat', 71),
      bowler('Varad Pendse', 60, 64, 'spin'),
      bowler('Tejas Shirke', 50, 70, 'pace'),
      bowler('Parth Kadam', 32, 73, 'pace'),
      bowler('Ninad Salvi', 24, 79, 'spin'),
      bowler('Kedar Mohite', 14, 75, 'pace'),
      bowler('Rugved Jagdale', 9, 77, 'pace'),
    ],
  },
  {
    code: 'HOW',
    name: 'Howrah Hawks',
    city: 'Howrah',
    ground: 'Bridge End Stadium, Howrah',
    colour: 'mint',
    players: [
      bat('Arko Lahiri', 75),
      bat('Sourish Sengupta', 73),
      bat('Debayan Mitra', 81),
      bat('Anirban Kundu', 70),
      keeper('Ritwik Haldar', 67),
      bowler('Tamal Adhikari', 61, 63, 'pace'),
      bowler('Subho Pramanik', 54, 67, 'spin'),
      bowler('Neel Santra', 28, 75, 'spin'),
      bowler('Rajat Bhowmik', 20, 80, 'pace'),
      bowler('Dipto Majhi', 15, 71, 'pace'),
      bowler('Jishnu Sarkar', 7, 78, 'pace'),
    ],
  },
  {
    code: 'LUD',
    name: 'Ludhiana Leopards',
    city: 'Ludhiana',
    ground: 'Canal View Oval, Ludhiana',
    colour: 'orange',
    players: [
      bat('Gurnoor Dhaliwal', 82),
      bat('Jasraj Sandhu', 71),
      bat('Fateh Brar', 76),
      bat('Ranvir Toor', 74),
      keeper('Angad Sekhon', 65),
      bowler('Zorawar Aulakh', 66, 58, 'pace'),
      bowler('Nihal Virk', 53, 69, 'pace'),
      bowler('Manvir Cheema', 33, 74, 'spin'),
      bowler('Tegbir Mangat', 21, 81, 'pace'),
      bowler('Arjan Grewal', 12, 73, 'pace'),
      bowler('Sukhraj Bains', 8, 75, 'spin'),
    ],
  },
  {
    code: 'SUR',
    name: 'Surat Sabres',
    city: 'Surat',
    ground: 'Tapi Park, Surat',
    colour: 'rose',
    players: [
      bat('Dhruvin Desai', 74),
      bat('Smit Vaghela', 78),
      bat('Jainam Kothari', 77),
      bat('Mihir Zaveri', 68),
      keeper('Harshil Trivedi', 72),
      bowler('Yug Parekh', 63, 61, 'spin'),
      bowler('Darshan Gohil', 51, 70, 'pace'),
      bowler('Akshay Barot', 29, 76, 'pace'),
      bowler('Nirav Mistry', 23, 77, 'spin'),
      bowler('Vatsal Bhagat', 13, 74, 'pace'),
      bowler('Dipen Modhvadia', 9, 79, 'pace'),
    ],
  },
  {
    code: 'WAR',
    name: 'Warangal Wolves',
    city: 'Warangal',
    ground: 'Fort Ground, Warangal',
    colour: 'teal',
    players: [
      bat('Charan Vemula', 76),
      bat('Abhinav Gaddam', 75),
      bat('Nithin Bandaru', 78),
      bat('Faizan Qureshi', 73),
      keeper('Rishi Yadagiri', 69),
      bowler('Pranav Chilukuri', 59, 65, 'spin'),
      bowler('Akhil Nalla', 56, 66, 'pace'),
      bowler('Imaad Siddiqui', 31, 75, 'pace'),
      bowler('Srikar Pothula', 19, 80, 'spin'),
      bowler('Lohith Kasula', 14, 72, 'pace'),
      bowler('Vamsi Thota', 8, 76, 'pace'),
    ],
  },
  {
    code: 'MDU',
    name: 'Madurai Mariners',
    city: 'Madurai',
    ground: 'Temple Town Oval, Madurai',
    colour: 'lime',
    players: [
      bat('Naren Iyengar', 79),
      bat('Vignesh Thevar', 72),
      bat('Ashwath Pandian', 80),
      bat('Gokul Sundaram', 71),
      keeper('Bala Murugan', 66),
      bowler('Praveen Muthu', 62, 62, 'spin'),
      bowler('Hari Natesan', 52, 68, 'spin'),
      bowler('Elan Sivakumar', 27, 77, 'pace'),
      bowler('Ragav Kannan', 22, 79, 'spin'),
      bowler('Manoj Perumal', 15, 73, 'pace'),
      bowler('Sathya Velan', 9, 77, 'pace'),
    ],
  },
];

const playersByName = new Map(CLUBS.flatMap((c) => c.players).map((p) => [p.name, p]));

/**
 * A game that was already going on when a player got a new name still knows the old one. It is
 * finished with an average player of that name, because giving up would stop the match for good.
 */
export const playerNamed = (name: string): Player =>
  playersByName.get(name) ?? bowler(name, 50, 60, 'pace');

export const toFixtureTeam = (club: Club): FixtureTeam => ({
  code: club.code,
  name: club.name,
  city: club.city,
  colour: club.colour,
  lineup: club.players.map((p) => p.name),
  keeper: club.players.find((p) => p.keeper)!.name,
});
