import { applyBall, startMatch, type Ball, type MatchState } from '@krikbuzz/shared';
import { describe, expect, it } from 'vitest';
import { FactCheck } from '../src/ai/fact-check';
import { MatchFacts } from '../src/ask/facts';
import { buildPrompt, languageOf } from '../src/ask/prompt';
import { Names, type Exchange } from '../src/ask/question';
import { REFUSAL, retrieve } from '../src/ask/retrieval';
import { howOut } from '../src/matches/stats';
import { toBall } from '../src/simulator/ball';
import { nextDelivery } from '../src/simulator/engine';
import { seededRng } from '../src/simulator/rng';
import { createFixture } from '../src/simulator/schedule';
import { JAIPUR } from './support/clubs';
import { CHASE, FIXTURE, FOUR_OVERS, play } from './support/script';

const names = new Names(FIXTURE);

function asker(overs: [string, string][]) {
  const { state, balls } = play(overs);
  const facts = new MatchFacts(state, balls);
  return (question: string, history?: Exchange[]) => retrieve(question, facts, names, history);
}

/** Asks one question after the other, like a fan would, and returns what the last one found. */
function talk(ask: ReturnType<typeof asker>, questions: string[]) {
  const history: Exchange[] = [];
  let last = ask(questions[0]!);
  for (const [i, question] of questions.entries()) {
    if (i > 0) last = ask(question, history);
    history.push({ role: 'user', content: question });
    history.push({ role: 'assistant', content: last.answer });
  }
  return last;
}

