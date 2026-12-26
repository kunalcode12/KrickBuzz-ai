# Architecture

This page follows a ball from the simulator to a fan's phone, and then explains the parts around it.
Three sections give the short version: the [diagram](#architecture-diagram), the
[data model](#data-model) and the [trade-offs](#trade-offs). Every endpoint and message is in the
[API reference](docs/API.md).

- [Architecture diagram](#architecture-diagram)
- [The journey of one ball](#the-journey-of-one-ball)
- [When a phone loses its signal](#when-a-phone-loses-its-signal)
- [Real matches](#real-matches)
- [The stadium](#the-stadium)
- [The commentators](#the-commentators)
- [Data model](#data-model)
- [Predictions](#predictions)
- [Chat, emoji and photos](#chat-emoji-and-photos)
- [AI](#ai)
- [More than one server](#more-than-one-server)
- [When something breaks](#when-something-breaks)
- [The website](#the-website)
- [Security](#security)
- [How fast it is](#how-fast-it-is)
- [What breaks first with 100,000 fans](#what-breaks-first-with-100000-fans)
- [Trade-offs](#trade-offs)

## Architecture diagram

```mermaid
flowchart LR
  postgres[("Postgres<br/>Supabase")]
  redis[("Redis<br/>Upstash")]

  subgraph server["API server: Express on Render"]
    simulator["Simulator"]
    memory["Live match<br/>in memory"]
    extras["Commentary, stories,<br/>third umpire, alerts"]
    hub["Live socket"]
    routes["HTTP routes"]
    classics["17 real matches<br/>and record books"]
  end

  app["Website<br/>Next.js on Vercel"]
  ai["AI: Groq, Gemini,<br/>OpenRouter"]
  others["Other API servers"]

  simulator -->|"1. save"| postgres
  simulator -->|"2. add"| memory
  memory -->|"3. send"| hub
  memory -->|"4. pass on"| redis
  redis --> others
  hub <-->|"balls out,<br/>emoji and cheers in"| app
  routes <-->|"scorecard, predictions,<br/>chat, questions, replays"| app
  classics -->|"teams, skills"| simulator
  memory --- routes
  memory --> extras
  extras --- ai
  routes --- ai
  postgres --- routes
```

One Node process answers requests, holds the live connections and bowls the match. It keeps the
live match in memory, so reading it never waits for the database, and a thousand people watching
cost the database no more than one.

- **Postgres is the truth.** A ball counts once it is saved there.
- **Redis only holds what may get lost:** messages between servers, and counters for the rate
  limits. If it disappears, the match goes on.
- **The scoring rules are in [packages/shared](packages/shared/src/cricket).** Server and website
  run the same code, so a ball is a message of 0.6 kB and every phone keeps its own scorecard.

[container.ts](apps/api/src/container.ts) creates all the parts and connects them, which makes it
a good first file to read.

## The journey of one ball

```mermaid
sequenceDiagram
  participant S as Simulator
  participant P as Postgres
  participant M as Match in memory
  participant F as Fans
  participant A as AI

  S->>P: Save the ball, in one transaction
  P-->>S: Saved
  S->>M: Add it to the scorecard
  M->>F: Send it, with an instant line of commentary
  Note over F: The browser updates its scorecard
  M->>A: Tell this ball in a livelier way
  A-->>M: A new line, checked against the ball
  M->>F: Swap the line, about 3 seconds later
```

1. The [simulator](apps/api/src/simulator/engine.ts) decides what happens. The odds depend on how
   good both players were in their real T20 matches, on how long the batter has been in, and on the
   state of the game.
2. One transaction saves the ball and moves the match forward. If it was the last ball of an over, it
   also gives out the points for predictions.
3. The ball is added to the match in memory and sent to every fan. It is turned into JSON once, not
   once per fan.
4. Only now comes the slow work: AI commentary, wicket alerts, the leaderboard, the story of an
   innings. If any of it is late or fails, the next ball is still on time.

Saving comes first, so nobody ever sees a ball that a crash could take back.

## When a phone loses its signal

Every ball has a number, `seq`. It goes up by exactly one and carries on from game to game, so the
last number a phone has seen is all it needs to catch up.

```mermaid
sequenceDiagram
  participant P as Phone
  participant S as Server

  S->>P: Ball 240
  Note over P,S: The train enters a tunnel. Balls 241 to 253 are bowled.
  Note over P: 8 seconds of silence, so the line must be dead
  P->>S: Connect again: /ws?matchId=demo&since=240
  S->>P: Hello, we are at ball 253
  S->>P: Balls 241 to 253, in order
  S->>P: Ball 254, live again
```

- **Noticing it.** A phone in a tunnel often believes it is still connected. A ball comes every 2.5
  seconds, so the website treats 8 seconds of silence as a dead line and connects again. After each
  failure it waits longer, up to 10 seconds, and part of the wait is random. Otherwise thousands of
  fans would all come back in the same instant.
- **Catching up.** The missed balls come from memory, or from Postgres if they are older. The last
  step, from catching up to live, has no pause in it. That is why no new ball can slip through
  between the two, and none is sent twice.
- **Very late.** A phone that is more than 2,000 balls behind (about 80 minutes) gets the current game
  from its first ball instead. The server says so with a `resync` message.
- **On the phone.** A ball it already has is ignored. If a number is missing, it loads the whole match
  again. Balls that are caught up on change the score without any animation or voice.
- **Everything else.** The website loads the chat again each time the connection opens, so a message
  written in between is not lost. After a reconnect it also loads the predictions and the leaderboard.

The code is in [hub.ts](apps/api/src/realtime/hub.ts) and
[connection.ts](apps/web/src/features/live/connection.ts).
[live.test.ts](apps/api/test/live.test.ts) cuts fans off while balls are being bowled and checks
that each of them ends up with every ball exactly once.

## Real matches

**Where they come from.** [Cricsheet](https://cricsheet.org) publishes ball-by-ball records of real
matches. [import.mjs](tools/classics/import.mjs) turns 17 of them into small files, 54 kB in
total, which are part of the server. It also works out how good each player is, and counts the career
numbers of 238 players, the leaders of every table and the winner of every final. Nothing has to be
fetched while a match is on.

**In the live match** the real sides take the field in turn, with their real line-ups, and the
simulator plays a new game between them. Everybody follows the same one.

**In a replay** the browser asks for a whole match, gets it in one answer of about 12 kB, and plays it
on its own. Pause, speed and jumps therefore cost the server nothing. The balls look exactly like
live ones, so the scoreboard, the stadium and the commentators work with both. "As it happened"
follows the records. "A new ending" is played by the simulator from a seed, and the same seed always
gives the same match.

Working out a match takes a few milliseconds, or a few hundred on the smallest server. So it is done
once and kept, and never for two matches at a time. A hundred fans who open replays can't hold up the
next live ball.

**What the records don't say.** They tell who scored how many, and not where the ball pitched or which
shot was played. [scorebook.ts](apps/api/src/classics/scorebook.ts) fills that in to fit the result.

## The stadium

The stadium is another way to look at the same balls. The server doesn't know that it exists, so it
adds no traffic and no work there.

1. [plan.ts](apps/web/src/features/stadium/plan.ts) turns a ball into a plan: where it pitches,
   where it is hit, who runs after it, when the stumps fall.
2. [players.ts](apps/web/src/features/stadium/players.ts) says where everybody is at any moment of
   that plan. Nothing is drawn in these two, so tests can check that every six clears the rope, every
   catch ends in a pair of hands, and nobody ever jumps from one place to another.
3. [scene.ts](apps/web/src/features/stadium/scene.ts) draws it with three.js, from the TV camera,
   from a seat in the fifth row, or from above.
4. [sound.ts](apps/web/src/features/stadium/sound.ts) makes the crowd and the crack of the bat out
   of noise and a few tones. There is no sound file to load.

**The score waits for the ball.** A scoreboard that knows about a six before it is hit would spoil it.
In the stadium the score, the commentary and the emoji therefore wait until the ball has landed, for
at most 0.7 seconds in the live match. On the scoreboard nothing ever waits.

**It has to stay light.** The code for it is 160 kB, and only fans who open the stadium load it. All
players, bats and stumps are drawn in two calls, and the crowd of a few thousand in one. When it is
out of sight, nothing is drawn. If a device can't keep up, the picture first gets less sharp, and then
half of the crowd goes home. Without 3D graphics, or after they have failed a few times, the fan is
offered the scoreboard instead.

## The commentators

Every ball comes with a plain line. Five characters tell it in their own way, and there are two
sources for that:

- **Lines written by hand** for each kind of ball, with the names filled in. They are there at once,
  work without AI, and are only loaded for the character that somebody listens to.
- **Lines by the AI** for the character with the most listeners. One request brings back both the
  plain line and the one in character, so more characters don't cost more requests.

Both follow the same rules, so even Toofan Bhai can't shout about a six that was a four. His face, the
stickers and the voice that reads the line out loud all depend on what kind of ball it was.

## Data model

```mermaid
erDiagram
  matches ||--o{ fixtures : "plays"
  fixtures ||--o{ balls : "has"
  fixtures ||--o{ innings_summaries : "has"
  fixtures ||--o{ predictions : "is guessed in"
  users ||--o{ predictions : "makes"
  users ||--o{ chat_messages : "writes"
  users ||--o{ ask_messages : "asks"
  users ||--o| user_photos : "may have"
  users ||--o{ chat_reactions : "reacts"
  chat_messages ||--o{ chat_reactions : "gets"
  chat_messages |o--o{ chat_messages : "is answered by"

  matches {
    text id "demo"
    int last_seq "number of the last ball"
    int fixture_number "game being played"
    int live_innings "innings in progress"
    int live_over "over in progress"
    text runner_id "server that is bowling"
    int lease_token "its permission to bowl"
    timestamp lease_until
  }
  fixtures {
    int number
    json data "teams, toss, venue, real match"
    int first_seq
    int last_seq
    json outcome
  }
  balls {
    int seq
    int fixture
    int innings
    int over
    int ball
    text batter
    text bowler
    int bat_runs
    int extras
    json wicket
    text commentary
    json voices "as told by characters"
    json reactions "emoji, counted"
  }
  predictions {
    int over
    text bucket "0-5, 6-10 or 11+"
    text status "open, scored or void"
    int points
  }
  users {
    text email
    text name
    text password_hash
    text role "fan or admin"
    text picture "a drawing or a photo"
  }
  user_photos {
    text version "part of its address"
    text type
    bytes bytes "up to 100 kB"
  }
  chat_messages {
    text text
    text at "over it was sent in"
    json attachment "sticker, GIF or ball"
    text verdict "of the third umpire"
  }
  chat_reactions {
    text emoji "one per fan and message"
  }
```

`push_subscriptions` and `ai_usage` stand on their own and are not in the picture.

The live match never ends. It is one row in `matches`, called `demo`, and each game played in it is a
row in `fixtures`. That one row in `matches` is also the only lock the match needs. It knows the
number of the last ball, the over that has begun, and the server that is allowed to bowl. Whatever
depends on the order of things goes through it.

The scorecard is not stored anywhere. It is the balls, added up by
[scoring.ts](packages/shared/src/cricket/scoring.ts), so the two can't disagree. Each ball also
keeps the total after it, which lets anyone read a single ball without its past.

The balls of the newest 2,000 games are kept, which is about two weeks. They need up to 290 MB of the
500 MB in a free database. Results, predictions and points stay forever.

## Predictions

Two things must never happen, and Postgres rules out both of them.

- **A late guess.** Placing a prediction takes a shared lock on the match row and looks at which over
  has begun. A ball has to update the same row. So a guess is either saved before the first ball of
  its over exists, or it is refused. No clocks are compared.
- **A second guess.** A unique constraint allows one row per fan and over, even for two requests in
  the same instant.

Points are given out in the transaction that saves the last ball of the over, so an over is never
finished without its points. When an innings ends early, guesses for overs that were never bowled
become void.

The leaderboard is counted once after each over and kept until the next one.

## Chat, emoji and photos

**Emoji are collected.** If a hundred fans react to a six, a message for each of them to each of them
would be 10,000 messages. Instead the server adds up what comes in and tells everybody once a second.
The same goes for cheers and for emoji under messages.

**Attachments are looked up.** For a ball, the browser only sends its number, and the server adds what
happened. So nobody can post a ball that was never bowled. GIFs may only come from one library, KLIPY.
The browser searches there on its own, because KLIPY doesn't want a server in between. So its key is
part of the website, and all it can do is search.

**Photos are small.** The browser cuts a photo to 256 by 256 pixels, about 20 kB, before it leaves the
phone. That also removes what phones hide in a picture, such as the place where it was taken. It is
kept in Postgres, in a table of its own. Every photo has its own address, so browsers never have to
ask for it twice.

## AI

### Three providers behind one door

Every request to a chat model goes through [gateway.ts](apps/api/src/ai/gateway.ts).

| Used for               | Order                                 | Why                               |
| ---------------------- | ------------------------------------- | --------------------------------- |
| Questions              | Groq, Gemini, OpenRouter              | Groq answers fastest              |
| Commentary and stories | Gemini, Groq, OpenRouter              | Gemini has the largest free quota |
| Chat moderation        | Gemini's decision model, Groq, Gemini | It is made for yes or no          |

- **Nothing is lost in a switch.** Each request carries the facts and the conversation so far, so the
  next model can simply carry on.
- **It switches** when a model has reached its limit, returns an error, or says nothing for 4 seconds.
  If a model breaks off in the middle of an answer, the text is cleared and the next model starts it
  again.
- **It knows the limits.** Requests per minute and per day are counted for each model, and a model
  that has nothing left is not even asked. The daily count is saved in Postgres, so a restart does
  not forget it.
- **Fans come first.** Commentary stops at 70% of the daily quota. The rest is for people who are
  waiting for an answer.
- **With no AI at all** everything still works: every ball has its instant line, every innings its
  story, and questions are answered straight from the scorecard.

### Ask the match

```mermaid
flowchart TD
  question["Question"] --> understand["Understand it in code:<br/>which player, team or over"]
  understand --> known{"Can the data<br/>answer it?"}
  known -->|"no"| refuse["Honest no"]
  known -->|"yes"| facts["Work out the answer<br/>and collect up to 60 facts"]
  facts --> model["A model puts it into words"]
  model --> check{"Is every sentence<br/>backed by the facts?"}
  check -->|"yes"| stream["Stream it to the fan"]
  check -->|"no"| computed["Show the worked-out answer"]
  model -->|"no model available"| computed
```

Most apps would search for similar text here and hand it to a model. For a scorecard that is the
wrong tool: "who is the top scorer?" needs the highest number, and no text is similar to that. So the
search is made of 40 [topics](apps/api/src/ask/topics), such as the top scorer, a partnership or
the runs needed. Each one recognises its questions, works out the answer from the live scorecard, and
adds the facts behind it. This also means that the data is never older than the last ball.

Fans also write Hindi in English letters. The usual words are put into English first, so "sabse kam"
becomes "fewest", and both languages share the topics. A question in Hindi letters goes to the model
with the whole scorecard.

The model only does what it is good at, which is language. When a hundred fans tap the same
suggestion after the same ball, one answer serves them all.

### The third umpire

Somebody claims in the chat that Dhoni has the most stumpings, and somebody else replies with `@ai`.
The [third umpire](apps/api/src/chat/third-umpire.ts) works like "Ask the match", with more books
on the shelf:

1. Code collects the facts that belong to the claim: from the live scorecard, from the career numbers,
   the tables and the finals in the [record books](apps/api/src/classics/record-book.ts), and from
   the laws of T20. If there are none, the answer is an honest "I can't settle that one".
2. A model reads the claim and the facts, and answers with a verdict and one or two sentences.
3. Code checks the answer, as described below. If anything is off, the fan gets the best of the facts
   as it is, and the verdict "unclear".

### How the AI is kept from making up stats

1. **Before.** Questions about other matches, the weather or a player's salary are turned down without
   asking a model. If the code doesn't recognise a question, only a model can tell whether the facts
   answer it. When none is available, the fan gets an honest no, never the answer to another question.
2. **During.** The model gets the finished answer at the top of its facts, so it never has to
   calculate or find the highest number in a list. If the facts don't hold the answer, it says so in
   a fixed word, and the fan reads an honest no.
3. **After.** Each sentence is checked before it is sent on. Every number has to be in a fact about
   the person the sentence is about, every name has to be in the match, and the answer has to name
   the right person. If anything is off, the fan gets the worked-out answer instead.

Some of these checks exist because real models got it wrong while this was built:

| What a model did                                  | What happens now                                             |
| ------------------------------------------------- | ------------------------------------------------------------ |
| Named one bowler as the best when two were level  | A right answer has to name everyone who is level             |
| Gave a batter the runs of somebody else           | A number only counts if it belongs to the person spoken of   |
| Gave a batter the total of his whole team         | Next to a player, a total has to look like one, as in 133/4  |
| Mixed up the last wickets of the two innings      | The latest wicket of the match is one of the facts           |
| Overlooked the answer to a plain question         | The fan gets the worked-out answer and not a refusal         |
| Had a batter caught who was bowled                | The way out has to match the scorecard                       |
| Took a bowler for one of the batting side         | Every fact names the team, and nobody can change sides       |
| Stopped in the middle of a number                 | No proper ending, no answer. The next model starts over      |
| Told of an edge, or a fifty, that never happened  | Such words are only allowed when the ball says so            |
| Wrote about "the chase" in the first innings      | Stories of a first innings can't speak of one                |
| Answered in the language of the previous question | The language is worked out in code and stated in the request |
| Knew from elsewhere who was captain in 2007       | Words for things that are not in the books are refused       |
| Reviewed a claim without saying who was right     | A claim that was quoted needs a verdict                      |

### Commentary, stories and chat

**Commentary.** Every ball arrives with an instant line, made from its data. While somebody is
watching, the balls are also sent to a model, three at a time to save requests, and a wicket or a six
at once. Its lines are checked one by one in
[line-check.ts](apps/api/src/commentary/line-check.ts), and a line that fails is simply not used.

**Stories.** When an innings ends, a story made from the scorecard is there immediately. An AI
version replaces it once it has passed the same checks as an answer.

**Moderation.** A list of words catches the obvious cases. Everything else goes to a model that
answers yes or no within a second and also understands Hindi. A message that Google refuses to read
counts as abuse. If no model can be reached, the word list decides alone, because a silent chat is
worse.

## More than one server

Any number of API servers can run side by side. Start them with the same settings, so that they share
the database, Redis and the secret behind the logins. Nothing else is needed.

**One of them bowls.** The match row says which one, and until when. This lease lasts 6 seconds and is
renewed with every ball. When the server stops, another one takes over. Each lease has a new number,
and saving a ball requires the current one. So a server that was stuck for a while and still thinks
it is its turn can't save anything.

**The others follow.** They get each ball through Redis once and pass it on to their own fans. If a
message goes missing, the next one leaves a gap in the numbers, and the server reads the missing
balls from Postgres. Chat, emoji, leaderboards and the number of fans travel the same way, so
everybody sees the same match, whichever server they are on. If an admin orders a six on a server that is not
bowling, that server takes over.

A single server publishes nothing. The free Redis plan counts every command, and a ball every 2.5
seconds would add up to a million a month.

[cluster.test.ts](apps/api/test/cluster.test.ts) runs several servers at once, stops the one that
is bowling, and lets messages go missing.

## When something breaks

| What breaks                   | What fans notice                                                                                                      |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| A phone's connection          | "Reconnecting", then every missed ball. Without any signal, the saved scorecard                                       |
| The server that is bowling    | A pause of 5 to 6 seconds, then another server goes on. A single server is restarted and goes on from the last ball   |
| The database                  | The next ball waits. The score stays readable, and chat and predictions ask to try again. The match goes on by itself |
| Redis                         | Nothing on the server that is bowling. The others read the balls from Postgres, a few seconds later                   |
| An AI provider                | Nothing, the next one takes over                                                                                      |
| All AI providers              | Simpler commentary, and shorter answers                                                                               |
| The GIF library               | The search says so and can be tried again. Stickers still work                                                        |
| The 3D graphics of a device   | The stadium starts again. If that doesn't help, it offers the scoreboard                                              |
| A new version is deployed     | A short reconnect. The old server hands the match over before it stops                                                |
| The free server falls asleep  | Should not happen, because it calls itself every five minutes. Otherwise a pause of about half a minute               |
| A phone that reads too slowly | It is cut off, reconnects and catches up. It can't slow down anyone else                                              |
| Something nobody thought of   | The error is logged, and the server hands over the match and restarts                                                 |

The first three rows were tried with 100 connected fans on production builds. In each case every fan
ended up with every ball exactly once.

## The website

**It opens fast.** The pages are ready-made files on Vercel's network. The browser asks for the match
while the page is still loading, and skeletons in the exact shape of the content keep things from
jumping.

**It fits every screen.** A phone shows one thing at a time, with the navigation under the thumb. A
laptop becomes a match centre, with the match, the charts, the predictions and the chat side by side.
Both are built from the same parts.

**One connection for the whole app.** [live-session.ts](apps/web/src/features/live/live-session.ts)
loads the match once and then follows the socket. Every screen reads from the same store, so the
score is there at once when you move between them. When all fans have to load something at the same
moment, such as the list of games when one has ended, each browser waits a random part of 2.5
seconds first.

**It works offline.** The [service worker](apps/web/public/sw.js) keeps the app, and the scorecard
is saved after every over. Without a connection the app opens with the last saved score and says how
old it is.

**It can talk and listen.** Reading out the commentary and understanding a spoken question are both
done by the browser, so they cost the server nothing.

**It is made for everyone.** The browser tests check every screen with axe, a tool that finds
accessibility problems, on a phone and on a desktop. Colours work in light and dark, and animations
are off for people who prefer less motion.

## Security

- Passwords are hashed with argon2id. A login with an unknown email takes just as long as one with a
  wrong password, so the time it takes gives nothing away.
- Logins are signed tokens that last seven days. The admin role is read from the database each time,
  so taking it away works at once.
- Every input is checked against a schema, and every query uses parameters.
- The website only loads scripts from itself, and only connects to itself, the API and the GIF library.
  That makes it hard to get a foreign script in or a token out.
- A photo is recognised by its bytes and not by what the browser says about it, and it is sent out with
  a policy that lets it be a picture and nothing else.
- Through the live socket, a fan can only react, cheer and choose a commentator. Everything else is
  ignored, and so is anybody who sends more than a few messages a second.
- Row level security is on for every table, which closes Supabase's own public API.
- Logins, signups, chat messages, questions, photos, searches and alerts all have a limit, per fan,
  email or address.
- Alerts are only sent to the four known push services. Otherwise anyone could make the server call an
  address of their choice.
- A failed query is logged without its values, because they may hold an email or a password hash.
- A question or a claim may contain orders for the AI. There is little to win: the model has no tools
  and no secrets, it only sees facts about cricket, and whatever it writes has to pass the checks.

## How fast it is

Unless it says otherwise, this was measured with production builds on a laptop.

| Fans on one server | Ball reaches the last fan (median) | Worst | CPU time per ball |
| -----------------: | ---------------------------------: | ----: | ----------------: |
|                500 |                              14 ms | 24 ms |             17 ms |
|              1,000 |                              23 ms | 36 ms |             34 ms |
|              2,000 |                              41 ms | 62 ms |             46 ms |
|              3,000 |                              52 ms | 55 ms |             82 ms |

**On the live link,** from a laptop 90 ms away:

- With 100 fans every ball reached all of them, usually within 6 ms of each other and never more than
  0.3 seconds apart. The longest wait for a ball was 2.5 seconds.
- From an admin's click to the moment when the last of 50 fans had the ball, it took 0.1 to 0.15
  seconds. That includes the way to Singapore and back.
- Fans who were cut off got back every ball they had missed, in order.
- In 13 minutes of watching, 317 balls arrived. None was missing, and none came twice.
- With the laptop as a second server, 50 fans on each of the two got every ball once and in order. The
  second server was 14 ms behind, and the chat went both ways.

**On a tenth of a CPU and 512 MB of memory,** which is what Render gives for free and what Linux can
limit a program to:

- With 100 fans a ball reaches the last one in about 10 ms, and with 3,000 fans in 0.2 seconds.
- 100 people load the match, sign up, predict, chat, ask, open real matches, react, reply and upload a
  photo, always all of them in the same moment, on a server that has just started. Nobody gets an
  error, and nobody misses a ball. Of 33 balls, 32 arrived within a second and one needed 1.2 seconds.
- The last of the 100 sign-ups is done after 24 seconds, because hashing a password is slow on purpose.
- The server is ready 12 seconds after it was started, and uses up to 120 MB.

**With the real services:**

- With the database and Redis in Singapore, 90 ms away from the laptop, a ball took about half a
  second to reach 100 fans on two servers. Most of that is the four trips to the database that save a
  ball. On Render they stay within one city.
- When the bowling server was killed, the other one went on after 5 to 6 seconds.
- An answer from Groq is finished after 0.3 to 0.6 seconds, and a verdict of the third umpire after 0.4
  to 1 second.

**In the stadium** a laptop draws 100 pictures a second. With its processor slowed down six times, to
get closer to a phone, it still draws 74.

**Over a long time** memory does not grow. After 33 games in a row, which is more than five hours of
play that was speeded up, the server had as much data in memory as after the third one.

You can measure any server yourself with `npm run live-check`, as shown in the
[README](README.md#tests).

## What breaks first with 100,000 fans

**First: the connections of a single server.** One ball costs almost 0.03 ms of CPU and 0.6 kB for each
fan. With 100,000 fans that is more than 2 seconds of work for a ball that comes every 2.5 seconds,
and about 23 MB every second. A server therefore accepts 3,000 fans and turns away the rest instead
of slowing down for everyone. The answer is more servers behind a load balancer. That part is already
built, because Redis carries each ball once per server and not once per fan.

On the free plan the monthly traffic ends even sooner. A fan uses a little over 1 MB an hour, so
Render's 5 GB last for about 4,000 hours of watching, which is 100 fans for a day and a half or
100,000 fans for less than three minutes.

After that, in this order:

1. **Everyone arriving at once.** Each fan begins by loading the match, which is 6 to 16 kB. A CDN that
   keeps it for a second or two would take over nearly all of that. A copy that is slightly old does
   no harm, because the socket fills the gap.
2. **Predictions.** 100,000 guesses in the 15 seconds of an over are too many single inserts. They
   would go into a queue and be saved in batches, and points would be given out right after the ball
   instead of together with it.
3. **Chat.** Nobody can read a room of 100,000, and every message goes to everyone. It would need
   rooms. Emoji are no problem, because they are only counted.
4. **Signing in.** Hashing a password is slow on purpose. It would move to servers of its own.
5. **AI.** Answers are already shared between fans who ask the same thing after the same ball, but the
   free plans end at about 1,350 requests a day.

Saving the balls is not on this list. It stays at one transaction every 2.5 seconds, for one fan or
for a million.

## Trade-offs

Every choice here has a price. These are the ones that shaped the project.

| Decision                                                       | What it gives us                                                                                                                                             | What it costs                                                                                                                                        |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| One process for the API, the socket and the simulator          | They all need the live match, and this way it is in memory for all of them. More load means more copies of the same process                                  | They can't be scaled one by one, and heavy work competes with the next ball. So it is held back: two password hashes at a time, one replay at a time |
| A ball is saved first and sent second                          | Nobody ever sees a ball that a crash could take back                                                                                                         | Every ball waits for four trips to the database, and if the database is down, the match waits too                                                    |
| The right to bowl is a row in Postgres, not in Redis           | The same row hands out the ball numbers, so the check and the save are one step. With a lock kept elsewhere, two servers could both believe it is their turn | When the bowling server dies, the match stands still for 5 to 6 seconds, until its lease has run out                                                 |
| A ball is sent, not the whole scorecard                        | It is 0.6 kB instead of 50                                                                                                                                   | Both sides must score alike, so they share the code. Another client would have to do the sums itself, or read the total that comes with each ball    |
| Redis messages are not repeated when one gets lost             | Passing a ball on is one command, with nothing to store and nothing to confirm                                                                               | A gap is only noticed with the next ball. Then the missing ones are read from Postgres                                                               |
| Facts are worked out in code instead of a vector search        | The numbers are exact and never older than the last ball                                                                                                     | Every kind of question needs its own code. What none of the 40 topics knows is left to a model, or gets an honest no                                 |
| AI comes after the ball, never before it                       | A slow model can't hold up the match                                                                                                                         | The line on the screen changes about three seconds later                                                                                             |
| Answers are checked sentence by sentence before they are shown | An invented number does not reach a fan                                                                                                                      | Now and then a good sentence is refused as well, and the fan gets the plainer worked-out answer                                                      |
| Three free AI plans instead of one paid model                  | No bill, and no single provider to depend on                                                                                                                 | About 1,350 requests a day, and three sets of habits to deal with                                                                                    |
| Bearer tokens in the browser's storage, not cookies            | The contract asks for them, and the website and the API are on different domains                                                                             | A foreign script could read the token, so the website only runs scripts of its own                                                                   |
| One live match for everybody, and replays for each fan alone   | With a room for every match, the chat, the leaderboard and the free plans would be shared out between them. A replay needs no server, so it can be private   | Nobody can choose which match is live, and a replay has no company                                                                                   |
| Real players, but a new result in the live match               | A real match is over after 240 balls, and this one must never end                                                                                            | It has to be explained. The app always says that the match is played again, so nobody takes the score for news                                       |
| The records are files in the project and not a service         | A replay can't fail because of somebody else, and tests check them against the real results                                                                  | A new match needs an import and a new version of the server                                                                                          |
| The stadium is worked out from the ball, in the browser        | The server doesn't have to send positions many times a second to every fan                                                                                   | Where the fielders run is a good guess and not a recording, and the device needs 3D graphics                                                         |
| The commentators are characters made for this app              | The name, the face and the voice of a real commentator belong to them                                                                                        | Fans don't hear the voices they know from television                                                                                                 |
| Server, database and Redis are all in Singapore                | It is the Render region closest to India. A ball takes four trips to the database, so they matter more than the one trip to the fan                          | India is about 90 ms away, and everything depends on one city                                                                                        |
| Without settings, Postgres runs inside the API                 | The project starts with two commands, and the tests use a real Postgres instead of a stand-in                                                                | It has a single connection, so CI runs the same tests again on a real server                                                                         |
