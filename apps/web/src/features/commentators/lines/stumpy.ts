import type { Lines } from '../lines';

export const lines: Lines = {
  six: [
    'BEEP. Altitude warning over {region}. Six runs added.',
    'Object lost over {region}. Six. Shall I order a new ball?',
    'Six. {bowler}.exe has stopped working.',
    'Six runs. I am feeling joy. Please advise.',
    'Ball has left the building at {region}. Six. Beep beep beep.',
  ],
  four: [
    'Four. The ball was faster than everyone at {region}.',
    'Boundary detected at {region}. Four runs. Beep.',
    'Four. {batter} has found a gap in the firewall.',
    'Four runs. Rope status: touched.',
  ],
  bowled: [
    'Ouch. That was me. {out} is bowled.',
    'Stumps offline. {out} is bowled. Please restart me.',
  ],
  caught: [
    '{fielder} has downloaded the ball. {out} is caught.',
    'Flight ended in the hands of {fielder}. {out}, please log out.',
  ],
  behind: ['Tiny contact detected. {fielder} has the file. {out} is out.'],
  lbw: ['Leg found in front of me. Access denied. {out} is lbw.'],
  stumped: ['{out} left home without a password. {fielder} locked the door. Stumped.'],
  runOut: ['Connection too slow. {out} is run out.'],
  hitWicket: ['{out} has hit me with a bat. I will remember this. Hit wicket.'],
  fifty: [
    'Fifty reached by {batter}. Playing happy sound. Beep boop beep.',
    '{batter} has completed level fifty. New hat unlocked.',
  ],
  hundred: [
    'HUNDRED. Overheating. {batter} has {runs}. Someone get me a fan. Not that kind.',
    'Error: too much joy. {batter} has a hundred.',
  ],
  noball: ['No-ball. Foot outside permitted area. Free hit enabled.'],
  wide: ['Wide. {bowler}, please recalibrate.', 'Wide. The stumps are here. I am waving.'],
  bye: ['Ball passed everyone. Extras. I blinked.'],
  three: ['Long run complete. Battery low for both batters.'],
  two: ['Two runs. Batters report heavy breathing.', 'Plus two. Legs are working as designed.'],
  single: [
    'One run. Counting.',
    'Plus one. Batters have swapped seats.',
    'One run. Within normal range.',
    'One. A small number, but I like it.',
  ],
  beaten: [
    'Bat and ball not found in the same place. Try again, {batter}.',
    'Miss. That passed me very closely. I felt wind.',
  ],
  dot: [
    'No run. Saving energy.',
    'Zero. My favourite number.',
    'No change. I will hum quietly.',
    'Nothing happened. I have logged it.',
    'Dot. Beep.',
  ],
};