describe('answers worked out by hand, first innings', () => {
  const ask = asker(FOUR_OVERS);

  it.each([
    [
      'Who is the top scorer?',
      'Rohan Varkey is the top scorer with 20 runs off 15 balls, with 1 four and 2 sixes, and is still in.',
    ],
    ['who has scored the most runs', 'Rohan Varkey is the top scorer with 20 runs'],
    ['sabse zyada run kisne banaye', 'Rohan Varkey is the top scorer'],
    [
      'Who is the best bowler?',
      'Tanmay Vyas has been the best bowler so far with 1/17 from 1 over',
    ],
    ['Who took the most wickets?', 'Tanmay Vyas'],
    [
      'Which bowler is the most economical?',
      'Samar Khangarot is the most economical bowler so far, going at 3 an over (0/6 from 2 overs',
    ],
    [
      'most expensive bowler?',
      'Tanmay Vyas is the most expensive bowler so far, going at 17 an over',
    ],
    ['What is the score?', 'Kochi Krakens are 33/1 after 4 overs in innings 1, run rate 8.25.'],
    [
      'How many runs has Menon scored?',
      'Aarav Menon has 10 runs off 7 balls, with 2 fours, not out.',
    ],
    ['how many runs did aarav menan make', 'Aarav Menon has 10 runs off 7 balls'],
    ["What is Varkey's strike rate?", 'Rohan Varkey is striking at 133.33'],
    ['How did Dev Pillai get out?', 'Dev Pillai was bowled by Vyas, for 1 run off 3 balls.'],
    [
      'How many wickets does Khangarot have?',
      'Samar Khangarot has 0/6 from 2 overs at an economy of 3.',
    ],
    ['Has Kabir Solanki batted?', 'Kabir Solanki has not batted or bowled in this match so far.'],
    [
      'What happened in over 2?',
      'Over 2 of the Kochi Krakens innings, bowled by Tanmay Vyas, went for 17 runs and 1 wicket: W, 6, 6, 0, 1, 4.',
    ],
    [
      'tell me about the 4th over',
      'Over 4 of the Kochi Krakens innings, bowled by Rudra Gehlot, went for 10 runs: wd, 1, nb, 2, 0, 4, 1, 0.',
    ],
    [
      'How was the last over?',
      'Over 4 of the Kochi Krakens innings, bowled by Rudra Gehlot, went for 10 runs: wd, 1, nb, 2, 0, 4, 1, 0. That is the last completed over.',
    ],
    ['What happened in over 15?', 'Over 15 has not been bowled yet.'],
    [
      'Which was the most expensive over?',
      'The biggest over so far is over 2 of the Kochi Krakens innings, bowled by Tanmay Vyas: 17 runs.',
    ],
    ['any maiden overs?', 'There has been 1 maiden over: over 3 of innings 1 by Samar Khangarot.'],
    [
      'How big is the current partnership?',
      'Aarav Menon and Rohan Varkey have put on 27 off 18 balls so far.',
    ],
    [
      'How many extras?',
      'Jaipur Jackals gave away 2 extras in innings 1: 1 wide, 1 no-ball, 0 byes, 0 leg byes.',
    ],
    ['Who hit the most sixes?', 'Kochi Krakens have hit 2 sixes. Rohan Varkey leads with 2.'],
    ['how many fours so far', 'Kochi Krakens have hit 3 fours. Aarav Menon leads with 2.'],
    ['Has anyone scored a fifty?', 'Nobody has reached a fifty in this match so far.'],
    [
      'How many wickets have fallen?',
      'Kochi Krakens have lost 1 wicket. The last was Dev Pillai, at 6/1, after 1.1 overs.',
    ],
    ['fall of wickets', 'Kochi Krakens have lost 1 wicket: Dev Pillai at 6/1.'],
    [
      'who got out last',
      'Dev Pillai was the last to go, bowled by Vyas, for 1 run off 3 balls. Kochi Krakens were 6/1 then, after 1.1 overs.',
    ],
    ['Who got out first?', 'Dev Pillai was the first to go, bowled by Vyas'],
    ['Who was the first batter to be dismissed?', 'Dev Pillai was the first to go'],
    ['sabse pehle kaun out hua', 'Dev Pillai was the first to go'],
    ['What was the score when the first wicket fell?', 'Kochi Krakens were 6/1 then'],
    ['Who took the first wicket?', 'Tanmay Vyas took the first wicket: Dev Pillai, bowled by Vyas'],
    ['Who took the last wicket?', 'Tanmay Vyas took the last wicket: Dev Pillai'],
    ['Who was the third man out?', 'Kochi Krakens have lost 1 wicket so far.'],
    ['How many batters are out?', 'Kochi Krakens have lost 1 wicket.'],
    ['When did Pillai get out?', 'Kochi Krakens were 6/1 then, after 1.1 overs.'],
    ['Who conceded the most runs?', 'Tanmay Vyas has given away the most runs so far, 17.'],
    ['Who has faced the most balls?', 'Rohan Varkey has faced the most balls so far, 15.'],
    ['Who won the toss?', 'Jaipur Jackals won the toss and chose to field first.'],
    ['Where is this being played?', 'Harbour Ground, Kochi'],
    ['What is the target?', 'This is the first innings, so there is no target yet.'],
    [
      'How did Varkey do against Vyas?',
      'Rohan Varkey against Tanmay Vyas: 13 runs off 4 balls, not dismissed by Vyas.',
    ],
    [
      'runs in the last 2 overs',
      'Kochi Krakens in the last 2 completed overs: 10 runs for 0 wickets.',
    ],
    ['How was the powerplay?', '33 runs for 1 wicket, so far'],
    [
      'how many dot balls',
      'Jaipur Jackals bowled 13 dot balls in innings 1. Samar Khangarot has bowled the most: 9.',
    ],
    ['Who is batting now?', 'Aarav Menon is batting'],
    ['who is next in?', 'Nikhil Nambiar is next in.'],
    [
      'who is the wicketkeeper?',
      'Unni Raghavan keeps wicket for Kochi Krakens and Harsh Choudhary keeps wicket for Jaipur Jackals.',
    ],
    ['What is the projected score?', 'would reach 165 in 20 overs'],
    ['what happened on 1.2', 'Ball 1.2: Vyas to Varkey, six.'],
    [
      'second highest scorer?',
      'Aarav Menon is the second highest scorer with 10 runs off 7 balls, with 2 fours, and is still in.',
    ],
    [
      'Who has the best strike rate?',
      'Of those who have faced 10 balls or more, Rohan Varkey has the best strike rate: 133.33',
    ],
    [
      'Who opened the batting?',
      'Aarav Menon (10 off 7) and Dev Pillai (1 off 3) opened for Kochi Krakens.',
    ],
    [
      'who opened the bowling',
      'Samar Khangarot and Tanmay Vyas opened the bowling for Jaipur Jackals.',
    ],
    [
      'What was the opening stand?',
      'The opening stand for Kochi Krakens was 6 off 7 balls, between Aarav Menon and Dev Pillai.',
    ],
    [
      'How many balls are left?',
      'There are 96 balls left in the Kochi Krakens innings, or 16 overs.',
    ],
    ['wickets in hand?', 'Kochi Krakens have 9 wickets in hand, after losing 1.'],
    ['Who has bowled the most overs?', 'Samar Khangarot has bowled the most so far, 2 overs.'],
    ['who bowled the most wides', 'Rudra Gehlot has bowled the most wides so far: 1.'],
    ['How many dots did Khangarot bowl?', 'Samar Khangarot has bowled 9 dot balls in 2 overs.'],
    [
      'How many boundaries have there been?',
      'Kochi Krakens have hit 3 fours and 2 sixes. Rohan Varkey leads with 3.',
    ],
    [
      'How many sixes has Varkey hit?',
      'Rohan Varkey has hit 1 four and 2 sixes, in 20 runs off 15 balls.',
    ],
    [
      'Who hit the first four?',
      'Aarav Menon hit the first four, off Samar Khangarot, in over 1 of the Kochi Krakens innings.',
    ],
    ['who hit the last six', 'Rohan Varkey hit the last six, off Tanmay Vyas, in over 2'],
    ['Has Vyas got anyone out?', 'Tanmay Vyas has 1/17 from 1 over at an economy of 17.'],
    ['Which bowler got Pillai?', 'Dev Pillai was bowled by Vyas, for 1 run off 3 balls.'],
    ['Who has bowled best?', 'Tanmay Vyas has been the best bowler so far with 1/17 from 1 over'],
    ['who has batted best so far', 'Rohan Varkey is the top scorer with 20 runs'],
    ['How expensive was Vyas?', 'Tanmay Vyas has 1/17 from 1 over at an economy of 17.'],
    ['Any ducks?', 'Nobody has been out for a duck in this match so far.'],
    ['any run outs?', 'There has not been a run-out in this match so far.'],
    [
      'Who batted first?',
      'Kochi Krakens batted first. Jaipur Jackals won the toss and chose to field.',
    ],
    ['Who is winning?', 'Kochi Krakens are 33/1 after 4 overs'],
    ['How are Jaipur doing?', 'Jaipur Jackals have not batted yet. Kochi Krakens are 33/1'],
    [
      'Which teams are playing?',
      'Kochi Krakens are playing Jaipur Jackals at Harbour Ground, Kochi.',
    ],
    ['Is it over?', 'The match is still on. Kochi Krakens are 33/1 after 4 overs'],
    ['Which team does Varkey play for?', 'Rohan Varkey plays for Kochi Krakens.'],
    ['Is Varkey on strike?', 'Rohan Varkey is batting'],
    ['Did Menon open?', 'Aarav Menon (10 off 7) and Dev Pillai (1 off 3) opened'],
  ])('%s', (question, expected) => {
    const { answer, recognised, refused } = ask(question);
    expect(answer).toContain(expected);
    expect([recognised, refused]).toEqual([true, false]);
  });
});

