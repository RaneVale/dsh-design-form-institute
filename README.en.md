# dsh-Design Form Institute

**English** · [简体中文](./README.md)

**dsh-Design Form Institute - an end-to-end product design plugin for DeepSeek Harness (DSH)** - an automated design workflow covering all S0-S9 stages, three gates and double-blind gate review.

The project sponsor only supplies "project name + product form + intent"; the workflow then runs **project review -> style positioning -> direction divergence -> renderings -> internal double-blind gate review -> automatic rework -> proposal review -> revision and finalization -> delivery and archiving** (S0-S9). The sponsor intervenes only at **Gate A / Gate B / Gate C**.

> **Pure ESM JavaScript - zero build step - zero third-party runtime dependencies** - installing directly from GitHub requires no `allowBuilds` permission.

**Plugin version: `2.4.0`** · **DSH compatibility: `>=0.3.0-rc.1` (including 0.4.x and all 0.3.0+ versions)** · **Display name: the Chinese title in `locale/zh.json` / dsh-Design Form Institute in English UIs**

---

## Display name

Since DSH 0.3.0, the plugin manager and settings page read localized metadata exported by the bundle instead of showing the technical package name. This plugin ships:

| File | Purpose |
|---|---|
| `locale/zh.json` | `meta.title` with the Chinese display name plus a Chinese `meta.description`; Chinese UIs show the Chinese title |
| `locale/en.json` | `meta.title: dsh-Design Form Institute` plus an English description; DSH 0.3.0 `readPluginMeta` uses `locale/en.json` as its anchor, so it is required |
| `icon.svg` | Text-free, self-contained icon (<= 256 KiB), legible in light and dark themes |
| `package.json` | Exports `./locale/*.json` and `./icon`, declares the top-level `icon` field, and includes the above files in `files` |

This metadata is read **without activating plugin code**, so right after installation the plugin details and settings page show the Chinese name (English UIs show `dsh-Design Form Institute`). The technical package name is `dsh-design-form-institute` (npm package names must be lowercase kebab-case; it is the identifier for the DSH bundle specifier and the dshmarket update chain); **the Agent preset display name is the Chinese title** (technical id `design-form-institute`). The UI and copy are Chinese-first; only the package name, tool names, providers and other necessary technical identifiers remain in English.

## Workbench (pinned sidebar entry)

After installation, a pinned **workbench** entry appears in the DSH left sidebar (refresh the page or restart DSH once if it does not). It opens a workbench with three tabs:

| Tab | What it does |
|---|---|
| **Image workbench** | Enter prompt / negative prompt / theme, pick the **image source** (built-in API or an image tool from an installed plugin), model, aspect ratio (1:1, 4:3, 3:4, 16:9, 9:16), resolution (1K / 2K) and count (1-4), then click Generate. "Belongs to" can be "independent workbench" or a conversation project; assigning to a project also puts the image in that project's folder |
| **Asset library** | Read-only browsing of registered images: workbench-generated (workbench), project-assigned (project) and conversation backups (chat, copied from the workspace); filter by source, open a large view for metadata (time, model, aspect ratio, size, prompt) |
| **Settings** | Parent folder path, default preferences, **image sources and priority** (built-in API / image tools of installed plugins, auto-scanned or entered manually), model API list and priority (only environment variable names are stored for keys) |

**Two ways of working, sharing the same image sources and asset library**
- **Conversation mode**: select the Agent preset in a conversation and follow the full S0-S9 design flow; project artifacts live in **`projects/<project name>/` of the current workspace**, and images from `pd_image_generate` land in the workspace's renderings folder; if a parent folder is available, a **copy** is also placed in the asset library (tagged "conversation backup").
- **Workbench mode**: generate images directly in the workbench, independent of any conversation; files are saved under the parent folder (`workbench/<time>_<theme>/`, or `projects/<time>_<project name>/` when assigned) and registered in the asset library (tagged "workbench" or "project").

