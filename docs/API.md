# API reference

The API runs on `http://localhost:4000` on your own computer and on the Render address once it is
deployed. Requests and responses are JSON. The exact types are in
[contracts.ts](../packages/shared/src/contracts.ts), which the server and the website both use.

- [Four things to know first](#four-things-to-know-first)
- [Endpoints](#endpoints)
- [WebSocket](#websocket)
- [Errors](#errors)
- [Limits](#limits)

## Four things to know first

**Signing in.** Signup and login return a token. Send it as `Authorization: Bearer <token>`. It is
valid for seven days.

**Match ids.** `demo` is the live match and it never ends: when a game is over, the next one starts
under the same id. `fixture` is the number of the game being played. A finished game stays available
under its own number, for example `demo-26`. The [real matches](#real-matches) have ids of their own,
for example `ipl-2019-final`.

**Ball numbers.** Every ball has a `seq`. It goes up by exactly one per ball and carries on from one
game to the next, so the last `seq` you have seen is all you need to catch up.

**Overs start at 0.** `"over": 14, "ball": 3` is what a scoreboard shows as 14.3. The first over of
an innings is over 0, and a prediction for the over after 14.3 is a prediction for over 15. The
website adds one where it speaks to people ("over 15").

## Endpoints

| Method | Path                                        | Who      | What                                       |
| ------ | ------------------------------------------- | -------- | ------------------------------------------ |
| GET    | `/api/health`                               | everyone | `{ "status": "ok" }`                       |
| POST   | `/api/auth/signup`                          | everyone | Creates a fan account                      |
| POST   | `/api/auth/login`                           | everyone | Signs in                                   |
| GET    | `/api/auth/me`                              | fan      | The account behind the token               |
| PUT    | `/api/profile`                              | fan      | Changes my name or my drawn picture        |
| PUT    | `/api/profile/photo`                        | fan      | Uploads a photo of me                      |
| GET    | `/api/photos/:userId/:version`              | everyone | The photo of a fan                         |
| GET    | `/api/matches`                              | everyone | The live match, 3 upcoming, last 10 played |
| GET    | `/api/matches/:id`                          | everyone | One match: scorecard and every ball        |
| GET    | `/api/matches/:id/balls?since=`             | everyone | Every ball after a `seq`                   |
| POST   | `/api/matches/:id/predictions`              | fan      | Predicts the runs in an over               |
| GET    | `/api/matches/:id/predictions/me`           | fan      | My predictions and the over that is open   |
| GET    | `/api/matches/:id/leaderboard`              | everyone | Points table                               |
| GET    | `/api/matches/:id/chat?before=`             | everyone | Chat messages, 50 at a time                |
| POST   | `/api/matches/:id/chat`                     | fan      | Sends a message                            |
| PUT    | `/api/matches/:id/chat/:messageId/reaction` | fan      | Puts an emoji under a message              |
| DELETE | `/api/matches/:id/chat/:messageId`          | fan      | Deletes a message                          |
| POST   | `/api/matches/:id/ask`                      | fan      | Answers a question about the match         |
| GET    | `/api/matches/:id/ask`                      | fan      | My earlier questions and answers           |
| DELETE | `/api/matches/:id/ask`                      | fan      | Clears them                                |
| POST   | `/api/matches/:id/simulate`                 | admin    | Bowls straight away                        |
| GET    | `/api/classics`                             | everyone | The real matches there are                 |
| GET    | `/api/classics/:id/story`                   | everyone | What really happened in one of them        |
| GET    | `/api/classics/:id/recording`               | everyone | Every ball of it at once                   |
| GET    | `/api/push/key`                             | everyone | The public key for wicket alerts           |
| POST   | `/api/push/subscribe`                       | everyone | Turns alerts on for a browser              |
| POST   | `/api/push/unsubscribe`                     | everyone | Turns them off                             |
| GET    | `/api/admin/status`                         | admin    | How the server is doing                    |

Predictions, the leaderboard, chat, questions and `simulate` only exist for the live match.

### Accounts

```http
POST /api/auth/signup
{ "email": "asha@example.com", "password": "long enough", "name": "Asha" }
```

```json
{
  "token": "eyJhbGciOi...",
  "user": { "id": "79ae4522-...", "name": "Asha", "email": "asha@example.com", "role": "fan" }
}
```

Signup answers with 201, login with 200 and the same body. A password needs 8 to 128 characters.
Everyone who signs up is a fan. The only admin is the account named in the server's environment, and
a `role` in the request is ignored.

### Profile

`PUT /api/profile` takes a new `name`, an `avatar`, or both. The avatar is one of the drawn pictures
the website has: `lion`, `tiger`, `elephant`, `peacock`, `bull`, `cobra`, `helmet`, `cap`, `ball`,
`trophy`, `auto` or `mango`. `null` takes the picture away.

`PUT /api/profile/photo` takes the picture itself as its body, a JPEG, PNG or WebP of up to 100 kB,
with the matching `Content-Type`. The website cuts every photo to a square of 256 pixels first.

Both answer like a login. There is a new token as well, because the name is part of it. From then on
`user.picture` holds either a drawing, such as `avatar:lion`, or the path of the photo on this server,
such as `/api/photos/79ae4522-.../3f2a91c04b7d`. A new photo gets a new path, so browsers can keep the
old one for ever.

### Matches

`GET /api/matches` returns `{ "matches": [...] }`:

```json
{
  "id": "demo",
  "status": "live",
  "title": "Mumbai Indians v Chennai Super Kings",
  "venue": "Rajiv Gandhi International Stadium, Hyderabad",
  "fixture": 18,
  "teams": [
    { "code": "MI", "name": "Mumbai Indians", "city": "Mumbai", "colour": "sky" },
    { "code": "CSK", "name": "Chennai Super Kings", "city": "Chennai", "colour": "gold" }
  ],
  "scores": [
    { "runs": 178, "wickets": 4, "overs": "20.0", "legalBalls": 120, "runRate": 8.9 },
    { "runs": 3, "wickets": 0, "overs": "1.1", "legalBalls": 7, "runRate": 2.57 }
  ],
  "result": null,
  "lastSeq": 4266,
  "startedAt": "2026-12-24T09:12:49.289Z",
  "classic": {
    "id": "ipl-2019-final",
    "title": "IPL 2019 final",
    "date": "2019-05-12",
    "mode": "again"
  }
}
```

`classic` is the real match whose teams are out there. In the live match its `mode` is always `again`:
the same players, and a new result.

`status` is `live`, `upcoming` or `finished`. The side batting first comes first, except for an
upcoming match, where the toss has not happened yet and the home side comes first.

`GET /api/matches/:id` returns everything a page needs in one go: `match` (as above), `state` (the
full scorecard of both innings), `balls`, `summaries` (the innings stories), `nextOver` (the over
that can be predicted, or `null`), `viewers`, `reactions` (the emoji fans have thrown at each ball, by
`seq`) and `cheers` (how loud the fans of both sides have been). It has an `ETag`, so asking again
costs nothing until something changes.

### Balls

`GET /api/matches/demo/balls?since=4265` returns every ball after number 4265, oldest first:

```json
{
  "balls": [
    {
      "type": "ball",
      "matchId": "demo",
      "seq": 4266,
      "fixture": 18,
      "innings": 2,
      "over": 1,
      "ball": 1,
      "batter": "Shane Watson",
      "nonStriker": "Faf du Plessis",
      "bowler": "Lasith Malinga",
      "batRuns": 0,
      "extras": 0,
      "extraType": null,
      "wicket": null,
      "detail": {
        "length": "Good length",
        "line": "outside off",
        "shot": "left alone",
        "region": "the keeper"
      },
      "runs": 0,
      "legal": true,
      "score": { "runs": 3, "wickets": 0, "overs": "1.1", "legalBalls": 7, "runRate": 2.57 },
      "commentary": "Malinga to Watson, no run. Good length outside off, left alone.",
      "commentaryBy": "auto",
      "bowledAt": "2026-12-24T09:18:26.791Z"
    }
  ]
}
```

- `score` is the innings total once this ball has been bowled. Only legal balls count towards
  `overs`; a wide or no-ball has `"legal": false` and shares its number with the ball that replaces
  it.
- `extraType` is `wide`, `noball`, `bye` or `legbye`. `wicket` is
  `{ "kind", "player", "fielder"? }`, where `kind` is `bowled`, `caught`, `lbw`, `stumped`, `run out`
  or `hit wicket`.
- `commentaryBy` is `auto` for the line that comes with the ball, and `ai` once a model has written
  a better one. `voices` may hold the same ball as told by another commentator, for example
  `{ "toofan": "Arreee, what a shot!" }`.
- Up to 2000 balls (about eight games) are replayed. If `since` is further back than that, or in the
  future, the answer starts with the first ball of the current game. In the seconds before that ball
  is bowled, it starts with the game that has just ended. For a finished game, `since` picks from the
  balls of that game.

### Predictions

```http
POST /api/matches/demo/predictions
{ "innings": 2, "over": 2, "bucket": "6-10" }
```

```json
{
  "prediction": {
    "id": 254,
    "fixture": 18,
    "innings": 2,
    "over": 2,
    "bucket": "6-10",
    "status": "open",
    "points": null,
    "createdAt": "2026-12-24T09:18:29.017Z"
  }
}
```

`bucket` is `0-5`, `6-10` or `11+`. Any over that has not started can be predicted, once per fan. As
soon as its first ball is bowled the answer is 409 `OVER_LOCKED`, and a second attempt gets 409
`ALREADY_PREDICTED`.

When the over ends, `status` becomes `scored` and `points` is 10 for the right bucket, 3 for the one
next to it and 0 otherwise. If the innings ends before that over is bowled, the prediction becomes
`void` and does not count.

`GET .../predictions/me` returns `{ "predictions": [...], "next": {...} }`: my predictions in this
game, oldest first, and the over that is open with what everybody has picked so far.

`GET .../leaderboard?scope=match` is the table of the current game. `scope=all`, the default, counts
every game. It returns the top 20, and `me` is your own row when you send a token:

```json
{
  "scope": "match",
  "leaderboard": [
    { "rank": 1, "userId": "112e...", "name": "Kabir", "points": 10, "exact": 1, "predictions": 1 }
  ],
  "me": null
}
```

Fans who are level on points are ordered by exact hits, then by fewer attempts, then by who started
earlier.

### Chat

`POST .../chat` with `{ "text": "What a chase this is" }` answers with 201 and the saved message:

```json
{
  "message": {
    "id": 703,
    "userId": "79ae4522-...",
    "name": "Asha",
    "text": "What a chase this is",
    "at": "1.1",
    "sentAt": "2026-12-24T09:18:29.029Z"
  }
}
```

`at` is the point in the innings when it was sent. Abuse is refused with 422 `MESSAGE_BLOCKED`, and
the sixth message within ten seconds with 429 `RATE_LIMITED`. `GET .../chat` returns the newest 50
messages, oldest first. For the page before that, pass the oldest `id` you have as `before`.

A message can carry more than words. `replyTo` is the `id` of the message it answers, and
`attachment` is one of these three. With an attachment, `text` may be left out.

| `attachment`                                         | What fans see                            |
| ---------------------------------------------------- | ---------------------------------------- |
| `{ "kind": "sticker", "name": "six" }`               | An animated sticker drawn for this app   |
| `{ "kind": "gif", "url", "width", "height", "alt" }` | A GIF that the browser found at KLIPY    |
| `{ "kind": "ball", "seq": 4266 }`                    | A ball of this game, with its commentary |

The stickers are `six`, `four`, `out`, `howzat`, `duck`, `catch`, `dhol`, `chai`, `noball` and
`finish`. A GIF from anywhere else than KLIPY is refused. For a ball only the number is sent.
The server adds the over, the result and the commentary itself, so nobody can make up a ball.

`PUT .../chat/703/reaction` with `{ "emoji": "🔥" }` puts an emoji under a message and answers with
the new totals, `{ "reactions": { "🔥": 2 } }`. A fan has one reaction per message, so a second one
replaces the first, and `null` takes it back. These sixteen are allowed:
🔥 👏 😂 😮 😭 ❤️ 💯 🏏 🙏 😡 👎 🤯 🎯 💃 🐐 🦆

`DELETE .../chat/703` answers with 204. Fans can delete their own messages and an admin any message.

All of this comes back in the message, and each field is only there when it is needed: `picture` of
the author, `replyTo` with the `id`, the `name` and the first words of the message it answers,
`attachment`, `reactions` with the totals, and `mine`, your own reaction.

**The third umpire.** A message with `@ai` or `@umpire` in it calls the AI. Your message is out at
once, and the answer follows a few seconds later as a message of its own. As a reply to somebody it
checks what they said, otherwise it checks or answers your message.

```json
{
  "id": 3,
  "userId": null,
  "name": "Third umpire",
  "text": "Yes, Virat Kohli leads the IPL all-time run-scoring list with 9,336 runs.",
  "at": "9.0",
  "sentAt": "2026-12-23T20:18:21.353Z",
  "replyTo": {
    "id": 1,
    "name": "Kabir",
    "text": "Virat Kohli has scored the most runs in the history of the IPL"
  },
  "verdict": "true"
}
```

`userId` is `null` for the AI. `verdict` is `true`, `false`, or `unclear` when neither the scorecard
nor the record books can settle it, and it is missing when the message was a question. Anything that
is not about cricket gets a friendly no.

### Ask the match

```http
POST /api/matches/demo/ask
{ "question": "Who is the top scorer?" }
```

```json
{
  "answer": "Mohammad Rizwan is the top scorer with 92 runs off 58 balls, with 5 fours and 6 sixes, not out.",
  "refused": false,
  "card": {
    "kind": "bars",
    "title": "Top scorers",
    "value": "92* (58)",
    "items": [
      { "label": "Rizwan", "value": 92 },
      { "label": "Kohli", "value": 32 }
    ]
  },
  "answeredBy": "scorecard"
}
```

`refused` is true when the match data does not hold the answer. `card` is data to draw under the
answer, or `null`. `answeredBy` names the model, for example `groq/openai/gpt-oss-120b`, or says
`scorecard` when the answer was computed without one.

Send `Accept: text/event-stream` to get the answer while it is being written. Each event is one line
that starts with `data: `, followed by JSON:

| `type`    | Meaning                                                                       |
| --------- | ----------------------------------------------------------------------------- |
| `step`    | What is happening right now, as a `label` to show                             |
| `text`    | The next piece of the answer. Every sentence was checked before it is sent    |
| `restart` | Throw away the text so far. Another model is starting over                    |
| `done`    | The complete answer, with the same fields as above. Always the last event     |
| `error`   | Something went wrong. `message` can be shown to the fan. Also ends the stream |

### Simulate

`POST .../simulate` bowls at once, without waiting for the clock. Both fields are optional: `balls`
from 1 to 6, and `outcome` to order a `dot`, `single`, `four`, `six`, `wicket`, `wide` or `noball`.
It returns the new balls, and every fan sees them the normal way. The one order that can fail is a
wicket off a free hit, because that would break the laws of the game.

### Real matches

Seventeen finals and other famous matches that were really played can be watched ball by ball. They
do not touch the live match: the browser gets a whole match at once and plays it at the pace the fan
wants.

`GET /api/classics` lists them without saying who won, so nothing is spoilt:

```json
{
  "id": "ipl-2019-final",
  "competition": "ipl",
  "title": "IPL 2019 final",
  "date": "2019-05-12",
  "venue": "Rajiv Gandhi International Stadium, Hyderabad",
  "tagline": "Two giants, and nine to get off the last over.",
  "stars": ["Jasprit Bumrah", "MS Dhoni", "Shane Watson"],
  "teams": [
    { "code": "MI", "name": "Mumbai Indians", "city": "Mumbai", "colour": "sky" },
    { "code": "CSK", "name": "Chennai Super Kings", "city": "Chennai", "colour": "gold" }
  ]
}
```

`competition` is `ipl` or `worldcup`. The answer is `{ "classics": [...] }`.

`GET /api/classics/ipl-2019-final/story` tells what really happened:

```json
{
  "story": {
    "id": "ipl-2019-final",
    "title": "IPL 2019 final",
    "result": "Mumbai Indians won by 1 run",
    "teams": ["MI", "CSK"],
    "scores": [
      { "runs": 149, "wickets": 8, "overs": "20.0", "legalBalls": 120, "runRate": 7.45 },
      { "runs": 148, "wickets": 7, "overs": "20.0", "legalBalls": 120, "runRate": 7.4 }
    ],
    "worms": [
      [2, 10, 30, "..."],
      [7, 12, 19, "..."]
    ],
    "heroes": [
      "Kieron Pollard 41 (25)",
      "Deepak Chahar 3/26",
      "Shane Watson 80 (59)",
      "Jasprit Bumrah 2/14"
    ]
  }
}
```

The side that batted first comes first everywhere. `worms` holds the total after each over.

`GET /api/classics/ipl-2019-final/recording` returns `{ "fixture", "balls", "story" }`, with balls
that look like [those of the live match](#balls).

| Query  | Values                        | Meaning                                                     |
| ------ | ----------------------------- | ----------------------------------------------------------- |
| `mode` | `replay` (default) or `again` | As it really happened, or the same players with a new match |
| `seed` | 1 to 999999, 1 by default     | Which new match. The same seed always gives the same one    |

Runs, extras, wickets and who was out there are taken from the ball by ball records of the real
match. The records do not say where a ball pitched or which shot was played, so `detail` is filled in
to fit what happened.

### Wicket alerts

`GET /api/push/key` returns the public key a browser needs, or `null` when alerts are not set up on
this server. `subscribe` takes the browser's push subscription as it is
(`{ "endpoint", "keys": { "p256dh", "auth" } }`) and answers with 204. Alerts stop two hours after
the last visit, because this match never does.

## WebSocket

```
ws://localhost:4000/ws?matchId=demo&since=4265
```

`since` is the last `seq` you have. The server says hello, sends every ball you missed, oldest first,
and then continues live. No ball is skipped and none is sent twice. Without `since` it starts with
the next ball. The connection needs no token, and nothing has to be sent back.

Every message is one JSON object with a `type`:

| `type`           | When                                | Fields                                              |
| ---------------- | ----------------------------------- | --------------------------------------------------- |
| `hello`          | First, on every connection          | `matchId`, `lastSeq`, `viewers`                     |
| `ball`           | Every ball                          | As [above](#balls)                                  |
| `over`           | An over has ended                   | `fixture`, `innings`, `over`, `runs`, `bucket`      |
| `result`         | A game has ended                    | `fixture`, `result`                                 |
| `fixture`        | The next game is about to start     | `fixture` with teams, toss and venue                |
| `commentary`     | AI lines for balls already sent     | `lines`: a list of `seq`, `text` and maybe `voice`  |
| `summary`        | An innings has ended                | `summary` with headline, body, 3 highlights         |
| `picks`          | Somebody predicted                  | `fixture`, `innings`, `over`, `counts` per bucket   |
| `leaderboard`    | An over with predictions was scored | `scope`, `leaderboard` (top 10)                     |
| `chat`           | A message was sent                  | `message`                                           |
| `chat-removed`   | A message was deleted               | `id`                                                |
| `chat-reactions` | Emoji under messages changed        | `messages`: a list of `id` and `counts`, the totals |
| `reactions`      | Fans reacted to balls or cheered    | `balls`: a list of `seq` and `added`, and `cheers`  |
| `viewers`        | The number of fans changed          | `count`                                             |
| `resync`         | `since` was too far back or ahead   | `reason`, `fromSeq`                                 |

A line of commentary with a `voice` belongs to that commentator, and one without belongs to the desk.

`reactions` holds what came in since the last one, not totals, so add it to what you have. Both kinds
of reactions are collected and sent once a second at most, however many fans press at once.

After a `resync` the balls start at `fromSeq`, by the [same rule](#balls) as above. Load
`GET /api/matches/demo` again and carry on from there.

Reconnect when the connection closes. Code 1012 means the server is restarting and 1013 means that
something went wrong and it is worth trying again. A ball arrives every 2.5 seconds, so if nothing
comes for 8 seconds the line is dead, even if the browser has not noticed yet.

A fan may send three things, and needs no account for them:

| Message                                           | What it does                                          |
| ------------------------------------------------- | ----------------------------------------------------- |
| `{ "type": "react", "seq": 4266, "emoji": "🔥" }` | Throws one of the sixteen emoji at a ball             |
| `{ "type": "cheer", "side": 0 }`                  | Cheers for the side that batted first, or 1 for other |
| `{ "type": "voice", "voice": "toofan" }`          | Says which commentator this fan listens to            |

The commentators are `desk`, `professor`, `toofan`, `dadi`, `babu` and `stumpy`. The first choice can
also be part of the address, as `&voice=toofan`. The AI writes for the one with the most listeners.
Anything else that is sent is ignored.

## Errors

Every error has the same shape. `fields` is only there for invalid input.

```json
{
  "error": {
    "code": "INVALID_INPUT",
    "message": "Enter a valid email address",
    "fields": { "email": "Enter a valid email address" }
  }
}
```

| Status | `code`              | Meaning                                                        |
| ------ | ------------------- | -------------------------------------------------------------- |
| 400    | `INVALID_INPUT`     | Something in the request is missing or wrong                   |
| 400    | `BAD_REQUEST`       | The body is not valid JSON                                     |
| 401    | `UNAUTHORIZED`      | No token, or one that is no longer valid                       |
| 401    | `BAD_CREDENTIALS`   | Wrong email or password                                        |
| 403    | `FORBIDDEN`         | Only an admin can do that                                      |
| 404    | `NOT_FOUND`         | No such match or page                                          |
| 409    | `EMAIL_TAKEN`       | An account with this email exists                              |
| 409    | `OVER_LOCKED`       | The over has already started                                   |
| 409    | `ALREADY_PREDICTED` | One prediction per fan per over                                |
| 413    | `TOO_LARGE`         | The body is over 10 kB, or a photo over 100 kB                 |
| 415    | `NOT_A_PICTURE`     | The photo is no JPEG, PNG or WebP, whatever it says it is      |
| 422    | `MESSAGE_BLOCKED`   | The chat message is abusive                                    |
| 429    | `RATE_LIMITED`      | Too many requests. `Retry-After` says how many seconds to wait |
| 500    | `INTERNAL`          | Our fault. The details are in the server's log                 |
| 503    | `PUSH_OFF`          | Wicket alerts are not set up on this server                    |

## Limits

| What                           | Limit                                                 |
| ------------------------------ | ----------------------------------------------------- |
| Chat                           | 5 messages in 10 seconds per fan, 280 characters each |
| Calls for the third umpire     | 6 a minute per fan                                    |
| Emoji under messages           | 30 in 10 seconds per fan                              |
| Questions                      | 10 a minute per fan, 300 characters each              |
| Changes to a profile           | 30 in 10 minutes per fan                              |
| Photos                         | 200 per address in 10 minutes, 100 kB each            |
| Recordings of real matches     | 240 a minute per address                              |
| Failed logins                  | 10 per email and 200 per address in 10 minutes        |
| Signups                        | 500 per address in 10 minutes                         |
| Push subscriptions             | 200 per address in 10 minutes                         |
| Messages through the WebSocket | 12 at once per connection, and 5 more every second    |
| Connected fans, per server     | 3000. After that a new connection gets 503            |

Limits per address are generous on purpose, because a whole college or office can share one.