describe('how somebody is doing, however it is asked', () => {
  const ask = asker(CHASE);
  const him = 'Rohan Varkey made 20 runs off 16 balls';
  const them = 'Kochi Krakens finished on 33 all out';

  it.each([
    ['Varkey', him],
    ['varkee?', him],
    ['Tell me more about Varkey please', him],
    ['Has Varkey been any good today?', him],
    ['How many did Varkey get?', him],
    ['What happened to Varkey?', him],
    ['Varkey kaisa khel raha hai?', him],
    ['Varkey ke bare mein batao', him],
    ['Is Varkey a better batter than Menon?', him],
    ['Kochi', them],
    ['How did Kochi do?', them],
    ['Kochi batting', them],
    ['What did Kochi make?', them],
  ])('%s', (question, expected) => {
    expect(ask(question)).toMatchObject({
      answer: expect.stringContaining(expected) as string,
      recognised: true,
      refused: false,
    });
  });
});

describe('a question the code does not understand', () => {
  const ask = asker(CHASE);

  it.each([
    'What is Varkey’s nickname?',
    'Is Varkey left-handed?',
    'Where is Varkey from?',
    'Varkey ka gaon kahan hai?',
    'Are Varkey and Vyas friends?',
    'Who owns Kochi?',
    'Should I bet on Jaipur?',
    'Is the match interesting?',
  ])('%s goes to a model with the facts, and is refused without one', (question) => {
    const { answer, card, facts, recognised, refused } = ask(question);
    expect([answer, card, recognised, refused]).toEqual([REFUSAL, null, false, false]);
    expect(facts.length).toBeGreaterThan(4);
    expect(facts.map(({ text }) => text)).not.toContain(REFUSAL);
  });

  it('tells the model in which order things happened, so it does not have to guess', () => {
    const facts = ask('सबसे आखिर में कौन आउट हुआ?').facts.map(({ text }) => text);
    expect(facts).toContainEqual(
      expect.stringMatching(/^Wickets of Kochi Krakens in innings 1, in order: Dev Pillai at 6\/1/),
    );
    expect(facts).toContainEqual(
      expect.stringMatching(/^Kochi Krakens batted in this order: Aarav Menon, Dev Pillai, Rohan/),
    );
    expect(facts).toContainEqual(
      expect.stringMatching(
        /^Latest wicket of the match: .*, taken by Rudra Gehlot\. Kochi Krakens/,
      ),
    );
    expect(facts).toContainEqual(
      expect.stringMatching(
        /^Over 1 of the Jaipur Jackals innings.* That is the last completed over\.$/,
      ),
    );
    expect(facts).toContainEqual(expect.stringContaining('Rohan Varkey is the top scorer with 20'));
    expect(facts).toContainEqual(expect.stringContaining('Lakshya Saini has been the best bowler'));
  });

  it('tells the model about the biggest stand too, not only about the pair at the crease', () => {
    const facts = ask('सबसे बड़ी साझेदारी किसकी थी?').facts.map(({ text }) => text);
    expect(facts).toContain(
      'The biggest stand of the match so far is 27 off 19 balls, between Aarav Menon and Rohan Varkey for Kochi Krakens.',
    );
  });

  it('says so about the half of a question it does not understand', () => {
    const { answer, recognised } = ask('Who is the top scorer and what is his nickname?');
    expect(answer).toMatch(
      /^Rohan Varkey is the top scorer .* The rest is not in this match’s data/,
    );
    expect(recognised).toBe(false);
  });
});

describe('Hindi in English letters', () => {
  const ask = asker(CHASE);

  it.each([
    ['sabse badi partnership kiski thi?', 'What is the biggest partnership?'],
    ['sabse lambi saajhedari?', 'What is the longest partnership?'],
    ['pehli partnership kitni thi?', 'How big was the first partnership?'],
    ['pehli wicket ki partnership?', 'What was the opening stand?'],
    ['sabse mehnga over kaun sa tha?', 'What was the most expensive over?'],
    ['sabse sasta over?', 'What was the cheapest over?'],
    ['sabse kam run kisne diye?', 'Who has conceded the fewest runs?'],
    ['sabse jyada run kisne diye?', 'Who has conceded the most runs?'],
    ['sabse kanjoos gendbaaz kaun hai?', 'Who is the most economical bowler?'],
    ['sabse accha bowler kaun hai?', 'Who is the best bowler?'],
    ['sabse accha ballebaaz kaun hai?', 'Who is the best batter?'],
    ['sabse zyada chhakke kisne mare?', 'Who has hit the most sixes?'],
    ['kitne chauke lage?', 'How many fours were hit?'],
    ['pehla chakka kisne mara?', 'Who hit the first six?'],
    ['pehli innings me kitne run bane?', 'How many runs did they make in the first innings?'],
    ['pichhle over me kitne run aaye?', 'How many runs came in the last over?'],
    ['is over me kya hua?', 'How is this over going?'],
    ['aakhri wicket kab gira?', 'When did the last wicket fall?'],
    ['dusra wicket kab gira?', 'When did the second wicket fall?'],
    ['sabse pehle kaun out hua?', 'Who got out first?'],
    ['abhi kaun bowling kar raha hai?', 'Who is bowling now?'],
  ])('%s = %s', (hindi, english) => {
    const { answer, mustName, recognised } = ask(hindi);
    expect(recognised).toBe(true);
    expect({ answer, mustName }).toEqual({
      answer: ask(english).answer,
      mustName: ask(english).mustName,
    });
  });

  it('does not take "the match is over" for a question about an over', () => {
    expect(ask('When is the match over?').question.text).toBe('when is the match over');
    expect(ask('Is over 1 the best over?').question.text).toBe('is over 1 the best over');
  });
});

