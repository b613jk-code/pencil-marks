// Isolated developer test, never part of the installed plugin.
const {Plugin,apiVersion}=require('obsidian')
const fs=require('fs')
const assert=require('node:assert/strict')
const pause=ms=>new Promise(r=>setTimeout(r,ms))
const until=async (f,label)=>{for(let k=0;k<80;k++){if(await f())return;await pause(60)}throw Error('Timed out '+label)}
module.exports=class Check extends Plugin{
 onload(){
  const base=this.app.vault.adapter.getBasePath()
  if(!/^\/private\/tmp\/pencil-test\.[a-zA-Z0-9]+\/TestVault$/.test(base))return
  const log=x=>fs.appendFileSync(base+"/../results.txt",JSON.stringify(x)+"\n")
  log("start test")
  // Let Obsidian finish startup before exercising the reading renderer.
  this.app.workspace.onLayoutReady(()=>setTimeout(async()=>{
   try{
    const app=this.app,leaf=app.workspace.getLeaf()
    const words=['빨간색','주황색','노란색','초록색','파란색','보라색']
    const tones=['red','orange','yellow','green','blue','purple']
    const colors=['rose','orange','sun','mint','sky','iris']
    const line=words.join(' ')+' 입니다.'
    const dest=await app.vault.create('PencilTest-'+Date.now()+'-target.md','# 제목\n\n도착')
    const target=dest.basename+'#제목', wiki='[['+target+'|표시 이름]]'
    const raw=[line,'나침반 하나만 들고 숲길로 들어섰다.','다음 문장 [참고](https://example.org) 확인.','- 첫째 항목\n- 둘째 항목','마지막 문장입니다.',
      '출발 [[과학 철학]]과 '+wiki+'을 비교합니다.', '먼저 [[이론#근거]]를 읽으세요.'].join('\n\n')
    const file=await app.vault.create('PencilTest-'+Date.now()+'.md',raw)
    await leaf.openFile(file,{state:{mode:'preview'}})
    app.workspace.setActiveLeaf(leaf,{focus:true})
    await pause(850)
    let p=app.plugins.plugins['pencil-marks'],pane=p.panes.get(leaf.view)
    log([apiVersion,p.manifest.version,pane.blocks().map(b=>[b.info.lineStart,b.info.lineEnd])])
    const read=()=>app.vault.read(file)
    const point=s=>{
      const w=document.createTreeWalker(pane.root,4)
      let n
      while((n=w.nextNode())){
        const i=n.data.indexOf(s)
        if(i<0)continue
        const r=document.createRange()
        r.setStart(n,i);r.setEnd(n,i+1)
        const b=r.getBoundingClientRect()
        if(!b.height)continue
        return {clientX:b.left+b.width*.48,clientY:b.top+b.height*.53}
      }
      throw Error('Not found '+s)
    }
    const fire=(t,pt,kind='pen')=>{
      const el=document.elementFromPoint(pt.clientX,pt.clientY)
      const node=pane.root.contains(el)?el:pane.root
      node.dispatchEvent(new PointerEvent('pointer'+t,{bubbles:true,cancelable:true,pointerType:kind,pointerId:17,isPrimary:true,...pt}))
    }
    const sync=async label=>{
      await until(()=>!p.writing,label+' write')
      const body=await read()
      await until(()=>pane.blocks()[0]?.info.text===body,label+' render')
      // Let the reading view settle between simulated pen strokes.
      await pause(340)
      return body
    }
    const stroke=async(a,b=a,kind='pen')=>{
      const pa=point(a),pb=point(b)
      fire('down',pa,kind);fire('move',pb,kind)
      fire('up',pb,kind)
      const text=await sync(a)
      for (const tip of document.querySelectorAll('.notice')) if(!tip.innerText.includes('원본 Markdown')) log(tip.innerText)
      return text
    }
    pane.toggle(false)
    assert.equal(getComputedStyle(pane.bar).display,'none')
    assert(pane.launch.offsetWidth>0)
    const command=async(id,tool,active=true)=>{
      assert(app.commands.executeCommandById('pencil-marks:'+id),id)
      await until(()=>pane.active===active&&pane.tool===tool,id)
      assert.equal(pane.bar.hidden,!active)
      assert.equal(pane.tools[tool].getAttribute('aria-pressed'),'true')
    }
    await command('select-underline','underline')
    await command('select-underline','underline')
    pane.swatches.sky.click()
    await command('toggle-eraser','erase')
    await command('select-highlighter','highlight')
    await command('select-highlighter','highlight')
    pane.swatches.mint.click()
    await command('toggle-marks','highlight',false)
    await command('select-highlighter','highlight')
    await command('select-underline','underline')
    assert.equal(pane.swatches.sky.getAttribute('aria-pressed'),'true')
    await command('toggle-eraser','erase')
    await command('toggle-eraser','underline')
    await command('select-highlighter','highlight')
    await command('toggle-eraser','erase')
    await command('toggle-highlight-underline','underline')
    assert.equal(pane.swatches.sky.getAttribute('aria-pressed'),'true')
    await command('toggle-highlight-underline','highlight')
    assert.equal(pane.swatches.mint.getAttribute('aria-pressed'),'true')
    await command('toggle-marks','highlight',false)
    await command('toggle-marks','highlight')
    assert.equal(await read(),raw)
    log('native commands, toolbar, per-tool colors and unchanged note passed')
    const history=async(id)=>{
      assert(app.commands.executeCommandById('pencil-marks:'+id),id)
      return await sync(id)
    }
    const trial=await stroke(words[0],words[0],'mouse')
    assert.notEqual(trial,raw)
    pane.toggle(false)
    assert.equal(await history('undo-mark'),raw)
    assert.equal(pane.marks.length,0)
    assert.equal(await history('redo-mark'),trial)
    assert.equal(pane.marks.length,1)
    assert(!pane.active)
    pane.toggle(true)
    pane.undo.click()
    assert.equal(await sync('toolbar after redo command'),raw)
    assert.equal(await history('redo-mark'),trial)
    assert.equal(await history('undo-mark'),raw)
    log('undo and redo commands share toolbar history with the toolbar closed or open')
    assert.equal(getComputedStyle(pane.launch).display,'none')
    assert(pane.bar.offsetWidth>0)
    await pause(120)
    assert.equal(await stroke(words[0],words[0],'touch'),raw)
    for(let i=0;i<6;i++){
      pane.swatches[colors[i]].click()
      const text=await stroke(words[i])
      log([i,pane.marks.length,text.split('\n')[0],pane.active])
      assert(text.includes('=='+['🔴','🟠','🟡','🟢','🔵','🟣'][i]+words[i]+'=='))
      assert.equal(pane.root.querySelectorAll('mark[data-highlight]').length,i+1)
    }
    pane.tools.underline.click()
    pane.swatches.sky.click()
    await stroke('숲길','나침반')
    const underline='<u style="text-decoration-color:#358be3">나침반 하나만 들고 숲길로</u>'
    assert((await read()).includes(underline))
    log('six native colors and reverse underline')
    pane.tools.highlight.click()
    const overlap=await stroke('하나만')
    log((await read()).split('\n')[2])
    assert.equal(pane.root.querySelector('mark u')?.textContent,'하나만')
    pane.tools.erase.click()
    const erased=await stroke('하나만')
    assert((await read()).includes(underline))
    assert.equal(await history('undo-mark'),overlap)
    assert.equal(await history('redo-mark'),erased)
    pane.undo.click()
    assert((await sync('undo erase')).includes('==🟣'))
    assert.equal(pane.root.querySelector('mark u')?.textContent,'하나만')
    pane.redo.click()
    assert((await sync('redo erase')).includes(underline))
    log('overlap, erase, undo, redo')
    pane.tools.highlight.click()
    await stroke('다음','확인')
    assert.equal(pane.root.querySelector('a.external-link')?.textContent,'참고')
    log((await read()).split('\n')[4])
    assert((await read()).includes('==🟣[참고](https://example.org)=='))
    await stroke('첫째','둘째')
    log((await read()).split('\n').slice(6,8))
    assert((await read()).includes('- ==🟣첫째 항목==\n- ==🟣둘째=='))
    await p.edit(file.path,pane.marks[0].id,{color:'sky',memo:'테스트'})
    const snap=await sync('edit')
    assert(snap.startsWith('==🔵빨간색=='))
    assert(!snap.includes('테스트'))
    const exp=await p.exportNote(pane)
    assert((await app.vault.read(app.vault.getAbstractFileByPath(exp))).includes('테스트'))
    const goAway=async()=>{
      await p.saving
      await app.plugins.disablePlugin('pencil-marks')
      await leaf.view.previewMode.rerender(true)
      await pause(650)
      assert(!document.querySelector('.pm-dock'))
      assert(!document.querySelector('.pm-ink'))
    }
    await goAway()
    assert.equal(await read(),snap)
    const root=leaf.view.contentEl
    log(['no plugin',root.querySelectorAll('mark[data-highlight]').length,root.querySelector('u')?.textContent])
    assert(root.querySelectorAll('mark[data-highlight]').length>=10)
    assert.equal(root.querySelector('u').textContent,'나침반 하나만 들고 숲길로')
    assert.equal(getComputedStyle(root.querySelector('u')).textDecorationColor,'rgb(53, 139, 227)')
    const enable=async()=>{
      await app.plugins.enablePlugin('pencil-marks')
      await until(()=>app.plugins.plugins['pencil-marks']?.panes.get(leaf.view)?.blocks().length,'reload')
      p=app.plugins.plugins['pencil-marks'];pane=p.panes.get(leaf.view)
      await pause(430);pane.toggle(true)
    }
    await enable()
    assert.equal(pane.marks[0].memo,'테스트')
    await p.edit(file.path,pane.marks[0].id,{color:'rose'})
    await sync('after re-enable')
    await goAway()
    assert.deepEqual([...root.querySelectorAll('mark')].slice(0,6).map(m=>m.dataset.highlight),tones)
    await enable()
    assert(await p.change(file.path,[]))
    assert.equal(await sync('restore'),raw)
    assert.equal(pane.root.querySelectorAll('mark,u').length,0)
    log('all source text restored exactly, all colors retained with plugin off')
    const sec=pane.blocks().find(b=>b.info.lineStart===2)
    const quote='나침반', excerpt=sec.el.textContent
    const sig=x=>{let h=2166136261; for(let i=0;i<x.length;i++){h^=x.charCodeAt(i);h=Math.imul(h,16777619)}return x.length+'-'+(h>>>0).toString(36)}
    const legacy={tool:'highlight',color:'sun',id:'old',parts:[{line:2,size:1,first:sig(excerpt),block:sig(excerpt),at:0,quote,left:'',right:excerpt.slice(3,35)}],memo:'보존'}
    assert(await p.change(file.path,[{...legacy,tool:'underline',color:'sky'}]))
    const previous=()=>pane.root.querySelector('.pm-ink[data-underline="sky"]')
    await until(previous,'previous underline')
    assert.match(getComputedStyle(previous()).boxShadow,/inset/)
    assert.equal(previous().textContent,quote)
    assert(await p.change(file.path,[legacy]))
    assert.equal(await read(),raw)
    p.migrate(pane)
    const confirm=()=>activeDocument.querySelector('.pm-footer .pm-primary') ||
      document.querySelector('.pm-footer .pm-primary')
    await until(confirm,'convert previous marks dialog')
    confirm().click()
    await pause(350)
    const converted=await sync('migrate')
    assert(converted.includes('==🟡나침반=='))
    assert.equal(pane.marks[0].memo,'보존')
    const backup=app.vault.getMarkdownFiles().find(f=>f.basename.startsWith(file.basename+' - ')&&/표시 변환 전|Before Pencil Marks/.test(f.basename))
    assert(backup)
    assert.equal(await app.vault.read(backup),raw)
    pane.undo.click()
    assert.equal(await sync('migration undo'),raw)
    log('legacy conversion and backup passed')
    pane.tools.underline.click()
    const first=await stroke('표시','출발','mouse')
    assert(first.includes(wiki+'</u>을 비교합니다.'))
    assert.equal(pane.marks.at(-1).parts[0].quote,'출발 과학 철학과 표시 이름')
    assert.equal(pane.root.querySelectorAll('u a.internal-link').length,2)
    pane.tools.highlight.click()
    await stroke('이름')
    const link=()=>pane.root.querySelector('mark u a.internal-link')
    assert.equal(link()?.getAttribute('data-href'),target)
    assert.equal(link()?.textContent,'표시 이름')
    assert.equal(pane.marks.at(-1).parts[0].quote,'표시 이름')
    pane.tools.erase.click()
    assert.equal(await stroke('이름'),first)
    pane.undo.click()
    await sync('undo link erase')
    assert.equal(link()?.getAttribute('data-href'),target)
    pane.tools.underline.click()
    assert((await stroke('철학','비교합니다')).includes('[[과학 철학]]</u>'))
    assert((await stroke('먼저','읽으세요')).includes('[[이론#근거]]</u>'))
    pane.toggle(false)
    await pause(550)
    link().click()
    await until(()=>app.workspace.getActiveFile()?.path===dest.path,'open marked wikilink')
    await leaf.openFile(file,{state:{mode:'preview'}})
    await until(()=>p.panes.get(leaf.view)?.blocks().length,'return to marked note')
    pane=p.panes.get(leaf.view)
    await pause(450)
    assert.equal(link()?.getAttribute('data-href'),target)
    assert(await p.change(file.path,[]))
    assert.equal(await sync('restore all links'),raw)
    log('wikilinks, alias boundaries, overlap, eraser, undo, navigation and exact restoration passed')
    log('PASS')
   }catch(e){log(e.stack);log('FAIL')}
  },800))
 }
}
