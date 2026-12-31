'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const js = fs.readFileSync(path.join(__dirname, '../main.js'), 'utf8')
const load = language => new Function('require', 'module', js + `
return { SettingsTab, ReadingPane, optionRows, COLORS, TOOLS, Pencil:module.exports, wordAt, glyphEdges, sourceIndex, locate, anchor, resolve,
  matches, readData, exportText, selection, extract, ordered }
`)(name => {
  assert.equal(name, 'obsidian')
  return { getLanguage: () => language, Plugin: class {}, PluginSettingTab: class {}, Modal: class {}, Notice: class {} }
}, {})
const lib = load('ko')
const text = '설명과 이해는 어떻게 다른가?'
const src = lib.sourceIndex('제목\n\n' + text)
const sec = { line: 2, endLine: 2, text }
const part = lib.anchor(sec, 4, 7, src)
const mark = {id:'m1', tool:'highlight',color:'sun',parts:[part],memo:''}
function plugin() {
  const p = new lib.Pencil()
  Object.assign(p, lib.readData(null), {
    panes:new Map(),histories:new Map(),loaded:false,
    saveData:async s=> {p.stored=structuredClone(s)}
  })
  return p
}
async function commandHost(api) {
  const p = new api.Pencil()
  const noop = () => {}
  const commands = new Map()
  const workspace = {on: noop, onLayoutReady: noop, getActiveViewOfType: () => workspace.current}
  Object.assign(p, {
    app: {workspace, vault: {on: noop}}, loadData: async () => null,
    registerMarkdownPostProcessor: noop, registerEvent: noop, addSettingTab: noop,
    addRibbonIcon: noop, sync: noop,
    addCommand(command) {
      assert(!commands.has(command.id))
      commands.set(command.id, command)
    }
  })
  await p.onload()
  return {p, workspace, commands}
}
test('native hotkeys are user-assigned and the existing toolbar command keeps its ID', async () => {
  for (const lang of ['ko', 'en']) {
    const {commands} = await commandHost(load(lang))
    const names = [
      ['toggle-marks', '펜 도구 열기 또는 닫기', 'Toggle pen tools'],
      ['select-underline', '밑줄 선택', 'Select underline'],
      ['select-highlighter', '형광펜(하이라이트) 선택', 'Select highlighter'],
      ['toggle-highlight-underline', '형광펜과 밑줄 전환', 'Switch between highlighter and underline'],
      ['toggle-eraser', '지우개와 이전 도구 전환', 'Toggle eraser and previous tool'],
      ['undo-mark', '마지막 표시 작업 실행 취소', 'Undo last mark change'],
      ['redo-mark', '마지막 표시 작업 다시 실행', 'Redo last mark change']
    ]
    for (const [id, ko, en] of names) {
      const command = commands.get(id)
      assert.equal(command.name, lang === 'ko' ? ko : en)
      assert.equal(command.hotkeys, undefined)
    }
  }
})
test('undo and redo check the active reading pane without borrowing another note’s history', async () => {
  const {p, workspace, commands} = await commandHost(lib)
  p.persist = () => {}
  const create = path => {
    const view = {file:{path}, getMode:()=>'preview'}
    const pane = Object.assign(Object.create(lib.ReadingPane.prototype), {
      path, view, active:false, plugin:p, refresh() {}
    })
    p.panes.set(view,pane)
    return pane
  }
  const a=create('A.md'), b=create('B.md')
  const undo=commands.get('undo-mark').checkCallback
  const redo=commands.get('redo-mark').checkCallback
  assert.equal(undo(false),false)
  workspace.current=a.view
  assert.equal(undo(true),false)
  await p.change(a.path,[mark])
  assert.equal(undo(true),true)
  assert.equal(redo(true),false)
  assert.deepEqual(a.marks,[mark])
  workspace.current=b.view
  assert.equal(undo(false),false)
  assert.deepEqual(a.marks,[mark])
  workspace.current=a.view
  assert.equal(undo(false),true)
  assert.deepEqual(a.marks,[])
  assert.equal(undo(false),false)
  assert.equal(redo(true),true)
  assert.deepEqual(a.marks,[])
  assert.equal(redo(false),true)
  assert.deepEqual(a.marks,[mark])
  assert.equal(a.active,false)
  assert.equal(redo(false),false)
  undo(false)
  await p.change(a.path,[{...mark,id:'new'}])
  assert.equal(redo(false),false)
})
test('mark history shortcuts leave editor mode, pending strokes and writes alone', async () => {
  const {p, workspace, commands} = await commandHost(lib)
  const path='test.md', view={file:{path},getMode:()=>'source'}
  const pane=Object.assign(Object.create(lib.ReadingPane.prototype),{view,path,plugin:p})
  workspace.current=view
  p.panes.set(view,pane)
  p.histories.set(path,{past:[[]],future:[[mark]]})
  p.travel=()=>assert.fail('unexpected history operation')
  const blocked=()=>{
    for(const id of ['undo-mark','redo-mark']){
      assert.equal(commands.get(id).checkCallback(true),false)
      assert.equal(commands.get(id).checkCallback(false),false)
    }
  }
  blocked()
  view.getMode=()=>'preview'
  pane.stroke={}
  blocked()
  pane.stroke=null
  p.writing=true
  blocked()
  p.writing=false
  view.file.path='other.md'
  blocked()
  view.file.path=path
  pane.closed=true
  blocked()
})
test('selecting a pen directly opens that pen from the editor, closed toolbar or eraser', async () => {
  const {p, workspace, commands} = await commandHost(lib)
  const run = id => commands.get(id).callback()
  const view = {file: {path: 'First.md'}, getMode: () => 'preview'}
  const leaf = view.leaf = {
    view, getViewState: () => ({state: {mode:'source', file:view.file.path}}),
    setViewState: async next => {
      assert.deepEqual(next.state, {mode:'preview', file:view.file.path})
      workspace.current = view
    }
  }
  const pane = Object.assign(Object.create(lib.ReadingPane.prototype), {
    plugin:p, tool:'highlight', lastPen:'highlight', active:false, updateToolbar() {}, schedule() {}
  })
  p.panes.set(view, pane)
  const prefs = structuredClone(p.prefs)
  for (const [id,tool] of [['select-underline','underline'], ['select-highlighter','highlight']]) {
    workspace.current = {file:view.file, getMode: () => 'source', leaf}
    await run(id)
    assert.equal(workspace.current,view)
    assert(pane.active && pane.tool === tool && pane.lastPen === tool)
    await run('toggle-marks')
    assert(!pane.active)
    await run(id)
    assert(pane.active && pane.tool === tool)
    await run('toggle-eraser')
    await run(id)
    assert(pane.active && pane.tool === tool)
    await run('toggle-eraser')
    await run('toggle-eraser')
    assert.equal(pane.tool,tool)
    await run('toggle-highlight-underline')
    assert.notEqual(pane.tool,tool)
    await run('toggle-eraser')
    await run(id)
    assert.equal(pane.lastPen,tool)
    const stroke = pane.stroke = {overlay: {remove() {assert.fail('repeated selection cancelled stroke')}}}
    await run(id)
    assert(pane.active && pane.tool === tool)
    assert.equal(pane.stroke,stroke)
    pane.stroke = null
  }
  assert.deepEqual(p.prefs,prefs)
  assert.equal(p.notes.size,0)
  assert.equal(p.histories.size,0)
})
test('pen commands enter Reading view, cancel unfinished strokes and remember the pen per pane', async () => {
  const {p, workspace, commands} = await commandHost(lib)
  const run = id => commands.get(id).callback()
  const pen = () => run('toggle-highlight-underline')
  const erase = () => run('toggle-eraser')
  const view = {file: {path: 'First.md'}, getMode: () => 'preview'}
  const leaf = {view}
  view.leaf = leaf
  const pane = () => Object.assign(Object.create(lib.ReadingPane.prototype), {
    plugin: p, active: false, tool: 'highlight', lastPen: 'highlight', updateToolbar() {}, schedule() {}
  })
  const first = pane(), second = pane()
  p.panes.set(view, first)
  const other = {file: {path: 'Second.md'}, getMode: () => 'preview'}
  other.leaf = {view: other}
  p.panes.set(other, second)
  await pen() // No Markdown view is active.
  assert(!first.active && !second.active)
  const state = {type: 'markdown', state: {mode: 'source', file: 'First.md'}}
  workspace.current = {file: view.file, getMode: () => 'source', leaf}
  leaf.getViewState = () => state
  leaf.setViewState = async next => {
    assert.deepEqual(next, {type: 'markdown', state: {mode: 'preview', file: 'First.md'}})
    workspace.current = view
  }
  await pen()
  assert(first.active && first.tool === 'underline')
  let removed = false
  first.stroke = {overlay: {remove() { removed = true }}}
  await erase()
  assert(removed && !first.stroke && first.tool === 'erase')
  workspace.current = other
  await erase()
  await erase()
  assert(second.active && second.tool === 'highlight')
  workspace.current = view
  await run('toggle-marks')
  assert(!first.active && second.active)
  await erase()
  assert(first.active && first.tool === 'underline')
  await erase()
  await pen()
  assert.equal(first.tool, 'highlight')
  assert.equal(p.notes.size, 0)
  assert.equal(p.histories.size, 0)
})
test('Korean, English, apostrophes, digits and punctuation', () => {
  assert.deepEqual(lib.wordAt(text, 6), [4,7])
  assert.deepEqual(lib.wordAt("It's state-of-the-art!", 11), [5,21])
  assert.deepEqual(lib.wordAt('제3장', 1), [0,3])
  assert.equal(lib.wordAt(text, 3), null)
})
test('touching part of a link selects its full label but not a Korean suffix', () => {
  const text = '먼저 과학 철학에서 본다'
  const start = text.indexOf('과학'), end = text.indexOf('에서')
  const sec = {text, links: [{start, end}]}
  const hit = offset => ({index: 0, start: offset, end: offset+1})
  const read = (a, b, snap, wholeLinks) => {
    const [part] = lib.selection([sec], hit(a), hit(b), snap, wholeLinks)
    return text.slice(part.start, part.end)
  }
  for (const snap of [true, false]) {
    assert.equal(read(start+1, start+1, snap), '과학 철학')
    assert.equal(read(start+1, 0, snap), '먼저 과학 철학')
    assert.equal(read(end-1, text.length-1, snap), '과학 철학에서 본다')
  }
  assert.equal(read(0,1,true),'먼저')
  assert.equal(read(start, start, false, false),'과')
})
test('selection respects decomposed Hangul and emoji', () => {
  const glyphs = ['한','👩🏽‍💻','가','e\u0301']
  const s = glyphs.join('')
  const offsets = lib.glyphEdges(s)
  assert.deepEqual(offsets.slice(1).map((v,i)=>s.slice(offsets[i],v)),glyphs)
})
test('reverse and exact selection over multiple paragraphs', () => {
  const sections = [{text:'첫 문단  '}, {text:'  다음 문단입니다.'}]
  const a={index:1,start:3,end:4}, b={index:0,start:3,end:4}
  const read = parts=>parts.map(({sec,start,end})=>sec.text.slice(start,end))
  assert.deepEqual(read(lib.selection(sections,a,b,true)),['문단','다음'])
  assert.deepEqual(read(lib.selection(sections,b,a,false)),['단','다음'])
})
test('anchors track new paragraphs and CRLF', () => {
  assert.equal(part.quote,'이해는')
  const moved = lib.sourceIndex('새 단락\r\n\r\n제목\r\n\r\n' + text)
  assert.equal(lib.locate(moved,part),4)
  assert.equal(lib.resolve(text, part, true),4)
  assert.equal(lib.resolve('과학적 '+text,part,false),8)
  assert.equal(lib.resolve('설명과 예측은 어떻게 다른가?',part,false),-1)
})
test('repeated passages fail closed when the context is ambiguous', () => {
  const duplicates = lib.sourceIndex(text+'\n\n다른 문장\n\n'+text)
  assert.equal(lib.locate(duplicates,part),-1)
  assert.equal(lib.resolve(text+' '+text,part,false),-1)
  const other = '이번에 이해는 또 등장합니다. '+text
  assert.equal(lib.resolve(other,part,false),other.lastIndexOf('이해는'))
})
test('data is versioned and rejects empty or unknown marks', () => {
  const obj = {version:1, notes:[['a.md',[mark]]]}
  assert.equal(lib.readData(obj).notes.get('a.md')[0],mark)
  assert.throws(()=>lib.readData({...obj,version:2}))
  assert.throws(()=>lib.readData({version:1,notes:[['b.md',[{...mark,parts:[]}]]]}))
  assert.throws(()=>lib.readData({version:1,notes:[['b.md',[{...mark,color:'constructor'}]]]}))
})
test('history is note-specific, undoable, and moves with folders', async () => {
  const p = plugin()
  p.change('A/n.md',[mark])
  p.edit('A/n.md','m1',{memo:'메모'})
  p.change('AB/n.md',[mark])
  p.rename('A','B')
  p.travel('B/n.md',false)
  assert.equal(p.notes.get('B/n.md')[0].memo,'')
  assert.equal(p.notes.get('AB/n.md').length,1)
  p.travel('B/n.md',true)
  assert.equal(p.notes.get('B/n.md')[0].memo,'메모')
  assert(!p.notes.has('A/n.md'))
  await p.saving
  assert.equal(lib.readData(p.stored).notes.get('B/n.md')[0].memo,'메모')
})
test('rapid changes keep only the latest snapshot after an in-flight write', async () => {
  const p = plugin(), writes = []
  p.saveData=async obj=>{await new Promise(resolve=>setTimeout(resolve,3));writes.push(obj)}
  p.change('n.md',[mark])
  for (let i=1;i<=75;i++) p.edit('n.md','m1',{memo:String(i)})
  await p.saving
  assert.equal(p.histories.get('n.md').past.length,50)
  assert.equal(writes.length,2)
  assert.equal(lib.readData(writes[1]).notes.get('n.md')[0].memo,'75')
})
test('exports are in reading order, escape markup and never replace a file', async () => {
  const p = plugin()
  const first = {...mark,id:'m0',memo:'![[other]]\n<script>',parts:[lib.anchor(sec,0,3,src)]}
  const file = {basename:'원문 (1)',path:'책/원문 (1).md'}
  const occupied = '책/원문 (1) - 표시한 구절.md'
  let output
  p.app = {vault:{getAbstractFileByPath:n=>n===occupied,create:async (n,s)=>{output={n,s}}}}
  await p.exportNote({valid:true,view:{file},marks:[mark,first],src})
  assert.equal(output.n,'책/원문 (1) - 표시한 구절 2.md')
  assert(output.s.indexOf('설명과') < output.s.indexOf('이해는'))
  assert(!output.s.includes('![[other]]')&&!output.s.includes('<script>'))
  assert(output.s.includes('%281%29.md'))
})
test('Korean and English use the same saved marks and localize the output', () => {
  const data = {version:1,notes:[['Sample.md',[{...mark,memo:'이 구절을 다시 읽기'}]]]}
  for (const locale of ['ko','ko-KR','en','de']) {
    const api = load(locale)
    const ko = locale.startsWith('ko')
    const note = api.readData(data).notes.get('Sample.md')
    const result = api.exportText({basename:'Sample'},note,src)
    assert(result.includes(ko ? '표시한 구절' : 'Marked passages'))
    assert(result.includes(ko ? '노랑 형광펜' : 'Yellow Highlighter'))
    assert(result.includes('이 구절을 다시 읽기'))
    assert.equal(api.TOOLS.erase,ko ? '지우개' : 'Eraser')
    assert.equal(api.COLORS.sky,ko ? '파랑' : 'Blue')
    assert.deepEqual(note,data.notes[0][1])
  }
})
test('searchable settings reflect preferences without changing stored marks', async () => {
  const p = plugin()
  const tab = new lib.SettingsTab(p)
  const rows = tab.getSettingDefinitions().filter(r=>r.control)
  assert.deepEqual(rows.map(r=>r.control.key), ['word','top','touch','showButton'])
  assert(rows.every(r=>r.control.type==='toggle'))
  assert.equal(tab.getControlValue('touch'),false)
  tab.setControlValue('touch', true)
  await p.saving
  assert.equal(p.stored.prefs.touch,true)
  assert.deepEqual(p.stored.notes,[])
})
test('English export has its own localized filename and preserves the source basename', async () => {
  const api = load('en')
  const p = new api.Pencil()
  const file = {basename:'읽을 글',path:'문헌/읽을 글.md'}
  p.app={vault:{getAbstractFileByPath:()=>null,create:async (name,contents)=>{
    assert.equal(name,'문헌/읽을 글 - Marked passages.md')
    assert(contents.includes('Source [읽을 글]'))
  }}}
  assert.equal(await p.exportNote({valid:true,view:{file},marks:[mark],src}),'문헌/읽을 글 - Marked passages.md')
})
