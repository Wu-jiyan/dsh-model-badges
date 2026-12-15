/**
 * Badge selection and label rendering, exercised through the public factory:
 * the module is loaded as a browser would register it, its slot contribution
 * is captured, and the rendered element tree is inspected.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const source = path.join(here, '..', 'client.js')

/** Minimal React stand-in: elements are plain objects. */
const React = {
  createElement: (type, props, ...children) => ({ type, props, children }),
}

/**
 * Load the module through its module-loader entry point.
 * @param file - the client module path.
 * @returns the captured spec plus the registered label component.
 */
async function load(file) {
  let spec
  globalThis.window = { __ModuleLoader__: { load: (value) => { spec = value } } }
  await import(pathToFileURL(file).href + '?v=' + Math.random())
  assert.equal(spec.id, 'dsh-model-badges')

  const plugin = spec.factory((id) => {
    if (id === 'react') return React
    throw new Error(`unexpected module request: ${id}`)
  })
  assert.deepEqual(plugin.inject, ['slots', 'locale'])

  let contribution
  plugin.apply({
    slots: {
      inject(name, contribute) {
        assert.equal(name, 'conversation.input.model.label')
        contribution = contribute()
      },
      register(options, component) {
        return { options, component }
      },
    },
    locale: {
      active: 'en',
      resolveText(text) {
        if (typeof text === 'string') return text
        return text.en ?? ''
      },
    },
  })
  assert.equal(contribution.options.name, 'conversation.input.model.label')
  return { component: contribution.component, spec }
}

/** Flatten a rendered tree to its visible text. */
function textOf(node) {
  if (typeof node === 'string') return node
  if (node === null || node === undefined) return ''
  return node.children.map(textOf).join('')
}

/** A temporary copy of the module with a different RULES literal. */
function withRules(rules) {
  const body = fs.readFileSync(source, 'utf8')
  assert.match(body, /const RULES = \[\]/)
  const file = path.join(here, `client.rules-${process.pid}.test.mjs`)
  fs.writeFileSync(file, body.replace('const RULES = []', `const RULES = ${JSON.stringify(rules)}`))
  return file
}

const gateway1017 = {
  provider: { id: 'gateway', name: 'Gateway' },
  model: { id: 'deepseek-v4.1-flash-1017', name: 'Deepseek V4.1 Flash 1017' },
  placement: 'trigger',
  selected: false,
}

test('derives the build token from a third-party model id and removes it from the name', async () => {
  const { component } = await load(source)
  const tree = component(gateway1017)
  assert.equal(textOf(tree), '1017Deepseek V4.1 Flash')
  assert.equal(tree.children[0].props.style.color, 'var(--dsw-alias-state-business-primary)')
  assert.equal(tree.children[0].children[0], '1017')
  assert.equal(textOf(tree.children[1]), 'Deepseek V4.1 Flash')
})

test('puts the badge after the name in menus and options', async () => {
  const { component } = await load(source)
  const option = component({ ...gateway1017, placement: 'option' })
  const menu = component({ ...gateway1017, placement: 'menu' })
  assert.equal(textOf(option), 'Deepseek V4.1 Flash1017')
  assert.equal(option.children[1].children[0], '1017')
  assert.equal(textOf(menu), 'Deepseek V4.1 Flash1017')
})

test('removes a hyphenated trailing token too', async () => {
  const { component } = await load(source)
  const tree = component({
    provider: { id: 'gateway', name: 'Gateway' },
    model: { id: 'deepseek-v4.1-flash-1214', name: 'DeepSeek-V4.1-Flash-1214' },
    placement: 'option',
    selected: false,
  })
  assert.equal(textOf(tree), 'DeepSeek-V4.1-Flash1214')
})

test('keeps a catalog badge, resolved for the active locale', async () => {
  const { component } = await load(source)
  const tree = component({
    provider: { id: 'deepseek-official', name: 'DeepSeek API' },
    model: {
      id: 'deepseek-v4.1-flash',
      name: 'DeepSeek-V4.1-Flash',
      badge: { text: { en: '1214', zh: '1214' }, tone: 'info' },
    },
    placement: 'trigger',
    selected: true,
  })
  assert.equal(textOf(tree), '1214DeepSeek-V4.1-Flash')
})

test('normalizes the name when a catalog badge repeats its trailing token', async () => {
  const { component } = await load(source)
  const tree = component({
    provider: { id: 'deepseek-official', name: 'DeepSeek API' },
    model: {
      id: 'deepseek-v4.1-flash',
      name: 'DeepSeek-V4.1-Flash-1214',
      badge: { text: '1214', tone: 'info' },
    },
    placement: 'option',
    selected: false,
  })
  assert.equal(textOf(tree), 'DeepSeek-V4.1-Flash1214')
})

test('renders plain text when nothing applies', async () => {
  const { component } = await load(source)
  assert.equal(component({
    provider: { id: 'local-gateway', name: 'Local gateway' },
    model: { id: 'DeepSeek-V4.1-Flash', name: 'Chat Lite' },
    placement: 'option',
    selected: false,
  }), 'Chat Lite')
})

test('derives from the name when the id carries no token', async () => {
  const { component } = await load(source)
  const tree = component({
    provider: { id: 'cheap-api', name: 'Cheap API' },
    model: { id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash 1214' },
    placement: 'menu',
    selected: false,
  })
  assert.equal(textOf(tree), 'DeepSeek V4.1 Flash1214')
})

test('leaves a name alone when the token is not a separate trailing suffix', async () => {
  const { component } = await load(source)
  const glued = component({
    provider: { id: 'gateway', name: 'Gateway' },
    model: { id: 'deepseek-v4.1-flash-1017', name: 'flash1017' },
    placement: 'option',
    selected: false,
  })
  assert.equal(textOf(glued), 'flash10171017')

  const only = component({
    provider: { id: 'gateway', name: 'Gateway' },
    model: { id: 'deepseek-v4.1-flash-1017', name: '1017' },
    placement: 'option',
    selected: false,
  })
  assert.equal(textOf(only), '10171017')
})

test('rules win over the catalog badge and can suppress a tag', async (t) => {
  const file = withRules([
    { provider: 'gateway', model: 'deepseek-v4.1-flash-1017', text: '本地', tone: 'neutral' },
    { provider: '*', re: '^deepseek-v4\\.1-flash-1214$', text: '备用', tone: 'warning' },
    { provider: 'silent', model: '*', text: null },
  ])
  t.after(() => fs.rmSync(file, { force: true }))
  const { component } = await load(file)

  const named = component({ ...gateway1017, placement: 'option' })
  assert.equal(textOf(named), 'Deepseek V4.1 Flash 1017本地')

  const matched = component({
    ...gateway1017,
    model: { id: 'deepseek-v4.1-flash-1214', name: 'Deepseek V4.1 Flash 1214' },
    placement: 'option',
  })
  assert.equal(textOf(matched), 'Deepseek V4.1 Flash 1214备用')
  assert.equal(matched.children[1].props.style.color, 'var(--dsw-alias-state-warn-primary)')

  assert.equal(component({
    provider: { id: 'silent', name: 'Silent' },
    model: { id: 'deepseek-v4.1-flash-1017', name: 'Deepseek V4.1 Flash 1017' },
    placement: 'option',
    selected: false,
  }), 'Deepseek V4.1 Flash 1017')
})