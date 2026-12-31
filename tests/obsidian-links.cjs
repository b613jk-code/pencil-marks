// Isolated developer test, never part of the installed plugin.
const {Plugin,apiVersion}=require('obsidian')
const fs=require('fs')
const assert=require('node:assert/strict')
const pause=ms=>new Promise(r=>setTimeout(r,ms))
const until=async (f,label)=>{for(let k=0;k<180;k++){if(await f())return;await pause(60)}throw Error('Timed out '+label)}
module.exports=class Check extends Plugin{
 onload(){
  const base=this.app.vault.adapter.getBasePath()
  if(!/^\/private\/tmp\/pencil-test\.[a-zA-Z0-9]+\/TestVault$/.test(base))return
  const log=x=>fs.appendFileSync(base+"/../results.txt",JSON.stringify(x)+"\n")
  log("start test")
  this.app.workspace.onLayoutReady(async()=>{
   try{
    await pause(800)
    const app=this.app
    const body='참조한 원본 내용'
    const target=await app.vault.create('PencilTest-'+Date.now()+'-embedded.md',body)
    // Keep a tab open when disposing the last case in a fresh test vault.
    const home=app.workspace.getLeaf(false)
    await home.openFile(target,{state:{mode:'preview'}})
    const openTab=()=>{
      app.workspace.setActiveLeaf(home)
      return app.workspace.getLeaf('tab')
    }
    const cases=[
      ['wikialias','[[대상|링크 이름]]'],['heading','[[노트#절]]'],['block','[[노트#^p]]'],['pdf','[[자료.pdf#page=3]]'],['pdf-md','[문서](docs/my%20paper.pdf#page=2)'],['note-md','[경로](폴더/제목.md)'],
      ['web','[논문](https://example.org/a_(b)?x=1&y=2)'],['bare','https://example.org/x_(b)?q=1&v=2.'],['www','www.example.org'],['angle','<https://example.org/abc>'],['doi','https://doi.org/10.1000/abc_123'],['title','[연구](https://example.org "제목")'],
      ['zotero','[논문](zotero://open-pdf/library/items/ABC?page=4)'],['obsidian','[노트](obsidian://open?vault=TestVault&file=Note)'],['mailto','[이메일](mailto:person@example.org)'],['mail-angle','<person@example.org>'],['mail-plain','person@example.org'],['file','[파일](file:///tmp/My%20Paper.pdf)'],
      ['ref','[연구][id]','[id]: https://example.org/article'],['footnote','원문[^1]입니다','[^1]: 각주 내용'],['foot-inline','본문^[간단 주석]'],['bold','[제목 **강조**](https://example.org)'],['html','<a href="https://example.org/">예시</a>'],['bracket','[연구 [1]](https://example.org/)'],
      ['wiki-double','[[가|동일]]과 [[나|동일]]'],['web-kr','[링크](https://example.org)이다'],['zotero-bare','zotero://open-pdf/library/items/ABC?page=4'],['md-space','[상대경로](<my doc.pdf#page=2>)'],['web-bare-eq','https://example.org/p?id=YWJjZA=='],['embedded','![[없는노트]]'],
      ['resolved','![['+target.basename+']]'],
      ['return-anchor','보기.<a id="back7"></a>[〔7〕](#note7)','<a id="note7"></a>주석 [돌아가기](#back7)']
    ]
    const snapshots=[]
    const targets=el=>Array.from(el.querySelectorAll('a')).filter(a=>!a.closest('.internal-embed')).map(a=>[
      a.textContent,a.getAttribute('data-href')||a.getAttribute('href')?.replace(/^(#fn-\d+)-.*/,'$1')
    ])
    const check=(out,original,name,expr,tool)=>{
      const id=name+' '+tool
      const tag=tool==='underline'?'u':'mark[data-highlight]'
      assert.deepEqual(targets(out),original.links,id+' link targets')
      assert.equal(out.textContent,original.text,id+' visible text')
      if(name==='zotero-bare'){
        assert([...out.querySelectorAll(tag)].some(x=>x.textContent===expr),id+' whole address')
      }else if(name==='return-anchor'){
        const bookmark=out.querySelector('a[id="back7"]')
        assert(bookmark && !bookmark.closest(tag),id+' target remains outside the mark')
        assert.equal(out.querySelector(tag+' a[href="#note7"]')?.textContent,'〔7〕',id+' visible reference')
      }else if(name==='embedded'||name==='resolved'){
        const embed=out.querySelector(tag+' .internal-embed')
        assert.equal(embed?.getAttribute('src'),expr.slice(3,-2),id+' embed source')
        assert(!embed.querySelector('.pm-ink'),id+' untouched children')
        const css=getComputedStyle(embed.closest(tag))
        if(tool==='underline')assert(parseFloat(css.borderBottomWidth)>0,id+' visible border')
        else assert.notEqual(css.backgroundColor,'rgba(0, 0, 0, 0)',id+' visible background')
      }else{
        assert(original.links.length>0,id+' no rendered link')
        assert.equal(out.querySelectorAll(tag+' a').length,original.links.length,id+' wrapped links')
      }
    }
    const appPlugin=()=>app.plugins.plugins['pencil-marks']
    log([apiVersion,appPlugin().manifest.version])
    for(let k=0;k<cases.length;k+=6){
      const leaf=openTab()
      const group=cases.slice(k,k+6)
      const raw=[...group.map(([name,expr],i)=>'처음'+i+' '+expr+' 마지막'+i),'QA '+Date.now(),...group.map(row=>row[2]).filter(Boolean)].join('\n\n')
      const file=await app.vault.create('PencilTest-'+Date.now()+'.md',raw)
      await leaf.openFile(file,{state:{mode:'preview'}})
      await pause(1050)
      appPlugin().sync()
      await until(()=>leaf.view.file===file && appPlugin().panes.get(leaf.view)?.path===file.path && appPlugin().panes.get(leaf.view)?.blocks().some(b=>b.info.text===raw),'new note')
      const p=appPlugin(),pane=p.panes.get(leaf.view)
      const block=i=>pane.blocks().find(b=>b.info.lineStart===2*i)?.el
      const loaded=async()=>{
        const index=group.findIndex(([name])=>name==='resolved')
        if(index>=0)await until(()=>block(index)?.querySelector('.internal-embed')?.textContent.includes(body),'embed content')
      }
      const point=(el,s)=>{
        const walk=document.createTreeWalker(el,4)
        let node
        while(node=walk.nextNode()){
          const i=node.data.indexOf(s)
          if(i<0)continue
          const r=document.createRange();r.setStart(node,i);r.setEnd(node,i+1)
          const b=r.getBoundingClientRect()
          if(b.height)return {clientX:b.left+b.width*.45,clientY:b.top+b.height*.55}
        }
        throw Error('missing '+s)
      }
      const fire=(t,pt,node=pane.root)=>node.dispatchEvent(new PointerEvent('pointer'+t,{bubbles:true,cancelable:true,pointerType:'pen',pointerId:17,isPrimary:true,...pt}))
      const sync=async()=>{
        await until(()=>!p.writing,'save')
        const disk=await app.vault.read(file)
        await until(()=>pane.blocks()[0]?.info.text===disk,'rerender')
        await pause(320)
        await loaded()
        return disk
      }
      pane.toggle(true)
      await pause(350)
      await loaded()
      await until(()=>group.every((_,i)=>block(i)),'all blocks')
      const original=group.map((_,i)=>({text:block(i).textContent,links:targets(block(i))}))
      for(const tool of ['underline','highlight']){
        pane.tools[tool].click()
        for(let i=0;i<group.length;i++){
          const [name,expr]=group[i],el=block(i),before=original[i]
          const old=pane.marks.length
          const a=point(el,'처음'+i),b=point(el,'마지막'+i)
          fire('down',a);fire('move',b)
          assert(pane.stroke,name+' no stroke')
          fire('up',b)
          const disk=await sync()
          const out=block(i),id=name+' '+tool
          assert.equal(pane.marks.length,old+1,id+' count')
          check(out,before,name,expr,tool)
          if(['footnote','foot-inline','embedded','resolved'].includes(name)){
            const ref=out.querySelector('sup.footnote-ref,.internal-embed')
            const r=ref.getBoundingClientRect()
            const pt={clientX:r.left+r.width/2,clientY:r.top+r.height/2}
            pane.tools.erase.click()
            fire('down',pt,ref)
            assert(pane.stroke,id+' eraser start')
            fire('up',pt,ref)
            const clean=await sync()
            assert.equal(clean.split('\n')[2*i],raw.split('\n')[2*i],id+' erase')
            assert.equal(pane.marks.length,old,id+' erase count')
            pane.undo.click()
            assert.equal(await sync(),disk,id+' undo')
            pane.tools[tool].click()
          }
          log(['ok',name,tool])
        }
        snapshots.push({raw:await app.vault.read(file),original,group,tool,k})
        assert(await p.change(file.path,[]))
        assert.equal(await sync(),raw)
        log('restored '+k+' '+tool)
      }
      leaf.detach()
    }
    await appPlugin().saving
    await app.plugins.disablePlugin('pencil-marks')
    try{
      for(const {raw,group,original,tool,k} of snapshots){
        const file=await app.vault.create('PencilTest-'+Date.now()+'-saved.md',raw)
        const leaf=openTab()
        await leaf.openFile(file,{state:{mode:'preview'}})
        const line=i=>Array.from(leaf.view.contentEl.querySelectorAll('.markdown-preview-view p')).find(el=>el.textContent.startsWith('처음'+i+' '))
        await until(()=>group.every(([name],i)=>line(i) && (name!=='resolved'||line(i).textContent.includes(body))),'reading without plugin')
        await pause(380)
        assert(!leaf.view.contentEl.querySelector('.pm-ink'))
        group.forEach(([name,expr],i)=>check(line(i),original[i],name,expr,tool))
        assert.equal(await app.vault.read(file),raw)
        log(['without plugin',k,tool,group.length])
        leaf.detach()
      }
    }finally{
      await app.plugins.enablePlugin('pencil-marks')
    }
    assert.equal(await app.vault.read(target),body)
    log('PASS')
   }catch(e){log(e.stack);log('FAIL')}
  })
 }
}
