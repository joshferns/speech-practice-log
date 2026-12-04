# Speech-Sound Practice Log

A phone web app for running a speech-sound practice session at home with someone who has hearing loss. The tester says words aloud, logs what the listener heard or misheard, and the app builds a one-page summary to share with their audiologist.

> This is a home practice log to share with your audiologist. It does not test or diagnose hearing.

- Works offline once loaded, and installs to the home screen (Android Chrome and iOS Safari).
- No accounts, no server, no analytics, and no third-party requests at runtime. All data stays on the phone unless you export it.

## Using it

1. **Install.** Open the site URL on the phone. In Chrome, tap ⋮ → *Add to Home screen* (or *Install app*). In Safari, tap Share → *Add to Home Screen*. Then open it once with a connection; after that it works in airplane mode.
2. **Set up** the first session: listener, tester, aids in/out, ear, distance, room, voice, device note, word lists and word count. Later sessions start in one tap from Home with the same setup ("Same as last time").
3. **Practice.** The word is shown to the tester only. Cover your mouth, say it once, then tap **Heard**, **Missed** or **Heard as…**. There's also *Said it twice*, **Undo** (last mark) and *Skip*.
4. **Recap.** The app groups the misses by sound, you can add notes, then save.
5. **Summary** tab: the miss-rate grid (sound × position), a trend per session, common mix-ups and filters. Tap **Audiologist view** and use *Print / Save as PDF* for a one-page A4 handout.

**Phone voice (solo practice):** the phone says the word, and the listener types what they heard before the word is shown. Phone volume isn't calibrated, so these sessions are left out of the summary unless you tick *Include phone-voice sessions*. The mode is hidden if the browser has no voice. Pick the voice and speed in **Data**.

### How words are chosen

- The order is shuffled, and the two words of a minimal pair (sip / ship) are never next to each other.
- About 20% of each session is control words (no /s/ or /sh/), drawn automatically so the listener can't learn to guess.
- No word repeats within a session. If the chosen lists are too short, the session is shorter and the app says so.

### Word lists

The eight starter lists are seeded on first run, and every list can be changed in the **Lists** tab. You can add, edit, archive and pair words, rename lists, or make new ones. Each logged word stores its own copy of the word, sound and position, so editing a list never rewrites past sessions.

## Backup, restore and moving data between phones

Open the **Data** tab:

- **Download JSON backup** saves everything (lists, sessions, every logged word) to one file. Do this regularly, because clearing the browser's site data deletes the log.
- **Import JSON backup** merges a backup into this phone. Records are matched by id, so importing the same file twice, or importing the other phone's file, never creates duplicates. When a list or word was edited on both phones, the copy edited most recently wins. Import never deletes anything; a session deleted on one phone comes back if you import a backup made before the delete.
- **Download CSV** gives a spreadsheet with one row per logged word and that session's conditions on every row.

To move data from phone A to phone B: on A, download the JSON backup and send it to B (WhatsApp, email, Drive…). On B, open **Data → Import JSON backup** and pick the file. Do the same in the other direction to combine both phones.

**Demo data:** **Data → Load demo data** adds 10 made-up sessions (2 of them phone voice), marked "demo" in History, for checking the summary page. **Remove demo data** deletes them again.

## Deploying (GitHub Pages)

The workflow in `.github/workflows/deploy.yml` runs the tests, builds the site and publishes it on every push to `main`.

One-time setup, in the repository on github.com:

1. **Settings → General → Danger Zone → Change visibility → Public.** On a free account, GitHub Pages only serves public repositories.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. Re-run the workflow (**Actions → Test and deploy to GitHub Pages → Run workflow**) or push a commit.

The site is then at `https://<your-username>.github.io/speech-practice-log/`. The build uses the repository name as the base path. To host somewhere else at the domain root, build with `BASE_PATH=/ npm run build` and upload `dist/`; Cloudflare Pages works the same way.

New versions install themselves: the app updates in the background and picks up the new version the next time it's opened.

## Development

```bash
npm install
npm run dev        # local dev server
npm test           # unit tests: randomiser, stats, CSV, import merge
npm run build      # type-check and production build into dist/
npm run smoke      # end-to-end check on an emulated Android phone (after build)
npm run icons      # re-render the PNG icons from public/favicon.svg
```

`smoke` and `icons` need Playwright. A global install works: `NODE_PATH=$(npm root -g) npm run smoke`. The smoke run does the following:

- runs a full 20-word session (including Undo and Heard as…)
- checks pair separation and the control share
- loads the demo data and checks the phone-voice filter
- prints the audiologist view to confirm it fits one A4 page
- reloads offline
- scans every screen for wording the app must not use ("test", "score", "result", dB…), apart from the two required "not a hearing test" notes

Stack: Vite, vanilla TypeScript, Dexie (IndexedDB) and vite-plugin-pwa. It's about 48 KB gzipped.

### Code map

| Path | What it does |
| --- | --- |
| `src/seed.ts` | Starter word lists (data, not logic) |
| `src/randomiser.ts` | Word choice and order: control share, pair separation |
| `src/stats.ts` | Filters, miss-rate grid, mix-ups, trend |
| `src/db.ts` | IndexedDB schema, seeding, JSON export and merge-import |
| `src/csv.ts` | CSV export |
| `src/session.ts` | The session in progress (kept in localStorage so a reload doesn't lose it) |
| `src/ui/` | Screens |
| `tests/` | Unit tests |

### Data model

Stored in IndexedDB. Ids are UUIDs, and the export carries `schemaVersion` (currently 1).

| Record | Fields |
| --- | --- |
| WordList | id, name, itemIds, createdAt, updatedAt |
| Item | id, word, targetSound (s / sh / none), position (start / middle / end / plural / none), pairPartnerId?, archived, updatedAt |
| Session | id, startedAt, endedAt, listener, tester, aids, ear, distanceM, room, noiseNote, voice, deviceNote, notes, updatedAt, demo? |
| Trial | id, sessionId, itemId, wordSnapshot, targetSound, position, pairWord?, order, result (heard / missed / heard_as), heardAs, repeated, at |

Additions to the brief's model:

- **`position: plural`** gives plural /s/ (cups) its own row in the grid.
- **`pairWord`** on a trial snapshots the minimal-pair partner, so the "pair partner, no /s/" row (it, eat, cup) stays separate from the control words.
- **`updatedAt`** on items and sessions lets import keep the newest copy.
- **Starter list ids are derived from the word or list name**, so every phone seeds the same ids and importing doesn't duplicate the starter lists.

Counting rules: "Heard as" counts as a miss, and choosing "nothing" in the Heard-as sheet logs a plain miss.

### Later (not built yet)

The V1 choices keep these open without a rewrite:

- **V1.1:** live sync between phones, using a shared household code with a hosted database or a self-hosted PocketBase.
- **V2:** more languages, sharing lists as files, and multiple listeners.
