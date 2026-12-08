# Are we widget yet?

One page that shows where the widget spec stands: every Matrix spec proposal (MSC) about widgets,
published or not, with its state, its priority, the feature it provides and who implements it.

**Current version: <https://toger5.github.io/matrix-widget-sdk/are-we-widget-yet/>**

| file | what |
|---|---|
| [`widget-mscs.md`](widget-mscs.md) | the source: the only file to edit |
| [`overview.mjs`](overview.mjs) | checks the markdown and turns it into the page (Node, no dependencies) |
| `widget-mscs.html` | the page, generated and ignored by git |

## Build the page

From the repository root:

```sh
node spec/are_we_widget_yet/overview.mjs           # writes spec/are_we_widget_yet/widget-mscs.html
open spec/are_we_widget_yet/widget-mscs.html
node spec/are_we_widget_yet/overview.mjs --check   # only checks the markdown, writes nothing
```

The script refuses to write a page while the markdown has errors and names the line of each.
Other paths: `overview.mjs <in.md> <out.html>`. With `--repo-url <url>` the links to repository
files become `<url>/<path>` instead of relative paths, for a page that is hosted somewhere.

## Update a status

Everything is in [`widget-mscs.md`](widget-mscs.md); its top comment has the whole format. An MSC is
one `####` heading with a list of bullets, below the feature (`###`) it provides:

```markdown
### `event_relations`

Reading the events related to an event (reactions, edits, threads).

#### MSC3869: Read event relations with the Widget API

- **description:** Paginated read of an event's relations
- **state:** legacy - open upstream
- **priority:** low
- **updated:** 2022-11
- **capabilities:** `widget:…read_relations:<type>`
- **implementations:** matrix-widget-api, Element Web, this repo
- **plan:** continue
- **link:** https://github.com/matrix-org/matrix-spec-proposals/pull/3869
```

1. Find the MSC (search for its number) and change the bullet. An MSC that appears in more than one
   feature has the same `state`, `priority`, `updated` and `link` in each: change them all.
2. If you looked at the upstream states of all MSCs, set `- **states read:**` at the top to today.
3. Run `node spec/are_we_widget_yet/overview.mjs` and look at the page.
4. Commit the markdown. The page on GitHub Pages follows with the next deploy from `main`.

The values:

| bullet | values |
|---|---|
| `state` | `open`, `draft`, `merged`, `closed`: the pull request upstream. `legacy`: open or draft upstream, but still written with the legacy capabilities and action format, so it has to be converted to MSC4412 first. `unpublished`: a draft only in [`spec/patch/new`](../patch/README.md). `missing`: implemented, but nobody wrote a proposal. Free text may follow after ` - `. |
| `priority` | `high`: the core, needed for a specced MVP. `medium`: needed by the widgets in use today. `low`: can wait, or on its way out. The MSC list of the page is grouped by it, `high` first. |
| `plan` | `continue`, `replace`, `remove`, `undecided`: what happens to this MSC's part in this feature. At most one `continue` per feature. Free text may follow after ` - `. |
| `updated` | `YYYY-MM` of the last activity upstream. Open, draft and legacy MSCs without activity for 18 months are shown as stale. |

Typical changes:

- **An MSC was rewritten on MSC4412:** `state` from `legacy - open upstream` to `open`.
- **A draft from `spec/patch/new` was proposed upstream:** the heading from `MSCXXXX: Title` to
  `MSC1234: Title`, `state` from `unpublished` to `open` or `draft`, `link` to the pull request,
  and a new `updated` bullet.
- **A new MSC:** a new `####` block below its feature; a new feature is a `###` heading in snake
  case with one line of description, below an area (`##`).

## Hosting

The page is part of the dev site ([README](../../README.md#dev-site-github-pages)):
`scripts/build-dev-site.mjs` builds it to `are-we-widget-yet/index.html`, and the job
`deploy-dev-site` of `.github/workflows/ci.yml` deploys the site from `main` to GitHub Pages, once
the repository variable `DEPLOY_DEV_SITE` is `true`. CI also runs `overview.mjs --check` on every
pull request, so a broken `widget-mscs.md` fails early.
