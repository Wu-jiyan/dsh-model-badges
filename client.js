/**
 * Model badges for third-party providers — Client half.
 *
 * The composer model selector already draws a blue tag for a model whose
 * catalog entry carries `model.badge`, but only the official DeepSeek routes
 * fill that field: it comes from the DeepSeek model listing's
 * `client_metadata["deepseek-harness"].badge`. The pi-ai adapter behind custom
 * and OpenAI-compatible providers advertises only id / name / input types, so
 * those models show no tag today.
 *
 * This module replaces the `conversation.input.model.label` slot (the
 * supported extension point for label rendering) and supplies the tag itself:
 *
 *   1. a matching entry in RULES below, which may also suppress a tag;
 *   2. otherwise the catalog badge, resolved for the active locale, so the
 *      official DeepSeek routes keep exactly the tag they render today;
 *   3. otherwise the last standalone four-digit build token in the model id or
 *      name — `deepseek-v4.1-flash-1017` renders `1017`, which is the case this
 *      bundle was written for — and that same trailing token is removed from
 *      the displayed name, so the suffix moves into the tag instead of
 *      appearing twice;
 *   4. otherwise plain text, exactly like an empty badge.
 *
 * Scope: the composer trigger, the composer menu's current value, and each
 * model option in the composer menu. The `/model` popup draws its rows through
 * the command popup API and is not affected.
 */
