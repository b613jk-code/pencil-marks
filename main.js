/*!
MIT License

Copyright (c) 2026 Pencil Marks contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
'use strict'

const { Plugin: ObsidianPlugin, getLanguage, MarkdownView, Modal, Notice, Setting, PluginSettingTab, setIcon } = require('obsidian')

// Read the language when Obsidian loads the plugin. Keys stored in data.json
// remain stable across languages, including marks created by version 1.0.
const isKorean = /^ko(?:-|$)/i.test(getLanguage())
const tr = (english, korean) => isKorean ? korean : english
const COLORS = { sun: tr('Yellow', '노랑'), rose: tr('Pink', '분홍'), mint: tr('Mint', '민트'), sky: tr('Blue', '파랑'), iris: tr('Purple', '보라') }
const TOOLS = { highlight: tr('Highlighter', '형광펜'), underline: tr('Underline', '밑줄'), erase: tr('Eraser', '지우개') }
const DEFAULTS = { word: true, touch: false, top: false, showButton: true, highlight: 'sun', underline: 'rose' }
const SKIP = [
  'pre', 'script', 'style', 'button', 'input', 'textarea', 'svg', 'canvas', 'audio', 'video',
  '.internal-embed', '.math', '.math-block', 'mjx-container', '.metadata-container',
  '.frontmatter', '.collapse-indicator', '.list-bullet', '.footnote-ref', '.footnote-backref',
  '.callout-icon', '.callout-fold', '.copy-code-button', '.edit-block-button', '[aria-hidden="true"]',
  '[contenteditable="true"]', '.markdown-rendered .dataview', '.mermaid'
].join(',')

const element = (parent, tag, cls, text) => {
  const el = parent.ownerDocument.createElement(tag)
  if (cls) el.className = cls
  if (text != null) el.textContent = text
  parent.appendChild(el)
  return el
}

const button = (parent, label, icon, fn, cls = '') => {
  const b = element(parent, 'button', 'pm-btn ' + cls)
  b.type = 'button'
  b.setAttribute('aria-label', label)
  b.title = label
  if (icon) setIcon(b, icon)
  else b.textContent = label
  b.addEventListener('click', e => {
    e.preventDefault()
    e.stopPropagation()
    fn(e)
  })
  return b
}

const id = () => {
  return Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join('-')
}

// Fingerprint a rendered block's Markdown source to track moves within a note.
const fingerprint = (s) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return s.length + '-' + (h >>> 0).toString(36)
}

const sourceIndex = (text) => {
  const lines = text.split(/\r?\n/)
  const byFirst = new Map()
  lines.forEach((s, i) => {
    const key = fingerprint(s)
    if (!byFirst.has(key)) byFirst.set(key, [])
    byFirst.get(key).push(i)
  })
  return { lines, byFirst }
}

const blockKey = (src, line, size) => {
  return fingerprint(src.lines.slice(line, line + size).join('\n'))
}

const locate = (src, part) => {
  const candidates = src.byFirst.get(part.first) || []
  if (candidates.includes(part.line) && blockKey(src, part.line, part.size) === part.block) return part.line
  const same = candidates.filter(i => blockKey(src, i, part.size) === part.block)
  if (same.length === 1) return same[0]
  // For a locally edited paragraph require a text/context match at its old line.
  return same.length ? -1 : part.line
}

const anchor = (sec, start, end, src) => {
  const line = sec.line
  const size = sec.endLine - line + 1
  return {
    line, size, first: fingerprint(src.lines[line] || ''), block: blockKey(src, line, size),
    at: start, quote: sec.text.slice(start, end),
    left: sec.text.slice(Math.max(0, start - 32), start), right: sec.text.slice(end, end + 32)
  }
}

const resolve = (text, p, unchanged) => {
  if (unchanged && text.slice(p.at, p.at + p.quote.length) === p.quote) return p.at
  let best = -1, score = -1, tied = false
  for (let i = text.indexOf(p.quote); i >= 0; i = text.indexOf(p.quote, i + 1)) {
    let a = 0, b = 0
    while (a < p.left.length && text[i - a - 1] === p.left[p.left.length - a - 1]) a++
    while (b < p.right.length && text[i + p.quote.length + b] === p.right[b]) b++
    if (a + b > score) {
      score = a + b
      best = i
      tied = false
    } else if (a + b === score) tied = true
  }
  if (tied || (!unchanged && score < Math.min(6, p.left.length + p.right.length) && p.quote.length < 16)) return -1
  return best
}

const ordered = (marks, src) => {
  const position = m => {
    const p = m.parts[0]
    const line = src ? locate(src, p) : p.line
    return line < 0 ? p.line : line
  }
  return marks.slice().sort((a, b) => position(a) - position(b) || a.parts[0].at - b.parts[0].at)
}

const extract = (m) => {
  return m.parts.map(p => p.quote.trim()).join('\n')
}

const readData = (raw) => {
  if (raw == null) return { prefs: { ...DEFAULTS }, notes: new Map() }
  if (raw.version !== 1 || !Array.isArray(raw.notes)) throw Error('Unsupported Pencil Marks data')
  const prefs = { ...DEFAULTS, ...raw.prefs }
  for (const k of ['highlight', 'underline']) {
    if (!Object.hasOwn(COLORS, prefs[k])) prefs[k] = DEFAULTS[k]
  }
  for (const pair of raw.notes) {
    if (!Array.isArray(pair) || typeof pair[0] !== 'string' || !Array.isArray(pair[1])) throw Error('Invalid note')
    for (const m of pair[1]) {
      if (!['highlight', 'underline'].includes(m.tool) || !Object.hasOwn(COLORS, m.color) ||
          typeof m.id !== 'string' || !Array.isArray(m.parts) || !m.parts.length ||
          !m.parts.every(p => Number.isInteger(p.line) && p.line >= 0 && Number.isInteger(p.size) &&
            p.size > 0 && Number.isInteger(p.at) && p.at >= 0 && typeof p.quote === 'string' &&
            p.quote.length && typeof p.left === 'string' && typeof p.right === 'string')) {
        throw Error('Invalid mark')
      }
    }
  }
  return { prefs, notes: new Map(raw.notes) }
}

// Keep all data as plain text. An excerpt containing a link or HTML must not
// become an active embed, tag, or command when exported.
const literal = (s) => {
  return String(s).replace(/([\\`*_{}[\]()<>#!|~$=^%&])/g, '\\$1')
}

const exportText = (file, marks, src) => {
  const lines = ['# ' + literal(file.basename) + ' · ' + tr('Marked passages', '표시한 구절'), '', tr('Source', '원문') + ' [' +
    literal(file.basename) + '](./' + encodeURIComponent(file.basename + '.md')
      .replace(/\(/g, '%28').replace(/\)/g, '%29') + ')', '']
  ordered(marks, src).forEach((m, i) => {
    lines.push('## ' + (i + 1) + '. ' + COLORS[m.color] + ' ' + TOOLS[m.tool], '')
    for (const s of extract(m).split(/\r?\n/)) lines.push('> ' + literal(s))
    if (m.memo) lines.push('', tr('Comment', '메모'), '', ...literal(m.memo).split(/\r?\n/).map(s => '> ' + s))
    lines.push('')
  })
  return lines.join('\n')
}

// Use UTF-16 offsets throughout (the units of DOM Range). Never split a
// grapheme cluster such as decomposed Hangul or an emoji with a modifier.
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null
const glyphEdges = (s) => {
  const edges = []
  if (segmenter) {
    for (const part of segmenter.segment(s)) edges.push(part.index)
  } else {
    let i = 0
    for (const c of s) { edges.push(i); i += c.length }
  }
  edges.push(s.length)
  return edges
}

const wordAt = (s, offset) => {
  const re = /[\p{L}\p{N}\p{M}]+(?:['’-][\p{L}\p{N}\p{M}]+)*/gu
  for (const m of s.matchAll(re)) {
    if (m.index > offset) break
    if (offset < m.index + m[0].length) return [m.index, m.index + m[0].length]
  }
  return null
}