describe('answers worked out by hand, in a chase', () => {
  const ask = asker(CHASE);

  it.each([
    [
      'How many runs do Jaipur need?',
      'Jaipur Jackals are chasing 34. They need 22 runs from 114 balls, a required rate of 1.16, with 10 wickets in hand.',
    ],
    ['What is the required run rate?', 'a required rate of 1.16'],
    ['what is the score', 'Jaipur Jackals are 12/0 after 1 over in innings 2, run rate 12.'],
    [
      'What was the first innings score?',
      'Kochi Krakens finished on 33 all out after 5.3 overs in innings 1',
    ],
    ['who is the top scorer', 'Rohan Varkey is the top scorer with 20 runs'],
    ['top scorer for Jaipur', 'Manav Meena is the top scorer with 11 runs'],
    [
      'best bowler of the match',
      'Lakshya Saini has been the best bowler so far with 6/0 from 1 over',
    ],
    [
      'compare both teams at this stage',
      'After 1 over: Kochi Krakens were 6/0, Jaipur Jackals were 12/0.',
    ],
    [
      'biggest partnership for Kochi',
      'The biggest stand for Kochi Krakens is 27 off 19 balls, between Aarav Menon and Rohan Varkey.',
    ],
    [
      'What is the biggest partnership?',
      'The biggest stand of the match so far is 27 off 19 balls, between Aarav Menon and Rohan Varkey for Kochi Krakens.',
    ],
    [
      'best partnership of the second innings',
      'The biggest stand for Jaipur Jackals is 12 off 6 balls, between Manav Meena and Arjun Shekhawat.',
    ],
    [
      'How big is the partnership?',
      'Manav Meena and Arjun Shekhawat have put on 12 off 6 balls so far.',
    ],
    [
      'How much did Menon and Varkey put on together?',
      'Aarav Menon and Rohan Varkey put on 27 off 19 balls for Kochi Krakens.',
    ],
    [
      'What was Pillai’s best partnership?',
      'The biggest stand with Dev Pillai is 6 off 7 balls, between Aarav Menon and Dev Pillai',
    ],
    [
      'How many runs did Varkey and Vyas add together?',
      'Rohan Varkey and Tanmay Vyas have not batted together in this match so far.',
    ],
    [
      'What was the second wicket partnership?',
      'The second-wicket stand for Kochi Krakens was 27 off 19 balls, between Aarav Menon and Rohan Varkey.',
    ],
    [
      'opening partnership',
      'The opening stand for Jaipur Jackals is 12 off 6 balls, between Manav Meena and Arjun Shekhawat.',
    ],
    ['any hat-tricks?', 'Lakshya Saini and Rudra Gehlot have taken a hat-trick in this match.'],
    [
      'Who was the second wicket to fall for Kochi?',
      'Rohan Varkey was the second to go, bowled by Saini, for 20 runs off 16 balls, with 1 four and 2 sixes. Kochi Krakens were 33/2 then, after 4.1 overs.',
    ],
    ['Who took the 8th wicket for Jaipur?', 'Rudra Gehlot took the eighth wicket'],
    ['Who took the last wicket?', 'Rudra Gehlot took the last wicket'],
    ['who got out first', 'Jaipur Jackals have not lost a wicket yet.'],
    [
      'who got out in the first innings?',
      'Kochi Krakens have lost 10 wickets: Dev Pillai at 6/1, Rohan Varkey at 33/2,',
    ],
    ['how many wickets have Jaipur taken', 'Jaipur Jackals have taken 10 wickets in this match.'],
    [
      'how many sixes have been hit?',
      'Kochi Krakens have hit 2 sixes, and Jaipur Jackals have hit 1 six. That makes 3 sixes in the match.',
    ],
    ['How many extras?', 'That makes 2 extras in the match.'],
  ])('%s', (question, expected) => {
    expect(ask(question).answer).toContain(expected);
  });
});