### Parent folder and directory layout

There are two **independent folders**:

- **Workspace (the working directory of the current conversation)**: the design mode (conversation / workflow) works here; project artifacts are stored in `<workspace>/projects/<project name>/`.
- **Parent folder (where the asset library lives)**: used by the image workbench, asset library and settings. There is **no default parent folder path**: on first use go to workbench "Settings -> Parent folder (manual)" and enter an absolute path (e.g. `/root/design-output` or `D:\design-output`); the plugin creates it when saved. The setting persists until you change it; if the path is missing (deleted / moved / unwritable), the workbench asks you to set it again and never falls back to any default.

```text
$DSH_HOME/design-form-institute/settings.json   plugin settings (parent folder path + defaults + model list; stored apart from the parent folder)
```

**Workspace (conversation mode) layout:**

```text
<current workspace>/
└── projects/
    └── <project name>/                      project artifacts of the design mode (00_project-card.md ... 11_project-notes.md)
        └── 05_renderings/...                renderings generated by conversation / workflow (originals)
```

**Parent folder (workbench + asset library) layout:**

```text
<parent folder>/
├── projects/
│   └── 20261223-1820_Aurora/          project subfolder when the workbench assigns to a project: <YYYYMMDD-HHmm>_<project name>
│       └── 05_renderings/...            renderings generated when the workbench assigns to a project
├── workbench/
│   └── 20261223-1830_Table-Lamp/      independent workbench batch: <time>_<theme>
└── library/                           asset library (separate folder holding copies + index.json)
    ├── index.json
    ├── workbench/<batch>/...            copies of workbench-generated files
    ├── project/<project folder>/...     copies when the workbench assigns to a project
    └── chat/<project name>/...           backup copies made from the workspace after conversation generation
```

> - When generating in a conversation, the original image is written to the workspace project directory and **a copy** is also placed in `<parent folder>/library/chat/<project name>/...` and registered as a "conversation backup". Workspace and asset library are separate folders, so the same file exists in both (a few duplicates are expected and harmless).
> - If the parent folder is unset or cannot be found, conversation generation still saves normally to the workspace and only skips the copy; the tool result returns `backupStatus` (`not-set` / `missing`) with a hint.
> - When the workbench assigns to a project, the project folder is named "time_project name" (e.g. `20261223-1820_Aurora`); the mapping is recorded on first creation and reused for the same project name.

### Settings, image sources and priority

