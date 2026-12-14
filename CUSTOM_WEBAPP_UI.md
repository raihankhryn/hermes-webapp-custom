# Custom Hermes Webapp UI

This fork preserves the Hermes upstream source and adds an independently maintained, **browser-only** Webapp presentation on branch `custom/webapp-ui`. It is not an official Nous Research release.

- Upstream: https://github.com/NousResearch/hermes-agent
- Custom branch: https://github.com/raihankhryn/hermes-webapp-custom/tree/custom/webapp-ui
- Verified starting revision: `1432f26bd6df5474ce36fb3c77acf4555de283c7`
- `main` is the upstream baseline lane; custom work belongs on `custom/webapp-ui`.

## Included changes

- One sidebar: profile selector, collapsible project folders and their sessions.
- A labelled **Chats tanpa project** section for unassigned sessions and drafts.
- Secondary navigation in **More**, with Settings and notifications still available.
- A labelled sun/moon theme switch above More; System remains in existing Settings.
- Browser Dark uses a neutral palette: sidebar `#111111`, chat canvas `#000000`, composer and assistant bubbles `#1B1B1B`, user bubbles `#262626`, and a 1px `#3A3A3A` sidebar boundary.
- Rounded user/right and assistant/left text bubbles, keeping Markdown, code, tables, message actions and separate error/tool/reasoning surfaces.
- Chat/session tabs use the same shared `PaneTab` style as Overview and Browser: content-sized width, 32px desktop height, small control corners and no active underline. The lone title uses matching active tokens.
- Plain browser sidebar selection retains previously opened chats as tabs. New chat preserves an occupied main conversation. Desktop strips and mobile pickers share the same open-chat state; reselecting the main chat retains explicit resume/retry behavior.
- The compact browser drawer starts at the viewport edge, without the hidden native rail offset. Settings remains in the sidebar, not the desktop/mobile topbar or its View menu.
- The compact browser chat header orders sidebar burger, profile switcher, then the chat picker. Its count uses a centered compact badge. Right-panel and View controls are omitted only from this mobile header; desktop chrome stays unchanged.

Local tab-style verification: `scripts/check-tab-style.mjs` runs Chromium against `tab-style-fixture.html` served by Vite on loopback port 5174. The fixture uses real PaneTab components and production source styles, without a gateway, credentials or account data. Set `CHROMIUM_PATH` to the supported Chromium executable. Building this change does not deploy it; rollout and exact-target verification must be completed separately.

Navigation regression: `e2e/core/webapp-custom-navigation.spec.ts` runs the actual built WebApp and an isolated gateway with a local scripted provider. It creates two disposable conversations, switches desktop tabs, checks the edge-aligned mobile drawer and retained sidebar Settings, and switches both chats through the mobile picker. No production state or paid provider is used. On an s6 management host, it explicitly starts only its disposable gateway home with the documented `gateway run --no-supervise` flag and terminates that child in `finally`. Set `HERMES_E2E_PYTHON`, `HERMES_E2E_CHROMIUM`, and `HERMES_E2E_CORE_ROOT` to approved local tools and scratch storage, then run the spec with `e2e/core/playwright.config.ts`.

The focused navigation/chrome run passed 167 tests with one conditional skip. All 16 isolated mobile/native geometry cases passed via `scripts/browser-unified-mobile-geometry.mjs`. Production renderer build and the full isolated two-chat browser journey passed. Full renderer typecheck is still blocked by sibling-workspace declarations and an unrelated existing tool-media-slot test type mismatch; it is not reported as passed.

Native Desktop keeps its existing navigation and visual treatment. This fork does not include provider credentials, private profiles, conversation databases, authentication tickets or the isolated development runtime.

## Name-only project creation

Browser **New project** now asks only for the project name. The new typed RPC `projects.create_workspace` creates the directory on the server, then registers its primary folder in the existing native project registry. Native Desktop keeps its existing folder picker and `projects.create` path.

Enable the feature on the intended server profile with:

