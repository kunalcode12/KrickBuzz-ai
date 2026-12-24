import {
  extrasTotal,
  formatOvers,
  runRate,
  strikeRate,
  surname,
  type Extras,
  type InningsState,
} from '@krikbuzz/shared';
import { Card, CardHead } from '@/components/ui/card';
import { Td, Th } from '@/features/scoreboard/at-the-crease';
import { cn } from '@/lib/cn';

const extrasText = ({ wides, noBalls, byes, legByes }: Extras) =>
  [
    wides && `w ${wides}`,
    noBalls && `nb ${noBalls}`,
    byes && `b ${byes}`,
    legByes && `lb ${legByes}`,
  ]
    .filter(Boolean)
    .join(', ');

export function BattingTable({ innings }: { innings: InningsState }) {
  const yetToBat = innings.batting.lineup.slice(innings.batters.length);
  const extras = extrasTotal(innings.extras);
  return (
    <Card>
      <CardHead title="Batting" />
      <table className="figures mt-1 w-full">
        <thead>
          <tr>
            <Th>Batter</Th>
            <Th>R</Th>
            <Th>B</Th>
            <Th>4s</Th>
            <Th>6s</Th>
            <Th>SR</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-t border-line">
          {innings.batters.map((batter) => {
            const notOut = batter.dismissal === null;
            return (
              <tr key={batter.name} className="align-baseline">
                <th scope="row" className="py-2 text-left font-medium">
                  {batter.name}
                  <span
                    className={cn('block text-sm font-normal', notOut ? 'text-good' : 'text-muted')}
                  >
                    {batter.dismissal ?? (innings.closed ? 'not out' : 'batting')}
                  </span>
                </th>
                <Td className="font-semibold">{batter.runs}</Td>
                <Td>{batter.balls}</Td>
                <Td>{batter.fours}</Td>
                <Td>{batter.sixes}</Td>
                <Td>{batter.balls > 0 ? strikeRate(batter.runs, batter.balls).toFixed(1) : '–'}</Td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <dl className="figures mt-1 grid gap-2 border-t border-line pt-3">
        <div className="flex justify-between gap-4">
          <dt>
            Extras{' '}
            <span className="text-muted">{extras > 0 && `(${extrasText(innings.extras)})`}</span>
          </dt>
          <dd className="font-semibold">{extras}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt>
            Total{' '}
            <span className="text-muted">
              ({formatOvers(innings.legalBalls)} overs,{' '}
              {runRate(innings.runs, innings.legalBalls).toFixed(2)} an over)
            </span>
          </dt>
          <dd className="display text-2xl">
            {innings.runs}/{innings.wickets}
          </dd>
        </div>
        {yetToBat.length > 0 && (
          <div>
            <dt className="text-muted">{innings.closed ? 'Did not bat' : 'Yet to bat'}</dt>
            <dd>{yetToBat.join(', ')}</dd>
          </div>
        )}
      </dl>
    </Card>
  );
}

export function BowlingTable({ innings }: { innings: InningsState }) {
  return (
    <Card>
      <CardHead title="Bowling" />
      {innings.bowlers.length === 0 ? (
        <p className="mt-2 text-muted">Nobody has bowled yet.</p>
      ) : (
        <table className="figures mt-1 w-full">
          <thead>
            <tr>
              <Th>Bowler</Th>
              <Th>O</Th>
              <Th>M</Th>
              <Th>R</Th>
              <Th>W</Th>
              <Th>Econ</Th>
              <Th className="max-xs:hidden">Dots</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line border-t border-line">
            {innings.bowlers.map((bowler) => (
              <tr key={bowler.name}>
                <th scope="row" className="py-2.5 text-left font-medium">
                  {bowler.name}
                </th>
                <Td>{formatOvers(bowler.legalBalls)}</Td>
                <Td>{bowler.maidens}</Td>
                <Td>{bowler.runs}</Td>
                <Td className="font-semibold">{bowler.wickets}</Td>
                <Td>{runRate(bowler.runs, bowler.legalBalls).toFixed(2)}</Td>
                <Td className="max-xs:hidden">{bowler.dots}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

/** Each wicket with the stand that came before it. */
export function Partnerships({ innings }: { innings: InningsState }) {
  const highest = Math.max(1, ...innings.partnerships.map((stand) => stand.runs));
  return (
    <Card data-team={innings.batting.colour}>
      <CardHead title="Partnerships" />
      <ol className="figures mt-3 grid gap-3.5">
        {innings.partnerships.map((stand, i) => {
          const fall = innings.falls[i];
          return (
            <li key={stand.wicket} className="grid gap-1.5">
              <p className="flex justify-between gap-3">
                <span className="truncate">{stand.batters.map(surname).join(' and ')}</span>
                <span className="shrink-0">
                  <b className="font-semibold">{stand.runs}</b>{' '}
                  <span className="text-muted">({stand.balls})</span>
                </span>
              </p>
              <div className="h-2 rounded-full bg-sunken">
                <div
                  className="h-full min-w-2 rounded-full bg-team-mark transition-[width] duration-500 ease-soft"
                  style={{ width: `${(stand.runs / highest) * 100}%` }}
                />
              </div>
              <p className="text-sm text-muted">
                {fall
                  ? `${surname(fall.player)} out at ${fall.runs}, over ${fall.overs}`
                  : 'Unbroken'}
              </p>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
