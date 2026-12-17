# Contributing

Thanks for helping. Bug reports, ideas and pull requests are all welcome.

## Getting set up

1. Fork the repo and clone your fork.
2. Follow **One-time setup** in the [README](README.md). You need your own free Firebase project: the app doesn't share a backend, so your test data stays in your project.
3. `npm install`, then `npm run dev`.

Node 22 or newer is recommended.

## Before you open a pull request

- `npm run typecheck` and `npm run lint` must pass. CI runs both.
- Keep pull requests focused: one fix or feature each.
- For a large change (a new feature, a new dependency, a data model change), open an issue first so we can agree on the approach.
- If you change what's stored in Firestore, update `firestore.rules` and `src/lib/types/index.ts` too, and say so in the PR.
- This project uses **Next.js 16**, which has breaking changes from earlier versions. Check the guides in `node_modules/next/dist/docs/` rather than relying on older examples (see `AGENTS.md`).

## Privacy rules for contributions

- **Never commit secrets** (`.env.local`, service account keys) or **video files**. Both are already in `.gitignore`.
- Video for the planned form-check feature is processed in the browser and never uploaded. Keep it that way. See [docs/form-check-plan.md](docs/form-check-plan.md).
- Don't copy code from projects without a compatible open-source licence.

## Good places to start

- Issues labelled `good first issue`
- The roadmap in [docs/form-check-plan.md](docs/form-check-plan.md)

## Licence

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE), the same as the rest of the project.
