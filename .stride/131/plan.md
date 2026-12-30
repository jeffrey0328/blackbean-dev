# Task 131: GUI plugins register `@` mention entries

Branch: `blackbean/task-131-plugin-mentions-e97c` (already checked out; do not switch).
Read `AGENTS.md`, `packages/app/AGENTS.md`, `packages/plugin/AGENTS.md` and `packages/core/AGENTS.md` first.

## Goal

A GUI plugin can add its own entries to the composer's `@` list, grouped under a tag it chooses.
Desktop only (GUI plugins do not load elsewhere). No Protocol, server or TUI change.

## Settled decisions

SDK, in `packages/plugin/src/gui/` (registry `Mention = Registry.define<Mention>("mention")`, TSDoc with an example, exported like `ComposerPill`):

```ts
interface Mention {
  readonly id: string          // unique within the plugin
  readonly tag?: string        // group heading; omitted or blank means the localized "Custom"
  readonly icon?: IconName     // row and heading icon; host default when omitted
  search(input: MentionSearchInput): readonly MentionItem[] | Promise<readonly MentionItem[]>
}
interface MentionSearchInput { query: string; directory: string; sessionID?: string; signal: AbortSignal }
interface MentionItem { id: string; label: string; description?: string; context?: string }
```

- The plugin filters by `query`; the host does not filter its results again.
- Works in the new-session composer (no `sessionID`) and in a session composer.
- Entries with the same resolved tag share one group, also across plugins. Custom groups sit after "Agents" and before "Sessions", in contribution order.
- Queries containing whitespace do not search plugins (same as skills and agents).
- Results may arrive late: show them when they arrive, drop stale ones, abort the previous search. A provider that throws or rejects is recorded under its plugin and contributes nothing; other entries are unaffected.
- With no contribution the `@` list behaves exactly as before.
- Picking an entry inserts one atomic `@<label>` pill, a new draft part type that keeps id and `context`, so a draft survives reload and sending does not need the plugin.
- Sending: the visible message (`displayText`) keeps `@<label>`; each distinct entry's `context` is appended once to the model text, the way selected plugin bundles are in `composer/request.ts`, introduced as content the user referenced. No context, nothing appended.
- The part and its `context` are recorded in the message's presentation metadata, so revert, fork, queued-prompt editing and history restore the pill and resend the same content.
- Custom slash commands and shell mode: behave as the existing plugin mention does.
- Default heading: key `prompt.mention.custom`, English "Custom" in `en.ts` and "自定义" in `zh.ts` (the user asked for it).
- No feature flag.

## Also update

- `packages/core/src/plugin/skill/extend.md`: the smallest working `Mention` example; type-check it in a throwaway package and run the two tests named in root `AGENTS.md` § Built-in Skills.
- `packages/core/src/plugin/skill/app-guide.md` if it describes the `@` list.
- `bun run bump minor` (plugin API change).
- A demo GUI plugin in `.stride/131/demo-plugin/` registering one tagged and one untagged provider, loadable from a global `opencode.json`.

## Starting points

`packages/app/src/composer/`: `model.ts` (`context`, `pluginSuggestions`), `editor/interaction.ts` (`contextList`), `editor/editor.tsx` (`mentionTypes`, pill render and parse), `editor/dom.ts`, `types.ts`, `schema.ts`, `request.ts`, `prompt.ts`, `comment-note.ts`, `history/entry.ts`, `submit.ts`.
Registry consumption example: `packages/app/src/session/composer/plugin-pills.tsx` (`usePluginHost().items`, `Contribution`).
Lifecycle state follows `packages/app/AGENTS.md` § State Machines.

## Checks

- Tests that fail without the change for: context appended once with clean `displayText`; restore from a sent message keeps the pill and context; grouping and default tag; a failing provider.
- From the root: `bun run check`, `bun run lint:changed`.
- `bun test` in `packages/app`, `packages/plugin` and `packages/core` (the files you touch).
- Do not commit, push, record video or open a pull request. Report changed files, check results and any open decision.
