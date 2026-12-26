# Krikbuzz Live

[![CI](https://github.com/kunalcode12/KrickBuzz-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/kunalcode12/KrickBuzz-ai/actions/workflows/ci.yml)

A real-time cricket match centre. A simulator bowls a ball every 2.5 seconds in a match that never ends,
and a WebSocket hub sends each ball to every fan in well under a second. On top of that feed: over
predictions with a live leaderboard, a moderated fan chat, AI commentary, a 3D stadium, and an "Ask the
match" that can only answer from the stored scorecard.

- **Live app:** https://krick-buzz-ai.vercel.app
- **API:** https://krikbuzz-api-bevf.onrender.com
  ([health check](https://krikbuzz-api-bevf.onrender.com/api/health))
- **WebSocket:** `wss://krikbuzz-api-bevf.onrender.com/ws?matchId=demo&since=0`
- **Documents:** [ARCHITECTURE.md](ARCHITECTURE.md) and the [API reference](docs/API.md)

![The match centre on a big screen: commentary, the stadium after a six, predictions, the players at the crease, and the chat, where the third umpire has just checked a claim](docs/images/dashboard.webp)

![Five phone screens: the live score, the stadium, the chat, the commentators and the real matches](docs/images/phones.webp)

**Contents:**
[Test logins](#test-logins) ·
[Feature status](#feature-status) ·
[How it works](#how-it-works) ·
[Tech stack](#tech-stack) ·
[Setup](#setup) ·
[Environment variables](#environment-variables) ·
[API contract](#api-contract) ·
[Tests](#tests) ·
[Performance](#performance) ·
[Deployment](#deployment) ·
[AI usage log](#ai-usage-log) ·
[Known limits](#known-limits) ·
[Project structure](#project-structure) ·
[Data and credits](#data-and-credits)

## Test logins

For the [live app](https://krick-buzz-ai.vercel.app/login) and the live API:

| Role  | Email                    | Password              | Can do                                                                                    |
| ----- | ------------------------ | --------------------- | ----------------------------------------------------------------------------------------- |
| Fan   | `test-fan@example.com`   | `krikbuzz-fan-2026`   | Predict, chat, react and ask questions                                                    |
| Admin | `test-admin@example.com` | `krikbuzz-admin-2026` | The same, and order a six or a wicket on [/admin](https://krick-buzz-ai.vercel.app/admin) |

The admin can also delete chat messages. Both accounts are public on purpose and only exist for testing. No
other credentials are in this repository. There is one prediction per fan and over, so when somebody else is
using the test fan, sign up with any address. No email is sent.

The same from a terminal:

```bash
API=https://krikbuzz-api-bevf.onrender.com
LOGIN=$(printf '{"email":"%s","password":"%s"}' test-fan@example.com krikbuzz-fan-2026)
TOKEN=$(curl -s --json "$LOGIN" $API/api/auth/login | node -pe 'JSON.parse(fs.readFileSync(0)).token')

curl -s -H "Authorization: Bearer $TOKEN" --json '{"question":"Who is the top scorer?"}' \
  $API/api/matches/demo/ask

# The live feed: every ball of the current game so far, then a new one every 2.5 seconds
npx wscat -c "wss://krikbuzz-api-bevf.onrender.com/ws?matchId=demo&since=0"
```

## Feature status

Everything in the brief is done and runs on the live app.

| ID  | Feature                     | Status | How                                                                                                                                | Code                                                                                        | Tests                                                                                                         |
| --- | --------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| M1  | Sign-up, login, roles       | Done   | argon2id hashes, JWT for 7 days, and the admin role is read from the database on every admin request                               | [auth](apps/api/src/auth)                                                                   | [auth.test.ts](apps/api/test/auth.test.ts)                                                                    |
| M2  | Live feed and scorecard     | Done   | Every ball is stored with a `seq` that goes up by one. The scorecard is the sum of the balls, and only legal ones count in overs   | [scoring.ts](packages/shared/src/cricket/scoring.ts), [simulator](apps/api/src/simulator)   | [scoring.test.ts](packages/shared/test/scoring.test.ts), [simulator.test.ts](apps/api/test/simulator.test.ts) |
| M3  | Realtime and reconnect      | Done   | Each ball is encoded once for all fans. A reconnecting client sends its last `seq` and gets the missed balls first, in order       | [hub.ts](apps/api/src/realtime/hub.ts), [live-match.ts](apps/api/src/matches/live-match.ts) | [live.test.ts](apps/api/test/live.test.ts), [connection.test.ts](apps/web/test/connection.test.ts)            |
| M4  | Predictions and leaderboard | Done   | A unique constraint stops second picks, a row lock stops late ones, and points are part of the transaction of the over's last ball | [predictions](apps/api/src/predictions)                                                     | [predictions.test.ts](apps/api/test/predictions.test.ts)                                                      |
| M5  | Fan chat                    | Done   | 5 messages in 10 seconds, then 429. A word list and an AI classifier refuse abuse with 422, in English and Hindi                   | [chat](apps/api/src/chat), [abuse-judge.ts](apps/api/src/ai/abuse-judge.ts)                 | [chat.test.ts](apps/api/test/chat.test.ts), [abuse-judge.test.ts](apps/api/test/abuse-judge.test.ts)          |
| M6a | AI commentary               | Done   | An instant line comes with the ball. An AI line, checked against that ball, replaces it about three seconds later                  | [commentary](apps/api/src/commentary)                                                       | [commentary.test.ts](apps/api/test/commentary.test.ts)                                                        |
| M6b | Ask the match               | Done   | Code finds the answer and up to 60 facts, a model only words it, and every sentence is checked before it is shown                  | [ask](apps/api/src/ask), [fact-check.ts](apps/api/src/ai/fact-check.ts)                     | [retrieval.test.ts](apps/api/test/retrieval.test.ts), [ask.test.ts](apps/api/test/ask.test.ts)                |
| M7  | Product quality             | Done   | Mobile first, with skeletons and empty, error and offline states. Every screen passes axe on phone and desktop                     | [apps/web/src](apps/web/src)                                                                | [pages.spec.ts](apps/web/e2e/pages.spec.ts)                                                                   |
| G1  | Several API servers         | Done   | Redis pub/sub carries each ball once per server. A lease in Postgres decides which one bowls                                       | [bus.ts](apps/api/src/realtime/bus.ts), [runner.ts](apps/api/src/simulator/runner.ts)       | [cluster.test.ts](apps/api/test/cluster.test.ts), [bus.test.ts](apps/api/test/bus.test.ts)                    |
| G2  | Innings summary             | Done   | A story with three highlights is there at once, and a checked AI version replaces it                                               | [summary.writer.ts](apps/api/src/commentary/summary.writer.ts)                              | [commentary.test.ts](apps/api/test/commentary.test.ts)                                                        |
| B1  | Push notifications          | Done   | Web Push for every wicket, also while the app is closed                                                                            | [push](apps/api/src/push)                                                                   | [push.test.ts](apps/api/test/push.test.ts)                                                                    |
| B2  | Offline scorecard (PWA)     | Done   | Installable. A service worker keeps the app and the last saved scorecard                                                           | [sw.js](apps/web/public/sw.js)                                                              | [offline.spec.ts](apps/web/e2e/offline.spec.ts)                                                               |
| B3  | Voice "Ask the match"       | Done   | The browser turns speech into text, and reads the answer out loud                                                                  | [voice](apps/web/src/features/voice)                                                        | [voice.spec.ts](apps/web/e2e/voice.spec.ts)                                                                   |

Beyond the brief:

| Feature                                                                  | Status                                                            | Code                                                                                                       | Tests                                                                                                  |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 3D stadium with three cameras and crowd noise, driven by the same balls  | Done                                                              | [stadium](apps/web/src/features/stadium)                                                                   | [stadium.test.ts](apps/web/test/stadium.test.ts), [stadium.spec.ts](apps/web/e2e/stadium.spec.ts)      |
| 17 real IPL and World Cup matches, as they happened or with a new ending | Done                                                              | [classics](apps/api/src/classics)                                                                          | [classics.test.ts](apps/api/test/classics.test.ts), [playback.test.ts](apps/web/test/playback.test.ts) |
| Six commentators with their own style, faces and voice                   | Done                                                              | [commentators](apps/web/src/features/commentators), [characters.ts](apps/api/src/commentary/characters.ts) | [commentators.test.ts](apps/web/test/commentators.test.ts)                                             |
| Third umpire: reply `@ai` to a claim in the chat, and it is checked      | Done                                                              | [third-umpire.ts](apps/api/src/chat/third-umpire.ts)                                                       | [chat-extras.test.ts](apps/api/test/chat-extras.test.ts)                                               |
| Replies, reactions, stickers, tagging, profile photos                    | Done                                                              | [chat](apps/web/src/features/chat), [profile](apps/api/src/profile)                                        | [chat.spec.ts](apps/web/e2e/chat.spec.ts), [profile.test.ts](apps/api/test/profile.test.ts)            |
| GIF search in the chat                                                   | Built and tested, but off on the live app, which has no KLIPY key | [gifs.ts](apps/web/src/features/chat/gifs.ts)                                                              | [gifs.test.ts](apps/web/test/gifs.test.ts)                                                             |

## How it works

```mermaid
flowchart LR
  simulator["Simulator<br/>every 2.5 s"] -->|"1. save"| postgres[("Postgres")]
  simulator -->|"2. add"| memory["Live match<br/>in memory"]
  memory -->|"3. send, 0.6 kB"| hub["WebSocket hub"]
  hub --> fans["Every fan"]
  memory -.->|"to other servers"| redis[("Redis")]
  redis -.-> hubs["Their hubs<br/>and fans"]
  memory -.->|"4. afterwards"| ai["AI commentary<br/>and stories"]
  ai -.->|"checked lines"| hub
```

- **Saved first, sent second.** One transaction stores the ball, moves the match forward and settles the
  predictions of a finished over. So nobody sees a ball that a crash could take back.
- **`seq` is the whole recovery protocol.** It never skips and never starts again, also from one game to the
  next. The last number a client has seen is all it needs to catch up.
- **One set of scoring rules.** Server and browser run the same code from
  [packages/shared](packages/shared), so a ball is a message of 0.6 kB instead of a scorecard of 50 kB.
- **AI never stands in front of the feed.** It works on balls that fans already have. When a model is slow,
  wrong or out of quota, the line that came with the ball stays.
- **No vector search.** "Who is the top scorer?" needs the highest number, and no text is similar to that.
  Forty small topics compute the answer from the scorecard instead.

[ARCHITECTURE.md](ARCHITECTURE.md) has the full [diagram](ARCHITECTURE.md#architecture-diagram), the
[data model](ARCHITECTURE.md#data-model), the [trade-offs](ARCHITECTURE.md#trade-offs), what happens
[when something breaks](ARCHITECTURE.md#when-something-breaks) and
[what breaks first with 100,000 fans](ARCHITECTURE.md#what-breaks-first-with-100000-fans).

## Tech stack

| Part     | Technology                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------ |
| Website  | Next.js 16, React 19, Tailwind CSS 4, TanStack Query 5, Zustand 5, three.js                                  |
| API      | Node.js 24, Express 5, ws 8, Zod 4, Drizzle ORM, jose, argon2, web-push, pino                                |
| Data     | PostgreSQL on Supabase, Redis on Upstash, and PGlite (Postgres inside the process) for development and tests |
| AI       | Groq, Gemini and OpenRouter, on their free plans only                                                        |
| Language | TypeScript 6 in strict mode everywhere, in one npm workspace                                                 |
| Quality  | Vitest 5, Playwright, axe-core, ESLint 9, Prettier 3, GitHub Actions                                         |
| Hosting  | Vercel for the website, Render for the API, both on free plans                                               |

## Setup

You need Node.js 24 with npm. No Docker, no database and no keys.

```bash
git clone https://github.com/kunalcode12/KrickBuzz-ai.git
cd KrickBuzz-ai
npm ci
npm run dev
```

The website is on http://localhost:3000 and the API on http://localhost:4000. Without any settings the API
keeps its data in an embedded Postgres in `apps/api/.data`, runs as a single server, and answers questions
straight from the scorecard, without AI.

To add a real database, Redis, AI, an admin or wicket alerts, copy the two templates and fill in what you
have:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

| Command                                     | What it does                                             |
| ------------------------------------------- | -------------------------------------------------------- |
| `npm run dev`                               | Starts API and website, and reloads them on every change |
| `npm run build`                             | Builds both for production                               |
| `npm test`                                  | Unit, API and contract tests                             |
| `npm run test:e2e`                          | The whole app in Chrome                                  |
| `npm run typecheck`, `lint`, `format:check` | Types, ESLint and Prettier                               |
| `npm run live-check -- <url> --fans 100`    | Load test against a running server                       |
| `npm run db:generate -w @krikbuzz/api`      | Writes a migration after a change to the database schema |

## Environment variables

Every variable is explained in the templates: [apps/api/.env.example](apps/api/.env.example) and
[apps/web/.env.example](apps/web/.env.example). Real `.env` files are ignored by Git.

**API** (`apps/api/.env`)

| Variable                                                                              | Needed          | Default           | Purpose                                                                                 |
| ------------------------------------------------------------------------------------- | --------------- | ----------------- | --------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                                        | in production   | embedded Postgres | Postgres. On Supabase, the address of the Session pooler                                |
| `JWT_SECRET`                                                                          | in production   | one for local use | Signs the logins. At least 32 characters                                                |
| `REDIS_URL`                                                                           | with 2+ servers | off               | Pub/sub between servers, and rate limits they share                                     |
| `GROQ_API_KEY`<br>`GEMINI_API_KEY`<br>`OPENROUTER_API_KEY`                            | no              | off               | AI for commentary, stories, answers and moderation. One key is enough, more last longer |
| `ADMIN_EMAIL`<br>`ADMIN_PASSWORD`                                                     | no              | off               | The admin account. The server creates it when it starts                                 |
| `VAPID_PUBLIC_KEY`<br>`VAPID_PRIVATE_KEY`<br>`VAPID_SUBJECT`                          | no              | off               | Wicket alerts. `npx web-push generate-vapid-keys` makes a pair of keys                  |
| `WEB_ORIGINS`                                                                         | no              | every site        | The sites that may call the API, separated by commas                                    |
| `PORT`<br>`BALL_INTERVAL_MS`<br>`DATABASE_POOL_SIZE`                                  | no              | 4000, 2500, 5     | Port, time between two balls, database connections                                      |
| `GROQ_MODELS`<br>`GEMINI_MODELS`<br>`OPENROUTER_MODELS`<br>`GEMINI_MODERATION_MODEL`  | no              | see below         | Other models than the ones in the [AI usage log](#ai-usage-log)                         |
| `GROQ_REQUESTS_PER_DAY`<br>`GEMINI_REQUESTS_PER_DAY`<br>`OPENROUTER_REQUESTS_PER_DAY` | no              | 100, 500, 50      | How many requests a day each model may use                                              |

**Website** (`apps/web/.env.local`). Both values become part of the public page, so they are never secret.

| Variable                    | Needed        | Default                 | Purpose                                                                    |
| --------------------------- | ------------- | ----------------------- | -------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`       | when deployed | `http://localhost:4000` | Address of the API, without a slash at the end                             |
| `NEXT_PUBLIC_KLIPY_API_KEY` | no            | off                     | GIFs in the chat, with a free key from [KLIPY](https://partner.klipy.com/) |

## API contract

The endpoints of the brief, with exactly its names. `demo` is the match that is always live, and a token goes
into the header `Authorization: Bearer <token>`.

| Endpoint                                 | Who      | Request                                                    | Answer                                                                     |
| ---------------------------------------- | -------- | ---------------------------------------------------------- | -------------------------------------------------------------------------- |
| `GET /api/health`                        | everyone |                                                            | `{ "status": "ok" }`                                                       |
| `POST /api/auth/signup`                  | everyone | `{ email, password, name }`                                | 201 `{ token, user }`                                                      |
| `POST /api/auth/login`                   | everyone | `{ email, password }`                                      | 200 `{ token, user }`                                                      |
| `GET /api/matches`                       | everyone |                                                            | `{ matches: [...] }`                                                       |
| `GET /api/matches/:id/balls?since=<seq>` | everyone |                                                            | `{ balls: [...] }`, every ball after `seq`                                 |
| `WS /ws?matchId=<id>&since=<seq>`        | everyone |                                                            | Missed balls, then live ones: `{ "type": "ball", "seq": 4266, ... }`       |
| `POST /api/matches/:id/predictions`      | fan      | `{ innings, over, bucket }`, bucket `0-5`, `6-10` or `11+` | 201 `{ prediction }`, or 409 when the over has begun or already has a pick |
| `GET /api/matches/:id/leaderboard`       | everyone |                                                            | `{ leaderboard: [...] }`                                                   |
| `POST /api/matches/:id/chat`             | fan      | `{ text }`                                                 | 201 `{ message }`, 422 for abuse, 429 for the sixth message in 10 seconds  |
| `POST /api/matches/:id/ask`              | fan      | `{ question }`                                             | `{ answer, refused, card, answeredBy }`                                    |
| `POST /api/matches/:id/simulate`         | admin    | `{ balls?, outcome? }`                                     | `{ balls: [...] }`, 401 without a login, 403 for fans                      |

Overs start at 0, as in 14.3 on a scoreboard. Replays go back 2,000 balls, which is about 80 minutes. Whoever
is further behind starts with the current game. All 28 endpoints, every WebSocket message, the error codes and
the limits are in the [API reference](docs/API.md).

## Tests

| Suite                                   | What it covers                                                                      | Tests |
| --------------------------------------- | ----------------------------------------------------------------------------------- | ----: |
| [packages/shared](packages/shared/test) | Scoring rules: extras, free hits, overs, results, points                            |    25 |
| [apps/api](apps/api/test)               | Contract, accounts, replay, several servers, predictions, chat, AI gateway, answers |   621 |
| [apps/web](apps/web/test)               | Client logic: live data, connection, playback, stadium, chat                        |    93 |
| [apps/web/e2e](apps/web/e2e)            | The whole app in Chrome on a phone and a desktop screen, with accessibility checks  |    53 |

They need no database, no Redis and no keys. On every push [CI](.github/workflows/ci.yml) checks format, types
and lint, runs the tests against a real Postgres 17 and Redis 8, and then the browser tests. To do the same
yourself, set `TEST_DATABASE_URL` and `TEST_REDIS_URL`, but never to the ones of a running match.

Two checks also work on a server that is already deployed:

```bash
# Goes through every endpoint of the brief
CONTRACT_URL=https://krikbuzz-api-bevf.onrender.com npm run contract -w @krikbuzz/api

# Connects 100 fans. Every ball has to reach all of them within a second, and the ones who
# are cut off have to get back everything they missed
npm run live-check -- https://krikbuzz-api-bevf.onrender.com --fans 100
```

In PowerShell the first one is
`$env:CONTRACT_URL='https://krikbuzz-api-bevf.onrender.com'; npm run contract -w @krikbuzz/api`.

## Performance

Measured on the live app, on free plans, from a laptop 90 ms away from the server:

| What                                         | Result                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------ |
| A ball reaching all of 100 fans              | Usually within 6 ms from the first fan to the last, 0.3 seconds at worst |
| Longest wait for the next ball               | 2.5 seconds (the brief allows 3)                                         |
| From an admin's click to the last of 50 fans | 0.10 to 0.15 seconds                                                     |
| Fans who were cut off                        | Got every missed ball, in order                                          |
| Two API servers with 50 fans each            | No ball missing or doubled, and the second server is 14 ms behind        |
| Answer in "Ask the match"                    | About 0.5 seconds                                                        |

One server on a laptop reaches 1,000 fans in 23 ms and 3,000 in 52 ms. More numbers are in
[How fast it is](ARCHITECTURE.md#how-fast-it-is).

## Deployment

The free plans of Supabase, Upstash, Render and Vercel are enough. Keep the first three in one city,
because every ball takes a few trips to the database. The blueprint uses Singapore, the Render region
closest to India.

1. **Supabase:** create a project, then copy the **Session pooler** address under Connect. That is
   `DATABASE_URL`.
2. **Upstash:** create a Redis database and copy the address that starts with `rediss://`. That is
   `REDIS_URL`.
3. **Render:** choose New > Blueprint and pick this repository. Render reads [render.yaml](render.yaml),
   makes a `JWT_SECRET`, and asks for the other settings.
4. **Vercel:** import the repository, set the root directory to `apps/web`, and set `NEXT_PUBLIC_API_URL`
   to the Render address, without a slash at the end.
5. Back on **Render**, set `WEB_ORIGINS` to the Vercel address, so other websites can't use the API.

The API creates its tables when it starts for the first time. A push to `main` deploys the website again, and
the API as well if something in it has changed. Before the old server stops, it hands the match over to the
new one.

## AI usage log

### In the app

Every request to a chat model goes through one [gateway](apps/api/src/ai/gateway.ts). It counts requests per
model, moves on to the next one when a model is out of quota, silent for too long or broken, and passes on the
whole conversation. The daily counts are kept in the table `ai_usage` and shown on `/admin`.

| Used for                 | Order                                 | What the model gets                                                   | Check before fans see it                                                                       | Without any model     |
| ------------------------ | ------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------- |
| Commentary               | Gemini, Groq, OpenRouter              | The data of about three balls at a time, only while fans are watching | [line-check.ts](apps/api/src/commentary/line-check.ts): result, names and numbers fit the ball | The instant line      |
| Ask the match            | Groq, Gemini, OpenRouter              | The computed answer, up to 60 facts and the conversation              | [fact-check.ts](apps/api/src/ai/fact-check.ts): every number and name is backed by a fact      | The computed answer   |
| Third umpire in the chat | Groq, Gemini, OpenRouter              | The claim, and facts from the scorecard and the record books          | The same                                                                                       | The best of the facts |
| Innings summary          | Gemini, Groq, OpenRouter              | The facts of that innings                                             | The same                                                                                       | A story made by code  |
| Chat moderation          | `gemini-decision-2`, then chat models | The message, and nothing about its author                             | It only says how likely abuse is                                                               | The word list         |

| Provider   | Models                                                          | Requests a day |
| ---------- | --------------------------------------------------------------- | -------------: |
| Groq       | `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b` |       100 each |
| Gemini     | `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`                |       500 each |
| OpenRouter | `openrouter/free`                                               |             50 |

The prompts are in the code, next to where they are used:
[questions](apps/api/src/ask/prompt.ts), [commentary](apps/api/src/commentary/commentary.writer.ts),
[characters](apps/api/src/commentary/characters.ts), [summaries](apps/api/src/commentary/summary.writer.ts),
[third umpire](apps/api/src/chat/third-umpire.ts) and [moderation](apps/api/src/ai/abuse-judge.ts).
[How the AI is kept from making up stats](ARCHITECTURE.md#how-the-ai-is-kept-from-making-up-stats) lists what
real models got wrong, and which check catches it now.

### While building it

I built this with **Claude Code** by Anthropic. It wrote most of the code, the tests and the documentation from
my requirements. What to build, and the decisions behind it, are mine.

| Part       | What the AI did                                                        | What I did                                                                                                                        |
| ---------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Plan       | Compared the free plans and their limits, and proposed an architecture | Set the stack and the order of the AI providers, and approved the plan before any code was written                                |
| Features   | Wrote the API, the simulator, the website and the stadium              | Chose what goes beyond the brief: real matches, commentators with a character, a seat in the stadium, GIFs, and `@ai` in the chat |
| Design     | Wrote the components, and drew badges, avatars and stickers as SVG     | Gave the references for the look, and asked for a proper desktop version instead of a wide phone screen                           |
| Data       | Wrote the import of real matches from Cricsheet                        | Decided on one live match for everybody, and private replays for the rest                                                         |
| Tests      | Wrote the tests, the load test and the checks for the live link        | Used the app by hand                                                                                                              |
| Deployment | Wrote the blueprint and the instructions                               | Created the accounts and keys, chose the regions, and deployed both parts                                                         |

Some mistakes in its code, and the checks that found them. The AI ran those checks as well:

| Mistake                                                                       | Found by                                                 | What changed                                                        |
| ----------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------- |
| "The biggest partnership" only looked at the innings that was running         | Asking real questions and reading the answers            | It looks at the whole match, and tests cover it                     |
| An answer that stopped in the middle of a number was taken for a complete one | Reading the answers of real models                       | Without a proper ending, the next model starts over                 |
| The free server fell asleep when nobody was watching                          | Leaving the live link alone for 18 minutes               | The server calls itself every five minutes                          |
| `balls?since=0` was empty for the 2.5 seconds between two games               | Going through the contract line by line on the live link | It shows the game that has just ended until the next one has a ball |
| A chat message sent while a fan was still connecting never reached that fan   | Repeating the browser tests on a slowed-down PC          | The chat is asked for again as soon as the connection is open       |

## Known limits

- **Free server.** Render puts a free server to sleep after 15 minutes without a request, so the API calls its
  own address every five minutes. That takes 744 of the 750 free hours in a long month, so there is no room for a
  second free server in the same account.
- **Free AI.** All plans together allow about 1,350 requests a day. After that, fans keep the commentary line that
  came with the ball, and answers come straight from the scorecard.
- **Traffic.** A fan uses a little over 1 MB an hour, so Render's 5 GB a month last for about 4,000 hours of
  watching.
- **iPhone.** Alerts only work once the app is on the Home Screen (iOS 16.4 or later). The app was tested in Chrome,
  and not yet on a real iPhone or in Safari.
- **Voice.** The microphone button only appears in browsers that can turn speech into text.
- **T20 only.** The whole app is made for 20 overs a side.
- **Real matches.** The records say how many runs a ball brought, but not which shot it was. The length, the line and
  the shot are filled in to fit.

## Project structure

```
apps/api            Express API, WebSocket hub, simulator and everything with AI
  src/auth            accounts, tokens, roles
  src/simulator       the match engine, and the runner that bowls on time
  src/matches         the live match in memory, and how it is stored
  src/realtime        WebSocket hub, and the bus between servers
  src/predictions     picks, points, leaderboard
  src/chat            messages, moderation, third umpire
  src/ask             questions, facts and topics
  src/ai              gateway, models, quotas, fact check
  src/commentary      lines, characters, innings stories
  src/classics        real matches and record books
apps/web            Next.js website
  src/app             pages
  src/features        one folder per feature
  e2e                 browser tests
packages/shared     scoring rules, and the types and schemas of every message
tools               load test, import of real matches
docs                API reference
ARCHITECTURE.md     diagram, data model, trade-offs
render.yaml         blueprint for Render
```

[container.ts](apps/api/src/container.ts) creates all parts of the API and connects them, which makes it a good
first file to read.

## Data and credits

- The real matches and career numbers contain information from [Cricsheet](https://cricsheet.org),
  which is made available under the
  [Open Data Commons Attribution License](https://opendatacommons.org/licenses/by/1-0/).
- The player photos are from Wikimedia Commons. [photos.json](apps/web/src/features/credits/photos.json)
  names the photographer, the licence and the source of each, and the app shows the list at `/credits`.
- The club badges were drawn for this project. The official logos belong to the clubs and are not free
  to use. Whoever has permission can put them into [public/teams](apps/web/public/teams) under the same
  file names.
- The commentators are made up, and so are their pictures and voices.

This is a fan project. It has no connection to the clubs, the players, the BCCI or the ICC. The live match is
simulated: the players are real, and the result is not.
