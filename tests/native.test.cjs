const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const js=fs.readFileSync(path.join(__dirname,'../main.js'),'utf8')
const {sourceIndex,anchor,project,baseDocument,rewrite,readData,Pencil}=new Function('module','require',js+'\nreturn {sourceIndex,anchor,project,baseDocument,rewrite,readData,Pencil:module.exports}')({},()=>({Plugin:class{},PluginSettingTab:class{},Modal:class{},Notice:class{},getLanguage:()=>'ko'}))
let seq=0
function stroke(text,quote,color='sun',tool='highlight',line=0,size=1,nth=0){
 const src=sourceIndex(text),visible=project(src,line,size).text
 let at=-1
 for(let i=0;i<=nth;i++)at=visible.indexOf(quote,at+1)
 assert(at>=0)
 return {id:String(++seq),color,tool,parts:[anchor({text:visible,line,endLine:line+size-1},at,at+quote.length,src)],inline:[],memo:'기억'}
}
test('six native colors and a repeated word, persisted across restart',()=>{
 for(const [color,dot] of Object.entries({rose:'🔴',orange:'🟠',sun:'🟡',mint:'🟢',sky:'🔵',iris:'🟣'})){
  const file='바다 그리고 바다'
  const save=rewrite(file,[],[stroke(file,'바다',color,'highlight',0,1,1)])
  assert.equal(save.value,'바다 그리고 =='+dot+'바다==')
  const marks=readData(JSON.parse(JSON.stringify({format:'native',version:2,notes:[['p.md',save.marks]]}))).notes.get('p.md')
  assert.equal(rewrite(save.value,marks,[]).value,file)
 }
})
test('overlap, recolor and layered erase leave the original clean',()=>{
 const raw='저 바다 위에 파도'
 const a=stroke(raw,'저 바다 위에')
 const b=stroke(raw,'바다 위에 파도','sky','underline')
 const one=rewrite(raw,[],[a])
 const two=rewrite(one.value,one.marks,[...one.marks,b])
 assert.match(two.value,/==🟡<u style="text-decoration-color:#358be3">바다 위에<\/u>==/)
 assert.equal(rewrite(two.value,two.marks,[two.marks[0]]).value,one.value)
 const three=rewrite(two.value,two.marks,[{...two.marks[0],color:'iris'},two.marks[1]])
 assert(three.value.includes('🟣'))
 assert.equal(rewrite(three.value,three.marks,[]).value,raw)
})
test('Markdown links, lists, headings, quotes and newlines survive exactly',()=>{
 const raw='---\r\ntitle: a\r\n---\n# 주제\r\n\r\n- A **B** [연결](https://example.org)\r\n- [[책|참고]] 로 이동\n\n> 내용'
 const s=rewrite(raw,[],[stroke(raw,'주제','sky','highlight',3),stroke(raw,'A B 연결\n참고 로','sun','highlight',5,2),stroke(raw,'내용','rose','underline',8)])
 assert.equal(s.value,'---\r\ntitle: a\r\n---\n# ==🔵주제==\r\n\r\n- ==🟡A== **==🟡B==** ==🟡[연결](https://example.org)==\r\n- ==🟡[[책|참고]]== ==🟡로== 이동\n\n> <u style="text-decoration-color:#e44956">내용</u>')
 assert.equal(rewrite(s.value,s.marks,[]).value,raw)
})
test('links remain whole through underlining, highlighting, recoloring and erasing',()=>{
 for (const [link,label] of [
   ['[[과학 철학]]','과학 철학'], ['[[폴더/원문#^p1|다른 이름]]','다른 이름'],
   ['[[노트#제목]]','노트 > 제목'], ['[[#제목]]','제목'],
   ['[[논문.pdf#page=3]]','논문.pdf > page=3'],
   ['[논문](https://example.org/a_(b(c))?x=1&y=2)','논문'],
   ['<https://example.org/a_(b)>','https://example.org/a_(b)']
 ]) {
   const text='앞 '+label+'에서 뒤'
   const raw='앞 '+link+'에서 뒤'
   const one=rewrite(raw,[],[stroke(raw,text,'sky','underline')])
   const wrapped='<u style="text-decoration-color:#358be3">'+link+'</u>'
   assert(one.value.includes(wrapped))
   const two=rewrite(one.value,one.marks,[...one.marks,stroke(raw,label,'sun','highlight')])
   assert(two.value.includes('==🟡'+wrapped+'=='))
   const redo=rewrite(two.value,two.marks,[{...two.marks[1],color:'iris'}])
   assert.equal(redo.value,'앞 ==🟣'+link+'==에서 뒤')
   assert.equal(rewrite(redo.value,redo.marks,[]).value,raw)
 }
})
test('only the selected occurrence is marked, preserving surrounding links and footnotes',()=>{
 const raw='[[A|같은 이름]]과 [[B|같은 이름]][^1] 확인'
 const saved=rewrite(raw,[],[stroke(raw,'같은 이름','sun','highlight',0,1,1)])
 assert.equal(saved.value,'[[A|같은 이름]]과 ==🟡[[B|같은 이름]]==[^1] 확인')
 assert.equal(rewrite(saved.value,saved.marks,[]).value,raw)
 assert.throws(()=>rewrite(saved.value.replace('B|','C|'),saved.marks,[]))
})
test('bare URL boundaries come from the renderer and exclude sentence punctuation',()=>{
 const url='https://example.org/a_(b)?x=1'
 const text='앞 '+url+'.'
 const sec={text,line:0,endLine:0,links:[{start:2,end:2+url.length,target:null}]}
 const m={id:'url',tool:'highlight',color:'sky',inline:[],parts:[anchor(sec,2,2+url.length,sourceIndex(text))]}
 const saved=rewrite(text,[],[m],[{sec}])
 assert.equal(saved.value,'앞 ==🔵'+url+'==.')
 assert.equal(rewrite(saved.value,saved.marks,[]).value,text)
 assert.throws(()=>rewrite(text,[],[m],[{sec:{...sec,links:[]}}]))
})
function renderedLink(raw,label,extra={}) {
 const text='시작 '+label+' 끝'
 const source='시작 '+raw+' 끝'
 const sec={text,line:0,endLine:0,links:[{start:3,end:3+label.length,...extra}]}
 const mark=tool=>({id:String(++seq),tool,color:'sky',inline:[],memo:'본문',parts:[
   anchor(sec,0,text.length,sourceIndex(source))
 ]})
 return {sec,source,mark}
}
test('rendered references, nested labels and objects survive both layers and a reload',()=>{
 for(const [raw,label,extra] of [
   ['<person@example.org>','person@example.org'],
   ['[연구][id]','연구'],['[연구][]','연구'],['[연구]','연구'],
   ['[제목 **강조**](https://example.org)','제목 강조'],
   ['[연구 [1]](https://example.org/)','연구 [1]'],
   ['<a href="https://example.org/">예시</a>','예시'],
   ['zotero://open-pdf/library/items/ABC?page=4','zotero://open-pdf/library/items/ABC?page=4'],
   ['[^a]','1',{object:'footnote'}],['^[내용 [참고](https://example.org)]','2',{object:'footnote'}],
   ['![[자료]]','![[자료]]',{object:'embed',target:'자료'}]
 ]) {
   const {source,sec,mark}=renderedLink(raw,label,extra)
   const one=rewrite(source,[],[mark('underline')],[{sec}])
   assert(one.value.includes('>'+raw+'</u>'),raw)
   const both=rewrite(one.value,one.marks,[...one.marks,mark('highlight')],[{sec}])
   assert.equal(both.marks[1].inline[1].quote,raw)
   const saved=readData(JSON.parse(JSON.stringify({version:2,format:'native',notes:[['a',both.marks]]}))).notes.get('a')
   const undo=rewrite(both.value,saved,[saved[0]])
   assert.equal(undo.value,one.value)
   assert.equal(rewrite(undo.value,undo.marks,[]).value,source)
 }
})
test('an empty HTML target before a note link has no label or annotation of its own',()=>{
 for (const target of ['<a id="back13"></a>',"<a name='back13'></a>",'<A class="xref" ID="back13"></A>']) {
   const label='〔13〕',ref='['+label+'](#note13)',before='첫 문장. 다음 문장.'
   const source=before+target+ref
   const text=before+label
   const sec={text,line:0,endLine:0,links:[{start:before.length,end:text.length,target:'#note13'}]}
   const index=sourceIndex(source)
   assert.equal(project(index,0,1,sec).text,text)
   for(const tool of ['underline','highlight']){
     for(const [from,to] of [[0,5],[0,text.length],[before.length,text.length]]){
       const mark={id:String(++seq),tool,color:'sky',inline:[],parts:[anchor(sec,from,to,index)]}
       const saved=rewrite(source,[],[mark],[{sec}])
       const quotes=saved.marks[0].inline.map(r=>r.quote)
       assert.equal(quotes.includes(ref),to===text.length)
       assert(!quotes.some(q=>q.includes(target)))
       assert(saved.value.includes(target))
       assert.equal(rewrite(saved.value,saved.marks,[]).value,source)
     }
   }
 }
})
test('empty targets stay in place within a word and before several links',()=>{
 const raw='참<a id="n"></a>조<a id="b1"></a>[1](#n)<a id="b2"></a>[2](#m)'
 const sec={text:'참조12',line:0,endLine:0,links:[{start:2,end:3},{start:3,end:4}]}
 const mark={id:String(++seq),tool:'highlight',color:'sky',inline:[],parts:[anchor(sec,0,4,sourceIndex(raw))]}
 const saved=rewrite(raw,[],[mark],[{sec}])
 assert.deepEqual(saved.marks[0].inline.map(r=>r.quote),['참','조','[1](#n)','[2](#m)'])
 assert.equal(rewrite(saved.value,saved.marks,[]).value,raw)
 for(const other of ['<a id="a">','<a id="a">visible</a>']){
   assert.throws(()=>rewrite('참조'+other+'[1](#n)[2](#m)',[],[{...mark,parts:[anchor(sec,0,4,sourceIndex('참조'+other+'[1](#n)[2](#m)'))]}],[{sec}]))
 }
})
test('URL padding stays in the address, not in the surrounding highlight delimiter',()=>{
 for(const tail of ['=','==','==&page=4']){
   const url='https://example.org/p?id=YWJjZA'+tail
   const {sec,source,mark}=renderedLink(url,url)
   const save=rewrite(source,[],[mark('highlight')],[{sec}])
   assert.equal(save.value,'==🔵시작== <mark data-highlight="blue">'+url+'</mark> ==🔵끝==')
   const recolored=rewrite(save.value,save.marks,[{...save.marks[0],color:'rose'}])
   assert(recolored.value.includes('<mark data-highlight="red">'+url+'</mark>'))
   assert.equal(rewrite(recolored.value,recolored.marks,[]).value,source)
   assert.throws(()=>rewrite(save.value.replace('YWJjZA','different'),save.marks,[]))
 }
})
test('unmatched references, broken markup and different embed targets fail closed',()=>{
 for (const [raw,label,extra] of [
   ['[연구][id]','연구'],['[^note]','3'],['^[주석]','2'],
   ['![[문서]]','![[다른 문서]]',{object:'embed',target:'다른 문서'}],
   ['[현재 문서][id]','이전 문서',{}],
   ['[제목 [1]](https://example.org','제목 [1]',{}],
   ['<a href="https://example.org/">닫힘 없음','닫힘 없음',{}]
 ]) {
   const {sec,source,mark}=renderedLink(raw,label,extra)
   if(!extra)sec.links=[]
   assert.throws(()=>rewrite(source,[],[mark('underline')],[{sec}]),raw)
 }
})
test('protected text, unsnapped partial links and stale selections cannot be changed',()=>{
 for (const [value,q,n] of [['---\ntitle: hello\n---','hello',1],['~~~\ncode\n~~~','code',1],['[[note|문장 하나]]','문장',0],['==🔵기존==','기존',0],['<u>이미</u>','이미',0],['#태그','태그',0]]) {
  assert.throws(()=>rewrite(value,[],[stroke(value,q,'sun','highlight',n)]))
 }
 assert.throws(()=>rewrite('ABC',[],[stroke('ABC','B')],[{sec:{text:'AC'}}]))
 assert.throws(()=>rewrite('다른 내용',[],[stroke('이전 내용','내용')]))
})
test('manual source edits are not overwritten by stale annotations or history',()=>{
 const raw='첫째\n둘째\n\n셋째'
 const first=rewrite(raw,[],[stroke(raw,'첫째\n둘째','mint','highlight',0,2)])
 const user=first.value.replace('첫째','첫째 수정')
 assert.throws(()=>rewrite(user,first.marks,[]))
 const next=rewrite(user,first.marks,[...first.marks,stroke(raw,'셋째','sun','highlight',3)])
 assert.equal(next.value,user.replace('셋째','==🟡셋째=='))
 assert.equal(baseDocument(next.value,next.marks).missing.size,1)
})
test('a new paragraph moves marks without losing source text',()=>{
 const raw='앞\n\n문단'
 const save=rewrite(raw,[],[stroke(raw,'문단','rose','highlight',2)])
 const moved='추가\n'+save.value
 const next=rewrite(moved,save.marks,[{...save.marks[0],color:'sky'}])
 assert.equal(next.value,'추가\n앞\n\n==🔵문단==')
 assert.equal(rewrite(next.value,next.marks,[]).value,'추가\n'+raw)
})
test('atomic save cancels racing edits and leaves history and metadata alone', async()=>{
 const raw='저장 전'
 let file={extension:'md',path:'A.md'},disk=raw
 const pane={path:file.path,valid:true,view:{file},blocks:()=>[{info:{text:raw}}]}
 const p=new Pencil()
 Object.assign(p,readData(null),{panes:new Map([[1,pane]]),loaded:true,histories:new Map(),app:{vault:{read:async()=>disk,process:async(f,update)=>{disk+=' 변경';disk=update(disk)}}}})
 assert.equal(await p.change(file.path,[stroke(raw,'저장')]),false)
 assert.equal(disk,'저장 전 변경')
 assert.equal(p.notes.size,0)
 assert.equal(p.histories.size,0)
})