window.__ModuleLoader__.load({
  id: 'dsh-model-badges',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    // ---------------------------------------------------------------------
    // Editable rules. First match wins; `provider` and `model` accept an exact
    // id or '*', `re` is a regular-expression source tested against the model
    // id, `tone` is one of neutral | info | success | warning | quiet, and
    // `text: null` suppresses the tag for that model.
    //
    // const RULES = [
    //   { provider: 'my-gateway', model: 'deepseek-v4.1-flash', text: '免费', tone: 'neutral' },
    //   { provider: '*', re: '^claude-', text: 'CL', tone: 'info' },
    //   { provider: 'noisy-gateway', model: '*', text: null },
    // ]
    // ---------------------------------------------------------------------
    const RULES = []

    /** Whether to fall back to the build token written into a model id or name. */
    const DERIVE = true

    const WRAP_STYLE = {
      display: 'inline-flex',
      alignItems: 'center',
      maxWidth: '100%',
      gap: '4px',
      verticalAlign: 'baseline',
      whiteSpace: 'nowrap',
    }
    const NAME_STYLE = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
    // Same capsule geometry as the host's Tag primitive, so this tag is
    // indistinguishable from the one the official models get.
    const BADGE_STYLE = {
      flex: 'none',
      display: 'inline-flex',
      alignItems: 'center',
      borderRadius: '999px',
      padding: '1px 8px',
      fontSize: '11px',
      lineHeight: '17px',
      fontWeight: 500,
      whiteSpace: 'nowrap',
    }
    // Palettes copied from the host Tag tones, on the same theme tokens.
    const TONE_STYLE = {
      neutral: {
        background: 'var(--dsw-alias-bg-module-platform)',
        color: 'var(--dsw-alias-label-secondary)',
      },
      info: {
        background: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent)',
        color: 'var(--dsw-alias-state-business-primary)',
      },
      success: {
        background: 'color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent)',
        color: 'var(--dsw-alias-state-success-primary)',
      },
      warning: {
        background: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent)',
        color: 'var(--dsw-alias-state-warn-primary)',
      },
      quiet: { color: 'var(--dsw-alias-label-tertiary)' },
    }

    /**
     * Resolve catalog badge text for the active locale.
     * @param value - a literal string or translations keyed by language id.
     * @param ctx - the plugin context, whose `locale` service owns the language.
     * @returns the text to display, or an empty string when nothing applies.
     */
    function localizedText(value, ctx) {
      if (typeof value === 'string') return value
      if (value === null || typeof value !== 'object') return ''
      const locale = ctx.locale
      if (locale !== undefined && typeof locale.resolveText === 'function') {
        try {
          const resolved = locale.resolveText(value)
          if (typeof resolved === 'string') return resolved
        } catch (error) {
          // Fall through to the local resolution below.
        }
      }
      const active = locale !== undefined && typeof locale.active === 'string' ? locale.active.toLowerCase() : ''
      const primary = active.split('-')[0]
      if (primary !== '' && typeof value[primary] === 'string') return value[primary]
      return typeof value.en === 'string' ? value.en : ''
    }

    /**
     * Last standalone four-digit token of a model id or name.
     * @param value - candidate string.
     * @returns the token, or undefined when the string carries none.
     */
    function buildToken(value) {
      if (typeof value !== 'string' || value === '') return undefined
      const found = value.match(/(?<!\d)\d{4}(?!\d)/g)
      return found === null || found.length === 0 ? undefined : found[found.length - 1]
    }

    /** Separators a model name may carry between its words and a trailing token. */
    const TRAILING_SEPARATOR = /[\s\-_·|/:：]+$/

    /**
     * Drop a trailing copy of the badge text from the displayed model name, so
     * `Deepseek V4.1 Flash 1017` shows the name without `1017` and the tag
     * carries it. Only a separate trailing token is removed: the name must end
     * with the badge text after at least one separator, and something must
     * remain, so `model1017` and a name that is only `1017` stay untouched.
     * @param name - the catalog model name.
     * @param text - the badge text about to be displayed.
     * @returns the name to render.
     */
    function nameWithoutBadge(name, text) {
      if (typeof name !== 'string' || text === '' || !name.endsWith(text)) return name
      const head = name.slice(0, name.length - text.length)
      if (!TRAILING_SEPARATOR.test(head)) return name
      const stripped = head.replace(TRAILING_SEPARATOR, '')
      return stripped === '' ? name : stripped
    }

    /**
     * Whether one rule addresses this provider/model pair.
     * @param rule - a RULES entry.
     * @param providerId - provider route id.
     * @param modelId - model id.
     * @returns whether the rule matches.
     */
    function matches(rule, providerId, modelId) {
      if (rule.provider !== undefined && rule.provider !== '*' && rule.provider !== providerId) return false
      if (rule.re !== undefined) {
        try {
          return new RegExp(rule.re).test(modelId)
        } catch (error) {
          return false
        }
      }
      return rule.model === undefined || rule.model === '*' || rule.model === modelId
    }

    /**
     * Choose the badge for one catalog entry.
     * @param providerId - provider route id.
     * @param model - the catalog entry.
     * @param ctx - the plugin context.
     * @returns the tag text and tone, or undefined for plain text.
     */
    function badgeFor(providerId, model, ctx) {
      for (const rule of RULES) {
        if (!matches(rule, providerId, model.id)) continue
        if (rule.text === null || rule.text === false) return undefined
        return { text: String(rule.text), tone: rule.tone === undefined ? 'info' : rule.tone }
      }
      if (model.badge !== undefined && model.badge !== null) {
        const text = localizedText(model.badge.text, ctx)
        if (text !== '') return { text, tone: model.badge.tone === undefined ? 'neutral' : model.badge.tone }
      }
      if (DERIVE) {
        const text = buildToken(model.id) ?? buildToken(model.name)
        if (text !== undefined) return { text, tone: 'info' }
      }
      return undefined
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        /**
         * Render one model name, with its badge on the leading side in the
         * composer trigger and the trailing side in menus, as the host does.
         * @param props - provider, catalog model, placement, and selected state.
         * @returns the inline label content.
         */
        function ModelLabel(props) {
          const badge = badgeFor(props.provider.id, props.model, ctx)
          if (badge === undefined) return props.model.name
          const palette = TONE_STYLE[badge.tone] ?? TONE_STYLE.info
          const tag = h('span', { style: { ...BADGE_STYLE, ...palette } }, badge.text)
          const name = h('span', { style: NAME_STYLE }, nameWithoutBadge(props.model.name, badge.text))
          return props.placement === 'trigger'
            ? h('span', { style: WRAP_STYLE }, tag, name)
            : h('span', { style: WRAP_STYLE }, name, tag)
        }
        ctx.slots.inject('conversation.input.model.label', () => ctx.slots.register(
          { name: 'conversation.input.model.label' },
          ModelLabel,
        ))
      },
    }
  },
})
