# Team workflow

Three people, three Kiro IDEs, one repo. Everyone works in their own clone and on their own branch. Shared context lives in the tracked `.kiro/` folder (specs, steering, skills, agent, hooks), so every Kiro follows the same rules.

## Branches

| Branch | Purpose |
|---|---|
| `main` | Always runnable and deployable. Vercel deploys Production from it. Merge only through a pull request with `npm run verify` passing |
| `quang` | Quang's working branch |
| `dat` | Dat's working branch |
| `thai` | Thai's working branch |

For bigger pieces, branch off your own branch with a short name, e.g. `dat/supabase-deploy`, and merge it back.

```mermaid
gitGraph
  commit id: "spec + app"
  branch quang
  branch dat
  branch thai
  checkout dat
  commit id: "supabase deploy"
  checkout main
  merge dat
  checkout quang
  merge main
  commit id: "editor polish"
  checkout main
  merge quang
  checkout thai
  merge main
  commit id: "brevo + video"
  checkout main
  merge thai
```

## Daily loop

```
git switch <your-branch>
git pull --rebase origin main      # pick up the others' merged work
# ... work with Kiro ...
npm run verify                     # must pass before you push
git push origin <your-branch>
# open a pull request into main; another teammate reviews and merges
```

Keep pull requests small and merge at least once a day. This keeps conflicts in `tasks.md` and `globals.css` rare.

## Suggested ownership

Each area has one owner who reviews changes to it. Anyone can still contribute.

| Owner | Area | Main paths | Open items |
|---|---|---|---|
| **Dat** (repo owner) | Deployment, Supabase, media pipeline, uploads | `lib/media/`, `lib/uploads/`, `lib/storage/`, `db/`, `drizzle/`, `vercel.json` | Create the Supabase project and bucket, run `npm run migrate`, set Vercel env vars, deploy, verify the live upload path ([DEPLOYMENT.md](DEPLOYMENT.md)) |
| **Quang** | Creator, editor, visual design | `components/creator/`, `app/create/`, `app/globals.css`, `components/decor.tsx` | Visual polish, test on real phones (iPhone Safari, Android Chrome), record results in [TEST_REPORT.md](TEST_REPORT.md) |
| **Thai** | Player, recipient flow, email, submission | `components/player/`, `app/c/`, `lib/email/`, `docs/` | Brevo domain and key, real email test to a team inbox, record the demo video ([DEMO_SCRIPT.md](DEMO_SCRIPT.md)), finish [DEVPOST.md](DEVPOST.md) |

## Kiro conventions

- Before you change behavior, update the spec (`.kiro/specs/wish-and-dread/`) and tick tasks in `tasks.md` only when their check passes.
- Use the `/wish-dread-media-qa` skill after touching media or the player, and `/wish-dread-release-check` before deploying.
- Switch to the `qa-release-reviewer` agent for a read-only review before merging to `main`.
- Hooks run on their own: saving `templates/manifest.json` runs `npm run check:templates`, and finishing a spec task runs `npm run check:kiro`.