const selection = (sections, a, b, snap) => {
  if (a.index > b.index || (a.index === b.index && a.start > b.start)) [a, b] = [b, a]
  const parts = []
  for (let i = a.index; i <= b.index; i++) {
    const sec = sections[i]
    let start = i === a.index ? a.start : 0
    let end = i === b.index ? b.end : sec.text.length
    if (snap) {
      if (i === a.index) start = wordAt(sec.text, start)?.[0] ?? start
      if (i === b.index) end = wordAt(sec.text, end - 1)?.[1] ?? end
    }
    while (start < end && /\s/u.test(sec.text[start])) start++
    while (start < end && /\s/u.test(sec.text[end - 1])) end--
    if (start < end) parts.push({ sec, start, end })
  }
  return parts
}

const sectionText = (el, info) => {
  const walker = el.ownerDocument.createTreeWalker(el, 5) // SHOW_ELEMENT | SHOW_TEXT
  const runs = []
  let text = '', node, lineBreak = false
  while ((node = walker.nextNode())) {
    if (node.nodeType === 1) {
      // Some renderers use a bare BR with no whitespace text node. Keep
      // word snapping and exported quotes from joining the adjacent words.
      if (/^(BR|P|LI|TD|TH|H[1-6])$/.test(node.tagName) && !node.closest(SKIP)) lineBreak = true
      continue
    }
    if (!node.length || node.parentElement.closest(SKIP)) continue
    if (lineBreak && text && !text.endsWith('\n') && !node.data.startsWith('\n')) text += '\n'
    lineBreak = false
    const start = text.length
    text += node.data
    runs.push({ node, start, end: text.length })
  }
  return { el, text, runs, line: info.lineStart, endLine: info.lineEnd }
}

const rangeFor = (node, start, end) => {
  const r = node.ownerDocument.createRange()
  r.setStart(node, start)
  r.setEnd(node, end)
  return r
}

const rectangles = (node, start, end) => {
  return Array.from(rangeFor(node, start, end).getClientRects()).filter(r => r.width > 0 && r.height > 0)
}

const measure = (sections, bounds) => {
  const targets = []
  sections.forEach((sec, index) => {
    const box = sec.el.getBoundingClientRect()
    if (box.bottom < bounds.top || box.top > bounds.bottom || !box.height) return
    for (const run of sec.runs) {
      if (!run.node.data.trim() || run.node.parentElement.closest('.is-collapsed > .callout-content')) continue
      for (const r of rectangles(run.node, 0, run.node.length)) {
        if (r.bottom >= bounds.top && r.top <= bounds.bottom) targets.push({ r, run, index })
      }
    }
  })
  return targets
}

const distance = (rect, x, y, underline) => {
  // When drawing under the baseline, favor the line immediately above the tip.
  const dy = y - rect.top - rect.height * (underline ? 0.83 : 0.52)
  const dx = Math.max(rect.left - x, 0, x - rect.right)
  return { dx, dy, score: Math.abs(dy) * 2.6 + dx }
}

