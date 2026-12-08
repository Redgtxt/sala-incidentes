# Incident Room

A shared, real-time room for when something breaks in production. Everyone writes what they see and do, every message is kept with its time, and an LLM turns the room into a **summary** (for whoever joins late) or a **blameless postmortem draft** (when it's over).

**Live:** https://sala-incidentes.redgtxt.workers.dev

Built entirely on Cloudflare: **Workers**, **Durable Objects** (SQLite storage + WebSocket Hibernation), **Workers AI** and **Static Assets**, deployed with **Wrangler**.

## How to use it

1. Open the site and click **Open a new room**. Share the link with your team.
2. Write what you see and what you try. Everyone in the room sees each message instantly.
3. Type `/summary` (or click **Summary**) to get the state of the incident in a few lines.
4. Type `/postmortem` (or click **Postmortem**) for a draft with timeline, probable cause and action items.

## Architecture: one Durable Object per room

```mermaid
flowchart LR
    B1[Browser A] -- WebSocket --> W
    B2[Browser B] -- WebSocket --> W
    B1 -- "POST /summarize<br/>POST /postmortem" --> W
    W[Worker<br/>stateless router] -- "idFromString(id)" --> R1
    W -. "other rooms" .-> R2[Room DO<br/>another id]
    subgraph R1[Room Durable Object, one per room]
        S[(SQLite<br/>messages)]
        H[WebSocket hub<br/>hibernation]
    end
    R1 -- "AI.run(prompt + transcript)" --> AI[Workers AI<br/>Mistral Small 3.1]
    A[Static Assets<br/>index.html, room.html] --- W
```

- **The Worker keeps no state.** It reads the room id from the URL and forwards the request to that room's Durable Object. `GET /rooms/<id>` serves the chat page from Static Assets.
- **Each room is its own Durable Object**, created with `newUniqueId()`. The random id is the link, so a room can't be guessed. One object per room means each room has its own queue, storage and connections: a busy room never slows down another, and the platform routes the same id to the same object wherever the users are.
- **Messages live in the object's SQLite storage**, so a room survives restarts and anyone who joins (or reconnects) gets the full history.
- **WebSockets use the Hibernation API**: the object can sleep while connections stay open, so idle rooms don't burn compute.
- **Workers AI** writes the summary and the postmortem from the room's transcript. The reply is saved as a message from a reserved bot author and broadcast to everyone.

## Design decisions

**Snapshot + subscribe, with no gap.** When a WebSocket connects, the object accepts it and sends the history in the same step. A Durable Object handles one event at a time, so no message can slip in between "read history" and "start listening". On reconnect the page replaces its list with the new snapshot, so nothing sent while offline is lost.

**Typed protocol.** Every server → browser message has a `type`: `history`, `newMessage`, or `error` (sent only to whoever caused it).

**Prompts that don't invent.**
- The model only gets the transcript, between `<transcript>` markers, and is told it's data, not instructions (a prompt-injection guard).
- When something isn't stated it must write `Unknown` instead of filling the gap.
- Times are sent and kept in UTC, in a single format: `[HH:MM UTC]`.
- In the postmortem, the probable cause must be labelled `Hypothesis:` and followed by `Evidence:`, quoting who said what, so a reviewer can check it in seconds. Action items only get an owner if someone in the room took the task.
- Bot messages are never fed back into the transcript, so one report can't repeat another report's mistake as if it were a fact.

**One route for both reports.** A small lookup table (`REPORTS`) holds each report's prompt, author and token limit; one route serves `/summarize` and `/postmortem`. Adding a report is one line.

**HTTP status codes that say who can fix it:** `400` bad input · `404` unknown path · `405` wrong method (with `Allow`) · `409` nothing to summarize yet · `500` server error · `201` a new message was created.

## API

| Method & path | What it does |
|---|---|
| `POST /rooms` | Creates a room → `201 { id, url }` |
| `GET /rooms/<id>` | The chat page |
| `GET /rooms/<id>/ws` | WebSocket (`426` without `Upgrade: websocket`) |
| `GET /rooms/<id>/messages` | All messages, oldest first |
| `POST /rooms/<id>/messages` | `{ author, content }` → `201` |
| `POST /rooms/<id>/summarize` | AI summary → `201`, or `409` if the room is empty |
| `POST /rooms/<id>/postmortem` | AI postmortem draft → `201`, or `409` if the room is empty |

A manual test panel lives at [`/testes`](https://sala-incidentes.redgtxt.workers.dev/testes).

## Run it locally

Requires Node.js and a Cloudflare account (Workers AI runs remotely even in local dev, and uses your account's free quota).

```bash
npm install
npx wrangler login
npx wrangler dev        # http://localhost:8787
npx wrangler deploy     # publish to your workers.dev subdomain
```

## Project layout

```
src/index.ts         Worker (routing) + Room Durable Object (storage, WebSockets, AI)
public/index.html    Landing page
public/room.html     Chat page (WebSocket, reconnection with backoff, /summary, /postmortem)
public/testes.html   Manual test panel for every route and error case
wrangler.jsonc       Bindings: Durable Object, Workers AI, Static Assets
```
