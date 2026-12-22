# Plan: video form check

Status: Phases 0–5 built. Squat checked on real clips; overhead press and bar tracking only on synthetic data so far (no press or barbell clips yet). Last updated 2026-12-22.

### Progress log
- **2026-12-17, Phase 0:**
  - `@mediapipe/tasks-vision` 1.4.0 is installed.
  - `scripts/prepare-mediapipe.mjs` copies the WASM files into `public/mediapipe/` and downloads the Full and Heavy pose models before `dev` and `build`. Neither goes into git.
  - The pose worker (`src/workers/pose.worker.ts`) and its client (`src/lib/formcheck/poseClient.ts`) are in place. Turbopack bundles the worker with no extra config.
  - Vitest is set up and CI runs it. `src/lib/formcheck/geometry.ts` (joint angles) has tests.
  - Checked in headless Chrome on the production build: the model loads on GPU and CPU, and Heavy found the person in a test frame with 33 points.
  - Full found nobody in that same frame, but it was a blurry screen capture with overlay lines drawn on the body. Check Full against real phone clips in Phase 1 before keeping it as the phone default.
  - **Still needed:** the 3–4 test clips.
- **2026-12-17, Phase 1 (code done, not yet checked on real clips):**
  - `frameTimes.ts` reads exact frame times from MP4/MOV files, including reordered frames and edit lists. It matches `ffprobe` frame for frame on a 72-second iPhone screen recording and on an H.264 file with B-frames.
  - `subject.ts` picks the lifter (the person nearest the centre, or one the user taps) and follows them forwards and backwards. When two different people are too close to tell apart it skips the frame. The model sometimes finds the same person twice; heavily overlapping detections are merged.
  - `smoothing.ts` drops points the model wasn't sure of, fills gaps up to 0.25 s, and smooths with a One Euro filter run forwards and backwards, so there's no lag.
  - `analyze.ts` steps the video to each real frame time, thins 60 fps clips to 30, and runs the worker. `/form-check` shows the tracked skeleton over the video and can download the pose data as JSON (for test fixtures). There's a link to it from the Log screen.
  - On a 6-second test clip (cut from the tweet's video) in headless Chrome: Full on GPU runs at about 51 ms per frame, and the lifter is tracked in 92% of frames.
  - **Done when** the skeleton stays on the body for the whole of each real test clip.
- **2026-12-19, first real clips** (9 iPhone clips: squats, push-ups, pull-ups; 4K HEVC, filmed from floor height, other people in some):
  - Chrome decodes the HEVC clips fine. Analysis runs at about 33–60 ms per frame on GPU, so a 20-second clip takes 30–60 s.
  - Side-view squats (the first lift): the lifter is tracked in 91–93% of frames, and the skeleton stays on the body from standing to the bottom.
  - Push-ups and pull-ups track worse (41–84%), almost all because of framing: the camera was close, so hips, legs or the head were out of frame, and the tracker needs both shoulders and hips.
  - Fixes from these clips: the lifter is now chosen as the typical most prominent person across the whole clip (not whoever is complete in the first frame); a body that suddenly changes size is not accepted as the lifter; the allowed jump after a gap is smaller; and the lifter is picked up again after a run of odd poses if they clearly dominate the frame at their usual size and spot.
  - A few frames can still go to a bystander when the lifter is fully out of frame and the bystander is a similar size and in the same area. The "tap the lifter" option covers this.
  - Raw pose data for each clip is in `clips/poses/` (not committed: these are personal videos). Phase 2 will cut small fixtures from the squat clips.
- **2026-12-20, live filming check** ("Film now" on `/form-check`):
  - Pick the exercise, open the camera, prop the phone up. The pose model runs on the preview about 8 times a second, and `setupCheck.ts` turns what it sees into one instruction at a time, shown on screen, and read out loud only if the user switches that on (off by default): step into frame, too dark, someone close by, head or feet cut off, too far or too close, turn side-on, phone tilted, raise or lower the phone, move to the centre.
  - An issue is shown only if it appears in at least half of the last second's frames, so the advice doesn't flicker. The spot counts as good after 1.5 s with nothing blocking.
  - Optionally it starts recording by itself (5 s countdown, on screen and spoken if tips are on), then sends the clip straight to analysis.
  - Thresholds were calibrated on the real clips. Shoulder/hip spread relative to torso length is 0.07–0.19 (median) side-on and 0.67–1.40 facing the camera, so the cut-off is 0.5. "Raise the phone" uses hip height in the picture, which works because the horizon of an upright phone runs through the middle of the frame.
  - Tested in Chrome with a fake camera playing the clips: the side-on squat gets "Good spot" plus "raise the phone"; the front-on squat gets "Turn side-on"; recording and analysis work end to end.
  - Recordings made in Chrome are fragmented MP4, so `frameTimes.ts` now also reads frame times from moof/trun boxes. It also no longer shifts times to start at 0 when there's no edit list, matching Chrome and ffmpeg. Every test file matches `ffprobe` exactly.
- **2026-12-20, squat scoring (Phase 2, first cut):**
  - `reps.ts` finds reps from hip drop (in thigh lengths): a rep goes deeper than 0.5, starting and ending in a generous "standing" band (0.3), then is stretched to where the hips were really highest. `lifts/squat.ts` measures each frame from the side facing the camera and checks each rep; `scoring.ts` turns checks into a 0–100 score (weighted, half credit for "close", unmeasured checks left out) and ranks tips. `LiftReport.tsx` shows the set score, what to work on and each rep; tapping a rep jumps the video to its bottom.
  - Scored: depth (thigh angle at the bottom; parallel or below is good, up to 10° above is close) 40, lockout 20, torso lean 20, control (time down ≥ 0.4 s) 10, depth consistency 10 (needs 3+ reps).
  - Heels are shown as a rough estimate only, not scored: on the real clips the heel/toe points swing ±0.2 foot lengths while standing still (shoes, low phone).
  - Real clips: IMG_1996 15 reps, set score 91 (around parallel); IMG_2004 14 reps, 77 (mostly 5–10° above parallel). Both match what the frames show.
- **2026-12-22, Phases 2–5 finished:**
  - `body.ts`: Settings → Body measurements (height, plus optional measured segments, saved in `users/{uid}`). Pixels per cm is the median over segments of each segment's longer readings (a segment can only look shorter than it is). Without a height, distances are % of height and speeds heights/s.
  - `motion.ts`: vertical speed from real frame times, a phase for every frame, speed drop over the set, and a tracking-quality gate. A clip with the lifter tracked in under 60% of frames, or side-on in under 60%, gets no score: the report says why. This catches IMG_2001 (front-on squat, which used to score 94) and the pull-up clips.
  - Squat: torso lean is now judged against the lean the hip position needs (`asin(hips behind midfoot / torso)`), so sitting back isn't punished. On the real clips good reps had 12–19° extra, so ok ≤ 20°, close ≤ 30°. Knee travel past toes, heel lift, peak speed and speed drop are shown, not scored. Real clips with height 175 cm: IMG_1996 91, IMG_2004 76, peak hip speed about 1 m/s.
  - `lifts/overheadPress.ts`: reps from the hands rising off the rack; checks lockout, arms vertical, bar over midfoot, lean back, rack forearm, lowering time and dip. A leg dip is recognised as a push press (level `variant`, full credit). Tested on synthetic poses only.
  - `barTracker.ts`: the user taps the plate; a 25 px patch is followed by normalised cross-correlation against both the first and the last good patch, one frame at a time. On a synthetic plate moved over a real clip in Chrome: found in 100% of frames, median error about 1 px at 540 px wide, about 40 s for a 40 s clip. The plate-diameter scale check isn't done.
  - UI: `OverlayPlayer` (skeleton, angle markers graded by phase, fading bar path), `FormPanel` (score, rep boxes, phase, live speed, height chart with a cursor; it's a small SVG chart rather than Recharts, so the cursor can move about 15 times a second cheaply), `RepReport` (check-by-rep table, "Next session: work on"). Filming tips appear before upload.
  - Saving: `formChecks` collection (rules and indexes added), "Check form" on squat/press sets in Log and History (a score badge once saved), `/form-check/[checkId]`, and score and peak-speed trends on Progress. A standalone check is filed under the user's matching exercise.

## Goal

The user uploads (or records) a short clip of one set. The app finds the body in every frame, splits the set into reps, measures the lift, and scores each rep. It shows the result as an overlay on the video and saves the numbers, linked to a logged set or on their own, so form and bar speed can be tracked over time.

## Decisions

| Question | Decision |
|---|---|
| Where the processing runs | In the browser with `@mediapipe/tasks-vision`. The video never leaves the device, and there's no server. |
| First lift | **Squat**, side view (changed 2026-12-19: the first test clips were squats, push-ups and pull-ups). Bodyweight or barbell. Overhead press follows later as the second lift. |
| Where checks live | Both: from a logged set ("Check form") and as standalone checks |
| Main device | Phone. The default model is Pose Landmarker **Full**, with Heavy as an option on desktop. |
| Converting pixels to cm | Height in Settings, with segment lengths estimated from it and optionally replaced by measured values (see below) |

### Body measurements for cm and m/s

The pose model gives positions in pixels. To report bar travel in cm and speed in m/s, the app needs real lengths to compare against.

**Input (Settings → Body measurements):**
- **Height:** required for cm and m/s output.
- **Segment lengths:** optional. Upper arm, forearm, thigh, shin, and shoulder-to-hip (torso). Each one starts as an estimate from height using standard body-proportion ratios (e.g. upper arm ≈ 0.186 × height, forearm ≈ 0.146 ×, thigh ≈ 0.245 ×, shin ≈ 0.246 ×). The user can overwrite any of them with a measured value. Each field shows whether it's "estimated" or "measured".
- **Where it's saved:** in the existing `users/{uid}` document (already owner-only in `firestore.rules`), so it's the same on every device.

**How the analysis uses it:**
- In each frame, compare each visible segment's length in pixels with its length in cm. Take the median across segments and frames as the pixels-per-cm value. Using several segments works even when the feet or head are cut off (full height needs the whole body in frame), and one bad point can't throw the scale off.
- **Camera-angle check:** from a true side view, the segments keep their proportions to each other. If one segment looks much shorter than expected (e.g. the thigh is pointing toward the camera), the side view is off. Warn the user and give less weight to distances from those frames.
- **Limits:** proportion ratios are averages and can be a few % off for any one person. The pose points also don't sit exactly on the bony landmarks someone would measure with a tape, so measured values improve accuracy only a little. Height alone is good enough to start with.
- **Without height:** angles and timing still work; distances and speed show as relative values.

## First version scope

**In:** pick or record a clip → analyse it → overlay player with a side panel → a check table for each rep → save to Firestore → a "Check form" action on logged sets, plus a standalone `/form-check` page.

**Out for now:** live camera analysis, exporting a rendered overlay video, a PDF report, the "ghost" comparison figure, the low-back check from the body outline, and front-view lifts.

## Code layout

```
src/lib/formcheck/
  pose.ts            main-thread wrapper that talks to the pose worker
  frameTimes.ts      read each frame's exact time from the MP4/MOV file
  subject.ts         pick the lifter when other people are in frame
  barTracker.ts      follow a point the user taps on the plate
  smoothing.ts       fill missed frames, smooth jitter in the points
  geometry.ts        joint angles, which side faces the camera, pixels → cm
  reps.ts            split a height signal (hips for squat, bar for press) into reps and phases
  scoring.ts         check results → score per rep
  lifts/
    types.ts         the shape every lift's rule set follows
    squat.ts
    overheadPress.ts   (second lift)
src/components/formcheck/
  ClipPicker.tsx       pick or record a file, filming tips, check length and size
  AnalysisProgress.tsx
  OverlayPlayer.tsx    video + canvas drawn in sync (skeleton, bar path, angle markers)
  FormPanel.tsx        score, rep boxes, phase, live numbers, bar-height chart (Recharts)
  RepReport.tsx        check-by-rep table: ok / borderline / error / variant
src/app/(app)/form-check/page.tsx
src/app/(app)/form-check/[checkId]/page.tsx
src/lib/firestore/formChecks.ts
src/workers/pose.worker.ts   runs the pose model off the main thread
scripts/prepare-mediapipe.mjs  copies model + WASM files into public/mediapipe/
```

## Phases

### Phase 0: setup (about ½ day)
- Read the Next 16 guides in `node_modules/next/dist/docs/` (required by `AGENTS.md`) for client-only pages and serving files from `public/`.
- Add `@mediapipe/tasks-vision`. Serve the model and its WASM files from the app itself, not from Google's CDN: `scripts/prepare-mediapipe.mjs` copies the WASM files out of `node_modules` into `public/mediapipe/` and runs before `dev` and `build`. Load them only on form-check pages.
- Check how Next 16 bundles a Web Worker (`new Worker(new URL(...), { type: "module" })`) before writing Phase 1.
- Add Vitest for the pure logic in `src/lib/formcheck`.
- Record 3–4 test clips on a phone, side view: strict press, push press, one with a short lockout, and one with the camera slightly angled. Clips stay outside git (video files are in `.gitignore`).

### Phase 1: pose tracking (1–2 days)
- Run the pose model in a Web Worker (`src/workers/pose.worker.ts`) so the page stays responsive during analysis, which matters most on a phone. The main thread sends frames as `ImageBitmap`s and gets back each frame's time and its 33 points.
- **Exact frame times:** phones don't record at a perfectly steady frame rate. Read the real time of each frame from the MP4/MOV timing tables (`stts`, plus `ctts` for reordered frames) and use those for every speed and duration. If the file can't be read, fall back to the times the video element reports.
- **Pick the lifter:** gyms have other people in frame. Detect up to 3 people, lock onto the one closest to the centre (or to a person the user taps), and keep following that person from frame to frame. Drop frames where two people are too close to tell apart rather than switching to the wrong one.
- Use the Full model by default (phone), with Heavy as an option.
- Skip and fill frames where tracking is weak, and smooth the points so they don't jitter.
- Save each test clip's result as a JSON file, so later phases can be tested without the video.
- **Done when:** the skeleton drawn over each test clip stays on the body for the whole clip.

### Phase 2: measurements and reps (2–3 days)
- Squat measurements (side view, using the side facing the camera): knee and hip angles, torso angle from vertical, hip height relative to the knee (depth), knee travel past the toes, and heel lift.
- **Bar tracking** (barbell squats, and later the press): the user taps a clear point on the plate (e.g. the centre of the sleeve) in the first frame, and `barTracker.ts` follows it through the clip by matching a small image patch around it. Bodyweight squats don't need it. A tapped plate edge also gives a second scale check (standard plates are 45 cm across).
- Add Settings → Body measurements: height, plus segment lengths estimated from height, each of which can be replaced with a measured value. Save in `users/{uid}`.
- Get pixels per cm from the median of segment lengths (pixels vs cm) across frames. Flag frames where segment proportions show the camera isn't side-on. If height isn't set, show relative units.
- Calculate speed from the real frame times.
- Detect reps from hip height with some tolerance, so small wobbles don't count as reps. Split each rep into descent → bottom → ascent → top.
- **Done when:** rep counts are right on all test clips, and angles are within about 5° of a manual check.

### Phase 3: rules and scoring (1 day)
- Squat checks:
  - depth: hip crease at or below the top of the knee (borderline just above, error well above)
  - depth consistency across the set
  - torso lean at the bottom (judged against how far the hips travel back, since some lean is normal)
  - heels staying down
  - knee travel past the toes (shown, not scored on its own: it's fine if heels stay down)
  - full lockout at the top (hips and knees straight)
  - descent and ascent time, pause at the bottom
  - speed drop across the set (shown, not scored)
- Overhead press checks (second lift): dip depth (push press as a variant), torso shift in the dip, elbow lockout, arm vertical and bar over midfoot at the top, lean back, forearm angle in the rack, lowering time.
- Each check gives ok, borderline, error or variant, and a weighted total gives a score out of 100.
- All thresholds and weights go in one config object, so they're easy to adjust.
- **Done when:** a deliberately shallow squat clip loses points for depth and a full-depth clip doesn't.

### Phase 4: overlay UI (2 days, phone layout first)
- `OverlayPlayer` redraws on every new video frame (`requestVideoFrameCallback`): skeleton, colour-coded angle markers and the fading bar path.
- `FormPanel`: score, rep boxes, current phase, live speed, and a bar-height chart with a cursor that follows the video. On a phone it sits under the video; on wide screens it sits to the side.
- `RepReport`: the table of checks for each rep plus "next session: 3 things".
- Filming tips before upload: side on, whole body in frame, camera at hip height, phone propped up and still.
- If the camera angle or tracking quality is too poor to measure, say so instead of showing made-up numbers.

### Phase 5: saving and connecting it to the app (1 day)
- New collection `formChecks`: `ownerId`, `exerciseId`, optional `sessionId` and `setEntryId`, lift, camera view, variant, timing info, and per-rep `{ score, metrics, checks }`. Only numbers are stored, never the video.
- `firestore.rules`: add a `formChecks` block with the same owner-only rule as the other collections.
- A "Check form" action on a set in the log and history pages, and a standalone `/form-check` page (no new nav tab).
- Add score and peak-speed trends for each exercise to the Progress page.

**Total:** about 9–11 focused days.

## Later
- Squat (side view) and deadlift (front view)
- Low-back check from the body outline
- Live camera mode
- Exporting the overlay as a video

## Risks
- **Numbers look more precise than they are.** Phone video and jittery points can't support millimetre or sub-degree readings. Round to whole degrees and whole cm, and leave a borderline band around each threshold.
- **Camera angle errors.** Check that the shoulders and hips line up as expected for a side view, and warn the user if they don't.
- **Speed on phones.** The Full model, a lower working resolution, and an analysis step with a progress bar (not live) keep a 15 s clip to a reasonable wait.
- **Download size.** Load the model only on form-check pages and let the browser cache it.

## Reference: KineticAI

[omkute101/KineticAI](https://github.com/omkute101/KineticAI) is a similar Next 16 + MediaPipe app (rep counting, overlays, a push-press profile). It has **no licence**, so it is used **only for ideas**. None of its code is copied here. Ideas taken from it:
- pose detection in a Web Worker
- exact frame times from the MP4/MOV timing tables
- picking the lifter when several people are in frame
- bar tracking from a point tapped on the plate
- serving the model and WASM files from the app

Its scoring (range of motion and timing per rep) is simpler than the form checks planned here.