const hit = (targets, point, underline, initial) => {
  const { x, y } = point
  let best = Infinity, found
  for (const target of targets) {
    const { dx, dy, score } = distance(target.r, x, y, underline)
    if (Math.abs(dy) > Math.max(14, target.r.height * (initial ? 0.94 : 1.24))) continue
    if (initial && dx > 28) continue
    if (score < best) { found = target; best = score }
  }
  if (!found) return null
  const { run, index, r } = found
  // Range geometry also works with -webkit-user-select:none, where caret APIs
  // on iPadOS may return a boundary outside the text being touched.
  const offsets = run.edges || (run.edges = glyphEdges(run.node.data))
  const cost = (start, end) => {
    let score = Infinity
    for (const rect of rectangles(run.node, offsets[start], offsets[end])) {
      const vertical = Math.abs(rect.top + rect.height / 2 - r.top - r.height / 2)
      score = Math.min(score, 100 * vertical + Math.max(rect.left - x, 0, x - rect.right))
    }
    return score
  }
  let lo = 0, hi = offsets.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (cost(lo, mid) <= cost(mid, hi)) hi = mid
    else lo = mid
  }
  return { index, start: run.start + offsets[lo], end: run.start + offsets[hi], height: r.height }
}

const clearSpans = (root) => {
  const parents = new Set()
  for (const el of root.querySelectorAll('span.pm-ink[data-pm-ids]')) {
    parents.add(el.parentNode)
    el.replaceWith(...Array.from(el.childNodes))
  }
  for (const p of parents) p.normalize()
}

const matches = (sec, items, src) => {
  const spans = []
  for (const { mark, part } of items) {
    const same = blockKey(src, sec.line, part.size) === part.block
    const start = resolve(sec.text, part, same)
    if (start >= 0) spans.push({ mark, start, end: start + part.quote.length })
  }
  return spans
}

// Paint independent text fragments, without replacing links, lists or any
// parent elements owned by the Markdown renderer.
const paint = (sec, spans) => {
  const doc = sec.el.ownerDocument
  for (const run of sec.runs) {
    const used = spans.filter(s => s.start < run.end && s.end > run.start)
    if (!used.length) continue
    const cuts = new Set([run.start, run.end])
    for (const s of used) {
      cuts.add(Math.max(s.start, run.start))
      cuts.add(Math.min(s.end, run.end))
    }
    const points = [...cuts].sort((a, b) => a - b)
    const fragment = doc.createDocumentFragment()
    for (let i = 1; i < points.length; i++) {
      const start = points[i - 1], end = points[i]
      const text = sec.text.slice(start, end)
      const active = used.filter(s => s.start <= start && s.end >= end)
      if (!active.length) {
        fragment.appendChild(doc.createTextNode(text))
        continue
      }
      const ink = element(fragment, 'span', 'pm-ink', text)
      for (const { mark } of active) ink.dataset[mark.tool] = mark.color
      ink.dataset.pmIds = active.map(s => s.mark.id).join(' ')
    }
    run.node.replaceWith(fragment)
  }
}