- **Image sources** come in two kinds: `builtin` (the plugin's own API) and `plugin` (**image tools registered by installed plugins**, e.g. an image plugin you already installed). In workbench "Settings -> Image sources and priority" DSH's registered tools are auto-scanned and listed as candidates; click to add one, or type a tool name manually if it was not detected.
- Source selection order: **source specified for this run (`sourceId`) -> default source -> first enabled source**. List order is priority (move up / down), with an optional "try the next source when one fails". Plugin tools manage their own keys; the workbench stores only tool names, never plugin keys.
- Plugin tool adaptation: `prompt` / negative prompt / size / aspect ratio / count / output path / seed are mapped automatically against the target tool's parameter schema; local paths, data URLs, base64, image links or Markdown images are extracted from its result, saved to disk and registered in the asset library. If required parameters are missing or execution fails, it reports the error honestly and falls back to the next source per settings.
- **Model selection for the built-in source**: **model specified for this run -> default model in settings -> highest-priority enabled model (smallest number) -> `providers.imageGenerate` in the config file as fallback**.
- The settings page maintains any number of image models: display name, interface type (`openai`-compatible `/v1/images/generations` or `custom` HTTP service), endpoint, `apiKeyEnv` (environment variable holding the key), model name, timeout, enable switch; "move up / down" changes priority.
- Keys are **never written** to `settings.json`; they are read from environment variables at runtime. With no config or a missing variable, the API returns `PROVIDER_NOT_CONFIGURED` / `PROVIDER_KEY_MISSING` and never fabricates images.
- Settings changes take effect immediately for the image workbench and `pd_image_generate` in conversations (no restart).
- Editing the config file directly also works: `providers.imageGenerate` in `cordis.patch.yml` remains the fallback model.

## Version and DSH compatibility

**Design baseline: built to the DSH 0.4 spec, runtime-compatible with `0.3.0-rc.1` and all later versions (including 0.4.x, no upper bound).**

| Field | Value | Note |
|---|---|---|
| `version` | `2.4.0` | Plugin SemVer, unrelated to DSH version; used for upgrades, tarball name and GitHub tag |
| `engines.dsh` | `>=0.3.0-rc.1` | Minimum DSH runtime; no upper bound, covers 0.4.x and later |
| `engines.node` | `>=18` | Minimum Node.js version |
| `peerDependencies["@deepseek-ai/dsh*"]` | not declared | Avoids a double constraint alongside `engines.dsh` |

**Why `>=0.3.0-rc.1` instead of `>=0.3.0`?**
Under SemVer, `0.3.0-rc.1 < 0.3.0`, so `>=0.3.0` would exclude prereleases of 0.3.0; `>=0.3.0-rc.1` covers `0.3.0-rc.1`, `0.3.0-rc.3`, the `0.3.0` release, `0.4.0-rc.1`, `0.4.0-rc.2` and everything above. When `engines.dsh` is not satisfied, DSH skips the whole bundle (listed in `skippedBundles`) unless the user adds an exact version exemption in `compatibility.json`.

**DSH 0.4 compatibility notes (v2.3.0)**
- Removed `@deepseek-ai/dsh-workflow-ptc`, `@deepseek-ai/dsh-tool-workflow` and their `workflowEngine` isolation group from the Agent preset, since DSH 0.4 deleted them; subagent delegation rows are flat, matching the 0.4 standard preset;
- Cross-plugin image discovery supports both 0.3 `visible()`/`registered()` and 0.4 `ToolRegistry` `getAll()`/`get()`;
- Client slots (`sidebar.panellist` / `main` / `settings.section`), `webServer.register`, `ctx.systemPrompt.section` and `ctx.tools.register` are stable in 0.4; no `ctx.on()` boolean shorthand or dotted service-key association is used.

**Compatibility promise (kept every iteration)**
- New features follow the latest official DSH docs and depend only on stable core services (`ctx.tools.register`, `ctx.systemPrompt.section`, `ctx.webServer.register`, built-in `ask_user_question` and `subagent`);
- No imports of `@deepseek-ai/dsh*` internals and no upper bound on `engines.dsh`, so a DSH upgrade never locks out this plugin;
- If a future capability requires a higher version, a downgrade branch must keep `0.3.0-rc.1` fully functional; the floor is raised only when 0.3.0 is truly dropped, with a bump of the plugin's second version digit and a `CHANGELOG.md` note.

**Version increment rule (every change bumps the version)**: small changes **bump only the third digit** (`2.1.2` -> `2.1.3`), large changes **bump the second digit and zero the third** (`2.1.2` -> `2.2.0`), **the first digit stays fixed unless the user explicitly asks**. Every change must sync `package.json`'s `version`, `src/config.js`'s `PLUGIN_VERSION` and the [CHANGELOG.md](./CHANGELOG.md) entry, push `main`, and tag `v<version>` with a Release; `npm run check` validates version consistency, the fixed first digit, the CHANGELOG entry and the compatibility matrix.

---

## One-command installation

### Installing from GitHub (recommended, for sharing)

```sh
# Repository: https://github.com/RaneVale/dsh-design-form-institute
dsh plugin --profile web add github:RaneVale/dsh-design-form-institute
```

Pin a commit for reproducibility:

```sh
dsh plugin --profile web add github:RaneVale/dsh-design-form-institute#<commit-sha>
```

> **Migrating from the old package name (v2.x -> v3.x)**: the technical package and repository name are now `dsh-design-form-institute` (English name `dsh-Design Form Institute`, preset id `design-form-institute`); the Chinese display name in the UI is unchanged. GitHub redirects the old repository `Leonghuaping/dsh-product-design-workflow` (renamed to `RaneVale/dsh-product-design-workflow` after the account rename) to the new one, so old install sources still resolve to the new version; recommended:
>
> > ```sh
> > dsh plugin --profile web remove dsh-product-design-workflow
> > dsh plugin --profile web add github:RaneVale/dsh-design-form-institute
> > ```

### Local installation for the author (development / unpushed)

```sh
# Run inside this repository (local development only)
dsh plugin --profile web add ./
# Or use an absolute path
dsh plugin --profile demo add /abs/path/to/dsh-design-form-institute
```

> **To get one-click updates in dshmarket, install from a `github:` source** (see below). Installing from `./` is marked as linked by the marketplace and cannot be updated online.

Verify the layer is attached:

```sh
dsh --profile web --dump-config   # should show the "# == dsh-design-form-institute" layer
dsh --profile web                 # start DSH
```

> With DSH Desktop, its `desktop` profile is managed by the desktop app and the public CLI cannot modify it; install the GitHub repository through Desktop's plugin manager, or create a CLI-managed profile (e.g. `web` / `demo`) for the plugin. See [INSTALL.md](./INSTALL.md).

---

## Enable the Agent preset (recommended)

After installation, the plugin declares an Agent preset (`@deepseek-ai/dsh-agent-preset`, id `design-form-institute`) in `cordis.patch.yml`:

1. Open **Settings -> Agent presets -> Custom** and find the preset;
2. Select it and start a new conversation (a non-empty existing conversation cannot switch presets; create a blank one);
3. Post a project in that mode; the Agent automatically follows S0-S9 with no need to remind it which plugin or order to use.

This mode includes the full standard tool surface (files, terminal, search, subagents, workflows, Q&A, skills, etc.) plus this plugin's persona and 11 skill directories; without it, the plugin only provides the deterministic `pd_*` tools and never mistakes everyday coding or Q&A for a design project.

## Usage

With the preset enabled, say in a DSH conversation:

```text
Post a project: "Aurora Desk Lamp", a desk eye-protection lamp, 3 intent images (minimal, soft aluminium feel, hidden light source),
current model is a cylindrical base with a single arm; add a wireless charging base; hard constraints: mid-range cost, no high-gloss mirror finish.
```

The root agent advances through S0-S9 and collects decisions at the three gates with the built-in `ask_user_question`:

| Gate | Stage | Sponsor only does | Questions |
|---|---|---|---|
| A | S2 | Confirm review card + brief card + redesign scope | **0** with images and no conflict; <=3 on conflict |
| B | S4 | Pick 1 direction / take all / reject | 0 (choosing a direction is not a question) |
| C | S7 | Approve / change here / redo | 0 |

## Updating in dshmarket after manual installation

As long as you installed from a `github:` source, the **plugin marketplace (dshmarket) -> Installed** page shows an "Update available / Update" button:

```sh
dsh plugin --profile web add github:RaneVale/dsh-design-form-institute
```

How it works: `dshmarket` reads the `version` from `raw.githubusercontent.com/RaneVale/dsh-design-form-institute/HEAD/package.json` for `github:` installs and compares it with the installed version; every change bumps the version by SemVer and adds a `v<version>` tag, so every release triggers an update notice. Clicking "Update" runs "remove old version -> install new version -> restart DSH".

Notes:
- **Do not** pin with `#<commit>` / `#<tag>` (a pinned ref is judged against a fixed ref and will not follow mainline updates);
- **Do not** use a `./` local path for a long-term installation (marked linked, no online updates);
- This package is pure ESM with no build script, so marketplace updates need no `allowBuilds` permission.

## Configuring image generation / VLM / research providers

Image sources are best chosen in **Workbench -> Settings -> Image sources and priority**: use an image tool from an installed plugin directly, or configure the plugin's own model API (multiple models with priority, saved to `$DSH_HOME/design-form-institute/settings.json`); the config file approach below also works as the built-in fallback model. Default is `type: none`; with no config the tools honestly return `SOURCE_NOT_CONFIGURED` / `PROVIDER_NOT_CONFIGURED` and **never fabricate images, scores or research sources**.
Configure in the profile's `cordis.patch.yml` (or as a config override of this package's patch):

