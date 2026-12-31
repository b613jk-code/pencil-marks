// Exercises our real rendering and input handlers in WKWebView. Only
// Obsidian's host classes and the saved note are substituted.
async function verify() {
  const assert = (ok, msg) => { if (!ok) throw Error(msg) }
  const host = document.getElementById('host')
  const root = document.getElementById('root')
  const el = root.firstElementChild
  const text = el.textContent
  const sample = document.createElement('div')
  sample.innerHTML = '<p>첫째<br>둘째 <a>링크</a>까지</p><p>셋째</p>'
  const block = sectionText(sample,{lineStart:0,lineEnd:2})
  assert(block.text==='첫째\n둘째 링크까지\n셋째','hard break and links')
  sample.innerHTML = '<p>앞 <a class="internal-link" data-href="문서#절">표시 <span>이름</span></a>까지</p>'
  const linked = sectionText(sample,{lineStart:0,lineEnd:0})
  const [span] = selection([linked],{index:0,start:0,end:1},{index:0,start:2,end:3},false)
  assert(linked.links.length===1 && linked.text.slice(span.start,span.end)==='앞 표시 이름','whole linked alias')
  const wiki='앞 [[문서#절|표시 이름]]까지'
  const item={id:'wiki',tool:'underline',color:'sky',inline:[],parts:[anchor(linked,span.start,span.end,sourceIndex(wiki))]}
  const wikiSave=rewrite(wiki,[],[item],[span])
  assert(wikiSave.value.includes('>[[문서#절|표시 이름]]</u>까지') && rewrite(wikiSave.value,wikiSave.marks,[]).value===wiki,'link markup and erase')
  sample.innerHTML = '<p>앞<sup class="footnote-ref"><a href="#fn-1">1</a></sup><span class="internal-embed" src="대상"><span>다른 노트 본문</span></span>뒤</p>'
  const refs = sectionText(sample,{lineStart:0,lineEnd:0})
  const refSource = '앞[^1]![[대상]]뒤'
  const refIndex = sourceIndex(refSource)
  assert(refs.text==='앞1![[대상]]뒤' && refs.links.length===2,'exclude content of referenced notes')
  const oldPart = anchor({...refs,text:'앞뒤',links:[]},1,2,refIndex)
  const oldRange = matches(refs,[{mark:item,part:oldPart}],refIndex)[0]
  assert(refs.text.slice(oldRange.start,oldRange.end)==='뒤','old offsets after references')
  const refMark = {...item,parts:[anchor(refs,0,refs.text.length,refIndex)]}
  const savedRefs = rewrite(refSource,[],[refMark],[{sec:refs}])
  assert(rewrite(savedRefs.value,savedRefs.marks,[]).value===refSource,'restore references')
  const child = sample.querySelector('.internal-embed span')
  paint(refs,matches(refs,[{mark:refMark,part:refMark.parts[0]}],refIndex))
  assert(sample.querySelectorAll('[data-pm-object-ids]').length===2 && child.firstChild.nodeType===3,'references are atomic')
  clearSpans(sample)
  assert(!sample.querySelector('[data-pm-object-ids]') && child===sample.querySelector('.internal-embed span'),'preserve embed child')
  const path = 'Sample.md'
  const p = new module.exports()
  let body=text
  p.loaded=true
  p.app={vault:{
    read: async()=>body,
    process: async(_,transform)=>{body=transform(body);return body}
  }}
  const view = {file:{path,extension:'md'}, contentEl:host, previewMode:{containerEl:root},getMode:()=>'preview'}
  Object.assign(p, readData(null))
  p.saveData = async snapshot=> {p.snapshot=snapshot}
  p.histories = new Map()
  p.contexts = new WeakMap([[el,{sourcePath:path, getSectionInfo:()=>({lineStart:0,lineEnd:0,text:body})}]])
  const pane = new ReadingPane(p,view)
  p.panes = new Map([[view,pane]])
  const firstText = () => root.querySelector('p').firstChild
  const point = i=>{
    const node = firstText()
    const rect = rectangles(node,i,i+1)[0]
    return { clientX:rect.left+rect.width*.52,clientY:rect.top+rect.height*.55 }
  }
  const fire = (type, at, kind='pen') => root.dispatchEvent(new PointerEvent('pointer'+type, {
    bubbles:true, cancelable:true, pointerId:17, pointerType:kind, isPrimary:true, ...at
  }))
  const delay = ms => new Promise(r=>setTimeout(r,ms))
  const settled=async()=>{for(let i=0;i<40&&p.writing;i++) await delay(2);assert(!p.writing,'pending')}
  pane.toggle(true)
  const swatches = Object.values(pane.swatches)
  assert(swatches.length===6,'palette size')
  const colors = new Set()
  for (const button of swatches) {
    button.click()
    assert(button.getAttribute('aria-label') && !button.textContent && !button.querySelector('svg'),'plain color button')
    const disc = button.querySelector('.pm-swatch')
    const style = getComputedStyle(disc)
    assert(disc.offsetWidth===32 && disc.offsetHeight===32 && style.borderRadius==='50%','round swatch')
    colors.add(style.backgroundColor)
    for (const other of swatches) {
      assert((other.getAttribute('aria-pressed')==='true')===(other===button),'selected state')
      assert((getComputedStyle(other.firstElementChild).boxShadow!=='none')===(other===button),'selection ring')
    }
  }
  assert(colors.size===6 && !colors.has('rgba(0, 0, 0, 0)'),'distinct visible swatches')
  pane.swatches.sun.click()
  const widths = []
  for (const w of [820,768,675,674,540,395,375,320]) {
    host.style.width = w+'px'
    await delay(60)
    pane.toggle(false)
    assert(getComputedStyle(pane.bar).display==='none' && pane.launch.offsetWidth>0,'closed toolbar '+w)
    pane.toggle(true)
    assert(getComputedStyle(pane.launch).display==='none','hidden pen launcher '+w)
    const actual=pane.bar.getBoundingClientRect().width
    widths.push([w,actual])
    assert(actual<=w && actual>0,'toolbar '+w+' actual '+actual)
    assert(swatches.every(b=>b.offsetWidth===44 && b.offsetHeight===44),'swatch touch targets '+w)
    const start = point(text.indexOf('기억하고'))
    const end = point(text.indexOf('마지막'))
    assert(end.clientY > start.clientY,'selection must wrap')
    const line = document.createElement('span')
    line.className = 'pm-ink'
    line.dataset.underline = 'sky'
    line.textContent = text
    el.appendChild(line)
    const style = getComputedStyle(line)
    assert(line.getClientRects().length>1 && style.boxShadow.includes('inset') &&
      style.boxShadow.includes('61, 155, 242'),'wrapped blue underline '+w)
    line.remove()
    fire('down',start)
    assert(pane.stroke,'no pen down')
    fire('move',end)
    fire('up',end)
    await settled()
    const saved = pane.marks[0]?.parts[0]?.quote
    const expected = text.slice(text.indexOf('기억하고'),text.indexOf('마지막')+3)
    assert(saved===expected,'multi-line selection '+JSON.stringify(saved)+' vs '+expected)
    assert(root.querySelector('.pm-ink').textContent===expected,'paint')
    assert(body.includes('==🟡'+expected+'=='),'native document')
    await p.travel(path,false)
    assert(body===text,'source restored')
    assert(el.textContent===text && !el.querySelector('.pm-ink'),'undo')
  }
  const touch = (type,touchType,pos) => {
    const ev=new Event('touch'+type,{bubbles:true,cancelable:true})
    Object.defineProperty(ev,'changedTouches',{value:[{...pos,identifier:10,touchType,target:el}]})
    root.dispatchEvent(ev)
    return ev.defaultPrevented
  }
  const a=point(0), b=point(4)
  assert(!touch('start','direct',a),'finger pan blocked')
  assert(touch('start','stylus',a),'stylus not detected')
  touch('move','stylus',b)
  touch('end','stylus',b)
  await settled()
  assert(pane.marks[0].parts[0].quote==='책을 읽다','fallback')
  await p.travel(path,false)
  p.option('touch',true)
  p.option('word',false)
  fire('down',point(0),'touch')
  fire('up',point(3),'touch')
  await settled()
  assert(pane.marks[0].parts[0].quote==='책을 읽','character selection')
  const saved = pane.marks[0]
  await p.change(path,[saved,{...saved,tool:'underline',id:'second',color:'sky'}])
  assert(body.includes('==🟡<u style=')&&body.includes('</u>=='),'overlap')
  pane.tools.erase.click()
  fire('down',a)
  fire('up',a)
  await settled()
  assert(pane.marks.length===1 && pane.marks[0].id===saved.id,'erase upper layer only')
  pane.destroy()
  assert(!root.querySelector('.pm-ink')&& el.textContent===text,'unload cleanup')
  document.title='PASS · macOS WKWebView · '+JSON.stringify(widths)+' · multiline, stylus fallback, touch, character, undo'
}
verify().catch(e=>{document.title='FAIL '+e.message+' '+e.stack})