class ReadingPane {
  constructor(plugin, view) {
    this.plugin = plugin
    this.view = view
    this.path = view.file.path
    this.host = view.contentEl
    this.root = view.previewMode.containerEl
    this.doc = this.root.ownerDocument
    this.win = this.doc.defaultView
    this.abort = new this.win.AbortController()
    this.tool = 'highlight'
    this.active = false
    this.cache = new WeakMap()
    this.observer = new this.win.MutationObserver(records => {
      // The virtualized reading view can reinsert an older block after an
      // off-screen mark was removed through undo or the marks list.
      if (!this.marks.length && !this.root.querySelector('.pm-ink')) return
      if (records.some(r => r.type === 'characterData' || r.addedNodes.length || r.removedNodes.length)) {
        for (const r of records) {
          let el = r.target
          while (el && el !== this.root) {
            if (this.cache.has(el)) { this.cache.delete(el); break }
            el = el.parentNode
          }
        }
        this.schedule()
      }
    })
    const on = (el, name, fn, options = {}) =>
      el.addEventListener(name, fn, { capture: true, signal: this.abort.signal, ...options })

    on(this.root, 'pointerdown', e => this.down(e))
    on(this.win, 'pointermove', e => this.move(e))
    on(this.win, 'pointerup', e => this.up(e))
    on(this.win, 'pointercancel', e => { if (this.stroke?.pointer === e.pointerId) this.cancel() })
    on(this.win, 'blur', () => this.cancel())
    on(this.win, 'resize', () => this.cancel())
    on(this.root, 'scroll', () => this.cancel(), { passive: true })
    on(this.root, 'dragstart', e => { if (this.active && this.stroke) e.preventDefault() })
    on(this.root, 'contextmenu', e => { if (this.active && this.stroke) e.preventDefault() })
    on(this.root, 'click', e => {
      if (this.active && Date.now() < this.swallowUntil && e.detail !== 0) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    })
    // WebKit can initiate a scroll even when a pen pointerdown is cancelled.
    // Cancel the corresponding stylus TouchEvent, never ordinary finger pans.
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
      on(this.root, type, e => this.touch(e), { passive: false })
    }
    this.host.classList.add('pm-host')
    this.makeToolbar()
    this.refresh()
  }

  get prefs() { return this.plugin.prefs }
  get marks() { return this.plugin.notes.get(this.path) || [] }
  get valid() {
    return !this.closed && this.view.file?.path === this.path && this.view.getMode() === 'preview'
  }

  // Only use blocks registered by the reading renderer for this file. Ignore
  // transclusions, sidebar previews, editor widgets, and other plugins' controls.
  blocks() {
    const result = []
    for (const el of this.root.querySelectorAll('.pm-section')) {
      const ctx = this.plugin.contexts.get(el)
      const owner = this.plugin.owners?.get(el)
      if (!ctx || (owner ? owner !== this.view.file : ctx.sourcePath !== this.path) ||
          el.closest('.internal-embed,.markdown-embed,.popover') ||
          el.parentElement?.closest('.pm-section')) continue
      const info = ctx.getSectionInfo(el)
      if (!info || info.lineStart < 0 || info.lineEnd < info.lineStart) continue
      result.push({ el, info })
    }
    return result
  }

  source(text) {
    if (!this.src || text !== this.raw) {
      this.raw = text
      this.src = sourceIndex(text)
      this.grouped = null
      this.cache = new WeakMap()
    }
    if (!this.grouped) {
      this.grouped = new Map()
      for (const mark of this.marks) for (const part of mark.parts) {
        const line = locate(this.src, part)
        if (line < 0) continue
        if (!this.grouped.has(line)) this.grouped.set(line, [])
        this.grouped.get(line).push({ mark, part })
      }
    }
    return this.src
  }

  schedule() {
    if (this.closed || this.frame) return
    this.frame = this.win.requestAnimationFrame(() => {
      this.frame = 0
      this.render()
    })
  }

  render() {
    if (!this.valid || this.stroke) return
    this.observer.disconnect()
    try {
      if (!this.marks.length) {
        clearSpans(this.root)
        return
      }
      const blocks = this.blocks()
      if (!blocks.length) return
      const src = this.source(blocks[0].info.text)
      for (const { el, info } of blocks) {
        if (this.cache.get(el) === info.lineStart) continue
        clearSpans(el)
        const items = this.grouped.get(info.lineStart)
        if (items?.length) {
          const sec = sectionText(el, info)
          paint(sec, matches(sec, items, src))
        }
        this.cache.set(el, info.lineStart)
      }
    } finally {
      this.observer.observe(this.root, { childList: true, subtree: true, characterData: true })
    }
  }

  refresh() {
    this.cancel()
    this.cache = new WeakMap()
    this.grouped = null
    this.updateToolbar()
    this.render()
  }

  down(e) {
    if (!this.active || !this.valid || e.button !== 0) return
    if (e.pointerType === 'touch' && !this.prefs.touch) {
      if (this.stroke && e.cancelable) e.preventDefault()
      return
    }
    if (e.pointerType !== 'pen' && e.pointerType !== 'mouse' && !this.prefs.touch) return
    if (e.pointerType === 'touch' && !e.isPrimary) { this.cancel(); return }
    if (this.stroke) return
    this.begin(e, e.pointerId, e.pointerType)
    if (!this.stroke) return
    e.preventDefault()
    e.stopImmediatePropagation()
    try { this.root.setPointerCapture(e.pointerId) } catch { /* Window handlers remain active. */ }
  }

  begin(e, pointer, kind) {
    if (e.target?.closest?.(SKIP)) return
    const blocks = this.blocks()
    if (!blocks.length) return
    const src = this.source(blocks[0].info.text)
    const bounds = this.root.getBoundingClientRect()
    const sections = blocks.filter(({ el }) => {
      const box = el.getBoundingClientRect()
      return box.height && box.bottom >= bounds.top && box.top <= bounds.bottom
    }).map(({ el, info }) => sectionText(el, info)).filter(sec => sec.runs.length)
    const targets = measure(sections, bounds)
    const origin = { x: e.clientX, y: e.clientY }
    const first = hit(targets, origin, this.tool === 'underline', true)
    if (!first) return
    const overlay = element(this.doc.body, 'div', 'pm-overlay')
    overlay.setAttribute('aria-hidden', 'true')
    overlay.style.left = bounds.left + 'px'
    overlay.style.top = bounds.top + 'px'
    overlay.style.width = bounds.width + 'px'
    overlay.style.height = bounds.height + 'px'
    this.stroke = { pointer, kind, origin, first, last: first, targets, sections, overlay, bounds,
      src, point: origin, moved: false, tool: this.tool, color: this.prefs[this.tool], frame: 0 }
    this.swallowUntil = Date.now() + 600
    this.preview()
  }

  touch(e) {
    if (!this.active || !this.valid) return
    const stylus = Array.from(e.changedTouches).find(t => t.touchType === 'stylus')
    if (!stylus && !this.stroke) return
    if (stylus && !this.stroke && e.type === 'touchstart') {
      this.begin(stylus, 'stylus-' + stylus.identifier, 'stylus')
    }
    const s = this.stroke
    if (!s) return
    if (e.cancelable) e.preventDefault()
    if (stylus && s.pointer === 'stylus-' + stylus.identifier) {
      if (e.type === 'touchmove') this.track(stylus)
      else if (e.type === 'touchend') this.finish(stylus)
      else if (e.type === 'touchcancel') this.cancel()
    }
  }

  move(e) {
    if (!this.stroke || this.stroke.pointer !== e.pointerId) return
    if (e.cancelable) e.preventDefault()
    e.stopImmediatePropagation()
    this.track(e)
  }

  track(e) {
    const s = this.stroke
    s.point = { x: e.clientX, y: e.clientY }
    if (Math.hypot(s.point.x - s.origin.x, s.point.y - s.origin.y) >= 4) s.moved = true
    if (!s.frame) s.frame = this.win.requestAnimationFrame(() => {
      s.frame = 0
      if (this.stroke === s) this.preview()
    })
  }

  preview() {
    const s = this.stroke
    if (!s || !s.sections[s.first.index].el.isConnected) { this.cancel(); return }
    const at = { ...s.point }
    if (Math.abs(at.y - s.origin.y) < s.first.height * 0.48) at.y = s.origin.y
    if (s.moved) {
      s.last = hit(s.targets, at, s.tool === 'underline', false) || s.last
    }
    const key = s.last.index + '/' + s.last.start + '/' + s.moved
    if (s.key === key) return
    s.key = key
    const erasing = s.tool === 'erase'
    s.parts = selection(s.sections, s.first, s.last, !erasing && (!s.moved || this.prefs.word))
    let drawing = s.parts
    if (erasing) {
      s.remove = new Set()
      drawing = []
      for (const { sec, start, end } of s.parts) {
        const spans = matches(sec, this.grouped.get(sec.line) || [], s.src)
        for (const st of spans) {
          if (st.start < end && st.end > start) s.remove.add(st.mark.id)
        }
      }
      if (!s.moved && s.remove.size > 1) s.remove = new Set([[...s.remove].pop()])
      for (const sec of s.sections) {
        const spans = matches(sec, this.grouped.get(sec.line) || [], s.src)
        for (const st of spans) if (s.remove.has(st.mark.id)) drawing.push({ sec, ...st })
      }
    }
    const fragment = this.doc.createDocumentFragment()
    for (const { sec, start, end } of drawing) {
      for (const run of sec.runs) {
        if (run.end <= start || run.start >= end || !run.node.isConnected) continue
        const lo = Math.max(start, run.start) - run.start
        const hi = Math.min(end, run.end) - run.start
        for (const rect of rectangles(run.node, lo, hi)) {
          const piece = element(fragment, 'div', 'pm-trace')
          piece.dataset[s.tool] = s.color || 'erase'
          piece.style.left = rect.left - s.bounds.left + 'px'
          piece.style.top = rect.top - s.bounds.top + 'px'
          piece.style.width = rect.width + 'px'
          piece.style.height = rect.height + 'px'
        }
      }
    }
    s.overlay.replaceChildren(fragment)
  }

  up(e) {
    if (!this.stroke || this.stroke.pointer !== e.pointerId) return
    e.preventDefault()
    e.stopImmediatePropagation()
    this.finish(e)
  }

  finish(e) {
    const s = this.stroke
    this.track(e)
    this.preview()
    if (this.stroke !== s) return
    this.swallowUntil = Date.now() + 480
    this.cancel()
    if (!this.valid || !s.parts.length || s.parts.some(p => !p.sec.el.isConnected)) return
    const current = this.plugin.contexts.get(s.parts[0].sec.el)?.getSectionInfo(s.parts[0].sec.el)
    if (!current || current.text !== this.raw) {
      new Notice(tr('The note changed. Please mark the passage again.', '본문이 바뀌었습니다. 다시 표시해 주세요.'))
      return
    }
    if (s.tool === 'erase') {
      if (s.remove.size) this.plugin.change(this.path, this.marks.filter(m => !s.remove.has(m.id)))
      return
    }
    const parts = s.parts.map(p => anchor(p.sec, p.start, p.end, s.src))
    const same = this.marks.find(m => m.tool === s.tool && m.parts.length === parts.length &&
      m.parts.every((p, i) => locate(s.src, p) === parts[i].line && p.at === parts[i].at && p.quote === parts[i].quote))
    if (same) {
      if (same.color !== s.color) this.plugin.edit(this.path, same.id, { color: s.color })
      return
    }
    this.plugin.change(this.path, [...this.marks, { id: id(), parts, tool: s.tool, color: s.color, memo: '' }])
  }

  cancel() {
    const s = this.stroke
    if (!s) return
    this.stroke = null
    if (s.frame) this.win.cancelAnimationFrame(s.frame)
    s.overlay.remove()
    try {
      if (typeof s.pointer === 'number' && this.root.hasPointerCapture?.(s.pointer)) {
        this.root.releasePointerCapture(s.pointer)
      }
    } catch { /* WebKit may have already released a cancelled pointer. */ }
    this.schedule()
  }

  makeToolbar() {
    const dock = this.dock = element(this.host, 'div', 'pm-dock')
    this.launch = button(dock, tr('Open pen tools', '펜 도구 열기'), 'pen-line', () => this.toggle(true), 'pm-launch')
    const bar = this.bar = element(dock, 'div', 'pm-bar')
    bar.setAttribute('role', 'toolbar')
    bar.setAttribute('aria-label', tr('Pen tools', '펜 도구'))
    this.tools = {}
    const pens = element(bar, 'div', 'pm-group pm-pens')
    for (const [tool, icon] of [['highlight', 'highlighter'], ['underline', 'underline'], ['erase', 'eraser']]) {
      this.tools[tool] = button(pens, TOOLS[tool], icon, () => {
        this.cancel()
        this.tool = tool
        this.updateToolbar()
      }, 'pm-tool')
      this.tools[tool].dataset.tool = tool
    }
    const palette = element(bar, 'div', 'pm-group pm-colors')
    this.swatches = makeSwatches(palette, color => {
      this.cancel()
      if (this.tool === 'erase') this.tool = this.lastPen || 'highlight'
      this.plugin.option(this.tool, color)
    })
    const actions = element(bar, 'div', 'pm-group pm-actions')
    this.undo = button(actions, tr('Undo', '실행 취소'), 'undo-2', () => this.plugin.travel(this.path, false))
    this.redo = button(actions, tr('Redo', '다시 실행'), 'redo-2', () => this.plugin.travel(this.path, true))
    this.openList = button(actions, tr('Marked passages', '표시한 구절'), 'list', () => this.list())
    this.count = element(this.openList, 'span', 'pm-count')
    button(actions, tr('Pen settings', '펜 설정'), 'sliders-horizontal', () => new Preferences(this.plugin).open())
    button(actions, tr('Close pen tools', '펜 도구 닫기'), 'x', () => this.toggle(false))
    const resize = new this.win.ResizeObserver(() => {
      const width = this.host.clientWidth
      this.dock.classList.toggle('pm-small', width < 645)
      this.dock.classList.toggle('pm-tiny', width < 395)
    })
    resize.observe(this.host)
    this.resize = resize
    this.updateToolbar()
  }

  updateToolbar() {
    this.launch.hidden = this.active || !this.prefs.showButton
    this.bar.hidden = !this.active
    this.dock.classList.toggle('is-top', this.prefs.top)
    this.root.classList.toggle('pm-writing', this.active)
    this.root.classList.toggle('pm-touch', this.active && this.prefs.touch)
    for (const [name, b] of Object.entries(this.tools)) b.setAttribute('aria-pressed', String(this.tool === name))
    if (this.tool !== 'erase') this.lastPen = this.tool
    for (const [color, b] of Object.entries(this.swatches)) {
      b.setAttribute('aria-pressed', String(color === this.prefs[this.tool]))
    }
    const h = this.plugin.histories.get(this.path)
    this.undo.disabled = !h?.past.length
    this.redo.disabled = !h?.future.length
    this.count.textContent = this.marks.length ? String(this.marks.length) : ''
  }

  toggle(active) {
    this.cancel()
    this.active = active
    this.updateToolbar()
    if (active && !this.plugin.hinted) {
      this.plugin.hinted = true
      new Notice(this.prefs.touch ? tr('Finger marking is on. Close the toolbar to scroll.', '손가락으로 표시합니다. 스크롤하려면 ×로 도구를 닫으세요.') :
        tr('Drag the pen across a passage or tap a word. Scroll with a finger.', '펜으로 구절을 긋거나 단어를 톡 찍으세요. 손가락으로 스크롤할 수 있습니다.'), 3500)
    }
  }

  list() {
    this.cancel()
    new MarkList(this).open()
  }

  jump(mark) {
    if (!this.valid) return
    const line = this.src ? locate(this.src, mark.parts[0]) : mark.parts[0].line
    const reveal = () => {
      if (!this.valid) return true
      const ink = Array.from(this.root.querySelectorAll('.pm-ink')).find(el =>
        (el.dataset.pmIds || '').split(' ').includes(mark.id) && el.getClientRects().length)
      if (!ink) return false
      ink.scrollIntoView({ block: 'center', inline: 'nearest' })
      ink.classList.add('pm-found')
      this.win.setTimeout(() => ink.classList.remove('pm-found'), 1400)
      return true
    }
    if (reveal()) return
    if (line >= 0) this.view.previewMode.applyScroll(line)
    let count = 0
    const retry = () => {
      if (reveal()) return
      if (++count < 12) this.win.setTimeout(retry, 100)
      else new Notice(tr('Could not locate this passage. Check for folded sections or changes to the note.', '표시 위치를 찾지 못했습니다. 접힌 단락이나 원문 변경을 확인하세요.'))
    }
    this.win.setTimeout(retry, 80)
  }

  destroy() {
    this.closed = true
    this.cancel()
    if (this.frame) this.win.cancelAnimationFrame(this.frame)
    this.observer.disconnect()
    this.abort.abort()
    this.resize.disconnect()
    this.dock.remove()
    this.root.classList.remove('pm-writing', 'pm-touch')
    this.host.classList.remove('pm-host')
    clearSpans(this.root)
  }
}