```yaml
- id: dsh-design-form-institute
  name: dsh-design-form-institute
  config:
    projectsDir: projects     # conversation project directory inside the workspace (resolved relative to it, i.e. <workspace>/projects; the workbench parent folder is set manually in Settings)
    providers:
      imageGenerate:
        type: openai
        endpoint: https://your-image-api/v1/images/generations
        apiKeyEnv: YOUR_IMAGE_API_KEY
        model: gpt-image-1
        timeoutMs: 120000
      vlmAnalyze:
        type: openai
        endpoint: https://your-vlm-api/v1/chat/completions
        apiKeyEnv: YOUR_VLM_API_KEY
        model: gpt-4o-mini
        timeoutMs: 90000
      webResearch:
        type: custom
        endpoint: https://your-search-api/search
        apiKeyEnv: YOUR_SEARCH_API_KEY
        timeoutMs: 30000
```

Switching providers is a config-only change: no edits to workflows, skills or rule code. Reviewers must be able to see images (VLM), otherwise the aesthetic gate breaks.

---

## Directory overview

```text
├── index.js                  apply(ctx) plugin entry
├── cordis.patch.yml          DSH bundle patch (bundle + preset, two rows)
├── locale/zh.json            Chinese display name and description
├── locale/en.json            English display name (DSH 0.3.0 localization anchor)
├── icon.svg                  plugin icon
├── package.json              dsh.bundle + dsh.client manifest
├── client/client.js          workbench UI (pinned sidebar entry / image workbench / asset library / settings, zero build)
├── src/                      deterministic rules, state, providers, tools, skill injection, prompts,
│                             parent folder and asset library (library), settings and model priority (settings), image source routing (image-router), workbench API (webapi)
├── skills/                   11 SKILL.md files (project review, brief, DNA, sketch, DFM, aesthetics, report, revision order, proposal, handoff, gates)
├── workflows/                four S0-S9 workflow scripts
├── subagents/                8 role definitions (incl. blind-review boundaries and model routing)
├── schemas/                  12 JSON Schemas (section 10.3 implementation contract)
├── presets/                  optional capability-check fragments
├── docs/                     architecture notes and acceptance mapping
├── examples/                 sample projects
└── tests/                    unit tests and simulated host-loading tests
```

## Self-checks

```sh
npm run check   # syntax, frontmatter, JSON Schema, YAML, files list, workflow scripts
npm test        # deterministic rules + simulated Cordis host loading
npm pack --dry-run
```

See [INSTALL.md](./INSTALL.md) for installation troubleshooting and [docs/acceptance.md](./docs/acceptance.md) for the acceptance mapping.

## License

MIT

## Documentation policy (hard requirement)

1. The plugin documentation must be maintained in two versions: `README.md` (Chinese) and `README.en.md` (English only).
2. Chinese is the primary language; `README.md` is the version shown first by default in the repository.
3. Both versions must carry a mutual switch link at the top; entering `README.en.md` shows English content only, with no Chinese mixed into the body.
4. Section structure, installation / CLI commands and validation scripts must stay identical; never update just one version.
5. All of the above is enforced by `tests/bilingual-docs.test.js` inside `npm test`; violating any rule fails the test suite.
