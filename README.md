# dsh-model-badges

Blue model badge for third-party provider models in the composer model selector, so a gateway that serves `deepseek-v4.1-flash-1017` and `deepseek-v4.1-flash-1214` shows the same `1017` / `1214` tag as the official DeepSeek routes.

## Why this exists

The composer model selector draws a tag beside a model name only when the catalog entry carries `model.badge`. That field is filled by the DeepSeek model listing (`client_metadata["deepseek-harness"].badge`, read by `dsh-llm-deepseek`), so only the DeepSeek account and API-key routes ever show one. The pi-ai adapter that serves custom and OpenAI-compatible providers advertises `{ provider, id, name, inputModalities }` and nothing else, and the Models settings row has no badge field — third-party models stay bare.

`conversation.input.model.label` is the supported extension point for this: it is a session-scoped inline `single` slot whose owner props carry `provider { id, name }`, the exact catalog `model`, `placement` (`trigger` / `menu` / `option`), and `selected`. A contribution replaces the built-in name-and-badge rendering in the composer trigger, the composer menu's current value, and each model option.

## What a badge comes from

First match wins:

1. an entry in `RULES` at the top of `client.js`;
2. the catalog badge resolved for the active locale — the official DeepSeek routes therefore render exactly what they render without this bundle;
3. the last standalone four-digit token in the model id, else in the model name (`deepseek-v4.1-flash-1017` → `1017`), tone `info` (blue);
4. nothing — plain text.

`DERIVE = false` turns step 3 off. A rule with `text: null` suppresses a tag for its provider/model.

### Name normalization

Whatever the badge came from, a trailing copy of the badge text is removed from the displayed name, so the suffix moves into the tag instead of appearing twice:

| Catalog name | Badge | Rendered |
| --- | --- | --- |
| `Deepseek V4.1 Flash 1017` | `1017` | `Deepseek V4.1 Flash` + `1017` |
| `DeepSeek-V4.1-Flash-1214` | `1214` | `DeepSeek-V4.1-Flash` + `1214` |
| `DeepSeek-V4.1-Flash` | `1214` | `DeepSeek-V4.1-Flash` + `1214` (nothing to strip) |
| `flash1017` | `1017` | `flash1017` + `1017` (no separator, so the name keeps its text) |
| `Deepseek V4.1 Flash 1017` | `免费` | `Deepseek V4.1 Flash 1017` + `免费` |

Only a separate trailing token goes: the name must end with the badge text after at least one of `空格 - _ · | / : ：`, and something must remain, so a name that is only `1017` keeps it.

## Rules

`RULES` is a JSON array in `client.js`; the first matching entry wins.

| Field | Meaning |
| --- | --- |
| `provider` | Provider route id (`my-gateway`, `local-proxy`, …) or `*`. Omitted means `*`. |
| `model` | Exact model id or `*`. Omitted means `*`. |
| `re` | Regular-expression source tested against the model id; replaces `model` when present. |
| `text` | Tag text. `null` or `false` suppresses the tag. |
| `tone` | `neutral`, `info` (blue, the default), `success`, `warning`, or `quiet`. |

```js
const RULES = [
  { provider: 'my-gateway', model: 'deepseek-v4.1-flash', text: '免费', tone: 'neutral' },
  { provider: '*', re: '^claude-', text: 'CL', tone: 'info' },
  { provider: 'noisy-gateway', model: '*', text: null },
]
```

Rules live in the module, not in settings, so edit `client.js` and reload the page (Ctrl+R, or quit and reopen the app) to apply. Provider ids are the keys under `llm-pi-ai` → `providers` in the profile's `cordis.patch.yml`; model ids are the `id` values of that provider's `models`.

## Scope

Affected: composer trigger, composer menu current value, composer menu model rows. Not affected: the `/model` command popup, whose rows are drawn by the command popup API, and the Models settings page, which lists models without badges.

## Layout

`Tag` geometry is copied from `@deepseek-ai/dsh-client-ui-primitives` (11px capsule, 17px line height, `999px` radius, 1px/8px padding) and the palettes reuse the host's `--dsw-alias-*` theme tokens, so the tag follows the light/dark palette and is indistinguishable from the one official models get. The name keeps `min-width: 0` and ellipsizes while the tag stays visible, as the built-in label does.

## Install

Add the bundle to a profile and let DSH reconcile it:

```sh
dsh plugin --profile <profile> add dsh-model-badges
```

`github:Wu-jiyan/dsh-model-badges` works as the target when installing straight from the repository. The Host half applies while the app runs; the Client half registers on the next page load, so refresh the window (Ctrl+R) or restart the app if no tag appears. Changing `client.js` needs only that refresh.

The bundle is a normal `dsh.profile.bundles` entry, so disabling it from the Plugins page removes every tag again, and the built-in rendering returns.

## Tests

`npm test` (or `node --test test/*.test.mjs`) loads the module through its module-loader entry point with a minimal React stand-in, captures the slot contribution, and asserts the rendered element tree: derived build token, catalog badge resolution, placement order, plain-text fallback, and rule precedence including suppression.

## Files

- `index.js` — Host half; it registers no Host capability.
- `client.js` — the Client module: rules, badge selection, and the slot registration.
- `cordis.patch.yml` — inserts the `model-badges` plugin row.
- `test/badges.test.mjs` — the rendering and rule tests above.
