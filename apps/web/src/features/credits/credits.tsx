import type { ReactNode } from 'react';
import { Card, CardHead } from '@/components/ui/card';
import { PlayerPhoto } from '@/components/ui/player-photo';
import photos from './photos.json';

const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer"
    className="font-medium text-text underline decoration-current/30 decoration-2 underline-offset-4 hover:decoration-current"
  >
    {children}
  </a>
);

function Source({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHead title={title} />
      <div className="mt-2 grid gap-2 leading-relaxed text-muted">{children}</div>
    </Card>
  );
}

/** Whose work is in here, and on which terms. Most of the licences ask for exactly this page. */
export function Credits() {
  return (
    <div className="grid gap-3.5 *:min-w-0">
      <div className="grid gap-3.5 *:min-w-0 md:grid-cols-2 xl:grid-cols-4">
        <Source title="The matches">
          <p>
            Contains information from <Out href="https://cricsheet.org">Cricsheet</Out>, which is
            made available under the{' '}
            <Out href="https://opendatacommons.org/licenses/by/1-0/">
              Open Data Commons Attribution License
            </Out>
            .
          </p>
          <p>
            Every ball of the real matches is from there, and so are the career numbers. How a ball
            was bowled and hit is filled in by us, because no scorecard says that.
          </p>
        </Source>
        <Source title="Badges and flags">
          <p>
            The club badges were drawn for this site. They are not the official logos, which belong
            to the clubs. National teams carry their flag.
          </p>
          <p>
            This is a fan project. It has no connection to the clubs, the players, the BCCI or the
            ICC.
          </p>
        </Source>
        <Source title="The commentators">
          <p>
            They are made up, all of them. Their lines were written for this site, some of them by
            an AI while the match is on. Those carry a small star.
          </p>
          <p>
            The stadium, its people and every sound in it are drawn and made by the site itself.
          </p>
        </Source>
        <Source title="Everything else">
          <p>
            GIFs from <Out href="https://klipy.com">KLIPY</Out>, icons from{' '}
            <Out href="https://lucide.dev">Lucide</Out>, 3D with{' '}
            <Out href="https://threejs.org">three.js</Out>.
          </p>
          <p>
            The letters are <Out href="https://vercel.com/font">Geist</Out> and{' '}
            <Out href="https://fonts.google.com/specimen/Saira+Semi+Condensed">
              Saira Semi Condensed
            </Out>
            , both under the SIL Open Font License.
          </p>
        </Source>
      </div>
      <Card>
        <CardHead title="Player photos" />
        <p className="mt-2 max-w-3xl leading-relaxed text-muted">
          All {photos.length} are from Wikimedia Commons, by people who share their work with
          everybody. We cut them to the face and made them smaller. Our versions are under the same
          licence as the originals.
        </p>
        <ul className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {photos.map(({ player, by, licence, licenceUrl, source }) => (
            <li key={player} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
              <PlayerPhoto name={player} colour="violet" className="size-13" />
              <div className="text-sm">
                <p className="text-base font-medium">{player}</p>
                <p className="break-words text-muted">
                  <Out href={source}>Photo</Out> by {by},{' '}
                  {licenceUrl ? <Out href={licenceUrl}>{licence}</Out> : licence}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