```sh
hermes config set webapp.project_workspace_root /opt/data/workspace/projects
```

The configured root must already exist and be writable by the application user. The default is disabled; there is no guessed root. Folder creation uses POSIX directory descriptors and a root lock. Names cannot contain traversal, separators, reserved characters or control characters and must fit the existing 25-character UI limit. Existing paths and case-insensitive duplicate project names are refused, including archived names. A failed registration removes only the newly created empty directory; it never recursively deletes user files. No schema migration, data import, provider change or active-session move is part of this operation. This is the native owner-instance workflow, not tenant isolation.

This release changes backend Python and the generated RPC contract in addition to renderer assets. A renderer-only rollout is not sufficient. Rollback must restore the compatible prior image and the prior setting, without overwriting later user data.

Verification for this feature: 25 workspace-creation cases, 67 existing project RPC/CLI/DB cases, generated-contract checks and config-doc checks passed. The focused dialog/membership rerun passed 63 tests. `e2e/core/webapp-custom-project-workspace.spec.ts` passed against the real compiled WebApp: create with one name field, actual directory mode `0700`, native primary-folder row, persistence after reload, mobile one-field dialog and duplicate-name refusal. The existing custom two-chat desktop/mobile E2E and final production renderer build also passed. These browser journeys use disposable state, not production records. Full monorepo typecheck remains subject to the existing limitation below.

## Project-first sidebar actions

The custom browser sidebar places **New project** above **New chat** in both document and visual order. Project creation uses a full-width folder-plus action with a filled surface and border. Chat creation is a lighter, slightly indented secondary action. There is one top-level project action, bound to the selected connection/profile; absent owner metadata disables it rather than guessing a target. Project/session lists, unassigned chats and native Desktop behavior are retained. This is presentation hierarchy, not a new requirement that every chat have a project.

Focused browser-project, dialog and membership regression passed 67 tests. The compiled-WebApp E2E checks order, typography/background priority, a single project action and functioning name-only creation on desktop and mobile; the separate two-chat navigation journey remains covered. Publishing and production activation require their own release verification.

## Mobile confirmation, Settings and chat bubbles

- Short browser confirmation dialogs use content-sized mobile geometry rather than the generic full-screen form layout. Cancel/Delete remain together with44px targets, safe initial Cancel focus and unchanged deletion/error/pending behavior. Long titles remain scrollable. Native dialogs and ordinary forms keep their existing policy.
- Browser Settings exposes one close X at desktop and mobile widths, including subpages, and returns to the previous conversation. Its compact floating sidebar toggle is omitted; the normal chat drawer and other overlay navigation remain available.
- Mobile browser Settings retains a full-width labelled search launcher opening the existing settings-scoped palette. Coarse-pointer Settings results accept the first real touch tap; mouse/native keyboard-first guards remain intact. Heading content clears the close row.
- On touch browser hosts, short user-message prose sizes independently of the three44px actions. The timeline hit strip stays inside its gutter rather than intercepting assistant actions. Rich Markdown/code and streaming Stop/Restore remain supported; desktop mouse and native geometry are preserved.

- Browser user prompts scroll normally on desktop and mobile. Saved pin preferences do not re-enable sticky positioning or pin controls; native Electron pin behaviour is unchanged.

Latest Settings/confirmation verification: 73 focused tests in nine files, 12 Settings browser/native cases, 20 chat/project confirmation cases, and both compiled-WebApp journeys passed. The compiled journeys verify desktop/mobile close return, no floating Settings toggle, first-touch search-result selection, and open/Cancel of real chat/project confirmations using disposable state. Final renderer build and official freshness check passed. Full monorepo typecheck is not claimed passed.

