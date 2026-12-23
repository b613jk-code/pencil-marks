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
test('protected text, partial links and stale selections cannot be changed',()=>{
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

