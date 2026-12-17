<p align="center">
  <img src="docs/images/poster.png" alt="BarbellAI: the gym tracker that grades every rep. A phone shows a push press with a skeleton overlay, elbow and knee angles, rep scores of 88, 86 and 86, and a bar-height chart." width="100%">
</p>

<h1 align="center">BarbellAI</h1>

<p align="center">
  <b>The gym tracker that grades every rep.</b><br>
  Log sets by voice, track your lifts and bodyweight, and film a set to get each rep scored, with the video staying on your device.
</p>

<p align="center">
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-2DD4BF"></a>
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-black">
  <img alt="Firebase" src="https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-F5B841">
  <img alt="Status" src="https://img.shields.io/badge/form%20check-in%20development-C4B5FD">
</p>

---

## What it does

| | Feature | Status |
|---|---|---|
| 🎙️ | **Voice logging**: say "overhead press 5 reps at 40 kg" and confirm the set | ✅ Works (Chrome) |
| 📋 | **Workouts and routines**: start empty or from a template, with target sets × reps | ✅ Works |
| 📈 | **Progress**: top set, volume and estimated 1-rep max per exercise; bodyweight trend under **Progress → Body** | ✅ Works |
| 🗂️ | **History**: every past workout with its sets and total volume | ✅ Works |
| 🎥 | **Video form check**: film a set and get a skeleton overlay, joint angles, bar path, bar speed and a score for each rep | 🚧 In development |

### Video form check (in development)

Film one set from the side and BarbellAI will:

- **Track your body** in every frame with MediaPipe Pose, running **in the browser on your phone**. The video is never uploaded.
- **Split the set into reps** and each rep into dip → press → lockout → lower.
- **Measure what coaches look at:** elbow lockout, knee dip, torso lean, bar over midfoot, lowering time, and bar speed in m/s (scaled from your height).
- **Score every rep** and recognise variants. For example, a deep knee dip makes it a push press, which is allowed rather than counted as an error.
- **Save only the numbers** with the logged set, so you can chart form score and bar speed over time.

The first lift is **Overhead Press / Push Press**; squat and deadlift come next. The full plan, with phases, risks and decisions, is in [`docs/form-check-plan.md`](docs/form-check-plan.md).

## Privacy

- Your data lives in **your own Firebase project**, and every record can be read only by its owner (see [`firestore.rules`](firestore.rules)).
- Form-check video is analysed **on your device** and never leaves it. Only the scores and measurements are stored.

## Stack

- **App:** [Next.js 16](https://nextjs.org) (App Router, TypeScript), Tailwind CSS 4, Recharts
- **Backend:** Firebase Auth (Google sign-in) and Cloud Firestore
- **Voice:** the browser's Web Speech API, with a rule-based parser (`src/lib/voice`)
- **Form check (planned):** [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) running in a Web Worker

## Getting started

The app needs a Firebase project before it will run. You set it up once, in your own Google account; there's no CLI shortcut for creating the project itself.

1. **Create a Firebase project** at [console.firebase.google.com](https://console.firebase.google.com).
2. **Turn on Google sign-in**: Authentication → Sign-in method → enable the Google provider.
3. **Create a Firestore database**: Firestore Database → Create database → start in **production mode**. Keep the database ID as `(default)` if you can. If you give it another name, set `NEXT_PUBLIC_FIREBASE_DATABASE_ID` to that name in step 5.
4. **Register a web app**: Project settings → Add app → Web. Copy the config values it shows.
5. **Copy `.env.local.example` to `.env.local`** and fill in the values from step 4:
   ```bash
   cp .env.local.example .env.local
   ```
6. **Deploy the security rules and indexes**: `firestore.rules` limits every collection to its owner, and `firestore.indexes.json` holds the indexes the app's queries need:
   ```bash
   npm install -g firebase-tools   # if you don't have it
   firebase login
   firebase use --add              # pick your Firebase project
   firebase deploy --only firestore
   ```
   If your database isn't named `(default)`, point the rules at it in `firebase.json` before deploying:
   ```json
   { "firestore": [{ "database": "your-database-id", "rules": "firestore.rules", "indexes": "firestore.indexes.json" }] }
   ```
7. **Run the app:**
   ```bash
   npm install
   npm run dev
   ```
   Open http://localhost:3000 and sign in with Google.

### Useful scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |

## Deploying

Connect the repo to [Vercel](https://vercel.com/new), set the same `NEXT_PUBLIC_FIREBASE_*` environment variables in the Vercel project, and push to deploy. These values are built into the app, so redeploy after changing them. Also add your Vercel domain under Firebase → Authentication → Settings → **Authorized domains**, or Google sign-in will fail. Firestore rules deploy separately with the Firebase CLI, not as part of the Vercel build.

## Project layout

```
src/
  app/(app)/        signed-in pages: log, routines, progress, history, settings
  app/signin/       Google sign-in
  components/       UI by feature (log, progress, routines, charts, layout)
  lib/firestore/    reads and writes for each collection
  lib/voice/        speech recognition and the set-command parser
docs/
  form-check-plan.md   roadmap for video form check
firestore.rules     owner-only security rules
```

## Notes

- **Voice logging** uses the Web Speech API, which works reliably only in Chrome (desktop and Android). In other browsers the mic button hides itself and manual entry still works.
- **Default exercises:** the first sign-in adds a starter list (bench press, squat, deadlift and so on). Edit names and aliases in Settings; voice matching relies on the aliases, so add the phrasing you actually use.
- **Data model:** every document has an `ownerId` or `userId`, and sessions and sets are flat collections. That leaves room for a future "share this workout with a friend" feature without restructuring (see `participantIds` on `WorkoutSession` in `src/lib/types/index.ts`).
- **The poster** at the top is rendered from [`docs/images/poster.html`](docs/images/poster.html).

## Roadmap

- [x] Workout logging, routines, history
- [x] Voice logging
- [x] Progress charts, with bodyweight under Progress → Body
- [ ] Video form check: Overhead / Push Press ([plan](docs/form-check-plan.md))
- [ ] Form score and bar-speed trends on Progress
- [ ] Squat (side view) and deadlift (front view)
- [ ] Dark redesign across the app

## Contributing

Bug reports, ideas and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and follow the [code of conduct](CODE_OF_CONDUCT.md). Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