Earlier local verification:100 focused tests across13 files passed, with existing localStorage/canvas test-environment warnings. The confirmation checker passed12 real-component dark/light/narrow/landscape/error/native/form cases. Settings passed9 search/filter/close-return/preservation browser cases, including an added heading/chrome non-overlap regression. The real Thread checker covered dark/light at320/390/428/844/1440px plus rich code, streaming, mouse and native cases. The compiled navigation journey exercises actual mobile bubble/action geometry, open/cancel delete confirmation, Settings search/filter and X return without deleting chats; name-only project creation remains covered separately. Lint has no errors; existing Settings floating-promise warnings remain. No backend, schema, provider or real-data operation is part of these presentation changes. Full monorepo typecheck is not claimed passed.

## Build from source

Use the complete repository, not only `apps/desktop`. This revision declares Node 26 or newer in `package.json` and pins its tooling in `pm/lock.json`. Follow the repository's official activation/install workflow to obtain the correct pnpm version; do not substitute npm or an arbitrary pnpm version.

```sh
git clone --branch custom/webapp-ui https://github.com/raihankhryn/hermes-webapp-custom.git
cd hermes-webapp-custom
```

After preparing the checkout environment with the upstream `activate` script (`activate.ps1` for PowerShell), install the locked JavaScript workspace dependencies and build:

```sh
pnpm install --frozen-lockfile
node scripts/build/webapp.mjs --source . --out apps/desktop/dist-webapp
```

The resulting `apps/desktop/dist-webapp` is static browser content, **not a standalone backend or an Electron installer**. `node_modules` and a machine-specific Python environment are not portable distribution assets.

## Serving the custom bundle

Use a Hermes gateway compatible with the source revision above. The backend revision supports `HERMES_WEBAPP_DIST` as a packaged renderer override: set it in the **intended gateway process environment** to the absolute path of the custom `dist-webapp` directory, then use the official Webapp launcher.

- Confirm which gateway/profile home and configuration the launcher resolves before enabling Webapp or restarting anything.
- Keep private config, model credentials, session databases and project paths local to each destination machine.
- `hermes webapp --skip-build` uses an already built bundle and the official sign-in handoff. A plain browser URL can still display a sign-in screen; HTTP 200 does not prove authentication.
- Prefer loopback for a local installation. LAN/Internet serving requires a deliberate authentication, HTTPS and deployment plan.
- Do not point an arbitrary newer/older Hermes backend at this bundle and assume API compatibility.

Official installation/development guidance: https://hermesagent.com/docs/developer-guide/

## Verification and limitations

Development verification used the actual compiled Webapp with isolated state. Targeted component tests, production renderer builds, served JS/CSS byte checks, theme persistence, tab interactions, project/chat sections, bubble rendering and narrow viewport geometry were exercised. The last small footer correction also received its own focused test and compiled-browser pass.

Browser bubble evidence used clearly labelled **synthetic stored messages**, not a model-generated response. That offline fixture could display `Resume failed: not_found` during a runtime resume attempt; its rendering is not proof of provider authentication or live model/agent execution. No credential or model setting was changed to suppress those failures.

A complete monorepo typecheck was attempted during development but was blocked by missing dependency/type declarations in sibling bootstrap-installer and test workspaces. Vite build success and focused test success must not be described as a full typecheck pass. Installation and execution on a second machine have not yet been verified.

Local verification scripts and launchers containing workstation paths, temporary runtime state, diagnostic output, login handoffs and seeded test databases are deliberately excluded from this branch.

## Updating and rollback

1. Fetch upstream changes into a separate integration branch.
2. Reapply/merge the custom UI commits and resolve any conflicts.
3. Install the revision's locked dependencies, run the relevant tests/typecheck and rebuild.
4. Verify authentication, navigation, message rendering and served asset identity against the matching backend before switching a running deployment.
5. Keep the previous verified bundle and gateway configuration so the renderer path can be restored without deleting user data.

GitHub Actions are initially disabled on this fork to avoid automatically running the upstream workflow collection. No hosted CI success or ready-to-install binary release is claimed. Review workflows, permissions and resource usage before enabling them.

## License

Retain the upstream `LICENSE` and applicable third-party notices. The fork does not replace or relicense the upstream project.