const makeSwatches = (el, select) => {
  const swatches = {}
  for (const [color, name] of Object.entries(COLORS)) {
    const b = button(el, name, 'check', () => select(color), 'pm-color')
    b.dataset.swatch = color
    swatches[color] = b
  }
  return swatches
}

const optionRows = [
  ['word', tr('Snap to words', '단어에 맞추기'), tr('Extend a drag to whole words. Turn off to select individual characters.', '끌어서 표시할 때 시작과 끝을 어절에 맞춥니다. 끄면 글자 단위로 선택합니다.')],
  ['top', tr('Show toolbar at the top', '도구 막대를 위에 배치'), tr('Keep the bottom of the page clear while marking.', '본문 아래쪽에 표시할 때 유용합니다.')],
  ['touch', tr('Mark with a finger', '손가락으로도 표시'), tr('Use this if your pen acts like a finger. Close the toolbar to scroll.', '펜을 인식하지 못할 때 켜세요. 이때는 ×로 도구를 닫고 스크롤합니다.')],
  ['showButton', tr('Show pen button in Reading view', '읽기 화면에 펜 버튼 표시'), tr('You can still open the tools from the command palette when the button is hidden.', '버튼을 숨겨도 명령어 팔레트에서 펜 도구를 열 수 있습니다.')],
]
const backupAdvice = tr('Marks and comments are stored in the plugin’s data.json file. Back it up before switching devices or uninstalling.', '표시와 메모는 원문과 별도로 플러그인의 data.json에 저장됩니다. 기기를 옮기거나 플러그인을 삭제하기 전에 이 파일을 백업하세요.')

