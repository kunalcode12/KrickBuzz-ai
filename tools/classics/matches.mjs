/**
 * The real matches fans can relive, in the order the picker shows them. `file` is the number of the
 * scorecard on cricsheet.org. Everything a scorecard cannot know is written here by hand: how the
 * teams look, who kept wicket, and a line that makes somebody want to watch.
 */

const team = (code, name, city) => ({ code, name, city });

const CSK = team('CSK', 'Chennai Super Kings', 'Chennai');
const DC = team('DC', 'Delhi Capitals', 'Delhi');
const GT = team('GT', 'Gujarat Titans', 'Gujarat');
const KKR = team('KKR', 'Kolkata Knight Riders', 'Kolkata');
const KXIP = team('KXIP', 'Kings XI Punjab', 'Punjab');
const LSG = team('LSG', 'Lucknow Super Giants', 'Lucknow');
const MI = team('MI', 'Mumbai Indians', 'Mumbai');
const PBKS = team('PBKS', 'Punjab Kings', 'Punjab');
const RCB = team('RCB', 'Royal Challengers Bengaluru', 'Bengaluru');
const RCB_BEFORE_2024 = team('RCB', 'Royal Challengers Bangalore', 'Bangalore');
const RR = team('RR', 'Rajasthan Royals', 'Rajasthan');
const SRH = team('SRH', 'Sunrisers Hyderabad', 'Hyderabad');

const AUS = team('AUS', 'Australia', 'Australia');
const ENG = team('ENG', 'England', 'England');
const IND = team('IND', 'India', 'India');
const NZ = team('NZ', 'New Zealand', 'New Zealand');
const PAK = team('PAK', 'Pakistan', 'Pakistan');
const SA = team('SA', 'South Africa', 'South Africa');
const WI = team('WI', 'West Indies', 'West Indies');

