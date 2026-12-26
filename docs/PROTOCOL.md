# WebSocket protocol

The backend package `internal/protocol` is authoritative and
`frontend/src/lib/protocol.ts` mirrors it. Messages use a strict JSON envelope:

```json
{"type":"snake_case","id":"optional-correlation-id","payload":{}}
```

Unknown envelope or payload fields, malformed JSON, payload/type mismatches and
messages over 4096 bytes are rejected. IDs are opaque and at most 128 bytes.
Payload field names use camelCase. Clients send intents; the server owns phases,
deadlines, scores and authorized per-player projections.

## Client messages

| Type | Payload | Rules |
| --- | --- | --- |
| `session_auth` | `{token}` | First socket message, within five seconds. |
| `ping` | `{}` | Every 20 seconds. Keeps the room from idling out; no reply or broadcast. |
| `leave_room` | `{}` | Ends the membership and the connection; never rate limited. |
| `kick_player` | `{playerId}` | Owner only. |
| `update_settings` | `{maxPlayers}` | Owner/lobby only. |
| `select_avatar` | `{avatarId}` | Lobby only; own avatar, integer 1–8. |
| `select_game` | `{gameId}` | Owner/lobby only. |
| `select_pack` | `{gameId, packSlug, selected}` | Owner/lobby only. |
| `start_game` | `{}` | Connected owner, eligible lobby only. |
| `update_draft` | `{promptId, text}` | Assigned prompt, answering phase; at most one per 100 ms for each player. |
| `submit_answer` | `{promptId, text}` | Assigned prompt, answering phase; locks the answer. |
| `update_vote` | `{matchupId, answerId}` | Replace the eligible non-author’s private selection; does not finish voting. |
| `cast_vote` | `{matchupId, answerId}` | Submit and lock an eligible non-author’s vote during the active matchup. |
| `submit_final_votes` | `{answerIds}` | Three opaque IDs, with repetitions allowed to stack votes; submits and locks the ballot. Zero picks only for players with no eligible answers. |
| `return_to_lobby` | `{}` | Owner only, game-over only. |

### Message limit

Each connection may send 5 messages a second after `session_auth`, with a burst of 20.
A message over the limit is not applied and gets a `rate_limited` error. Rejected messages
still count, so a client must slow down to recover. After about 20 more messages than the
limit allows, the server closes the socket with status 1013 (try again later). The session
stays valid: wait at least one second, then reconnect with the same token. Replies to a
flood may be dropped. Status 1008 is different: it means the session has ended.

The web client sends at most four drafts a second, so normal play stays under the limit.
The ping interval must stay below the server's 45-second read timeout and the idle
timeouts of hosting proxies, which count traffic in either direction.

### Connection limits

The server limits open sockets in total, for each client address and before
authentication. It refuses an upgrade over a limit with 429 (this client's address) or 503
(the server), and `Retry-After`. Browsers do not show that status: scripts see only close
code 1006, like any network failure. The web client retries after 1, 2 and 3 seconds, then
every 5 seconds, and stops once the next try would start more than 90 seconds after the
connection was lost; the player can then select Reconnect. A lobby or game update resets the
count.

### Session end and close status

After `session_auth`, a room or seat that no longer exists, or an invalid or expired token,
closes the socket with 1008: the client forgets its saved session. If the server cannot check
the session at that moment (for example, the database does not answer), it closes with 1013
instead, and the session stays valid. Every status other than 1008 keeps the session.
The HTTP reconnect intent follows the same rule: 404 (room gone) and 401 (seat or token not
valid) end the session; 5xx and 429 do not.

A successful reconnect rotates the token: the reply carries a new one. If that reply is lost,
retry with the token you sent. The reconnect intent (and only it) still accepts the previous
token for 2 minutes after the rotation, and answers with the same seat and another new token.
The previous token stops working as soon as the new one is used anywhere (`session_auth`, a
command or another reconnect), when the 2 minutes end (retries do not extend them), or when
the seat is kicked, leaves or expires.

## Server messages

`lobby_state` carries the per-player lobby projection. Each member includes `avatarId` (1–8), assigned randomly on create/join and preserved on reconnect. Avatar changes persist before broadcasting to all room subscribers. `game_state` carries
the per-player game projection: `phase`, `round`, `multiplierPermille`, `deadlineMs`,
`serverNowMs`, scores/presence/finished state and only the phase-specific prompts,
answers, voting controls or reveal data that player may see. During voting, answers
contain no author or vote metadata. `selectedAnswerIds` restores only the recipient’s
selection (including repetitions in finals); `voteSubmitted` identifies a locked ballot.
Other players' drafts never appear.

Head-to-head voting includes optional `votingOpensAtMs` (server epoch milliseconds).
The default presentation starts four seconds before voting opens; `deadlineMs`
includes that presentation plus the full 20-second voting window. Vote intents
before `votingOpensAtMs` fail with `wrong_phase`. Reconnecting clients skip past
entrances using `serverNowMs`. Omission means voting is already open (zero-intro
test/custom configurations). Avatar IDs remain in the platform lobby projection;
reveals associate them using the authorized answer `authorId`.

`game_over` includes optional `endedAtMs` (server epoch milliseconds): when the game ended.
Clients place the podium ceremony from `serverNowMs - endedAtMs`, so a page reload continues
it, or shows final scores once it is over, instead of replaying it. Both values are server
clock, so client clock skew does not matter. Older servers omit it.

`game_over` also includes optional `topAnswer`, `{prompt, text, author}`: the answer the
result card shows, chosen by the rule in [games/sonk.md](games/sonk.md#result-card). It is
the same for every player and omitted when no answer earned a vote or the
Mature (18+) pack was selected.

`error` carries `{code, message}` and echoes a supplied envelope `id`. Stable gameplay
codes include `not_enough_prompts`, `wrong_phase`, `invalid_answer`,
`unassigned_prompt`, `answer_locked`, `not_eligible_to_vote`, `invalid_vote`,
`vote_locked`, `cannot_pick_own_answer`, `too_many_picks`, `forbidden`,
`rate_limited` and `unavailable`. The message is suitable for player feedback; clients
branch on the code rather than matching prose.