const options = (plugin, el) => {
  for (const [key, name, desc] of optionRows) {
    new Setting(el).setName(name).setDesc(desc)
      .addToggle(toggle => toggle.setValue(plugin.prefs[key]).onChange(value => plugin.option(key, value)))
  }
  element(el, 'p', 'pm-info', backupAdvice)
}

class SettingsTab extends PluginSettingTab {
  constructor(plugin) { super(plugin.app, plugin); this.owner = plugin }
  getSettingDefinitions() {
    return [
      ...optionRows.map(([key, name, desc]) => ({ name, desc, control: { type: 'toggle', key } })),
      { name: tr('Back up your marks', '표시 백업'), desc: backupAdvice }
    ]
  }
  getControlValue(key) { return this.owner.prefs[key] }
  setControlValue(key, value) { this.owner.option(key, value) }
  // Obsidian versions before 1.13 render the settings tab imperatively.
  display() {
    this.containerEl.replaceChildren()
    options(this.owner, this.containerEl)
  }
}

class Preferences extends Modal {
  constructor(plugin) { super(plugin.app); this.owner = plugin }
  onOpen() {
    this.titleEl.textContent = tr('Pen settings', '펜 설정')
    options(this.owner, this.contentEl)
    button(this.contentEl, tr('Done', '완료'), null, () => this.close(), 'pm-primary')
  }
  onClose() { this.contentEl.replaceChildren() }
}

