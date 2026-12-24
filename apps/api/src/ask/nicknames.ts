/** What fans call them. A nickname only counts while that player or team is in the match. */
const PLAYERS: Record<string, string[] | undefined> = {
  'AB de Villiers': ['abd'],
  'Andre Russell': ['dre', 'russ'],
  'Bhuvneshwar Kumar': ['bhuvi'],
  'Chris Gayle': ['boss'],
  'Glenn Maxwell': ['maxi', 'maxy'],
  'Harbhajan Singh': ['bhajji'],
  'Jasprit Bumrah': ['jassi', 'boom'],
  'MS Dhoni': ['mahi', 'thala', 'msd'],
  'Ravindra Jadeja': ['jaddu'],
  'Rohit Sharma': ['hitman'],
  'Shahid Afridi': ['lala'],
  'Shane Watson': ['watto'],
  'Shikhar Dhawan': ['gabbar'],
  'Suryakumar Yadav': ['sky', 'surya'],
  'Virat Kohli': ['chiku'],
  'Virender Sehwag': ['viru'],
  'Yuvraj Singh': ['yuvi'],
};

const TEAMS: Record<string, string[] | undefined> = {
  AUS: ['aussies'],
  IND: ['bharat', 'team india'],
  LSG: ['super giants'],
  NZ: ['kiwis', 'black caps', 'newzealand'],
  RCB: ['bangalore', 'bengaluru', 'royal challengers'],
  SA: ['proteas'],
  WI: ['windies'],
};

export const nicknamesOf = (player: string): string[] => PLAYERS[player] ?? [];
export const teamNicknames = (code: string): string[] => TEAMS[code] ?? [];