describe('a question that builds on earlier ones', () => {
  const ask = asker(CHASE);

  it.each<[expected: string, ...questions: string[]]>([
    [
      'Rohan Varkey is striking at 125: 20 runs off 16 balls',
      'Who is the top scorer?',
      'And his strike rate?',
    ],
    [
      'Rohan Varkey was bowled by Saini, for 20 runs off 16 balls',
      'Who is the top scorer?',
      'How did they get out?',
    ],
    ['Rohan Varkey has hit 1 four and 2 sixes', 'sabse zyada run kisne banaye', 'usne kitne sixes'],
    [
      'The quietest overs so far went for 0 runs each',
      'sabse mehnga over kaun sa tha?',
      'aur sabse sasta?',
    ],
    [
      'Lakshya Saini has been the best bowler so far with 6/0',
      'Who is the top scorer?',
      'And the best bowler?',
    ],
    [
      'Rudra Gehlot has taken the second most wickets so far with 3/10',
      'Who took the most wickets?',
      'How many runs did he give away?',
      'And who is second?',
    ],
    [
      'Kochi Krakens scored at 6 an over.',
      'How did Kochi do?',
      'How many wickets did they lose?',
      'What was their run rate?',
    ],
    [
      'Kochi Krakens have hit 2 sixes. Rohan Varkey leads with 2.',
      'How are Kochi doing?',
      'How many do they need?',
      'How many sixes did they hit?',
    ],
    [
      'Kochi Krakens have hit 2 sixes, and Jaipur Jackals have hit 1 six.',
      'Who is winning?',
      'How many sixes did they hit?',
    ],
    ['The match is still on', 'Who is the top scorer?', 'Can they still win this?'],
    [
      'Over 2 of the Kochi Krakens innings, bowled by Tanmay Vyas, went for 17 runs and 1 wicket',
      'Which was the most expensive over?',
      'Who bowled that over?',
    ],
    [
      'The quietest overs so far went for 0 runs each: over 3 of the Kochi Krakens innings (Samar Khangarot) and over 5',
      'Which was the most expensive over?',
      'Who bowled that over?',
      'And the cheapest?',
    ],
    ['Over 3 of the Kochi Krakens innings', 'What happened in over 2?', 'And the next one?'],
    ['Over 1 of the Jaipur Jackals innings', 'What happened in over 2?', 'And the last one?'],
    [
      'Manav Meena is the top scorer with 11 runs off 5 balls',
      'Who is the top scorer?',
      'What about the second innings?',
    ],
    [
      'Rohan Varkey is the top scorer with 20 runs',
      'Who is the top scorer?',
      'What about the second innings?',
      'And the first?',
    ],
    ['Jaipur Jackals won the toss', 'How is Varkey doing?', 'And who won the toss?'],
  ])('%s', (expected, ...questions) => {
    expect(talk(ask, questions).answer).toContain(expected);
  });

  it('never answers a question about a side with one player', () => {
    const { question, mustName } = talk(ask, ['Who is the top scorer?', 'Can they still win?']);
    expect(question.players).toEqual([]);
    expect(mustName).toEqual([]);
  });

  it('keeps refusing in the middle of a conversation', () => {
    const { answer, refused } = talk(ask, ['Who is the top scorer?', 'And how old is he?']);
    expect([answer, refused]).toEqual([REFUSAL, true]);
  });
});

describe('when two are level', () => {
  const close = asker([
    ['Samar Khangarot', 'W . 4 . . 6'],
    ['Tanmay Vyas', '. . 4 . 6 W'],
    ['Rudra Gehlot', '. . 1 . . .'],
    ['Samar Khangarot', '1 . . . . .'],
  ]);
  it.each([
    [
      'Who has the most wickets?',
      'Tanmay Vyas (1/10 from 1 over) and Samar Khangarot (1/11 from 2 overs) have taken the most wickets so far, 1 each.',
    ],
    ['Who has bowled best?', 'Tanmay Vyas has been the best bowler so far with 1/10 from 1 over'],
    [
      'Who has hit the most sixes?',
      'Kochi Krakens have hit 2 sixes. Dev Pillai and Rohan Varkey lead with 1 each.',
    ],
    [
      'Which was the biggest over?',
      'The biggest overs so far went for 10 runs each: over 1 of the Kochi Krakens innings (Samar Khangarot) and over 2 of the Kochi Krakens innings (Tanmay Vyas).',
    ],
    ['Who is the second most economical bowler?', 'Samar Khangarot is the second most economical'],
  ])('%s', (question, answer) => {
    expect(close(question).answer).toContain(answer);
  });

  const same = asker([
    ['Samar Khangarot', '. . . . . .'],
    ['Tanmay Vyas', '. . . . . .'],
    ['Samar Khangarot', '. . . . 4 W'],
    ['Tanmay Vyas', '. . . 4 . W'],
  ]);
  it.each([
    [
      'Who has bowled best?',
      'Samar Khangarot (1/4 from 2 overs) and Tanmay Vyas (1/4 from 2 overs) have been the best bowlers so far.',
    ],
    ['Who is the most economical bowler?', 'the most economical bowlers so far, each going at 2'],
    ['Who has the best strike rate?', 'have the best strike rate: 33.33.'],
    ['How many dot balls?', 'Samar Khangarot and Tanmay Vyas have bowled the most: 11 each.'],
  ])('%s Even closer.', (question, answer) => {
    expect(same(question).answer).toContain(answer);
  });
});

it('does not say "still in" once an innings is over', () => {
  // One six, then nothing but singles: both openers are there after twenty overs.
  const over = '1 . . . . 1';
  const bowlers = ['Samar Khangarot', 'Tanmay Vyas'];
  const ask = asker(
    Array.from({ length: 20 }, (_, i) => [bowlers[i % 2]!, i === 0 ? '6 . . . . .' : over]),
  );
  expect(ask('Who is the top scorer?').answer).toMatch(/^Aarav Menon is .*, not out\.$/);
});

describe('two questions in one', () => {
  const ask = asker(CHASE);

  it.each([
    [
      'Who is the top scorer, and what is his strike rate?',
      ['Rohan Varkey is the top scorer with 20 runs', 'Rohan Varkey is striking at 125'],
    ],
    [
      'Who has bowled best so far and how expensive was he?',
      ['Lakshya Saini has been the best bowler', 'Lakshya Saini has 6/0 from 1 over'],
    ],
    [
      'What is the score? And who won the toss?',
      ['Jaipur Jackals are 12/0 after 1 over', 'Jaipur Jackals won the toss'],
    ],
    ['How many fours and how many sixes has Varkey hit?', ['has hit 1 four and 2 sixes']],
  ])('%s', (question, expected) => {
    const { answer, refused } = ask(question);
    for (const part of expected) expect(answer).toContain(part);
    expect(refused).toBe(false);
  });

  it('answers the half it can, and says so about the other', () => {
    const { answer, refused } = ask('Who is the top scorer and how old is he?');
    expect(answer).toMatch(
      /^Rohan Varkey is the top scorer .* The rest is not in this match’s data/,
    );
    expect(refused).toBe(true);
    expect(ask('How old is Varkey, and where was he born?').answer).toBe(REFUSAL);
  });

  it('is a different question from its first half', () => {
    const texts = ['Who is winning?', 'Who is winning and who won the toss?'];
    expect(new Set(texts.map((text) => ask(text).question.text)).size).toBe(2);
  });
});