class MarkList extends Modal {
  constructor(pane) {
    super(pane.plugin.app)
    this.pane = pane
    this.plugin = pane.plugin
  }
  onOpen() {
    this.modalEl.classList.add('pm-modal')
    this.showList()
  }
  showList() {
    const pane = this.pane
    if (!pane.valid) { this.close(); return }
    this.titleEl.textContent = tr('Marked passages', '표시한 구절') + ' · ' + pane.marks.length
    const root = this.contentEl
    root.replaceChildren()
    if (!pane.marks.length) {
      element(root, 'p', 'pm-info', tr('Open the pen tools and tap a word or drag across a passage. Your marks will appear here.', '표시한 구절이 여기에 모입니다. 펜 도구를 열고 본문에서 단어를 한 번 찍거나 원하는 범위를 그어 보세요.'))
      return
    }
    const head = element(root, 'div', 'pm-list-head')
    element(head, 'span', 'pm-source', pane.view.file.basename)
    const save = button(head, tr('Export to Markdown', 'MD로 내보내기'), null, async () => {
      if (!pane.valid) return
      save.disabled = true
      try { await this.plugin.exportNote(pane) }
      finally { save.disabled = false }
    }, 'pm-primary')
    for (const m of ordered(pane.marks, pane.src)) {
      const row = element(root, 'div', 'pm-row')
      const body = element(row, 'div', 'pm-row-main')
      const label = element(body, 'div', 'pm-caption')
      const dot = element(label, 'span', 'pm-dot')
      dot.dataset.swatch = m.color
      element(label, 'span', '', COLORS[m.color] + ' ' + TOOLS[m.tool])
      const jump = button(body, tr('Jump to passage', '본문으로 이동'), null, () => {
        this.close()
        pane.win.setTimeout(() => pane.jump(m), 80)
      }, 'pm-quote')
      jump.textContent = extract(m)
      jump.setAttribute('aria-label', tr('Jump to passage', '본문으로 이동') + ' · ' + extract(m))
      if (m.memo) element(body, 'p', 'pm-memo', m.memo)
      button(row, tr('Edit comment and color', '메모와 색상 편집'), 'square-pen', () => this.edit(m))
    }
  }
  edit(m) {
    this.titleEl.textContent = tr('Edit mark', '표시 편집')
    const root = this.contentEl
    root.replaceChildren()
    element(root, 'p', 'pm-excerpt', extract(m))
    let color = m.color
    const palette = element(root, 'div', 'pm-group pm-edit-palette')
    const update = () => {
      for (const [k, b] of Object.entries(swatches)) b.setAttribute('aria-pressed', String(k === color))
    }
    const swatches = makeSwatches(palette, c => { color = c; update() })
    update()
    const field = element(root, 'textarea', 'pm-note')
    field.setAttribute('aria-label', tr('Comment', '메모'))
    field.placeholder = tr('Add a comment about this passage', '이 구절에 메모 남기기')
    field.value = m.memo || ''
    const footer = element(root, 'div', 'pm-footer')
    button(footer, tr('Delete mark', '이 표시 삭제'), 'trash-2', () => {
      if (this.pane.valid) this.plugin.change(this.pane.path, this.pane.marks.filter(v => v.id !== m.id))
      this.showList()
    }, 'pm-delete')
    button(footer, tr('Cancel', '취소'), null, () => this.showList(), 'pm-text')
    button(footer, tr('Save', '저장'), null, () => {
      if (this.pane.valid) this.plugin.edit(this.pane.path, m.id, { color, memo: field.value.trim() })
      this.showList()
    }, 'pm-primary')
  }
  onClose() { this.contentEl.replaceChildren() }
}

