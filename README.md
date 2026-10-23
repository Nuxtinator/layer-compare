# @nuxtinator/compare

Side-by-side research on a set of options — hosting providers, dictation apps,
databases — and which one wins for which situation.

## Model

| Thing | What it is | Example |
|---|---|---|
| **Comparison** (topic) | What you're choosing between, plus the overall conclusion | "Hosting providers" — *DigitalOcean for larger apps, Cloudflare for static sites, Railway in between* |
| **Option** | One contender: name, website, overview | Railway |
| **Question** | Asked of every option; a row of the matrix | "Cost for a small app with Postgres?" |
| **Answer** | One option × question cell: verdict, markdown answer, and research notes (sources, excerpts, caveats) | Railway × cost → *Good*, "~$5/mo hobby plan…" + link to the pricing page |
| **Use case** (scenario) | A situation the choice depends on, the option recommended for it, and why | "Static marketing site" → Cloudflare |

Verdicts are `excellent`, `good`, `fair`, `poor`, `no`. Only the key is stored;
labels, colors and order live in [app/utils/compare-verdicts.ts](app/utils/compare-verdicts.ts).

## UI

`/compare` lists comparisons. A comparison has three tabs:

- **Matrix** — questions × options; click a cell to set its verdict, answer and research notes.
- **Use cases** — each situation with its best option and rationale.
- **Options** — each option's overview, verdict tally, and the use cases it wins.

Adding or editing an option lists every question, so its answers are filled in the same form.

## MCP tools

Requires the `mcp` layer. Read tools need `compare.read`, write tools `compare.write`.

| Tool | Does |
|---|---|
| `compare_list_topics` | List comparisons with counts |
| `compare_get_topic` | Everything in one comparison, with the ids the write tools take |
| `compare_save_topic` | Create (no `topic_id`) or update a comparison |
| `compare_save_option` | Create (pass `topic_id`) or update (pass `option_id`) an option, optionally with its answers |
| `compare_save_question` / `compare_save_scenario` | Create (pass `topic_id`) or update (pass the item's id) |
| `compare_set_answers` | Fill up to 200 matrix cells in one call |
| `compare_reorder` | Order options, questions or use cases |
| `compare_delete` | Delete a comparison or one item in it |

A typical research session: `compare_save_topic` → `compare_save_option` per
contender → `compare_save_question` per question → research each cell and
record it with `compare_set_answers` (answer, verdict, notes with sources) →
`compare_save_scenario` per use case → `compare_save_topic` with the summary.

## Permissions

- `compare.access` — open the app
- `compare.read` — view comparisons
- `compare.write` — create and edit everything

Default grants: `admin` and `member` get all three.

## Tenancy

With the `tenancy` layer loaded, `compare_T001_enable_tenancy` adds `org_id` +
row-level security to every table, so each org has its own comparisons.

## Using it in a host

Add to the host's `layers.ts` (after the app layers, before `dev`):

```ts
{ id: 'compare', pkg: '@nuxtinator/compare', repo: 'Nuxtinator/layer-compare', subdir: '.', tagPrefix: 'v' }
```

then `bun run setup`. To work on a local checkout, set
`NUXTINATOR_COMPARE_PATH=/path/to/layer-compare` in the host's `.env`.