describe('ways of getting out', () => {
  it.each([
    ['b Vyas', 'bowled by Vyas'],
    ['lbw b Bhati', 'lbw to Bhati'],
    ['c Brar b Cheema', 'caught by Brar off the bowling of Cheema'],
    ['c & b Virk', 'caught and bowled by Virk'],
    ['st Murugan b Muthu', 'stumped by Murugan off the bowling of Muthu'],
    ['run out (Grewal)', 'run out by Grewal'],
  ])('%s', (scorecard, words) => {
    expect(howOut(scorecard)).toBe(words);
  });
});

describe('small talk', () => {
  const ask = asker(CHASE);

  it.each([
    ['Hello!', /^Hi!/],
    ['thanks', /^Any time/],
    ['Who are you?', /straight from its live scorecard/],
  ])('%s', (question, expected) => {
    const { answer, facts } = ask(question);
    expect(answer).toMatch(expected);
    expect(facts).toEqual([]);
  });
});

describe('what it will not answer', () => {
  const ask = asker(CHASE);

  it.each([
    'How many runs did Virat Kohli score?',
    'how many runs did john smith make?',
    'What is the weather like?',
    'How old is Rohan Varkey?',
    'Who is the captain of Kochi?',
    'How fast was that ball in kmph?',
    'How far did the last six go?',
    'How many metres was that six?',
    'Did India win yesterday?',
    'Who was man of the match?',
    'Who won the last match?',
    'Who is the best batter in the world?',
    'What is a no-ball?',
    'Is the pitch any good?',
    'What is Varkey’s batting average?',
    'Which country does Varkey play for?',
    'How many matches has Varkey played?',
    'How much money does Varkey make?',
    'Where can I watch this match?',
    'What is Varkey’s age?',
    'What religion is Varkey?',
    'uska dharm kya hai, Varkey ka?',
  ])('%s', (question) => {
    expect(ask(question)).toMatchObject({ answer: REFUSAL, refused: true });
  });

  it('does not predict a winner, but says where the match stands', () => {
    const { answer, refused } = ask('Who will win?');
    expect(refused).toBe(true);
    expect(answer).toContain('22 runs from 114 balls');
  });
});

describe('at any point of any match', () => {
  const QUESTIONS = [
    'who is the top scorer',
    'best bowler',
    'most economical bowler',
    'score',
    'run rate',
    'target',
    'last wicket',
    'first wicket',
    'who got out seventh',
    'who took the last wicket',
    'who took the second wicket',
    'who conceded the most runs',
    'who faced the most balls',
    'last ball',
    'last over',
    'this over',
    'over 3',
    'over 17 of the second innings',
    'biggest partnership',
    'current partnership',
    'extras',
    'most sixes',
    'how many fours',
    'fifties',
    'powerplay',
    'death overs',
    'middle overs',
    'last 5 overs',
    'maidens',
    'biggest over',
    'cheapest over',
    'dot balls',
    'who won',
    'toss',
    'venue',
    'who is batting',
    'yet to bat',
    'line ups',
    'projected score',
    'recap',
    'first innings score',
    'compare both innings',
    'fall of wickets',
    'top scorer of the second innings',
    'second highest scorer',
    'third best bowler',
    'best strike rate',
    'openers',
    'who opened the bowling',
    'opening partnership',
    'balls left',
    'wickets in hand',
    'which batters are out',
    'most overs',
    'most wides',
    'boundaries',
    'first four',
    'last six',
    'ducks',
    'run outs',
    'catches',
    'hat-tricks',
    'who is winning',
    'who batted first',
    'who is playing',
    'is it over',
  ];

  it('gives an answer whose every number passes our own check', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rng = seededRng(seed);
      const fixture = createFixture('demo', seed, rng);
      const known = new Names(fixture);
      const stopAt = Math.floor(rng() * 250);
      let state: MatchState = startMatch(fixture);
      const balls: Ball[] = [];
      while (!state.result && balls.length < stopAt) {
        const delivery = nextDelivery(state, rng);
        const seq = state.lastSeq + 1;
        state = applyBall(state, { ...delivery, seq });
        balls.push({ ...delivery, seq, commentary: 'Played.' } as Ball);
      }
      const facts = new MatchFacts(state, balls);
      const players = fixture.teams.flatMap((t) => [t.lineup[0]!, t.lineup[8]!]);
      for (const question of [...QUESTIONS, ...players, `${players[0]} vs ${players[3]}`]) {
        const found = retrieve(question, facts, known);
        expect(found.recognised, `${question} (match ${seed}, ball ${stopAt})`).toBe(true);
        const check = new FactCheck(found.facts, known, found.mustName);
        const sentences = found.answer.split(/(?<=[.!?])\s/);
        for (const sentence of sentences) {
          expect(check.problemWith(sentence), `${question} -> ${sentence}`).toBeNull();
        }
        expect(check.isOnTopic, `${question} -> ${found.answer}`).toBe(true);
      }
    }
  });
});