module.exports = class PencilMarks extends ObsidianPlugin {
  async onload() {
    this.panes = new Map()
    this.histories = new Map()
    this.contexts = new WeakMap()
    this.owners = new WeakMap()
    this.saving = null
    this.loaded = true
    try {
      Object.assign(this, readData(await this.loadData()))
    } catch (error) {
      new Notice(tr('Could not read Pencil Marks data. The plugin stopped to protect the existing data.json file.', 'Pencil Marks 데이터를 읽지 못했습니다. 기존 data.json을 보존하기 위해 실행을 중단합니다.'), 10000)
      throw error
    }

    this.registerMarkdownPostProcessor((el, ctx) => {
      if (!el.matches('div') || !ctx.sourcePath || el.closest('.internal-embed')) return
      this.contexts.set(el, ctx)
      // A section's sourcePath is a snapshot. The same TFile survives a
      // rename, including in blocks presently outside of the viewport.
      this.owners.set(el, this.app.vault.getAbstractFileByPath(ctx.sourcePath))
      el.classList.add('pm-section')
      for (const pane of this.panes.values()) {
        if (ctx.sourcePath === pane.path && pane.marks.length) pane.schedule()
      }
    }, 100)

    this.addCommand({ id: 'toggle-marks', name: tr('Toggle pen tools', '펜 도구 열기 또는 닫기'), callback: () => this.open('toggle') })
    this.addCommand({ id: 'show-marks', name: tr('Show marked passages', '표시한 구절 모아 보기'), callback: () => this.open('list') })
    this.addRibbonIcon('pen-line', tr('Toggle pen tools', '펜 도구 열기 또는 닫기'), () => this.open('toggle'))
    this.addSettingTab(new SettingsTab(this))
    const ws = this.app.workspace
    this.registerEvent(ws.on('layout-change', () => this.schedule()))
    this.registerEvent(ws.on('active-leaf-change', () => this.schedule()))
    this.registerEvent(ws.on('file-open', () => this.schedule()))
    this.registerEvent(this.app.vault.on('rename', (file, old) => this.rename(old, file.path)))
    ws.onLayoutReady(() => {
      if (!this.loaded) return
      this.sync()
      // Reading views can already be rendered when enabling the plugin.
      for (const pane of this.panes.values()) {
        if (!pane.root.querySelector('.pm-section')) pane.view.previewMode.rerender(true)
      }
    })
  }

  schedule() {
    if (!this.loaded || this.timer) return
    this.timer = window.setTimeout(() => { this.timer = null; this.sync() }, 20)
  }

  sync() {
    if (!this.loaded) return
    const views = new Set()
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const view = leaf.view
      if (view instanceof MarkdownView && view.file?.extension === 'md' &&
          view.getMode() === 'preview' && view.previewMode?.containerEl) views.add(view)
    }
    for (const [view, pane] of this.panes) {
      if (!views.has(view) || !pane.valid || pane.root !== view.previewMode.containerEl) {
        pane.destroy()
        this.panes.delete(view)
      }
    }
    for (const view of views) {
      if (this.panes.has(view)) continue
      const pane = new ReadingPane(this, view)
      this.panes.set(view, pane)
    }
  }

  async open(action) {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView)
    if (!view?.file) { new Notice(tr('Open a Markdown note first.', '먼저 Markdown 노트를 여세요.')); return }
    if (view.getMode() !== 'preview') {
      const state = view.leaf.getViewState()
      await view.leaf.setViewState({ ...state, state: { ...state.state, mode: 'preview' } })
    }
    this.sync()
    const pane = this.panes.get(view.leaf.view)
    if (!pane) { new Notice(tr('Open the pen tools in Reading view.', '읽기 보기에서 펜 도구를 열어 주세요.')); return }
    if (action === 'list') pane.list()
    else pane.toggle(!pane.active)
  }

  option(key, value) {
    this.prefs[key] = value
    for (const pane of this.panes.values()) pane.updateToolbar()
    this.persist()
  }

  change(path, marks) {
    let h = this.histories.get(path)
    if (!h) this.histories.set(path, h = { past: [], future: [] })
    h.past.push(this.notes.get(path) || [])
    if (h.past.length > 50) h.past.shift()
    h.future = []
    this.replace(path, marks)
  }

  edit(path, id, update) {
    const marks = this.notes.get(path) || []
    this.change(path, marks.map(m => m.id === id ? { ...m, ...update } : m))
  }

  travel(path, redo) {
    const h = this.histories.get(path)
    if (!h) return
    const from = redo ? h.future : h.past, to = redo ? h.past : h.future
    if (!from.length) return
    to.push(this.notes.get(path) || [])
    this.replace(path, from.pop())
  }

  replace(path, marks) {
    if (marks.length) this.notes.set(path, marks)
    else this.notes.delete(path)
    for (const pane of this.panes.values()) if (pane.path === path) pane.refresh()
    this.persist()
  }

  rename(old, path) {
    let changed = false
    for (const key of new Set([...this.notes.keys(), ...this.histories.keys()])) {
      if (key !== old && !key.startsWith(old + '/')) continue
      const dest = path + key.slice(old.length)
      if (this.notes.has(key)) {
        this.notes.set(dest, [...(this.notes.get(dest) || []), ...this.notes.get(key)])
        this.notes.delete(key)
        changed = true
      }
      if (this.histories.has(key)) {
        this.histories.set(dest, this.histories.get(key))
        this.histories.delete(key)
      }
    }
    for (const pane of this.panes.values()) {
      if (pane.path === old || pane.path.startsWith(old + '/')) {
        pane.path = path + pane.path.slice(old.length)
        pane.refresh()
      }
    }
    if (changed) this.persist()
    this.schedule()
  }

  persist() {
    this.dirty = true
    if (this.saving) return this.saving
    const flush = async () => {
      while (this.dirty) {
        this.dirty = false
        const snapshot = { version: 1, prefs: { ...this.prefs }, notes: [...this.notes] }
        try {
          await this.saveData(snapshot)
        } catch (error) {
          this.dirty = true
          console.error('Pencil Marks save failed', error)
          new Notice(tr('Could not save marks. Check free space and export your marked passages before closing the app.', '표시 저장에 실패했습니다. 앱을 닫기 전에 저장 공간을 확인하고 표시 목록을 MD로 내보내세요.'), 10000)
          break
        }
      }
    }
    this.saving = flush().finally(() => { this.saving = null })
    return this.saving
  }

  async onExternalSettingsChange() {
    if (!this.loaded || !this.notes) return
    if (this.saving) await this.saving
    if (this.dirty) return
    try {
      const incoming = await this.loadData()
      if (this.dirty || this.saving || !incoming || !this.loaded) return
      const next = readData(incoming)
      if (JSON.stringify([...next.notes]) === JSON.stringify([...this.notes]) &&
          JSON.stringify(next.prefs) === JSON.stringify(this.prefs)) return
      Object.assign(this, next)
      this.histories.clear()
      for (const pane of this.panes.values()) pane.refresh()
    } catch (error) {
      console.error('Pencil Marks reload failed', error)
      new Notice(tr('Could not load marks changed on another device.', '외부에서 변경된 표시 데이터를 읽을 수 없습니다.'))
    }
  }

  async exportNote(pane) {
    if (!pane.valid || !pane.marks.length) return
    const file = pane.view.file
    const stem = file.path.slice(0, -3) + ' - ' + tr('Marked passages', '표시한 구절')
    const body = exportText(file, pane.marks, pane.src)
    let target = stem + '.md', n = 2
    while (this.app.vault.getAbstractFileByPath(target)) target = stem + ' ' + n++ + '.md'
    try {
      await this.app.vault.create(target, body)
      new Notice(tr('Saved', '저장했습니다') + ' · ' + target, 5000)
      return target
    } catch (error) {
      console.error('Pencil Marks export failed', error)
      new Notice(tr('Could not export passages. Check the file name and write permissions.', '구절을 내보내지 못했습니다. 파일 이름과 쓰기 권한을 확인하세요.'))
    }
  }

  onunload() {
    this.loaded = false
    if (this.timer) window.clearTimeout(this.timer)
    for (const pane of this.panes.values()) pane.destroy()
    this.panes.clear()
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const root = leaf.view?.contentEl
      if (root) for (const el of root.querySelectorAll('.pm-section')) el.classList.remove('pm-section')
    }
  }
}
