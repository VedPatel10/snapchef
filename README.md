# SnapChef

Take a photo of the food you have, and get recipes that use it.

## [Open the app: snapchef-kitchen.onrender.com](https://snapchef-kitchen.onrender.com)

Free, no account needed. It runs on a free server that sleeps when nobody uses it, so the first visit can take a minute.

[![CI](https://github.com/VedPatel10/snapchef/actions/workflows/ci.yml/badge.svg)](https://github.com/VedPatel10/snapchef/actions/workflows/ci.yml)

[![SnapChef showing ingredients found in a photo and three matching recipes](docs/recipes.png)](https://snapchef-kitchen.onrender.com)

| Take a photo | Fix the list | Cook |
| --- | --- | --- |
| ![Home page asking what you can cook with that](docs/home.png) | ![Ingredient list with a photo crop next to each item and one crossed out](docs/list.png) | ![Cook mode showing one large step and a running timer](docs/cook.png) |

## What it does

- **Finds the food in your photo** and shows a crop of each item, so mistakes are easy to spot.
- **Lets you fix the list.** Cross out, rename or add items, and answer when it asks what something is.
- **Writes three recipes.** Throw one away and another one prints.
- **Cooks with you.** One big step at a time, with timers, and it asks your phone to keep the screen on.
- **Shares a recipe as a link** that opens as the same ticket.

I started SnapChef as a small prototype in late 2024 and rebuilt it from scratch in December 2026.

## Run it yourself

You need Node 24. No accounts or keys are required.

```sh
npm ci --prefix backend && npm ci --prefix frontend
npm run dev --prefix backend     # API on http://localhost:3000
npm start --prefix frontend      # app on http://localhost:4200 (second terminal)
```

Without an AI key, SnapChef runs in **demo mode**: four sample photos with ingredients labelled by hand, and a small set of saved recipes. To read your own photos, copy `backend/.env.example` to `backend/.env` and add a key and model.

### Run the AI on your own computer

With [Ollama](https://ollama.com), photos never leave your machine and there is no provider limit. Run `ollama pull qwen3.5:9b`, then put this in `backend/.env`:

```sh
AI_API_KEY=ollama
AI_MODEL=qwen3.5:9b
AI_BASE_URL=http://localhost:11434/v1
AI_REASONING=none
AI_DAILY_LIMIT=1000
AI_VISITOR_LIMIT=1000
```

On an M4 MacBook with 24 GB of memory, a photo takes about 6 seconds and three recipes take about 22. Leave reasoning off: with it on, the model was still thinking after 30 seconds.

## How it works

```mermaid
flowchart TB
  subgraph one [1. Read the photo]
    direction LR
    snap([You take a photo]):::person --> upload[Angular app uploads it]:::web
    upload --> check[API checks it, strips GPS]:::api
    check --> read[Gemma on Cloudflare finds the food, OpenRouter as backup]:::ai
    check --> s3[(Private S3, deleted after a day)]:::store
    read --> valid[API validates the reply]:::api
  end
  subgraph two [2. Fix the list]
    direction LR
    order[Your order, with a photo crop per item]:::web --> fix([You cross out, rename, add]):::person
  end
  subgraph three [3. Cook]
    direction LR
    write[Gemma on Cloudflare writes three recipes]:::ai --> repair[API fixes missing items and times]:::api
    write -.->|busy| backup[Backup on OpenRouter]:::ai --> repair
    backup -.->|also busy| saved[(Saved recipes)]:::store --> tickets
    repair --> tickets[Tickets and cook mode]:::web
  end
  one --> two --> three --> eat([You cook, or send a friend the link]):::person

  classDef person fill:#ffc2d4,stroke:#c2185b,stroke-width:2px,color:#3b0a1c
  classDef web fill:#bfe0ff,stroke:#1565c0,stroke-width:2px,color:#0a2540
  classDef api fill:#c5f2d0,stroke:#2e7d32,stroke-width:2px,color:#0d3313
  classDef store fill:#ffd8a8,stroke:#d9480f,stroke-width:2px,color:#431a00
  classDef ai fill:#dcc9ff,stroke:#6741d9,stroke-width:2px,color:#21104a
  style one fill:#8881,stroke:#888
  style two fill:#8881,stroke:#888
  style three fill:#8881,stroke:#888
```

Pink is a person, blue the browser, green the API, purple AI and orange storage. Photos and lists it has seen before skip the AI.

- **Frontend:** Angular 22 with signals
- **API:** Node 24, Express 5, TypeScript, Zod, sharp
- **Storage:** S3 with a private bucket and links that expire, or local disk
- **AI:** Gemma on Cloudflare Workers AI with OpenRouter as backup, or any service that accepts OpenAI-style requests
- **Hosting:** Render, set up in [`render.yaml`](render.yaml). The page is a static site that is always on, and the API runs on a free 512 MB server

## Design choices

- **People can correct the AI.** Ingredients are shown as an editable list before any recipes are made, because one wrong guess ruins every recipe.
- **It asks when it is not sure.** The AI describes each item before naming it. If a main food could be several things, the app shows the options to tap instead of guessing, because mistaking meat for fruit ruins dinner.
- **Each photo is read three times,** once whole and twice as overlapping close-ups, because small things in drawers get lost in the whole photo.
- **Every item gets a crop of the photo.** The AI finds the food first and points at it in a second request, because doing both at once found less food. The browser does the cropping.
- **Shared recipes need no database.** The recipe is compressed into the part of the link after the `#`, which browsers never send to the server.
- **AI replies are not trusted.** The request includes a JSON schema, and the API validates the reply again before using it.
- **The same photo is analysed once.** Photos are identified by a hash of their contents. Results are cached by photo, or by sorted ingredient list, and identical requests made at the same time share one AI call.
- **Recipes are checked by code.** The API looks for food in the steps that is not on the ticket and adds it, marked as something to buy if you do not have it.
- **There is a backup AI.** Free models are often busy, so the API can try Cloudflare first, then a second provider, then saved recipes.
- **AI use has a daily limit,** per model and per visitor, so one person cannot use it all. The overall count is kept in storage, so it survives a restart unless the host wipes its disk. When the AI is over its limit or down, the app uses saved recipes and says so.
- **Photos are deleted after a day.** On disk the server does this. On S3, add a lifecycle rule that expires `photos/` after 1 day.
- **Visitors are told apart by address.** The API trusts only the known address ranges of Render and Cloudflare, so a faked address does not get around the limit.
- **Usage is counted without tracking.** The browser remembers that it was counted, so the server only stores totals. A second browser counts as a second person.
- **Uploads are checked by content, not file name.** Re-encoding every photo also removes metadata such as GPS location.

**Known limits:** the daily count is exact for one server only. Several servers would need an atomic counter, such as one in Redis. There are no user accounts.

## Measurements

**Finding food:** on 3 fridge photos kept out of tuning, it found all 11 clearly visible main foods and made up 3. On the 7 photos used for tuning, close-ups and code fixes raised it from 22 to 27 of 30, and cut made-up foods from 7 to 5. This is a small test, and the answer key was written with AI help and not checked by a person. Photo credits are in [`bench/fridges.json`](bench/fridges.json).

Measured on an Apple M4 laptop unless noted. Raw results are in [`bench/results`](bench/results), and the scripts are in [`bench`](bench).

- **Photo upload:** 8.6 uploads per second with 4 clients, using a 3.1 MB, 12-megapixel test image. Each one is checked, re-encoded and thumbnailed. Median time was 466 ms. Photos are processed one at a time to keep memory low on a small server.
- **Memory:** 356 MB at most on Linux, with 6 visitors each uploading a 24.9-megapixel photo at the same time. The AI is faked. CI runs this test on every push and fails above 450 MB.
- **Thumbnails:** three photos of 2.2 to 4.1 MB took 1.9 to 3.4 seconds to load in Chrome on a simulated 10 Mbps connection. Their thumbnails took about 0.1 seconds.

These use local storage and do not include AI response time.

## Tests

```sh
npm test --prefix backend                       # API and AI error handling
npm test --prefix frontend -- --watch=false     # components
npm run build --prefix backend && npm run build --prefix frontend
npm ci --prefix e2e && npm test --prefix e2e    # full flow in Chrome, with accessibility checks
```

The S3 tests run against a free local server: start `uvx --from 'moto[server]' moto_server -p 5555`, then run `npm run test:s3 --prefix backend`.

Sample photos are CC0. See the [credits](backend/samples/CREDITS.md).