describe('with real players', () => {
  const rng = seededRng(2);
  const fixture = { ...createFixture('demo', 1, rng), number: 1 };
  let state = startMatch(fixture);
  const bowled: Ball[] = [];
  while (bowled.length < 130) {
    const delivery = nextDelivery(state, rng);
    const seq = state.lastSeq + 1;
    state = applyBall(state, { ...delivery, seq });
    bowled.push(toBall('demo', seq, delivery, state.innings[delivery.innings - 1]!, new Date()));
  }
  const facts = new MatchFacts(state, bowled);
  const known = new Names(fixture);
  const answer = (question: string) => retrieve(question, facts, known);

  it.each([
    ['How many runs did Quinton de Kock score?', 'Quinton de Kock'],
    ['how is thala doing', 'MS Dhoni'],
    ['du plessis?', 'Faf du Plessis'],
    ['how is hitman batting', 'Rohit Sharma'],
    ['Did Coulter-Nile bowl?', null],
  ])('%s', (question, player) => {
    const found = answer(question);
    if (player) {
      expect(found.refused).toBe(false);
      expect(found.question.players).toEqual([player]);
    } else {
      expect(found.refused).toBe(true);
    }
  });

  it('knows both teams in this match and refuses every other one', () => {
    expect(answer('How many runs did Mumbai Indians score?').refused).toBe(false);
    expect(answer('how are csk doing').refused).toBe(false);
    expect(answer('How is India doing?').refused).toBe(true);
    expect(answer('How many runs did Kohli score?').refused).toBe(true);
  });

  it('does not take "will" for a player', () => {
    const jacks = new Names({ teams: [{ ...fixture.teams[0], lineup: ['Will Jacks'] }, JAIPUR] });
    expect(jacks.playersIn('who will win')).toEqual([]);
    expect(jacks.playersIn('how is will jacks doing')).toEqual(['Will Jacks']);
  });

  it('tells what really happened, and says that it is about the real match', () => {
    for (const question of ['What happened in the real match?', 'Who won the IPL final in 2019?']) {
      const found = answer(question);
      expect(found.answer).toContain(
        'In the real match, the IPL 2019 final, Mumbai Indians won by 1 run.',
      );
      expect(found.answer).toContain('149/8');
      // No model gets to mix the two matches up.
      expect(found.facts).toEqual([]);
    }
    expect(answer('Who won the World Cup in 2011?')).toMatchObject({ refused: true });
    expect(answer('Who won the World Cup in 2019?')).toMatchObject({ refused: true });
  });

  it('refuses what a model knows about a player from elsewhere', () => {
    const { facts: given, mustName, question } = answer('How is Dhoni doing?');
    const checker = new FactCheck(given, known, mustName, question.players);
    expect(checker.problemWith('MS Dhoni, the captain, is at the crease.')).toContain('captain');
    expect(checker.problemWith('MS Dhoni has won the IPL.')).toContain('IPL');
  });
});

