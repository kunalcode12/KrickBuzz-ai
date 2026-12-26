# Krikbuzz Live

A cricket match centre for your phone, with a live match that never ends. Every ball reaches every fan
in well under a second. Fans guess the runs in the next over, watch from a seat in the stadium, argue
in the chat, and ask the match questions in plain language.

[Open the app](https://krick-buzz-ai.vercel.app) ·
[API](https://krikbuzz-api-bevf.onrender.com/api/health) ·
[API reference](docs/API.md) ·
[How it works](docs/ARCHITECTURE.md)

![The match centre on a big screen: commentary, the stadium after a six, predictions, the players at the crease, and the chat, where the third umpire has just checked a claim](docs/images/dashboard.webp)

![Five phone screens: the live score, the stadium, the chat, the commentators and the real matches](docs/images/phones.webp)

The live match sends the real sides of famous T20 matches out again, from the first IPL final to the
World Cup final of 2026. A simulator bowls a ball every 2.5 seconds, follows the rules of T20, and
starts the next game when one is over. The players are real and the result is not, so the app says
that it is played again with a new ending.

## What is in it

- **Live score.** Scoreboard, commentary, run race, partnerships, and a map of where the runs went.
  If you lose your signal, you get back every ball you missed, in order.
- **The stadium.** One tap turns the scoreboard into a ground in 3D. The bowler runs in, the bat
  swings, the ball goes where it was hit, and the crowd cheers, groans or boos. Watch it like on TV,
  from a seat in the stands or from above, and let it fill the whole screen of your phone.
- **17 real matches.** Watch an IPL or World Cup classic ball by ball as it happened, or give it a new
  ending. Pause it, speed it up, or jump to the next wicket.
- **Six commentators,** from a dry professor to a grandmother on her sofa. Each tells the ball in a
  style of their own, celebrates or sulks, and reads it out loud if you like.
- **Predictions.** Guess the runs in an over before it starts. 10 points for the right range, 3 for
  the one next to it, and a leaderboard that moves after every over.
- **Ask the match.** "Who is the top scorer?" and then "and his strike rate?", in English or Hindi,
  typed or spoken. Every number in an answer is checked against the scorecard, and a question the
  data can't answer gets an honest no.
- **Fan chat** with replies, reactions, stickers and GIFs. Does somebody claim something? Reply with
  `@ai`, and the third umpire checks it against the scorecard, the record books or the laws of the
  game. A rate limit and moderation, which also understands Hindi, keep it friendly.
- **Commentary.** A line comes with every ball, and AI replaces it with a livelier one a few seconds
  later. After each innings there is a short story with three highlights.
- **Wicket alerts,** even while the app is closed. You can install the app, and the scorecard opens
  without a connection.

## Run it

You need Node 24.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. Nothing has to be set up: without any settings, the API keeps its data
in an embedded Postgres in `apps/api/.data`, runs as a single server, and answers questions straight
from the scorecard.

To add the rest, copy `apps/api/.env.example` to `apps/api/.env` and fill in what you have.

| Setting                                                      | What it adds                                                                            |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                               | A real Postgres, for example from Supabase                                              |
| `REDIS_URL`                                                  | Several API servers that share one match                                                |
| `GROQ_API_KEY`<br>`GEMINI_API_KEY`<br>`OPENROUTER_API_KEY`   | AI for commentary, stories, answers and moderation. One key is enough, more last longer |
| `ADMIN_EMAIL`<br>`ADMIN_PASSWORD`                            | An admin account, which can order a six or a wicket at `/admin`                         |
| `VAPID_PUBLIC_KEY`<br>`VAPID_PRIVATE_KEY`<br>`VAPID_SUBJECT` | Wicket alerts                                                                           |
| `JWT_SECRET`                                                 | Signs the logins. Required in production, together with `DATABASE_URL`                  |

The website has two settings of its own, in `apps/web/.env.local`:

| Setting                     | What it does                                                                                         |
| --------------------------- | ---------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`       | Where the API is, when it is not on `http://localhost:4000`                                          |
| `NEXT_PUBLIC_KLIPY_API_KEY` | GIFs in the chat, with a free key from [KLIPY](https://partner.klipy.com/). Stickers work without it |

## Tests

```bash
npm test              # unit tests, API tests, and the contract from the brief
npm run test:e2e      # the whole app in Chrome, on a phone and on a desktop screen
npm run typecheck && npm run lint && npm run format:check
```

They need no database, no Redis and no keys. CI also runs the API tests against a real Postgres and a
real Redis, which you can do as well by setting `TEST_DATABASE_URL` and `TEST_REDIS_URL`. Never use the
ones of a running match, because its fans would get messages from the tests.

Two checks also work on a server that is already deployed:

```bash
# Goes through every endpoint the brief asks for
CONTRACT_URL=https://krikbuzz-api-bevf.onrender.com npm run contract -w @krikbuzz/api

# Connects 100 fans. Every ball has to reach all of them within a second, and the ones who
# are cut off have to get back everything they missed
npm run live-check -- https://krikbuzz-api-bevf.onrender.com --fans 100
```

In PowerShell the first one is
`$env:CONTRACT_URL='https://krikbuzz-api-bevf.onrender.com'; npm run contract -w @krikbuzz/api`.

## Finding your way around

```
apps/api           the Express API, the live socket, the simulator and everything with AI
apps/web           the Next.js website
packages/shared    the scoring rules and message types that both of them use
docs               API reference, and how it all works
tools              the live check, and the import of real matches
```

| What                        | Code                                                                                                         | Tests                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Accounts and roles          | [auth](apps/api/src/auth)                                                                                    | [auth.test.ts](apps/api/test/auth.test.ts)                                                             |
| Scoring                     | [scoring.ts](packages/shared/src/cricket/scoring.ts)                                                         | [scoring.test.ts](packages/shared/test/scoring.test.ts)                                                |
| The simulator               | [simulator](apps/api/src/simulator)                                                                          | [simulator.test.ts](apps/api/test/simulator.test.ts), [clock.test.ts](apps/api/test/clock.test.ts)     |
| Live balls and catching up  | [hub.ts](apps/api/src/realtime/hub.ts), [live-match.ts](apps/api/src/matches/live-match.ts)                  | [live.test.ts](apps/api/test/live.test.ts)                                                             |
| Several servers             | [bus.ts](apps/api/src/realtime/bus.ts), [runner.ts](apps/api/src/simulator/runner.ts)                        | [cluster.test.ts](apps/api/test/cluster.test.ts), [bus.test.ts](apps/api/test/bus.test.ts)             |
| Predictions and leaderboard | [predictions](apps/api/src/predictions)                                                                      | [predictions.test.ts](apps/api/test/predictions.test.ts)                                               |
| Chat and moderation         | [chat](apps/api/src/chat), [abuse-judge.ts](apps/api/src/ai/abuse-judge.ts)                                  | [chat.test.ts](apps/api/test/chat.test.ts), [abuse-judge.test.ts](apps/api/test/abuse-judge.test.ts)   |
| The third umpire            | [third-umpire.ts](apps/api/src/chat/third-umpire.ts), [record-book.ts](apps/api/src/classics/record-book.ts) | [chat-extras.test.ts](apps/api/test/chat-extras.test.ts)                                               |
| Ask the match               | [ask](apps/api/src/ask), [fact-check.ts](apps/api/src/ai/fact-check.ts)                                      | [retrieval.test.ts](apps/api/test/retrieval.test.ts), [ask.test.ts](apps/api/test/ask.test.ts)         |
| Commentary and stories      | [commentary](apps/api/src/commentary)                                                                        | [commentary.test.ts](apps/api/test/commentary.test.ts)                                                 |
| Real matches                | [classics](apps/api/src/classics), [playback.ts](apps/web/src/features/classics/playback.ts)                 | [classics.test.ts](apps/api/test/classics.test.ts), [playback.test.ts](apps/web/test/playback.test.ts) |
| The stadium                 | [stadium](apps/web/src/features/stadium)                                                                     | [stadium.test.ts](apps/web/test/stadium.test.ts), [stadium.spec.ts](apps/web/e2e/stadium.spec.ts)      |
| Profiles and photos         | [profile](apps/api/src/profile)                                                                              | [profile.test.ts](apps/api/test/profile.test.ts)                                                       |
| Switching between AI models | [gateway.ts](apps/api/src/ai/gateway.ts)                                                                     | [gateway.test.ts](apps/api/test/gateway.test.ts)                                                       |
| Wicket alerts               | [push](apps/api/src/push), [sw.js](apps/web/public/sw.js)                                                    | [push.test.ts](apps/api/test/push.test.ts)                                                             |
| The required contract       | [app.ts](apps/api/src/app.ts)                                                                                | [contract.test.ts](apps/api/test/contract.test.ts)                                                     |
| Offline, voice, whole app   | [features](apps/web/src/features)                                                                            | [e2e](apps/web/e2e)                                                                                    |

## Deploy it

The free plans of Supabase, Upstash, Render and Vercel are enough. Keep the first three in one city,
because every ball takes a few trips to the database. The blueprint uses Singapore, the Render region
closest to India.

1. **Supabase:** create a project, then copy the **Session pooler** address under Connect. That is
   `DATABASE_URL`.
2. **Upstash:** create a Redis database and copy the address that starts with `rediss://`. That is
   `REDIS_URL`.
3. **Render:** choose New > Blueprint and pick this repository. Render reads
   [render.yaml](render.yaml) and asks for the settings from the table above.
4. **Vercel:** import the repository, set the root directory to `apps/web`, and set
   `NEXT_PUBLIC_API_URL` to the Render address, without a slash at the end.
5. Back on **Render**, set `WEB_ORIGINS` to the Vercel address, so other websites can't use the API.

The API creates its tables when it starts for the first time.

## Good to know

- Render's free plan puts a server to sleep after 15 minutes without a request. So the API calls its
  own address every five minutes, and the match goes on when nobody is there. That takes 744 of the
  750 free hours in a long month, so keep no second free server in the same account.
- The free AI plans allow about 1,350 requests a day in total. When they are used up, fans keep the
  commentary line that came with the ball, and answers come straight from the scorecard.
- iPhones only allow alerts once the app is on the Home Screen (iOS 16.4 or later).
- Overs start at 0 in the API, as in 14.3 on a scoreboard. The website says "over 15" for that one.
- A scorecard says how many runs a ball brought, but not which shot it was. In the real matches, the
  length, the line and the shot are filled in to fit.
- Only T20 matches are in here, because the whole app is made for 20 overs a side.

## Whose work is in it

- The real matches and career numbers contain information from [Cricsheet](https://cricsheet.org),
  which is made available under the
  [Open Data Commons Attribution License](https://opendatacommons.org/licenses/by/1-0/).
- The player photos are from Wikimedia Commons. [photos.json](apps/web/src/features/credits/photos.json)
  names the photographer, the licence and the source of each, and the app shows the list at `/credits`.
- The club badges were drawn for this project. The official logos belong to the clubs and are not free
  to use. Whoever has permission can put them into [public/teams](apps/web/public/teams) under the same
  file names.
- The commentators are made up, and so are their pictures and voices.

This is a fan project. It has no connection to the clubs, the players, the BCCI or the ICC.
