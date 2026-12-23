// Development-only test plugin for a disposable desktop vault with the
// Example.md fixture. Never shipped inside pencil-marks.
const { Plugin } = require('obsidian')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function until(check, label) {
  for (let i=0;i<60;i++) {
    if (check()) return
    await sleep(100)
  }
  throw Error('Timed out waiting for ' + label)
}
module.exports = class Check extends Plugin {
  onload() {
    const base = this.app.vault.adapter.getBasePath()
    if (!/^\/private\/tmp\/pencil-test\.[a-zA-Z0-9]+\/TestVault$/.test(base)) return
    const out = base + '/../results.txt'
    fs.writeFileSync(out, 'Starting integration\n')
    const log = x => fs.appendFileSync(out, JSON.stringify(x) + '\n')
    this.app.workspace.onLayoutReady(async () => {
      try {
        await sleep(900)
        const leaf = this.app.workspace.getLeaf()
        const file = this.app.vault.getAbstractFileByPath('Example.md')
        await leaf.openFile(file, { state: { mode: 'preview' } })
        const source = await this.app.vault.read(file)
        await until(()=>{
          const pane=this.app.plugins.plugins['pencil-marks']?.panes.get(leaf.view)
          return pane?.valid && pane.path===file.path && pane.blocks().length>=6 &&
            pane.blocks().some(b=>b.el.textContent.includes('구절을 칠해') && b.el.getBoundingClientRect().height)
        },'sample')
        await sleep(450)
        let v = leaf.view
        let p = this.app.plugins.plugins['pencil-marks']
        assert(p, 'plugin enabled')
        let pane = p.panes.get(v)
        log({version:require('obsidian').apiVersion, preview:v.getMode(), n:p.panes.size,
          blocks:pane?.blocks().map(b=>b.info.lineStart), buttons:[...v.contentEl.querySelectorAll('.pm-dock button')].map(b=>[b.title,b.querySelector('svg')?.getAttribute('class')])})
        assert(pane && pane.blocks().length >= 6)
        let root = pane.root
        const data = () => pane.marks.map(m=>m.parts.map(part=>part.quote).join('\n'))
        const ink = () => [...root.querySelectorAll('.pm-ink')].map(i=>i.textContent).join('')
        const point = (s, offset = 0, y = .52) => {
          const w = document.createTreeWalker(root, 4)
          let n
          while ((n = w.nextNode())) {
            const i = n.data.indexOf(s)
            if (i === -1) continue
            const r = document.createRange()
            r.setStart(n, i + offset)
            r.setEnd(n, i + offset + 1)
            const b = r.getBoundingClientRect()
            return {clientX:b.left+b.width*.5, clientY:b.top+b.height*y}
          }
          throw Error('text missing '+s)
        }
        const fire = (evt, pos, kind='pen') => root.dispatchEvent(new PointerEvent('pointer'+evt, {
          bubbles:true, cancelable:true, pointerType:kind, pointerId:27, isPrimary:true, ...pos
        }))
        const draw = (a,b=a,kind='pen') => {
          fire('down',a,kind)
          fire('move',b,kind)
          fire('up',b,kind)
        }
        if (pane.marks.length) { log(['reset old test data',data()]); p.change(pane.path,[]) }
        pane.launch.click()
        const status = b=>[b.title,getComputedStyle(b).display,b.getBoundingClientRect().width]
        log([pane.active, status(pane.bar),status(pane.launch),status(pane.tools.underline),pane.host.clientWidth, pane.bar.clientWidth])
        assert(pane.active && pane.bar.clientWidth && !pane.launch.clientWidth)
        const pos = point('구절을')
        draw(pos,pos,'touch')
        assert.equal(data().length,0)
        fire('down',pos)
        assert(document.querySelector('.pm-overlay .pm-trace'))
        fire('cancel',pos)
        assert(!document.querySelector('.pm-overlay'))
        assert.equal(data().length,0)
        log('finger ignored, pointercancel, preview passed')
        draw(point('칠해'),point('구절을',1))
        log([data(),ink()])
        assert.deepEqual(data(),['구절을 칠해'])
        assert.equal(ink(),'구절을 칠해')
        draw(point('과학적',1))
        assert.equal(data()[1],'과학적')
        pane.tools.underline.click()
        pane.swatches.sky.click()
        draw(point('이해와',1,.96),point('설명',1,.98))
        assert.equal(data()[2],'이해와 설명')
        assert.equal(root.querySelector('[data-underline=sky]').textContent,'이해와 설명')
        pane.tools.highlight.click()
        draw(point('있는'),point('넘어'))
        log(data())
        assert(data()[3].includes('외부 링크'))
        assert(root.querySelector('a.external-link .pm-ink'))
        draw(point('첫 번째'),point('한 문단',2))
        log(data())
        assert(data()[4].includes('두 번째 항목'))
        assert(data()[4].includes('문단에서'))
        pane.tools.erase.click()
        draw(point('과학적'))
        assert.equal(data().length,4)
        pane.undo.click()
        assert.equal(data().length,5)
        pane.redo.click()
        assert.equal(data().length,4)
        log('reverse drag, tap, underline, link, list, cross-block, erase, undo and redo passed')
        pane.openList.click()
        await sleep(120)
        assert.equal(document.querySelectorAll('.pm-row').length,4)
        document.querySelector('.pm-row > button').click()
        document.querySelector('.pm-note').value='테스트 메모'
        document.querySelector('.pm-footer .pm-primary').click()
        assert.equal(document.querySelector('.pm-memo').textContent,'테스트 메모')
        document.querySelector('.pm-quote').click()
        await sleep(260)
        log(['jump',!!root.querySelector('.pm-found')])
        const target=await p.exportNote(pane)
        const exported=await this.app.vault.read(this.app.vault.getAbstractFileByPath(target))
        assert(exported.includes('테스트 메모'))
        log(['export',target,exported])
        await p.saving
        const before=ink()
        const oldData=data()
        v.previewMode.rerender(true)
        await sleep(600)
        assert.equal(ink(), before)
        log('rerender passed')
        await this.app.plugins.disablePlugin('pencil-marks')
        assert(!document.querySelector('.pm-dock'))
        assert(!root.querySelector('.pm-ink'))
        await this.app.plugins.enablePlugin('pencil-marks')
        await until(()=>this.app.plugins.plugins['pencil-marks']?.panes.get(v)?.marks.length && ink()===before,'reload')
        p = this.app.plugins.plugins['pencil-marks']
        pane = p.panes.get(v)
        assert.deepEqual(data(),oldData)
        assert.equal(ink(),before)
        log('disable, reload, persistence passed')
        const state=leaf.getViewState()
        await leaf.setViewState({...state,state:{...state.state,mode:'source'}})
        await sleep(450)
        assert(!document.querySelector('.pm-dock'))
        await p.open('toggle')
        await sleep(450)
        v=leaf.view
        pane=p.panes.get(v)
        assert(pane?.active)
        assert.equal(ink(),before)
        assert.equal(await this.app.vault.read(file),source)
        log('source to reading command, unchanged source passed')
        const body = Array.from({length:320}, (_,i) =>
          '문단' + i + '에서 위치 확인. ' + '많은 글을 읽고 중요한 부분만 다시 찾아 갑니다. '.repeat(3)).join('\n\n')
        const long = await this.app.vault.create('Long-' + Date.now() + '.md', body)
        await leaf.openFile(long,{state:{mode:'preview'}})
        await until(()=>p.panes.get(leaf.view)?.path===long.path &&
          p.panes.get(leaf.view).blocks().some(b=>b.el.textContent.includes('문단0에서')), 'first long paragraph')
        v = leaf.view
        pane = p.panes.get(v)
        root = pane.root
        const scroller = root.querySelector('.markdown-preview-view')
        const size = root.querySelector('.markdown-preview-sizer')
        const height = scroller.scrollHeight
        pane.toggle(true)
        await sleep(300)
        log(['long note',pane.blocks().length, height,scroller.scrollHeight,size.style.cssText])
        assert(Math.abs(height-scroller.scrollHeight)<1000)
        draw(point('문단0에서'))
        assert.equal(data()[0],'문단0에서')
        v.previewMode.applyScroll(400)
        await until(()=>pane.blocks().some(b=>b.el.textContent.includes('문단202에서')), 'paragraph 202')
        await sleep(300)
        log(['far location',scroller.scrollTop,pane.blocks().map(b=>b.info.lineStart).slice(0,6)])
        assert(!root.querySelector('.pm-ink') || root.querySelector('.pm-ink').getBoundingClientRect().bottom<0)
        draw(point('문단202에서'))
        assert.equal(data()[1],'문단202에서')
        pane.jump(pane.marks[0])
        await sleep(700)
        log(['jump result',ink(),scroller.scrollTop])
        assert(ink().includes('문단0에서'))
        assert(scroller.scrollTop<400)
        await this.app.vault.modify(long,'추가한 문단입니다.\n\n'+body)
        await sleep(950)
        log(['after edit',ink()])
        assert(ink().includes('문단0에서'))
        await this.app.fileManager.renameFile(long,'Changed-'+Date.now()+'.md')
        await sleep(700)
        pane=p.panes.get(v)
        log(['after rename',pane?.path,pane?.blocks().length,ink()])
        assert(pane.marks.length===2 && ink().includes('문단0에서'))
        assert(pane.blocks().length>0)
        log('long note, scrolling, edit and rename passed')
        await leaf.openFile(file, { state: { mode:'preview' } })
        await sleep(400)
        log('PASS')
      } catch (e) { log(e.stack || String(e)) }
    })
  }
}