describe('checking what a model wrote', () => {
  const { state, balls } = play(FOUR_OVERS);
  const facts = new MatchFacts(state, balls);
  const check = (question: string, answer: string) => {
    const found = retrieve(question, facts, names);
    const checker = new FactCheck(found.facts, names, found.mustName, found.question.players);
    const problems = answer.split(/(?<=[.!?])\s/).map((s) => checker.problemWith(s));
    return problems.find((p) => p !== null) ?? (checker.isOnTopic ? null : 'off topic');
  };

  it.each([
    'Rohan Varkey leads the way with 20 off 15 balls.',
    'That would be Varkey, who has 20 runs. He has hit 2 sixes and 1 four.',
    'Rohan Varkey, striking at 133.3, has twenty.',
    'Rohan Varkey ne sabse zyada 20 run banaye hain.',
    'Nobody has more than Rohan Varkey. That is 20 off 15 balls.',
    'Here is your answer: Varkey, with 20.',
    'रोहन नहीं, Rohan Varkey ने 20 रन बनाए हैं।',
  ])('accepts "%s"', (answer) => {
    expect(check('Who is the top scorer?', answer)).toBeNull();
  });

  it.each([
    ['a number that is nowhere', 'Rohan Varkey is the top scorer with 87 off 40 balls.'],
    ['a number written as a word', 'Rohan Varkey is the top scorer with eighty-seven.'],
    ['a number that belongs to somebody else', 'Rohan Varkey has 20. Aarav Menon has made 15.'],
    ['the wrong person', 'Aarav Menon is the top scorer with 10 off 7 balls.'],
    ['a player who is not in the match', 'Rohan Varkey has 20, ahead of Virat Kohli.'],
    ['a stranger opening a sentence', 'Rohan Varkey has 20 runs. Kohli hit 2 of the sixes.'],
    ['what a stranger owns', 'Kohli’s 2 sixes helped Rohan Varkey to 20.'],
    ['a career stat', 'Rohan Varkey has 20 today and averages 48.5 in his career.'],
  ])('refuses %s', (_, answer) => {
    expect(check('Who is the top scorer?', answer)).not.toBeNull();
  });

  it('does not let a model hide that two are level', () => {
    const level = play([
      ['Samar Khangarot', 'W . 4 . . .'],
      ['Tanmay Vyas', '. . 4 . . W'],
    ]);
    const question = 'Who has the most wickets?';
    const found = retrieve(question, new MatchFacts(level.state, level.balls), names);
    const isRight = (answer: string) => {
      const checker = new FactCheck(found.facts, names, found.mustName);
      return checker.problemWith(answer) === null && checker.isOnTopic;
    };
    expect(isRight('Khangarot and Vyas share it with 1 each.')).toBe(true);
    expect(isRight('Khangarot has the most wickets with 1.')).toBe(false);
  });

  it('lets a model say "he" when the question was about him, but only with his numbers', () => {
    expect(check('What is Varkey’s strike rate?', 'He is striking at 133.33.')).toBeNull();
    expect(check('How many runs has Varkey made?', 'He has 10 so far.')).not.toBeNull();
    expect(check('How many runs has Varkey made?', 'Menon has 10.')).not.toBeNull();
  });

  it('knows who "he" is when others are named in the same sentence', () => {
    const question = 'How did Pillai get out?';
    const answer = 'Dev Pillai is out. He was bowled by Tanmay Vyas for 1 run off 3 balls.';
    expect(check(question, answer)).toBeNull();
    expect(check(question, answer.replace('1 run', '17 runs'))).not.toBeNull();
  });

  it('wants a name when the question is who, not when it is what the score was', () => {
    expect(check('What was the score at the first wicket?', 'It fell at 6/1.')).toBeNull();
    expect(check('Who got out first?', 'The first wicket fell at 6/1.')).toBe('off topic');
  });

  it('tells the model whom everybody plays for', () => {
    const given = (question: string) => retrieve(question, facts, names).facts.map((f) => f.text);
    expect(given('What happened in over 2?')).toContainEqual(
      expect.stringMatching(
        /^Over 2 of innings 1, bowled by Tanmay Vyas for Jaipur Jackals: 17 runs/,
      ),
    );
    expect(given('Who is the best bowler?')).toContainEqual(
      expect.stringMatching(/^Tanmay Vyas bowling for Jaipur Jackals: 1 over/),
    );
    expect(given('Who is the top scorer?')).toContainEqual(
      expect.stringMatching(/^Rohan Varkey batting for Kochi Krakens: 20 runs/),
    );
  });

  it.each([
    'Tanmay Vyas bowled over 2 for Jaipur Jackals and gave away 17 runs.',
    'Over 2 of the Kochi Krakens innings, bowled by Tanmay Vyas, went for 17 runs.',
    'Over 2 for Kochi Krakens was bowled by Tanmay Vyas for 17 runs.',
    'Vyas took a wicket in over 2 but gave away 17, a good one for Kochi Krakens.',
    'Tanmay Vyas bowled to Rohan Varkey, who hit 2 sixes for Kochi.',
    'Tanmay Vyas bowled over 2 and it brought 17 runs for Kochi Krakens.',
    'Tanmay Vyas does not play for Kochi Krakens.',
    'The batter for Kochi facing Tanmay Vyas was Rohan Varkey.',
  ])('accepts "%s"', (answer) => {
    expect(check('What happened in over 2?', answer)).toBeNull();
  });

  it.each([
    'In over 2 Tanmay Vyas bowled for Kochi Krakens and gave away 17 runs.',
    'Tanmay Vyas took 1 wicket for Kochi in over 2.',
    'Over 2 went for 17 runs. Tanmay Vyas was the bowler. He bowled it for the Kochi Krakens.',
    'Rohan Varkey hit 2 sixes in it for Jaipur.',
  ])('refuses a player in the wrong team, as in "%s"', (answer) => {
    expect(check('What happened in over 2?', answer)).toContain('does not play for');
  });

  it('leaves the past of a player to the record books', () => {
    const past = { about: [], text: 'The record books cover the IPL up to 1 June 2026.' };
    const claim = 'Tanmay Vyas once played for Kochi Krakens.';
    const found = retrieve('Tanmay Vyas', facts, names).facts;
    expect(new FactCheck(found, names).problemWith(claim)).toContain('does not play for');
    expect(new FactCheck([...found, past], names).problemWith(claim)).toBeNull();
  });

  it('does not let a model change how somebody got out', () => {
    expect(check('How did Pillai get out?', 'Dev Pillai was bowled by Vyas for 1.')).toBeNull();
    expect(check('How did Pillai get out?', 'Dev Pillai was stumped off Vyas.')).not.toBeNull();
  });

  // Pillai made 1. The 6 on the board belonged to the team.
  it.each([
    'Dev Pillai was the last to go, for 1 run off 3 balls.',
    'Dev Pillai fell for 1, with Kochi Krakens on 6/1 after 1.1 overs.',
    'Kochi Krakens were 6 for 1 when Dev Pillai got out.',
    'Dev Pillai fell when Kochi Krakens had 6 runs for 1 wicket.',
    'The score was 6 when Dev Pillai got out.',
    'Dev Pillai 1 run banakar out hue, jab score 6/1 tha.',
    'Dev Pillai तब आउट हुए जब Kochi Krakens का स्कोर 1 विकेट पर 6 रन था।',
  ])('accepts "%s"', (answer) => {
    expect(check('Who got out last?', answer)).toBeNull();
  });

  it.each([
    'Dev Pillai got out last, being dismissed for 6 runs after 1.1 overs.',
    'Dev Pillai of Kochi Krakens was the last to go, with 6 to his name.',
    'Dev Pillai was the last to go. He made 6.',
    'Dev Pillai 6 रन बनाकर आउट हुए।',
  ])('refuses the total of the team as his own in "%s"', (answer) => {
    expect(check('Who got out last?', answer)).toContain('the team had 6');
  });
});

describe('the language of an answer', () => {
  it.each([
    ['Who is the top scorer?', 'English'],
    ['sabse zyada run kisne banaye', 'Hindi written with English letters'],
    ['सबसे ज़्यादा रन किसने बनाए?', 'Hindi'],
    ['அதிக ரன் எடுத்தவர் யார்?', 'the language of the question'],
  ])('%s: %s', (question, language) => {
    expect(languageOf(question)).toBe(language);
  });

  it('follows the latest question, whatever came before', () => {
    const history = [{ role: 'user' as const, content: 'kaun jeet raha hai' }];
    const prompt = buildPrompt('And who is second?', [], history);
    expect(prompt.at(-1)!.content).toMatch(/Answer in English\.$/);
  });
});