export const MATCHES = [
  {
    id: 'ipl-2019-final',
    file: 'ipl/1181768',
    competition: 'ipl',
    title: 'IPL 2019 final',
    venue: 'Rajiv Gandhi International Stadium, Hyderabad',
    tagline: 'Two giants, and nine to get off the last over.',
    teams: [
      { ...MI, colour: 'sky', keeper: 'Quinton de Kock' },
      { ...CSK, colour: 'gold', keeper: 'MS Dhoni' },
    ],
    stars: ['Jasprit Bumrah', 'MS Dhoni', 'Shane Watson'],
  },
  {
    id: 'wc-2024-final',
    file: 't20s/1415755',
    competition: 'worldcup',
    title: 'T20 World Cup 2024 final',
    venue: 'Kensington Oval, Bridgetown',
    tagline: 'Thirty needed off thirty balls. Then Bumrah comes back.',
    teams: [
      { ...IND, colour: 'sky', keeper: 'Rishabh Pant' },
      { ...SA, colour: 'lime', keeper: 'Quinton de Kock' },
    ],
    stars: ['Virat Kohli', 'Jasprit Bumrah', 'Aiden Markram'],
  },
  {
    id: 'ipl-2026-final',
    file: 'ipl/1535465',
    competition: 'ipl',
    title: 'IPL 2026 final',
    venue: 'Narendra Modi Stadium, Ahmedabad',
    tagline: 'The champions walk into the home of the challengers.',
    teams: [
      { ...GT, colour: 'sky', keeper: 'Jos Buttler' },
      { ...RCB, colour: 'coral', keeper: 'Jitesh Sharma' },
    ],
    stars: ['Virat Kohli', 'Shubman Gill', 'Rashid Khan'],
  },
  {
    id: 'wc-2022-ind-pak',
    file: 't20s/1298150',
    competition: 'worldcup',
    title: 'India v Pakistan, World Cup 2022',
    venue: 'Melbourne Cricket Ground, Melbourne',
    tagline: 'Twenty-eight needed off eight balls, and Kohli is still there.',
    teams: [
      { ...PAK, colour: 'mint', keeper: 'Mohammad Rizwan' },
      { ...IND, colour: 'sky', keeper: 'Dinesh Karthik' },
    ],
    stars: ['Virat Kohli', 'Babar Azam', 'Haris Rauf'],
  },
  {
    id: 'ipl-2025-final',
    file: 'ipl/1473511',
    competition: 'ipl',
    title: 'IPL 2025 final',
    venue: 'Narendra Modi Stadium, Ahmedabad',
    tagline: 'Eighteen seasons, and neither side has ever won it.',
    teams: [
      { ...RCB, colour: 'coral', keeper: 'Jitesh Sharma' },
      { ...PBKS, colour: 'gold', keeper: 'Josh Inglis' },
    ],
    stars: ['Virat Kohli', 'Shreyas Iyer', 'Krunal Pandya'],
  },
  {
    id: 'wc-2026-final',
    file: 't20s/1512773',
    competition: 'worldcup',
    title: 'T20 World Cup 2026 final',
    venue: 'Narendra Modi Stadium, Ahmedabad',
    tagline: 'The holders at home, with one hand on the trophy.',
    teams: [
      { ...IND, colour: 'sky', keeper: 'Sanju Samson' },
      { ...NZ, colour: 'lime', keeper: 'Tim Seifert' },
    ],
    stars: ['Sanju Samson', 'Jasprit Bumrah', 'Rachin Ravindra'],
  },
  {
    id: 'ipl-2016-final',
    file: 'ipl/981019',
    competition: 'ipl',
    title: 'IPL 2016 final',
    venue: 'M Chinnaswamy Stadium, Bengaluru',
    tagline: 'Warner, Kohli, Gayle and de Villiers on the same evening.',
    teams: [
      { ...SRH, colour: 'orange', keeper: 'Naman Ojha' },
      { ...RCB_BEFORE_2024, colour: 'rose', keeper: 'KL Rahul' },
    ],
    stars: ['Chris Gayle', 'David Warner', 'AB de Villiers'],
  },
  {
    id: 'wc-2007-final',
    file: 't20s/287879',
    competition: 'worldcup',
    title: 'T20 World Cup 2007 final',
    venue: 'Wanderers Stadium, Johannesburg',
    tagline: 'The first one ever, and it goes to the last over.',
    teams: [
      { ...IND, colour: 'sky', keeper: 'MS Dhoni' },
      { ...PAK, colour: 'mint', keeper: 'Kamran Akmal' },
    ],
    stars: ['MS Dhoni', 'Gautam Gambhir', 'Misbah-ul-Haq'],
  },
  {
    id: 'ipl-2018-final',
    file: 'ipl/1136620',
    competition: 'ipl',
    title: 'IPL 2018 final',
    venue: 'Wankhede Stadium, Mumbai',
    tagline: 'Chennai are back after two years away.',
    teams: [
      { ...SRH, colour: 'coral', keeper: 'Shreevats Goswami' },
      { ...CSK, colour: 'gold', keeper: 'MS Dhoni' },
    ],
    stars: ['Shane Watson', 'Kane Williamson', 'MS Dhoni'],
  },
  {
    id: 'wc-2026-semi',
    file: 't20s/1512772',
    competition: 'worldcup',
    title: 'T20 World Cup 2026 semi-final',
    venue: 'Wankhede Stadium, Mumbai',
    tagline: '499 runs in one evening.',
    teams: [
      { ...IND, colour: 'sky', keeper: 'Sanju Samson' },
      { ...ENG, colour: 'coral', keeper: 'Jos Buttler' },
    ],
    stars: ['Sanju Samson', 'Jofra Archer', 'Suryakumar Yadav'],
  },
  {
    id: 'ipl-2008-final',
    file: 'ipl/336040',
    competition: 'ipl',
    title: 'IPL 2008 final',
    venue: 'DY Patil Stadium, Navi Mumbai',
    tagline: 'The very first final, decided by the very last ball.',
    teams: [
      { ...CSK, colour: 'gold', keeper: 'MS Dhoni' },
      { ...RR, colour: 'rose', keeper: 'Kamran Akmal' },
    ],
    stars: ['Shane Warne', 'MS Dhoni', 'Yusuf Pathan'],
  },
  {
    id: 'wc-2016-final',
    file: 't20s/951373',
    competition: 'worldcup',
    title: 'T20 World Cup 2016 final',
    venue: 'Eden Gardens, Kolkata',
    tagline: 'Nineteen needed off the last over. Remember the name.',
    teams: [
      { ...ENG, colour: 'coral', keeper: 'Jos Buttler' },
      { ...WI, colour: 'gold', keeper: 'Denesh Ramdin' },
    ],
    stars: ['Carlos Brathwaite', 'Joe Root', 'Ben Stokes'],
  },
  {
    id: 'ipl-2020-final',
    file: 'ipl/1237181',
    competition: 'ipl',
    title: 'IPL 2020 final',
    venue: 'Dubai International Cricket Stadium, Dubai',
    tagline: 'A first final for Delhi, against a side that has won four.',
    teams: [
      { ...DC, colour: 'coral', keeper: 'Rishabh Pant' },
      { ...MI, colour: 'sky', keeper: 'Quinton de Kock' },
    ],
    stars: ['Rohit Sharma', 'Rishabh Pant', 'Trent Boult'],
  },
  {
    id: 'wc-2016-ind-aus',
    file: 't20s/951363',
    competition: 'worldcup',
    title: 'India v Australia, World Cup 2016',
    venue: 'IS Bindra Stadium, Mohali',
    tagline: 'The winner plays the semi-final. The loser goes home.',
    teams: [
      { ...AUS, colour: 'gold', keeper: 'Peter Nevill' },
      { ...IND, colour: 'sky', keeper: 'MS Dhoni' },
    ],
    stars: ['Virat Kohli', 'Steve Smith', 'MS Dhoni'],
  },
  {
    id: 'ipl-2014-final',
    file: 'ipl/734049',
    competition: 'ipl',
    title: 'IPL 2014 final',
    venue: 'M Chinnaswamy Stadium, Bengaluru',
    tagline: 'The first hundred in an IPL final, and it may not be enough.',
    teams: [
      { ...KXIP, colour: 'rose', keeper: 'Wriddhiman Saha' },
      { ...KKR, colour: 'violet', keeper: 'Robin Uthappa' },
    ],
    stars: ['Sunil Narine', 'Wriddhiman Saha', 'Manish Pandey'],
  },
  {
    id: 'wc-2007-ind-eng',
    file: 't20s/287873',
    competition: 'worldcup',
    title: 'India v England, World Cup 2007',
    venue: 'Kingsmead, Durban',
    tagline: 'One over from Stuart Broad to Yuvraj Singh.',
    teams: [
      { ...IND, colour: 'sky', keeper: 'MS Dhoni' },
      { ...ENG, colour: 'coral', keeper: 'Vikram Solanki' },
    ],
    stars: ['Yuvraj Singh', 'Stuart Broad', 'Kevin Pietersen'],
  },
  {
    id: 'ipl-2023-rcb-lsg',
    file: 'ipl/1359489',
    competition: 'ipl',
    title: 'Bangalore v Lucknow, IPL 2023',
    venue: 'M Chinnaswamy Stadium, Bengaluru',
    tagline: '212 on the board, and it still comes down to one ball.',
    teams: [
      { ...RCB_BEFORE_2024, colour: 'coral', keeper: 'Dinesh Karthik' },
      { ...LSG, colour: 'teal', keeper: 'Nicholas Pooran' },
    ],
    stars: ['Virat Kohli', 'KL Rahul', 'Faf du Plessis'],
  },
];
