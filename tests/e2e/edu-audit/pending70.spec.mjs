import {test,expect} from '@playwright/test'
import {login,spaGo,clickAction,pickYear} from '../support/ui.mjs'
import {api,USERS,sql,editHeaders,newSession,yearPlanBody,ids,teamLeaderOfClass,teamLeaderOf,addTeamLeader} from '../support/realBe.mjs'
const {teacher1:t,teacher2:t2,principal:h,vp:v}=USERS, d='/education-plans/class-docs', g='/education-plans/goals',w='/education-plans/workflow-policy'
const teacher=t,docs=d,library='/education-plans/resources',media=d+'/day/dd_6_2027-01-18/learning-resources',day=s=>'/education/day-plans/6?week='+s
test.beforeEach(async({page})=>{page.setDefaultTimeout(7000)})
test.beforeAll(()=>{
expect(process.env.E2E_PG_DB).toMatch(/^eduqa_all132_/)
expect(sql('select current_database()')).toBe(process.env.E2E_PG_DB)
expect(+sql("select count(*) from pg_stat_activity where datname=current_database() and application_name like '%JDBC%'")).toBeGreaterThan(0)
})
const raw=(u,m,path,b,headers)=>api(u,m,path,{body:b,headers})
async function call(m,path,b,u=t,headers){let r=await raw(u,m,path,b,headers);expect(r.status,[m,path,r.status,r.errorCode,r.desc].join(' ')).toBeGreaterThanOrEqual(200);expect(r.status,[m,path,r.status,r.errorCode,r.desc].join(' ')).toBeLessThan(300);return r.data}
const get=(path,u)=>call('GET',path,undefined,u), read=(u=t,query='')=>get(d+query,u)
const denied=r=>expect([400,403,404,409,422],r.desc).toContain(r.status)
const proof=(x)=>test.info().annotations.push({type:'actual',description:JSON.stringify(x)})
const shot=async(page,name)=>test.info().attach(name,{contentType:'image/png',body:await page.screenshot({animations:'disabled',mask:[page.locator('.sidebar__user')]})})
const findDoc=async(id,user=t,query='')=>Object.values(await read(user,query)).filter(Array.isArray).flat().find(x=>x.id===id)
const act=(u,x,action,note='',extra={})=>raw(u,'POST',d+'/'+x.kind+'/'+x.id+'/actions',{action,note,...extra},{'Idempotency-Key':newSession(),'X-Class-Doc-Version':String(x.version)})
const ok=r=>{expect(r.status,r.errorCode+' '+r.desc).toBeGreaterThanOrEqual(200);expect(r.status,r.errorCode+' '+r.desc).toBeLessThan(300);return r.data}
const rolePath='/role-permissions',roles=async()=> (await get(rolePath,h)).filter(x=>x.editable).map(({role,permissions,configurablePermissions:c})=>({role,permissions:permissions.filter(x=>c.includes(x))})), setRoles=roles=>raw(h,'PUT',rolePath,{roles,reason:'QA local 132'})
const policy=(base,key,creators,reviewers)=>base.map(({role,permissions})=>({role,permissions:[...permissions.filter(x=>!x.startsWith('EDU_'+key+'_')),...(creators.includes(role)?['EDU_'+key+'_EDIT']:[]),...(reviewers.includes(role)?['EDU_'+key+'_APPROVE']:[])]}))
const P='PRINCIPAL',V='VICE_PRINCIPAL',T='TEACHER',L='TEAM_LEADER'
const goals = '/education-plans/goals';
const vp = USERS.vp,
  ht = USERS.principal;
const annual = async () => {
  const b = await yearPlanBody('[E2E] Kiểm chứng năm');
  b.planLevel = 'SCHOOL_YEAR';
  b.domains[0].rows[0].contents[0].themeKeys = [];
  b.domains[0].rows.unshift({ kind: 'group', text: 'Tự phục vụ', contents: [] });
  const iso = (d) => new Date(Date.UTC(2027, 8, d)).toISOString().slice(0, 10);
  b.themes = Array.from({ length: 9 }, (_, j) => ({
    key: 't' + j,
    name: 'Chủ đề ' + j,
    abbr: 'CT' + j,
    startDate: iso(6 + 14 * j),
    endDate: iso(17 + 14 * j),
    festivals: '',
    note: '',
  }));
  return b;
};
const create = (body, session = newSession()) => api(vp, 'POST', goals, { body, headers: editHeaders(session, 0) });
const action = (user, p, a, session = newSession(), note = '') =>
  api(user, 'POST', goals + '/' + p.id + '/' + a, { body: { note }, headers: editHeaders(session, p.revision) });
const fetchPlan = async (id, user = vp) => call('GET', goals + '/' + id, undefined, user);
const toRequest = (p) => ({
  planLevel: p.planLevel,
  planType: p.planLevel,
  schoolYearId: p.schoolYearId,
  ageGroupId: p.ageGroupId,
  title: p.title,
  description: p.description || '',
  curriculumSourcePlanId: p.curriculumSourcePlanId,
  domains: p.domains.map(({ domainId, rows }) => ({
    domainId,
    rows: rows.map(({ id, kind, text, contents, displayLabel }) => ({
      id,
      kind,
      text,
      displayLabel,
      contents: contents.map((c) => ({ id: c.id, text: c.text, themeKeys: c.themeIds.map(String) })),
    })),
  })),
  themes: p.themes.map((t) => ({ ...t, key: String(t.id) })),
  breaks: [],
  branchTemplates: [],
});
const updatePlan = async (u, p, change) => {
  const session = newSession();
  const lease = await action(u, p, 'start-editing', session);
  expect(lease.status, lease.desc).toBe(200);
  const fresh = await fetchPlan(p.id, u),
    body = toRequest(fresh);
  change(body);
  const result = await api(u, 'PUT', goals + '/' + p.id, { body, headers: editHeaders(session, fresh.revision) });
  expect(result.status, result.desc).toBe(200);
  const saved = await fetchPlan(p.id, u);
  await action(u, saved, 'finish-editing', session);
  return saved;
};
const goal = (p) => p.domains.flatMap((d) => d.rows).find((x) => x.kind === 'goal');

const init=()=>{
const {year,ageGroup}=ids()
expect(year).toBe(3)
sql("update school_years set prep_date='2026-12-14',semester1_start='2027-09-06',semester1_end='2027-12-31',semester2_start='2028-01-03',semester2_end='2028-04-28' where id=3")
if(!teamLeaderOf(ageGroup,year))addTeamLeader(t)
}
const delPlan=async(u,x,s=newSession())=>raw(u,'DELETE',g+'/'+x.id,undefined,editHeaders(s,x.revision))
const list=async(level,u)=> (await get(g+'?schoolYearId=3&planLevel='+level+'&size=100',u)).items
const saveDoc=async (x,over={},u=t)=>{
 const {version,dossierVersion,review,permissions,...body}=x
 if(x.kind==='day')for(const k of Object.keys(body))if(!['classId','yearPlanId','themeId','weekStart','days','dayGoals','week'].includes(k))delete body[k]
 const hdr={'X-Class-Doc-Version':String(version)}
 if(dossierVersion!=null)hdr['X-Dossier-Version']=String(dossierVersion)
 return raw(u,'PUT',d+'/'+x.kind+'/'+x.id,{...body,...over},hdr)
}
const ds='ds_6_13',sp='sp_6_2_2',dd='dd_6_2027-01-18',wp='wp_6_2027-01-18'
const queue=(id,u)=>findDoc(id,u,'?view=REVIEW')
const bind={activityKey:'2027-01-18#hoc',activityLabel:'Hoạt động học',tags:{themeId:13,themeName:'Động vật',goalIds:[139]}}
const addMedia=i=>call('POST',media+'/links',{...bind,title:'QA132 video '+i,url:'https://youtu.be/CnQA132000'+i})
const by=(page,name)=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
const go=async(page,url)=>{await spaGo(page,url);await page.locator('main .ga-page').first().waitFor({timeout:15000});await page.waitForTimeout(400)}
const lessonPage=async(page,u)=>{await login(page,u);await go(page,day('2027-01-18'));await page.getByRole('tab',{name:/Thứ 2/}).click()}
const settle=async(page)=>{await page.waitForTimeout(400);await expect(page.locator('main .state--loading,main .skeleton').first()).not.toBeVisible();await page.waitForLoadState('networkidle',{timeout:2000}).catch(()=>{})}
const currentSource=async()=>fetchPlan((await list('SCHOOL_YEAR',v)).find(x=>x.ageGroupId===3&&x.current&&x.status==='APPROVED').id)
import JSZip from 'jszip'
const annualPage=async page=>{
 const x=(await list('SCHOOL_YEAR',v)).find(a=>a.ageGroupId===3&&a.status==='DRAFT')
 await login(page,v);await pickYear(page,'2027-2028');await spaGo(page,'/education/school-year-plans/'+x.id+'/edit')
 await expect(page.locator('#desc')).toBeEditable({timeout:13000});return fetchPlan(x.id)
}
const banner=async(page,tag)=>proof([tag,(await page.locator('main').innerText()).slice(0,500)])
const at=async(page,path)=>{await spaGo(page,'/education/'+path);await settle(page)}
const labels=async page=>page.locator('main button:visible,main [aria-label]:visible').evaluateAll(es=>[...new Set(es.map(e=>e.getAttribute('aria-label')||e.title||e.innerText))].filter(Boolean).slice(0,75))
const findTeam=async()=>fetchPlan((await list('TEAM',t)).find(y=>y.ageGroupId===3&&y.status==='DRAFT').id,t)
const original=async()=>fetchPlan((await list('SCHOOL_YEAR',v)).find(y=>y.ageGroupId===3&&y.status==='DRAFT').id)
const publish=async x=>{const s=newSession();ok(await action(v,x,'start-editing',s));ok(await action(v,await fetchPlan(x.id),'submit',s));ok(await action(h,await fetchPlan(x.id,h),'issue'))}
test('N01 NH-05 NH-04 trùng tên, dấu, giới hạn',async()=>{
 init()
 for(const [word,valid] of [['  TRẺ   tự phục vụ (E2E) ',false],['Tre tu phuc vu (E2E)',true],['1. Trẻ tự phục vụ (E2E)',true],['Trẻ tự phục vụ (E2E) 2',true]]){
 const b=await annual(),s=newSession();const row=goal(b)
 proof(row.text)
 b.domains[0].rows.push({...row,text:word,contents:[{text:'Dòng thêm',themeKeys:[]}]})
 let r=await create(b,s)
 if(r.status===201){const x=r.data;try{r=await action(v,x,'submit',s);if(r.status===200)ok(await action(h,await fetchPlan(x.id),'return',newSession(),'Kiểm tra lại'))}finally{ok(await delPlan(v,await fetchPlan(x.id),s))}}
 proof([word,r.status,r.errorCode,r.desc]);expect.soft(r.status).toBe(valid?200:400)
 }
 for(const length of [100,101]){
 const b=await annual(),s=newSession();goal(b).displayLabel='X'.repeat(length)
 const r=await create(b,s);proof([length,r.status,r.errorCode])
 if(r.status===201){const z=await fetchPlan(r.data.id);ok(await delPlan(v,z,s));expect.soft(goal(z).displayLabel.length).toBe(100)}
 else expect(length).toBe(101)
 }
})
test('N02 NH-13 TO-02 QT-01 QT-02 nháp và mẫu tên',async({page})=>{
 init();const b=await annual(),s=newSession()
 b.title='Kiểm tra đồng tên 70'
 b.branchTemplates=[{key:'n1',themeKey:'t0',name:'Chỉ có tên'}]
 b.domains[0].rows.push({kind:'goal',text:'Mục tiêu thứ hai',displayLabel:'K02',contents:[{text:'Dòng thứ hai',themeKeys:[]}]})
 const x=(await list('SCHOOL_YEAR',v)).find(y=>y.ageGroupId===3&&y.status==='DRAFT')?await original():ok(await create(b,s));proof(x.id)
 for(const u of [t,t2,h])denied(await raw(u,'GET',g+'/'+x.id))
 await login(page,t);await pickYear(page,'2027-2028')
 for(const p of ['school-year-plans','goals','school-year-plans/'+x.id,'school-year-plans/'+x.id+'/edit']){
 await at(page,p);await banner(page,p);await expect(page.locator('main')).not.toContainText(b.title)
 }
 const lease=newSession();ok(await action(v,x,'start-editing',lease))
 const noDates=await action(v,await fetchPlan(x.id),'submit',lease);proof([noDates.status,noDates.errorCode,noDates.desc]);expect(noDates.errorCode).toBe(7214)
 ok(await action(v,await fetchPlan(x.id),'finish-editing',lease))
 const fixed=await updatePlan(v,await fetchPlan(x.id),body=>body.branchTemplates=[{key:'n1',themeKey:body.themes[0].key,name:'Chỉ có tên',startDate:'2027-09-06',endDate:'2027-09-17'}])
 await publish(fixed)
 const y=await currentSource(),z=await findTeam()
 const norm=p=>p.branchTemplates.map(({name,startDate,endDate})=>[name,startDate,endDate])
 proof([norm(y),norm(z),y.themes.length,z.themes.length]);expect(norm(z)).toEqual(norm(y));expect(norm(z)[0][0]).toBe('Chỉ có tên')
 expect(z.themes.map(x=>x.name)).toEqual(y.themes.map(x=>x.name))
 expect(z.domains.flatMap(d=>d.rows.map(r=>[r.text,r.displayLabel,r.contents.map(c=>c.text)]))).toEqual(y.domains.flatMap(d=>d.rows.map(r=>[r.text,r.displayLabel,r.contents.map(c=>c.text)])))
})
test('N03 NH-02 TO-15 NH-03 NH-04 NH-10 NH-11 chỉ xem và điều khiển',async({page})=>{
 const y=await currentSource(),z=(await list('TEAM',t)).find(x=>x.ageGroupId===3)
 await login(page,v);await pickYear(page,'2027-2028');await at(page,'school-year-plans/'+y.id)
 proof(await labels(page));const cols=await page.locator('main th').allInnerTexts();proof(cols.slice(0,30));expect(cols.join(' ')).toMatch(/Nội dung/i)
 const dr=(await list('SCHOOL_YEAR',v)).find(x=>x.ageGroupId===3&&x.status==='DRAFT')||ok(await action(v,y,'versions'));await page.reload();await settle(page);await at(page,'school-year-plans/'+dr.id+'/edit');await expect(page.locator('#desc')).toBeEditable();proof(await labels(page))
 await page.context().clearCookies();await page.evaluate(()=>{localStorage.clear();sessionStorage.clear()});await login(page,t);await pickYear(page,'2027-2028');await at(page,'goals/'+z.id);await expect(page.locator('main th').first()).toBeVisible();proof(await labels(page));await expect(page.locator('main')).not.toContainText(/Lấy dấu tích.*năm trước/i)
})
test('N04 TO-03 TO-04 QT-11 một dấu và toàn bộ chủ đề',async()=>{
 const x=await findTeam()
 const draft=await updatePlan(t,x,b=>{const rows=b.domains[0].rows.filter(r=>r.kind==='goal');rows[0].contents[0].themeKeys=[b.themes[0].key];rows[1].contents[0].themeKeys=b.themes.slice(1).map(y=>y.key);rows[0].contents.push({text:'   ',themeKeys:[]})})
 proof(goal(draft).contents)
 const s=newSession();ok(await action(t,draft,'start-editing',s))
 const r=await action(t,await findTeam(),'submit',s);proof([r.status,r.errorCode,r.desc]);ok(r)
 const review=await fetchPlan(x.id,v);expect(review.permissions.canIssue).toBe(true);ok(await action(v,review,'issue'))
 expect((await fetchPlan(x.id,v)).permissions.canIssue).toBe(false)
})
test('N05 HL-02 PDF local',async({page})=>{
 await page.setContent('<p>QA70</p>')
 const png=await page.pdf()
 const fileName='test70.pdf',contentType='application/pdf'
 const link=await call('POST',media+'/upload-url',{fileName,contentType,size:png.length})
 expect(new URL(link.url).origin).toBe('http://127.0.0.1:19104')
 const put=await fetch(link.url,{method:'PUT',headers:{...link.headers,'Content-Type':contentType},body:png});expect(put.status).toBe(200)
 const a=await call('POST',media+'/confirm',{...bind,fileName,uploadId:link.uploadId,title:'QA70 PDF'},t,{'Idempotency-Key':newSession()})
 const src=await get(media+'/'+a.id+'/url');expect(new URL(src.url).origin).toBe('http://127.0.0.1:19104')
 expect(Buffer.from(await (await fetch(src.url)).arrayBuffer())).toEqual(png)
 proof({bytes:png.length,confirmed:true});await call('DELETE',library+'/'+a.itemId)
})
test('N06 HL-03 HL-04 HL-05 chuẩn hóa và giao diện kho',async({page})=>{
 const attach=url=>raw(t,'POST',media+'/links',{...bind,title:'Kiểm tra video',url})
 const id='QA70abc1234'
 for(const url of ['http://youtu.be/'+id,'https://example.org/video','https://youtube.com/channel/test'])denied(await attach(url))
 const seen=[]
 for(const url of ['youtu.be/'+id,'www.youtube.com/watch?v='+id,'www.youtube.com/shorts/'+id,'www.youtube.com/live/'+id,'www.youtube.com/embed/'+id,'drive.google.com/file/d/abc12345678901234567890/view','docs.google.com/document/d/abcdef12345678901234567/edit']){
 const r=await attach('https://'+url);proof([url,r.status,r.errorCode,r.desc,r.data?.itemId])
 if(r.status<300){seen.push(r.data.itemId);await call('DELETE',media+'/'+r.data.id)}
 else expect.soft(r.status).toBeLessThan(300)
 }
 expect(new Set(seen.slice(0,5)).size).toBe(1)
 await addMedia(2);await addMedia(3)
 await lessonPage(page,t);proof(await labels(page))
})
test('N07 CT-05 CT-06 CT-07 CT-09 CT-10 CT-11 NG-05 lịch dùng thẻ',async({page})=>{
 const id='tp_6_11',week='wp_6_2026-12-14',base=await findDoc(id),w0=await findDoc(week),src=await fetchPlan(2,t),other=await findDoc('tp_3_11')
 const save=async activities=>ok(await saveDoc(await findDoc(id),{activities}))
 const card={...base.activities[0],name:'QA70 tên mới',goalIds:['137']}
 try{
 await save([card,...base.activities.slice(1)])
 expect((await findDoc('tp_3_11'))?.activities).toEqual(other?.activities)
 expect((await fetchPlan(2,t)).domains).toEqual(src.domains)
 await login(page,t);await go(page,'/education/class/6/themes/11')
 proof(await labels(page));await page.getByRole('tab',{name:/^Tuần 1/}).click()
 await banner(page,'week')
 const text=await page.locator('main').innerText()
 proof({newName:text.includes(card.name),oldName:text.includes(base.activities[0].name),oldPick:(await findDoc(week)).picks['hoc.0'][0].text})
 await page.getByRole('tab',{name:/Bảng phủ MT/}).click()
 proof((await page.locator('main table:visible').last().innerText()).slice(0,400));proof((await page.getByRole('button',{name:/Mở tuần/}).allTextContents()).slice(0,25))
 await at(page,'day-plans/6?week=2026-12-14');await banner(page,'day')
 expect.soft(text).toContain(card.name)
 }finally{await save(base.activities)}
})
test('N08 CT-01 CT-02 CT-03 CN-02 CN-03 CN-10 UI-02 điều hướng, Back',async({page})=>{
 await login(page,t);await at(page,'theme-plans');await banner(page,'list')
 for(const hk of [1,2]){await at(page,'theme-plans/6?hk='+hk);await banner(page,hk);proof(await labels(page));await at(page,'theme-plans')}
 await at(page,'branches/6');await clickAction(page,'Chỉnh sửa');proof(await labels(page))
 const field=page.getByRole('textbox',{name:/^Ghi chú chủ đề nhánh/}).last()
 await field.fill('QA70 chưa lưu');await page.goBack()
 const dlg=page.getByRole('dialog');await expect(dlg).toBeVisible();proof(await dlg.innerText())
 await page.keyboard.press('Escape');await expect(field).toHaveValue('QA70 chưa lưu')
})
test('N09 UI-01 UI-02 UI-03 thanh thao tác xem và sửa',async({page})=>{
 test.setTimeout(100000)
 await login(page,t)
 for(const p of ['branches/6','theme-plans/6?hk=1','day-plans/6?week=2027-01-18']){
 await at(page,p)
 for(const edit of [false,true]){
 if(edit)await clickAction(page,'Chỉnh sửa')
 for(const width of [1440,1024,390]){
 await page.setViewportSize({width,height:860});await page.waitForTimeout(300)
 const info=await page.evaluate(()=>{
 const bar=[...document.querySelectorAll('main .ga-year-toolbar,main [role=group],main [role=toolbar]')].find(e=>e.offsetHeight&&e.querySelector('button'))
 const header=document.querySelector('.header')
 return [document.documentElement.scrollWidth-innerWidth,bar?.className,bar?.getBoundingClientRect().top,header?.getBoundingClientRect().bottom,bar?.offsetHeight]
 });proof([p,edit,width,info]);expect.soft(info[0]).toBeLessThanOrEqual(1)
 }
 await page.setViewportSize({width:1440,height:860});await page.waitForTimeout(400)
 const btn=page.locator('main .ga-year-toolbar button:visible:enabled, main [role=group] button:visible:enabled').first()
 if(await btn.count()){await btn.focus();await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab');expect.soft(await btn.evaluate(e=>e===document.activeElement)).toBeTruthy()}
 }
 }
})
test('N10 DG-01 DG-02 DG-03 ngày và lớp đối chứng',async({page})=>{
 await login(page,t);await spaGo(page,'/assessment/daily/skills');await settle(page)
 await banner(page,'lớp');proof(await page.locator('main select').allTextContents())
 for(const c of [6,3])for(const date of ['2026-12-14','2026-12-15']){
 const r=await raw(t,'GET','/classes/'+c+'/daily-assessment?date='+date)
 proof([c,date,r.status,r.errorCode,r.data?.lesson?.activities?.map(a=>[a.key,a.goals?.map(x=>x.id)])])
 if(c===6&&date==='2026-12-14')ok(r)
 }
})
const drag=async(page,a,b)=>{
 await a.scrollIntoViewIfNeeded();await b.scrollIntoViewIfNeeded()
 const start=await a.boundingBox(),end=await b.boundingBox()
 await page.mouse.move(start.x+start.width/2,start.y+start.height/2);await page.mouse.down()
 await page.mouse.move(end.x+end.width/2,end.y+end.height*.8,{steps:20});await page.waitForTimeout(250);await page.mouse.up()
}
test('N11 NH-03 NH-04 NH-10 NH-11 QT-13 sửa và kéo',async({page})=>{
 const src=await annualPage(page)
 const collapse=by(page,/Thu gọn tất cả/);await collapse.click();await expect(page.locator('#desc')).not.toBeVisible();await by(page,/Mở rộng tất cả/).click()
 proof(await labels(page))
 const first=page.getByLabel('Nhãn mục tiêu 1',{exact:true}),second=page.getByLabel('Nhãn mục tiêu 2',{exact:true})
 await first.fill('A10');await first.blur();await drag(page,page.locator('.ga-goal-label-fill').first(),second)
 proof([await first.inputValue(),await second.inputValue()]);await expect.soft(second).toHaveValue('A11',{timeout:1300})
 const abbr=page.getByLabel('Viết tắt chủ đề 2',{exact:true})
 const style=()=>abbr.evaluate(e=>[e.className,e.parentElement.className,e.closest('td').className,e.getAttribute('aria-invalid'),getComputedStyle(e).borderColor])
 const old=await abbr.inputValue();await abbr.fill(' ct0 ');await abbr.blur();await page.waitForTimeout(300);const bad=await style()
 await abbr.fill(old);await abbr.blur();await page.waitForTimeout(300);const good=await style();proof([bad,good]);expect.soft(bad).not.toEqual(good)
 const handles=page.locator('.ga-plan-section--goals [aria-label^="Sắp xếp"]');proof(await handles.evaluateAll(es=>es.map(e=>e.ariaLabel)))
 const date=page.getByLabel('Từ ngày chủ đề 2',{exact:true}).first()
 proof(await date.evaluate(e=>e.outerHTML.slice(0,220)))
 await date.click();const cal=page.locator('.ga-cal__trigger[aria-expanded=true]').first();await expect(cal).toBeVisible()
 proof(await page.locator('button:visible').filter({hasText:/^21$/}).evaluateAll(es=>es.map(e=>[e.disabled,e.title,e.ariaLabel])))
 await page.keyboard.press('Escape')
 expect(await second.inputValue()).toBe('A11')
 expect((await fetchPlan(src.id)).domains).toEqual(src.domains)
})
test('N12 NH-07 NH-09 lấy hai lần và dời lịch',async({page})=>{
 const src=await annualPage(page),dlg=page.getByRole('dialog')
 const label=page.locator('[aria-label^="Nhãn mục tiêu"]')
 for(let i=0;i<2;i++){
 await by(page,/^Lấy và nhập nội dung/).click();await page.getByRole('menuitem',{name:/Chương trình của Bộ/}).click()
 await settle(page);proof((await dlg.innerText()).slice(0,220))
 const cb=dlg.getByRole('checkbox',{disabled:false})
 if(!await cb.count()){await dlg.getByRole('button',{name:'Hủy'}).click();break}
 await cb.first().check();await dlg.getByRole('button',{name:/Thêm .*mục tiêu/}).click()
 await expect(dlg).not.toBeVisible();proof([i,await label.count()])
 if(i===0)globalThis.n70=await label.count();else expect.soft(await label.count()).toBe(globalThis.n70)
 }
 await by(page,/Lấy chủ đề từ kế hoạch có sẵn/).click();await settle(page)
 proof((await dlg.innerText()).slice(-470))
 const picks=dlg.getByRole('checkbox',{disabled:false})
 if(await picks.count()){await picks.first().check();proof((await dlg.innerText()).slice(-240));await dlg.getByRole('button',{name:/Thêm|Lấy|Áp dụng/}).last().click();await settle(page);proof((await page.locator('main').innerText()).slice(-350))}
 expect((await fetchPlan(src.id)).themes).toEqual(src.themes)
})
test('N13 HL-04 HL-05 HL-02 đổi thứ tự và nhãn',async({page})=>{
 await lessonPage(page,t);await clickAction(page,'Chỉnh sửa')
 const items=page.locator('.ga-resource-list li');const before=(await get(media)).filter(a=>a.activityKey===bind.activityKey)
 expect(before.length).toBeGreaterThanOrEqual(2)
 await drag(page,items.first().locator('[aria-label^="Sắp xếp"]'),items.nth(1))
 await expect.poll(async()=> (await get(media)).filter(a=>a.activityKey===bind.activityKey)[0].id,{timeout:3500}).toBe(before[1].id)
 await by(page,/Thêm học liệu cho mục Hoạt động học/).click()
 const dlg=page.getByRole('dialog');await settle(page);proof((await dlg.innerText()).slice(0,400))
 await expect.soft(dlg).toContainText('Đã gắn',{timeout:2000})
 const select=dlg.locator('select').filter({has:page.locator('option[value=ALL]')})
 if(await select.count())await select.selectOption('ALL')
 else{await dlg.getByText('Gợi ý từ kho của tôi',{exact:true}).first().click();await page.getByText('Tất cả học liệu trong kho của tôi',{exact:true}).last().click()}
 await expect(dlg).toContainText('Đã gắn')
})
test('N14 NG-10 CT-12 CT-13 QT-13 liên kết còn thiếu',async({page})=>{
 const r=await act(t,await findDoc(ds),'submit');expect(r.errorCode).toBe(7390);proof(r.data.details.slice(0,2))
 await lessonPage(page,t);await clickAction(page,'Gửi duyệt');await page.getByRole('dialog').getByRole('button',{name:'Gửi duyệt',exact:true}).click();await settle(page)
 proof((await page.locator('body').innerText()).slice(-700));proof(await labels(page))
})
test('N15 PH-07 PH-08 PH-10 PH-12 PH-13 PH-14 quá hạn nhiều hồ sơ',async({page})=>{
 const items=await read(h,'/overdue?schoolYearId=1');const rows=Object.values(items).filter(Array.isArray).flat().filter(x=>x.canExtend)
 proof(rows.map(x=>[x.id,x.deadline,x.status]))
 await login(page,h);await at(page,'overdue');await banner(page,'overdue');proof(await labels(page))
 expect(rows.length).toBeGreaterThan(1)
})
test('N16 DG-01 DG-02 XF-02 vai trò và lớp khác',async({page})=>{
 await login(page,t2);await spaGo(page,'/assessment/daily/skills');await settle(page);await banner(page,'lớp đối chứng')
 for(const c of [3,6]){
 const r=await raw(t2,'GET','/classes/'+c+'/daily-assessment?date=2026-12-14')
 proof([c,r.status,r.errorCode,r.data?.lesson?.activities?.map(a=>a.key)])
 }
})
test('N17 PH-10 PH-13 PH-14 mở hạn hàng loạt',async({page})=>{
 await login(page,h);await at(page,'overdue');await page.getByLabel('Chọn tất cả').check()
 await page.getByTestId('overdue-plans-extend-selected').click()
 const dlg=page.getByRole('dialog');proof(await dlg.innerText())
 await dlg.locator('input:visible').first().fill('24/12/2026')
 await dlg.locator('textarea').fill('QA70 gia hạn hai hồ sơ')
 await dlg.locator('button.btn--primary').click();await settle(page)
 proof((await page.locator('body').innerText()).slice(-400))
 for(const id of ['sp_6_2_1','sp_3_2_1']){
 const x=sql("select deadline from edu_plan_events e join edu_plan_documents a on a.id=e.document_id where a.code='"+id+"' and e.action='EXTEND' order by e.id desc limit 1");proof([id,x]);expect(x).toBe('2026-12-24')}
})
test('N18 PH-07 PH-08 PH-12 ngày trước đúng sau hạn',async()=>{
 const orig=sql('select start_date from edu_themes where id=13')
 try{for(const date of ['2026-12-15','2026-12-14','2026-12-13']){
 sql("update edu_themes set start_date='"+date+"' where id=13")
 const x=await findDoc(ds);proof([date,x.deadline,x.deadlineState,x.permissions]);expect.soft(x.deadline).toBe(date)
 if(date!=='2026-12-15'){const r=await act(t,x,'submit');proof([r.status,r.errorCode,r.desc]);denied(r);expect.soft(r.desc).toMatch(/quá hạn/i)}
 }}finally{sql("update edu_themes set start_date='"+orig+"' where id=13")}
})
test('N19 PH-10 PH-13 PH-14 đọc lại từng sự kiện mở hạn',async()=>{
 const ids=sql("select string_agg(document_id::text,',' order by document_id) from edu_plan_events where note='QA70 gia hạn hai hồ sơ' and deadline='2026-12-24'")
 proof([ids,sql("select created_at::date from classrooms where id=3"),sql("select semester1_start from school_years where id=1")]);expect(ids).toBe('3,5')
 proof(sql("select n.user_id,n.type,count(*),count(e.id) from notifications n left join notification_email_deliveries e on e.notification_id=n.id where n.created_at::date='2026-12-14' and n.type like '%EDU%' group by 1,2"))
})
test('N20 NG-08 QT-11 QT-12 PH-08 PH-14 CT-15 duyệt tuần riêng thật',async({page})=>{
 const old=await findDoc(wp)
 const base=await roles()
 for(const id of [dd,'dd_6_2027-01-25']){
 const doc=await findDoc(id);for(const day of doc.days)for(const part of Object.values(day.sections))if(!part.aims)part.aims='QA70 chia sẻ'
 const w=await findDoc(id.replace('dd_','wp_'))
 const week={picks:w.picks,aims:{...w.aims,knowledge:'QA70 tuần riêng'},cards:[]}
 ok(await saveDoc(doc,{week}))
 }
 try{
 ok(await setRoles(policy(base,'THEME_PLAN',[T],[V,P])))
 let x=await findDoc(ds)
 if(x.status==='DRAFT')ok(await act(t,x,'submit','QA70 gửi duyệt'))
 await login(page,v);await at(page,'plan-reviews');await banner(page,'trước')
 const pending=await queue(ds,v);expect(pending.permissions.canApprove).toBe(true)
 try{sql("update edu_themes set start_date='2026-12-14' where id=13")
 for(const a of ['approve','reject']){const r=await act(v,await queue(ds,v)||pending,a,'QA70');proof([a,r.status,r.errorCode]);denied(r)}
 }finally{sql("update edu_themes set start_date='2027-01-18' where id=13")}
 ok(await act(v,await queue(ds,v),'approve','QA70 bước giữa'))
 await page.waitForTimeout(2200);await banner(page,'tự làm mới');await page.reload();await settle(page);await banner(page,'sau tải')
 expect((await queue(ds,v))?.permissions?.canApprove).not.toBe(true)
 ok(await act(h,await queue(ds,h),'approve','QA70 ban hành'))
 const saved=await findDoc(ds);expect(saved.status).toBe('APPROVED')
 proof(saved.history.map(z=>[z.action,z.note,z.at]))
 for(const id of [dd,'dd_6_2027-01-25']){
 const x=await findDoc(id,t2);expect(x.status).toBe('APPROVED');expect(x.effectiveWeek).toBe('dossier');expect(x.week.aims.knowledge).toBe('QA70 tuần riêng')
 }
 expect((await findDoc(wp)).aims).toEqual(old.aims)
 }finally{ok(await setRoles(base))}
})
test('N21 PH-04 PH-12 NG-08 xóa điều chỉnh bị trả lại',async()=>{
 const old=await findDoc(ds);expect(old.status).toBe('APPROVED')
 try{sql("update edu_themes set start_date='2026-12-14' where id=13");const late=await findDoc(ds);proof([late.canRevise,late.deadline]);denied(await act(t,late,'revise'))}
 finally{sql("update edu_themes set start_date='2027-01-18' where id=13")}
 ok(await act(t,await findDoc(ds),'revise'));ok(await act(t,await findDoc(ds),'submit'))
 ok(await act(v,await queue(ds,v),'reject','QA70 sửa lại'))
 const draft=await findDoc(ds);proof([draft.status,draft.returned])
 denied(await act(h,draft,'discard_revision'));ok(await act(t,draft,'discard_revision'));expect((await findDoc(ds)).status).toBe('APPROVED')
})
test('N22 CT-15 DK-03 XF-02 từng tuần và bản phát hành',async()=>{
 const a=await read(t),b=await read(t2)
 const weeks=a.weekPlans.filter(x=>x.classId==6&&x.status==='APPROVED')
 const found=[]
 for(const w of weeks){const x=b.weekPlans.find(x=>x.id===w.id);expect(x).toBeTruthy();expect(x.picks).toEqual(w.picks);expect(x.aims).toEqual(w.aims);found.push(w.id)}
 proof(found);expect(found.length).toBeGreaterThan(3)
 for(const id of [69,101,32]){
 const z=await get(d+'/releases/'+id);proof([id,z.members.length,z.members.filter(m=>m.kind==='week').length,!!z.members.find(m=>m.kind==='branch')?.content?.themeSchedules]);expect(z.members.length).toBeGreaterThan(0)
 }
})
test('N23 XF-03 XF-04 QT-12 ký và xuất Word',async({page})=>{
 await lessonPage(page,t);await clickAction(page,'Xuất file')
 const dlg=page.getByRole('dialog');proof((await dlg.innerText()).slice(0,340))
 if(!await dlg.locator('.ga-export-signer').count())await by(page,/Thêm người ký/).click()
 await dlg.getByLabel('Chức danh người ký 1').fill('QA70 chức danh');await dlg.getByLabel('Họ tên người ký 1').fill('QA70 người ký')
 await dlg.getByLabel('Tên file').fill('QA70-ngay')
 const body=dlg.frameLocator('iframe').locator('body');await expect(body).toContainText('QA70 người ký')
 await expect(body).not.toContainText('QA132 video');const dl=page.waitForEvent('download');await dlg.getByRole('button',{name:/Xuất Word/}).click()
 const file=await dl;proof(file.suggestedFilename());expect(file.suggestedFilename()).toContain('QA70-ngay');expect(await file.failure()).toBeNull()
})
test('N24 QT-11 QT-12 QT-01 PH-14 tự làm mới trong 30 giây',async({page})=>{
 test.setTimeout(95000)
 const base=await roles(),id='sp_6_2_1'
 try{
 ok(await setRoles(policy(base,'SEMESTER_PACKAGE',[T],[V,P])))
 await login(page,v);await at(page,'plan-reviews')
 const row=page.locator('main tr').filter({hasText:'QA70 chờ kỳ'})
 expect(await row.count()).toBe(0)
 let start=Date.now();ok(await act(t,await findDoc(id),'submit','QA70 chờ kỳ'))
 await expect.soft(row).toBeVisible({timeout:30500});proof(['nhận',Date.now()-start,await row.count()])
 if(!await row.count()){await page.reload();await settle(page)}
 await banner(page,'sau gửi')
 start=Date.now();ok(await act(v,await queue(id,v),'approve','QA70 đã duyệt'))
 await expect.soft(row).toContainText(/Đang chờ Hiệu trưởng|Đang chờ HT/,{timeout:30500});proof(['lượt sau',Date.now()-start,await row.allInnerTexts()])
 expect((await queue(id,v))?.permissions.canApprove).not.toBe(true)
 ok(await act(h,await queue(id,h),'reject','QA70 trả lại kỳ'))
 const doc=await findDoc(id);expect(doc.returned).toBeTruthy();proof(doc.history.slice(-4).map(x=>[x.action,x.note,x.at]))
 }finally{ok(await setRoles(base))}
})
test('N25 NH-14 NH-16 NH-09 metadata và lịch từ file Word',async({page})=>{
 const src=await annualPage(page)
 const table=rows=>'<table>'+rows.map(row=>'<tr>'+row.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</table>'
 for(const age of ['4-5 tuổi','5-6 tuổi','không xác định']){
 const html='<html><head><meta charset="utf-8"></head><body><p>KẾ HOẠCH GIÁO DỤC NĂM HỌC 2026-2027</p><p>Độ tuổi '+age+'</p>'+table([['Lĩnh vực','Loại dòng','Mục tiêu','Nội dung','Chủ đề'],['Phát triển thể chất','Mục tiêu','QA70 học','QA70 đi bộ','TM']])+table([['STT','Tên chủ đề','Viết tắt','Lễ hội','Từ ngày','Đến ngày','Ghi chú'],['1','Trường mới','TM','Khai giảng','07/09/2026',age==='5-6 tuổi'?'04/09/2026':'18/09/2026','Ghi chú'],['2','Nghỉ Tết','','','01/02/2027','05/02/2027','']])+'</body></html>'
 await by(page,/^Lấy và nhập nội dung/).click();await page.getByRole('menuitem',{name:'Nhập file',exact:true}).click()
 const dlg=page.getByRole('dialog'),res=page.waitForResponse(r=>r.url().includes('file-preview')&&r.request().method()==='POST')
 await dlg.locator('input[type=file]').setInputFiles({name:'qa70.doc',mimeType:'application/msword',buffer:Buffer.from(html)})
 const r=await res,body=await r.json();proof([age,r.status(),JSON.stringify(body).slice(0,600)]);await settle(page);proof((await dlg.innerText()).slice(0,490))
 await dlg.getByRole('button',{name:/Hủy|Đóng/,exact:true}).last().click()
 }
 expect((await fetchPlan(src.id)).domains).toEqual(src.domains)
})
test('N26 CF-05 XF-02 NH-02 ảnh chụp sau đổi nhãn',async({page})=>{
 const path='/education-plans/config',cfg=await get(path,h),source=await currentSource()
 const {weekRows,signers}=cfg,key=cfg.domains[0].name,base={domainLabels:Object.fromEntries(cfg.domains.map(a=>[a.name,a.displayLabel||a.name])),extraDomains:[],weekRows,signers}
 const put=b=>raw(h,'PUT',path,b)
 try{ok(await put({...base,domainLabels:{...base.domainLabels,[key]:'QA70 nhãn thử'}}))
 const after=await fetchPlan(source.id);expect(after.domains.map(x=>x.rows)).toEqual(source.domains.map(x=>x.rows))
 await login(page,v);await pickYear(page,'2027-2028');await at(page,'school-year-plans/'+source.id)
 const live=(await page.locator('main').innerText()).toLowerCase().includes('qa70 nhãn thử')
 await clickAction(page,'Xuất file');const text=await page.frameLocator('iframe').last().locator('body').innerText()
 proof({before:source.domains[0].label,after:after.domains[0].label,live,print:text.toLowerCase().includes('qa70 nhãn thử')})
 }finally{ok(await put(base))}
})
test('N27 TO-13 PH-01 PH-04 PH-12 tự tạo bản rồi trả lại',async()=>{
 const y=await currentSource(),team=(await list('TEAM',t)).find(x=>x.curriculumSourcePlanId===y.id)
 const open=ok(await action(t,await fetchPlan(team.id,t),'versions'))
 const draft=await fetchPlan(open.id,t);proof([draft.id,draft.permissions]);expect(draft.permissions.canDelete).toBe(true)
 const s=newSession();ok(await action(t,draft,'start-editing',s));ok(await action(t,await fetchPlan(open.id,t),'submit',s))
 denied(await delPlan(t,await fetchPlan(open.id,t),s))
 ok(await action(v,await fetchPlan(open.id,v),'return',newSession(),'QA70 trả lại tổ'))
 const returned=await fetchPlan(open.id,t);proof([returned.status,returned.permissions.canDelete])
 denied(await delPlan(v,returned));ok(await delPlan(t,returned,s))
 const next=ok(await action(t,await fetchPlan(team.id,t),'versions'));proof(next.id)
})
test('N28 TO-07 TO-08 TO-09 TO-11 TO-13 PH-01 PH-04 thay nguồn khi tổ đang mở',async()=>{
 const x=await original(),prev=await findTeam()
 const s=newSession();ok(await action(v,x,'start-editing',s));ok(await action(v,await fetchPlan(x.id),'submit',s));ok(await action(h,await fetchPlan(x.id,h),'return',newSession(),'QA70 trả lại năm'))
 const returned=await fetchPlan(x.id);proof([returned.status,returned.permissions.canDelete]);ok(await delPlan(v,returned,s))
 const y=await currentSource(),version=ok(await action(v,y,'versions'))
 const changed=await updatePlan(v,await fetchPlan(version.id),b=>{
 const rows=b.domains[0].rows
 rows[1].contents[0].text='QA70 nội dung đã đổi'
 rows[2].contents=[{text:'QA70 dòng thay thế',themeKeys:[]}]
 rows.splice(1,0,rows.pop());b.themes[0].name='QA70 chủ đề đã đổi'
 })
 await publish(changed)
 const next=await findTeam();proof([prev.id,next.id,next.permissions.canDelete,next.curriculumSourcePlanId,next.reviewItems,next.newItems])
 expect(next.id).toBe(prev.id);expect(next.curriculumSourcePlanId).toBe(version.id);expect(next.permissions.canDelete).toBe(false)
 denied(await delPlan(t,next));expect(next.reviewItems.length).toBeGreaterThan(0)
 denied(await action(v,await fetchPlan(y.id),'versions'))
})
test('N29 TO-11 QT-13 không giữ dấu đã mất liên kết',async()=>{
 const team=await findTeam(),s=newSession(),removed=team.reviewItems.find(i=>i.reason==='SOURCE_REMOVED'),theme=team.reviewItems.find(i=>i.itemKind==='THEME')
 const where=' where content_id='+removed.itemId+' and theme_id='+theme.itemId
 expect(sql('select count(*) from edu_content_theme_ticks'+where)).toBe('0')
 ok(await action(t,team,'start-editing',s))
 sql('insert into edu_content_theme_ticks(content_id,theme_id) values('+removed.itemId+','+theme.itemId+')')
 try{for(const item of [removed,theme]){
 const z=await findTeam()
 const r=await raw(t,'POST',g+'/'+z.id+'/review/'+item.reviewItemId+'/resolve',{expectedSourcePlanId:z.curriculumSourcePlanId},editHeaders(s,z.revision))
 proof([item.itemKind,r.status,r.errorCode,r.desc]);expect.soft(r.errorCode).toBe(7212)
 expect((await findTeam()).reviewItems.find(i=>i.reviewItemId===item.reviewItemId).resolved).toBe(false)
 }}finally{sql('delete from edu_content_theme_ticks'+where);await action(t,await findTeam(),'finish-editing',s)}
})
test('N30 TO-07 TO-08 TO-09 mốc kết thúc của chủ đề',async()=>{
 const team=await findTeam(),theme=team.themes[0],key=team.reviewItems.find(i=>i.reason==='SOURCE_CHANGED'&&i.itemKind==='CONTENT').itemId
 const set=(a,b)=>sql("update edu_themes set start_date='"+a+"',end_date='"+b+"' where id="+theme.id)
 try{for(const date of ['2026-12-15','2026-12-14','2026-12-13']){
 const current=await currentSource(),x=ok(await action(v,current,'versions'))
 const version=await updatePlan(v,await fetchPlan(x.id),b=>{const r=b.domains[0].rows.find(y=>y.text==='Trẻ tự phục vụ (E2E)');r.contents[0].text='QA70 thay '+date;b.themes[0].name='Thay '+date})
 set('2026-12-01',date)
 await publish(version)
 const now=await findTeam(),item=now.reviewItems.find(i=>i.itemId===key&&i.itemKind==='CONTENT')
 proof([date,now.id,now.themes[0].endDate,item?.resolved,item?.reason])
 expect.soft(item?.resolved).toBe(date<'2026-12-14')
 }}finally{set(theme.startDate,theme.endDate)}
})
test('N31 CT-05 CT-07 CT-08 CT-09 sửa dòng và thẻ cũ',async({page})=>{
 const id='tp_6_11',x=await findDoc(id),other=await findDoc('tp_3_11'),source=await fetchPlan(2,t)
 const rows={'137':{contents:'QA70 dòng 1\nQA70 dòng 2',activities:'Hoạt động học: QA70 hát\nQA70 chưa rõ giờ'}}
 const put=async patch=>ok(await saveDoc(await findDoc(id),patch))
 try{await put({rows,activities:undefined})
 const y=await findDoc(id);proof([y.rows['137'],y.activities?.length])
 expect(y.rows['137'].contents).toBe(rows['137'].contents)
 expect((await findDoc('tp_3_11'))?.rows).toEqual(other?.rows);expect((await fetchPlan(2,t)).domains).toEqual(source.domains)
 await login(page,t);await go(page,'/education/class/6/themes/11');await settle(page)
 const main=page.locator('main');proof((await main.innerText()).split('\n').filter(x=>/QA70|chưa rõ|chưa xác định/i.test(x)).slice(0,12))
 await expect(main).toContainText('QA70 chưa rõ giờ')
 }finally{await put({rows:x.rows,activities:x.activities})}
})
test('N32 CT-06 CT-09 CT-10 CT-11 NG-05 tên hiện trên tuần và số lượt',async({page})=>{
 const x=await findDoc('tp_6_11'),w=await findDoc('wp_6_2026-12-14')
 const card={...x.activities[0],name:'QA70 tên sau cập nhật'}
 const put=async activities=>ok(await saveDoc(await findDoc(x.id),{activities}))
 const week=async p=>ok(await saveDoc(await findDoc(w.id),p))
 try{await put([card,...x.activities.slice(1)])
 await week({picks:{...w.picks,'hoc.1':[...w.picks['hoc.1'],w.picks['hoc.0'][0]],'goc.all':[w.picks['hoc.0'][0]]},grid:{hoc:{days:[{subject:'Toán',topic:'QA70 hoạt động tay'}]}}})
 await login(page,t);await go(page,'/education/class/6/themes/11');await page.getByRole('tab',{name:/^Tuần 1/}).click();await settle(page)
 const main=page.locator('main');proof((await main.innerText()).slice(0,680))
 await page.getByRole('tab',{name:/Bảng phủ MT/}).click();await settle(page)
 const rows=main.locator('tr').filter({has:page.locator('.ga-goal-code')})
 const counts=await rows.evaluateAll(es=>es.map(e=>[e.querySelector('.ga-goal-code').innerText,e.querySelectorAll('[aria-label^="Mở tuần"]').length,e.lastElementChild.innerText]))
 proof(counts);expect(counts.length).toBeGreaterThan(0)
 proof((await main.innerText()).slice(-270))
 }finally{await week({picks:w.picks,grid:w.grid});await put(x.activities)}
})
test('N33 CT-08 CT-12 CT-13 QT-13 thiếu tuần qua giao diện',async({page})=>{
 const set=value=>sql("update edu_week_plans set week_start='"+value+"' where id=(select id from edu_plan_documents where code='wp_6_2027-01-04')")
 try{set('2027-02-01')
 await login(page,t);await at(page,'theme-plans/6?hk=1');await banner(page,'trước')
 await by(page,/Gửi duyệt học kỳ/).click();await settle(page)
 const dlg=page.getByRole('dialog')
 if(await dlg.count()){proof((await dlg.innerText()).slice(-380));const send=dlg.getByRole('button',{name:/Gửi duyệt/});if(await send.count())await send.last().click()}
 await settle(page);proof((await page.locator('body').innerText()).slice(-490));proof(await labels(page))
 expect((await findDoc('sp_6_2_1')).status).toBe('DRAFT')
 }finally{set('2027-01-04')}
})
test('N34 CT-14 PH-04 QT-12 trả lại điều chỉnh kỳ và khôi phục',async({page})=>{
 const x=await findDoc(sp);ok(await act(t,x,'revise'))
 const old=await findDoc(wp)
 try{
 ok(await saveDoc(old,{picks:{}}))
 await login(page,t);await at(page,'theme-plans/6?hk=2')
 await by(page,/Gửi duyệt học kỳ/).click();await settle(page)
 const dlg=page.getByRole('dialog');if(await dlg.count())proof((await dlg.innerText()).slice(-400))
 const r=await act(t,await findDoc(sp),'submit');proof([r.status,r.errorCode,r.desc?.slice(0,200)])
 if(r.status!==200){ok(await saveDoc(await findDoc(wp),{picks:old.picks}));ok(await act(t,await findDoc(sp),'submit'))}
 ok(await act(v,await queue(sp,v),'reject','QA70 trả lại điều chỉnh kỳ'))
 const back=await findDoc(sp);expect(back.returned).toBeTruthy();denied(await act(h,back,'discard_revision'))
 }finally{const cur=await findDoc(sp);if(cur.status==='DRAFT')ok(await act(t,cur,'discard_revision'))}
 expect((await findDoc(sp)).status).toBe('APPROVED')
})
test('N35 NG-12 NG-10 hồ sơ chủ đề cuối năm chỉ có chữ',async()=>{
 const id='ds_6_20',template=await findDoc(dd)
 const weeks=(await read()).weekPlans.filter(w=>w.themeId==20&&w.classId==6)
 expect(weeks.length).toBe(3)
 for(const w of weeks){
 const days=template.days.map((z,i)=>({...z,date:new Date(Date.parse(w.weekStart)+86400000*i).toISOString().slice(0,10)}))
 const doc={...template,id:w.id.replace('wp_','dd_'),themeId:20,weekStart:w.weekStart,version:-1,dossierVersion:(await findDoc(id)).version,days,dayGoals:undefined}
 const grid={hoc:{days:days.map((_,i)=>({topic:'QA70 tay '+i,subject:'Hát'}))}}
 const result=await saveDoc(doc,{week:{grid,picks:{},aims:w.aims,cards:[]}});proof([w.weekStart,result.status,result.errorCode,result.desc]);ok(result)
 }
 const r=await act(t,await findDoc(id),'submit');proof([r.status,r.errorCode,r.desc?.slice(0,260),r.data?.details?.slice(0,2)]);denied(r);expect(r.desc).toMatch(/mục tiêu|MT/)
})
test('N36 CF-01 QT-01 CT-01 hồ sơ trùng tên qua năm và đường dẫn',async({page})=>{
 test.setTimeout(110000)
 const title='QA70 hai năm trùng tên'

 const orig=sql("select title from edu_year_plans where id=65")
 const latest=await currentSource()
 try{
 sql("update edu_year_plans set title='"+title+"' where id in (65,"+latest.id+")")
 await login(page,h)
 for(const [year,id] of [['2026-2027',1],['2027-2028',3],['2025-2026',2]]){
 await pickYear(page,year);await settle(page)
 const path='school-year-plans';await at(page,path)
 const main=page.locator('main')
 const links=await main.locator('a[href]').evaluateAll(es=>es.map(e=>e.getAttribute('href')).filter(s=>s.includes('school-year-plans')))
 proof([year,links,(await main.innerText()).includes(title)])
 const plans=(await get(g+'?schoolYearId='+id+'&planLevel=SCHOOL_YEAR',h));const selected=Array.isArray(plans)?plans:plans.items||plans.content||[]
 proof(selected.map(x=>[x.id,x.title,x.schoolYearId]));expect.soft(selected.every(x=>Number(x.schoolYearId)===id)).toBeTruthy()
 if(id!==2){const expected=id===1?65:latest.id;await at(page,path+'/'+expected);await expect.soft(main).toContainText(title,{timeout:2500})}
 for(const route of ['goals','branches','theme-plans','day-plans','plan-reviews','overdue']){
 await at(page,route);await expect(page.locator('.header__year-select option:checked')).toContainText(year.replace('-',' - '))
 if(route==='theme-plans'&&id===3)await banner(page,'lớp chưa soạn')
 }
 }
 }finally{sql("update edu_year_plans set title='"+orig+"' where id=65");sql("update edu_year_plans set title='"+latest.title+"' where id="+latest.id)}
})
test('N37 XF-02 bốn cấp tạo và bốn người xem',async()=>{
 const old=sql("select created_by from edu_plan_documents where id=40")
 try{for(const [i,creator] of [2,3,9,10].entries()){
 sql('update edu_plan_documents set created_by='+creator+' where id=40')
 for(const [j,user] of [h,v,t,t2].entries()){
 const doc=await findDoc('tp_6_13',user)
 proof([creator,j,doc?.permissions?.canExport]);if(doc)expect.soft(doc.permissions.canExport).toBe(j<=i)
 }
 }}finally{sql('update edu_plan_documents set created_by='+old+' where id=40')}
})
test('N38 CN-02 CN-03 CN-10 ghép nhánh qua tháng có tuần nghỉ',async({page})=>{
 const id='bp_6_2',base=await findDoc(id),src=await fetchPlan(2,t),other=await findDoc('bp_3_2')
 const rows=structuredClone(base.branches),parts=rows.filter(x=>x.themeId===12)
 const patch=async branches=>saveDoc(await findDoc(id),{branches,names:undefined,notes:undefined})
 const off=(a,b)=>sql("update edu_breaks set start_date='"+a+"',end_date="+(b?"'"+b+"'":"null")+" where id=3")
 try{
 off('2027-01-04','2027-01-08')
 parts[0].name='QA70 ghép tháng';parts[0].note='QA70 nghỉ giữa';parts[0].endDate='2027-01-15'
 const kept=rows.filter(x=>x.themeId!==12||x===parts[0])
 const result=await patch(kept);proof([result.status,result.errorCode,result.desc]);ok(result)
 const z=await findDoc(id);expect(z.branches.filter(x=>x.themeId===12)).toHaveLength(1)
 await login(page,t);await at(page,'branches/6')
 proof((await page.locator('main').innerText()).split('\n').filter(x=>/QA70|Nghỉ|28\/12|11\/01/i.test(x)))
 await clickAction(page,'Chỉnh sửa')
 const note=page.getByRole('textbox',{name:/Ghi chú chủ đề nhánh/}).last()
 await note.fill('QA70 phải giữ');const end=page.getByLabel(/Đến ngày chủ đề nhánh tuần/).last();await end.click()
 proof((await page.locator('button[disabled]:visible').evaluateAll(es=>es.map(e=>e.title||e.ariaLabel||e.textContent))).slice(-20));await page.keyboard.press('Escape')
 await expect(note).toHaveValue('QA70 phải giữ')
 expect((await fetchPlan(2,t)).branchTemplates).toEqual(src.branchTemplates);expect((await findDoc('bp_3_2'))?.branches).toEqual(other?.branches)
 }finally{off('2027-01-01',null);ok(await patch(base.branches))}
})
test('N39 XF-04 DG-02 ngày nghỉ và giáo án tuần cũ',async({page})=>{
 await login(page,t);await go(page,day('2026-12-28'));await page.getByRole('tab',{name:/Thứ 2/}).click()
 await clickAction(page,'Xuất file');const dlg=page.getByRole('dialog'),body=dlg.frameLocator('iframe').locator('body')
 await expect(body).toContainText(/2026/);const text=await body.innerText();proof([text.slice(0,160),text.slice(-200),text.match(/Nghỉ.{0,48}/gi)])
 expect(text).not.toContain('QA132 video')
})
test('N40 DG-01 DG-02 DG-03 hai ngày đã qua và lớp đối chứng',async({page})=>{
 const path='/classes/6/daily-assessment?date=',dates=['2026-12-14','2026-12-15']
 const x=await get(path+dates[0]);const alt=await raw(t,'GET','/classes/3/daily-assessment?date=2026-12-14')
 expect(alt.status).toBe(403)
 const w='wp_6_2026-12-14',doc=await findDoc(w)
 try{
 const p={...doc.picks,'hoc.0':[{cardId:'c137',goalIds:['137'],text:'A'},{cardId:'c244',goalIds:['137'],text:'B'}]}
 ok(await saveDoc(doc,{picks:p}));sql("update edu_plan_documents set status='APPROVED' where code='"+w+"'")
 const z=await get(path+dates[0]);proof(z.lesson?.activities.map(a=>[a.key,a.goals.map(g=>g.id)]));expect(z.lesson).not.toBeNull()
 await login(page,t);await spaGo(page,'/assessment/daily/skills');await settle(page);await banner(page,'lớp 6 sau thay đổi')
 }finally{sql("update edu_plan_documents set status='DRAFT' where code='"+w+"'");ok(await saveDoc(await findDoc(w),{picks:doc.picks}))}
 expect((await get(path+dates[0])).rows).toEqual(x.rows)
})
test('N41 CT-01 CT-08 CT-12 CT-13 CT-14 NG-10 hồ sơ mới và điều hướng thiếu',async({page})=>{
 await login(page,t);await pickYear(page,'2027-2028')
 const src=(await list('TEAM',t)).find(x=>x.ageGroupId===3&&x.status==='APPROVED')
 const tasks=await read(t,'?schoolYearId=3')
 proof([src.id,tasks.classes.map(c=>c.id),tasks.classThemePlans.length,tasks.weekPlans.length])
 await at(page,'theme-plans/22?hk=1');await banner(page,'mới');proof(await labels(page))
 const tab=page.getByRole('tab',{name:/^Tuần/}).first();if(await tab.count()){await tab.click();await settle(page);await banner(page,'tuần')}
 await pickYear(page,'2026-2027');await at(page,'day-plans/6?week=2027-02-15')
 await banner(page,'hồ sơ ngày');proof(await labels(page))
})
import {chromium} from '@playwright/test'
import {mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
test('N42 UI-01 UI-02 UI-03 zoom Chromium thật 125%',async({baseURL})=>{
 const ext=mkdtempSync(join(tmpdir(),'qa70zoom-'))
 writeFileSync(join(ext,'manifest.json'),JSON.stringify({name:'Local zoom test',version:'1.0',manifest_version:3,background:{service_worker:'zoom.js'}}))
 writeFileSync(join(ext,'zoom.js'),'chrome.runtime.onInstalled.addListener(()=>{})')
 const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,baseURL,viewport:null,args:['--window-size=1440,900','--disable-extensions-except='+ext,'--load-extension='+ext]})
 try{
 const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:5000})
 const page=ctx.pages()[0];page.setDefaultTimeout(5000);await login(page,t)
 const factor=await sw.evaluate(async()=>{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});await chrome.tabs.setZoom(tab.id,1.25);return chrome.tabs.getZoom(tab.id)})
 expect(factor).toBeCloseTo(1.25)
 for(const path of ['branches/6','theme-plans/6?hk=1','day-plans/6?week=2027-01-18']){
 await at(page,path)
 await expect(page.locator('main .ga-year-toolbar').first()).toBeVisible();await page.waitForTimeout(850)
 const info=await page.evaluate(()=>[devicePixelRatio,innerWidth,document.documentElement.scrollWidth-innerWidth,document.querySelector('.header').getBoundingClientRect().bottom,document.querySelector('main .ga-year-toolbar')?.getBoundingClientRect().top])
 proof([path,info]);expect.soft(info[0]).toBeCloseTo(1.25);expect.soft(info[2]).toBeLessThanOrEqual(1)
 const btn=page.locator('main .ga-year-toolbar button:enabled:visible').first();await btn.focus();await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab');expect.soft(await btn.evaluate(e=>e===document.activeElement)).toBeTruthy()
 const state=async()=>page.locator('main .ga-card-toggle').evaluateAll(es=>es.map(e=>e.getAttribute('aria-expanded')))
 const toggle=by(page,/Thu gọn tất cả/);if(await toggle.count()){
 const before=await state()
 await page.evaluate(()=>{window.hit70=[];for(const type of ['click','focusin','keydown'])document.addEventListener(type,e=>window.hit70.push([e.type,e.target.tagName,e.target.textContent?.slice(0,38)]),true);new MutationObserver(ms=>ms.forEach(m=>window.hit70.push([m.target.innerText?.slice(0,20),m.oldValue,m.target.ariaExpanded]))).observe(document.body,{subtree:true,attributeFilter:['aria-expanded'],attributeOldValue:true})})
 await toggle.focus();await page.keyboard.press('Enter');await page.waitForTimeout(900)
 proof(['active',await page.evaluate(()=>window.hit70.slice(-18))])
 const after=await state();proof([path,before,after,await page.evaluate(()=>document.activeElement.outerHTML.slice(0,145))])
 if(after.includes('true')){await toggle.click();await page.waitForTimeout(600);proof(['chuột',await state(),await page.evaluate(()=>window.hit70.slice(-18))])}
 expect.soft(after.filter(x=>x==='true').length).toBe(0)
 }
 expect.soft(info[3]).toEqual(info[4])
 }
 }finally{await ctx.close();unlinkSync(join(ext,'manifest.json'));unlinkSync(join(ext,'zoom.js'));rmdirSync(ext)}
})
test('N43 DK-03 CT-15 XF-03 dữ liệu phát hành thực trước V267',async({page})=>{
 sql("create table if not exists qa70_original as select id,print_snapshot from edu_plan_documents where id in (69,32)")
 try{
 for(const [id,old] of [[32,2367],[32,2371],[69,2366]]){
 sql("update edu_plan_documents set print_snapshot=(select print_snapshot from qa70_snap where id="+old+") where id="+id+" and doc_type='RELEASE'")
 const x=await get(d+'/releases/'+id)
 proof([old,id,x.members.map(a=>a.kind),sql("select md5(print_snapshot::text) from edu_plan_documents where id="+id)])
 expect(x.members.length).toBe(Number(sql("select jsonb_array_length(print_snapshot->'members') from qa70_snap where id="+old)))
 }
 await login(page,t);await go(page,'/education/theme-plans/6?hk=2');await by(page,/Bản ban hành 1\b/).click()
 const modal=page.getByRole('dialog');const frame=modal.frameLocator('iframe').locator('body');await expect(frame).toContainText('MỤC TIÊU')
 proof((await frame.innerText()).slice(0,220))
 const dl=page.waitForEvent('download');await modal.getByRole('button',{name:/Xuất Word/}).click()
 const file=await dl;proof(file.suggestedFilename());expect(await file.failure()).toBeNull()
 }finally{sql('update edu_plan_documents d set print_snapshot=b.print_snapshot from qa70_original b where b.id=d.id')}
})
test('N44 NH-09 NH-11 NH-16 QT-13 chép lịch khác năm, sửa lỗi tại ô',async({page})=>{
 const src=await currentSource()
 const x=ok(await action(v,src,'versions'))
 const plan=await annualPage(page)
 const trigger=page.getByLabel('Từ ngày chủ đề 2',{exact:true}).first()
 const type=async value=>{await trigger.click();const inp=page.getByLabel('Gõ Từ ngày chủ đề 2',{exact:true});await inp.fill(value);await inp.press('Enter');await page.waitForTimeout(300)}
 await type('21/09/2027')
 proof([await trigger.innerText(),await trigger.evaluate(e=>e.closest('td').innerText)])
 if(await page.locator('.ga-cal').count())await page.keyboard.press('Escape')
 await type('20/09/2027')
 proof([await trigger.innerText(),await trigger.evaluate(e=>e.closest('td').innerText)])
 if(await page.locator('.ga-cal').count())await page.keyboard.press('Escape')
 await by(page,/Lấy chủ đề từ kế hoạch có sẵn/).click()
 const dlg=page.getByRole('dialog');const year=page.locator('#imt-year')
 const options=await year.locator('option').evaluateAll(es=>es.map(e=>e.value));proof(options)
 await year.selectOption(options.find(x=>x.includes('2026')&&x.includes('2027')));await settle(page)
 proof((await dlg.innerText()).slice(0,540));const cb=dlg.getByRole('checkbox',{disabled:false})
 expect(await cb.count()).toBeGreaterThan(0);await cb.first().check();await dlg.getByRole('button',{name:/Thêm .*dòng|Thêm dòng/}).last().click();await settle(page)
 if(await dlg.count()){proof((await dlg.last().innerText()).slice(-260));const c=dlg.last().locator('button.btn--primary');if(await c.count())await c.last().click()}
 await settle(page);proof((await page.locator('main').innerText()).slice(-480))
 expect((await fetchPlan(plan.id)).themes).toEqual(plan.themes)
})
test('N45 CN-03 QT-13 ngày không hợp lệ phải giữ ghi chú và lịch',async({page})=>{
 await login(page,t);await at(page,'branches/6');await clickAction(page,'Chỉnh sửa')
 const field=page.getByRole('textbox',{name:/^Ghi chú chủ đề nhánh/}).last()
 await field.fill('QA70 bản chưa lưu')
 const trigger=page.getByLabel(/Từ ngày chủ đề nhánh tuần/).last(),old=await trigger.innerText()
 for(const value of ['01/03/2026','25/05/2027','10/05/2027']){
 await trigger.click();const inp=page.locator('.ga-cal input');await inp.fill(value);await inp.press('Enter');await page.waitForTimeout(250)
 proof([value,old,await trigger.innerText(),await page.locator('.field__error:visible,[role=alert]:visible').allInnerTexts()])
 await page.keyboard.press('Escape');await expect(field).toHaveValue('QA70 bản chưa lưu')
 }
 expect(JSON.stringify(await findDoc('bp_6_2'))).not.toContain('QA70 bản chưa lưu')
})
test('N46 CT-02 CT-03 CT-08 CT-12 CT-13 CT-01 lớp mới chưa từng soạn',async({page})=>{
 await login(page,t);await pickYear(page,'2027-2028');await at(page,'theme-plans')
 const main=page.locator('main');await expect(main).toContainText('Học kỳ')
 proof((await main.innerText()).slice(0,500))
 const row=main.locator('tr').filter({hasText:'Học kỳ 1'}).first()
 proof(await row.evaluate(e=>e.outerHTML.slice(0,350)));await row.click();await settle(page)
 proof([new URL(page.url()).pathname,(await main.innerText()).slice(0,400),await labels(page)])
 const week=page.getByRole('tab',{name:/^Tuần/}).first()
 if(await week.count()){await week.click();await settle(page);await banner(page,'tuần')}
})
const clockDay=date=>({'X-Dev-Now':date+'T10:00:00+07:00'})
const sheet70=async (date,now=date,cls=6,user=t)=>raw(user,'GET','/classes/'+cls+'/daily-assessment?date='+date,undefined,clockDay(now))
test('N47 DG-01 DG-02 NG-08 giờ học của hai ngày và lớp khác',async({page})=>{
 for(const date of ['2027-01-18','2027-01-19']){
 const x=ok(await sheet70(date));const goals=x.lesson.activities[0].goals.map(g=>g.id);proof([date,goals]);expect(goals).toContain(166)
 const other=await sheet70(date,date,3,h);proof(['lớp 3',other.status,other.errorCode,other.data?.lesson?.activities?.length]);if(other.status===200)expect(other.data.lesson).toBeNull()
 }
 const holiday=await sheet70('2027-01-01');proof(['nghỉ',holiday.status,holiday.errorCode]);denied(holiday)
 try{
 sql("update staff_assignments set user_id=10 where id=11 and user_id=20 and classroom_id=3")
 await login(page,t2);await spaGo(page,'/assessment/daily/skills');await settle(page)
 proof((await page.locator('body').innerText()).slice(-300))
 proof(await page.locator('main select').allTextContents())
 const sel=page.locator('main select').filter({has:page.locator('option[value="3"]')})
 if(await sel.count())await sel.first().selectOption('3')
 await settle(page);proof((await page.locator('main').last().innerText()).slice(0,200));expect((await sheet70('2027-01-18','2027-01-18',3,t2)).status).toBe(200)
 }finally{sql("update staff_assignments set user_id=20 where id=11 and user_id=10 and classroom_id=3")}
})
test('N48 DG-03 NG-08 NG-05 kết quả chấm qua bản điều chỉnh thật',async({page})=>{
 const date='2027-01-18'
 sql("insert into attendance_records(child_id,classroom_id,campus_id,date,recorded_by,recorded_at,status,meals) select child_id,6,campus_id,'2027-01-18',9,now(),'PRESENT',meals from attendance_records where classroom_id=6 and date='2026-12-11' and child_id in (42,43) on conflict do nothing")
 const before=ok(await sheet70(date));proof([before.rows.length,before.lesson.activities.map(x=>x.key)])
 const mark=await raw(t,'PUT','/classes/6/daily-assessment/skills',{date,entries:[{childId:42,activities:[{key:'hoc',goalsMet:[139],goalsEffort:[],goalsNotMet:[]}]}]},clockDay(date))
 ok(mark)
 const recorded=ok(await sheet70(date)).rows.find(x=>x.childId===42)
 expect(recorded.skillsRecorded).toBeTruthy()
 const x=await findDoc(ds)
 if(x.status==='APPROVED')ok(await act(t,x,'revise'))
 const doc=await findDoc(dd),week=structuredClone(doc.week),prior=structuredClone(doc.days)
 week.picks['hoc.0']=[...week.picks['hoc.0'],week.picks['hoc.1'][0]]
 week.base={grid:{},picks:{},unlinked:{},corners:[]}
 ok(await saveDoc(doc,{week}))
 await lessonPage(page,t);await page.getByRole('tab',{name:'Kế hoạch tuần'}).click();await settle(page)
 proof(['cảnh báo',(await page.locator('main').innerText()).includes('Bản theo kỳ đã đổi')])
 const sent=await act(t,await findDoc(ds),'submit');proof([sent.status,sent.errorCode,sent.desc]);ok(sent)
 ok(await act(v,await queue(ds,v),'approve'))
 const after=ok(await sheet70(date,'2027-01-19')),checked=after.rows.find(x=>x.childId===42)
 proof([recorded.activities,checked.activities,after.lesson.activities[0].goals.map(g=>g.id)])
 expect(checked.skillsRecorded).toBe(true);expect(JSON.stringify(checked.activities)).toContain('139')
 expect((await findDoc(dd)).days).toEqual(prior)
})
test('N49 PH-07 PH-08 PH-12 mốc hạn hồ sơ bằng đồng hồ dev',async()=>{
 for(const [id,day] of [['ds_6_14','2027-02-15'],['sp_6_2_1','2026-12-24'],['ds_6_13','2027-01-18']]){
 for(const delta of [-1,0,1]){
 const date=new Date(Date.parse(day)+delta*86400000).toISOString().slice(0,10)
 const res=ok(await raw(t,'GET',d+'?schoolYearId=1',undefined,clockDay(date)))
 const cur=Object.values(res).filter(Array.isArray).flat().find(x=>x.id===id)
 proof([date,id,cur?.status,cur?.deadlineState,cur?.canRevise])
 if(cur.status==='APPROVED')expect.soft(cur.canRevise).toBe(delta<0)
 else expect.soft(cur.deadlineState==='OVERDUE').toBe(delta>=0)
 }
 }
})
test('N50 PH-08 phát hành trực tiếp khi tới hạn',async()=>{
 const base=await roles(),old=await original()
 try{ok(await setRoles(policy(base,'SCHOOL_YEAR_PLAN',[P],[])))
 const y=await fetchPlan(old.id,h);proof([y.permissions,y.timeLock])
 const s=newSession(),date='2027-09-01'
 const r=await raw(h,'POST',g+'/'+y.id+'/principal-publish',{note:'QA70 quá hạn'},{...editHeaders(s,y.revision),...clockDay(date)})
 proof([r.status,r.errorCode,r.desc]);denied(r)
 expect((await fetchPlan(y.id,h)).status).toBe('DRAFT')
 }finally{ok(await setRoles(base))}
})
test('N51 NG-10 QT-13 nhảy các tuần còn thiếu trên hồ sơ ba tuần',async({page})=>{
 const docs=(await read()).dayPlans.filter(x=>x.themeId==20&&x.classId==6)
 expect(docs.length).toBe(3)
 try{for(const doc of docs){
 const days=structuredClone(doc.days);days[0].sections.goc={aims:'',prep:'',rows:[]}
 ok(await saveDoc(await findDoc(doc.id),{days}))
 }
 const missing=await act(t,await findDoc('ds_6_20'),'submit');proof([missing.errorCode,missing.data?.details]);expect(missing.errorCode).toBe(7390)
 await login(page,t);await go(page,day('2027-05-10'));await clickAction(page,'Gửi duyệt')
 await page.getByRole('dialog').getByRole('button',{name:'Gửi duyệt',exact:true}).click();await settle(page)
 if(await page.getByRole('dialog').count())await page.keyboard.press('Escape')
 const links=page.locator('main a').filter({hasText:/^Tuần [123]$/});proof(await links.evaluateAll(es=>es.map(e=>e.getAttribute('href'))))
 proof((await page.locator('main').innerText()).slice(0,680))
 for(const i of [1,2,0]){
 const link=links.nth(i);if(!await link.count())break
 const path=await link.getAttribute('href');await link.click();await settle(page);expect(page.url()).toContain(path)
 }
 }finally{for(const x of docs)ok(await saveDoc(await findDoc(x.id),{days:x.days}))}
})
test('N52 PH-14 QT-12 chuông thông báo và hàng đợi thư',async({page})=>{
 for(const [role,user] of [['HT',h],['PHT',v],['TT',t],['GV',t2]]){
 const items=(await get('/me/notifications?limit=100',user)).items.filter(x=>x.type?.startsWith('EDU_')&&x.createdAt.includes('2026-12-14'))
 proof([role,items.slice(0,12).map(x=>[x.type,x.link])])
 }
 proof(sql("select n.type,count(*),count(e.notification_id) from notifications n left join notification_email_deliveries e on e.notification_id=n.id where n.type like 'EDU%' and n.created_at::date='2026-12-14' group by n.type"))
 await login(page,t);const bell=by(page,/thông báo/i);if(await bell.count()){await bell.click();await settle(page);proof((await page.locator('body').innerText()).split('\n').filter(x=>/hạn|kế hoạch|duyệt/i.test(x)).slice(-15))}
})
test('N53 NH-10 NH-11 NH-04 kéo rồi lưu, kiểm sau mở lại',async({page})=>{
 const src=await annualPage(page)
 const abbr=page.getByLabel('Viết tắt chủ đề 2',{exact:true})
 await abbr.fill('CT0');await abbr.blur();await expect(abbr).toHaveAttribute('aria-invalid','true')
 await abbr.fill('QA70');await abbr.blur();await expect(abbr).not.toHaveAttribute('aria-invalid','true')
 const first=page.getByLabel('Nhãn mục tiêu 1',{exact:true}),second=page.getByLabel('Nhãn mục tiêu 2',{exact:true})
 await first.fill('QA03');await first.blur();await drag(page,page.locator('.ga-goal-label-fill').first(),second)
 await expect(second).toHaveValue('QA04')
 const response=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().endsWith('/goals/'+src.id),{timeout:6000})
 await page.keyboard.press('Control+s');expect((await response).status()).toBe(200)
 const after=await fetchPlan(src.id);proof([after.themes[1].abbr,after.domains[0].rows.map(x=>x.displayLabel)])
 expect(after.themes[1].abbr).toBe('QA70');expect(after.domains[0].rows.some(r=>r.displayLabel==='QA04')).toBeTruthy()
})
test('N54 PH-01 PH-12 TO-15 CT-01 nguồn cũ, quyền tạo bản',async({page})=>{
 const versions=(await list('TEAM',t)).filter(x=>x.ageGroupId===3)
 proof(versions.map(y=>[y.id,y.status,y.current]))
 const old=versions.find(x=>x.status==='APPROVED')
 denied(await action(t,await fetchPlan(old.id,t),'versions'))
 await login(page,t);await pickYear(page,'2027-2028');await at(page,'goals/'+old.id)
 await expect(page.locator('main')).not.toContainText(/lấy dấu tích.*năm trước/i);proof(await labels(page))
})
test('N55 CT-07 CT-09 CT-06 dòng chưa rõ và thẻ khác',async({page})=>{
 const base=await findDoc('tp_6_11'),week=await findDoc('wp_6_2026-12-14')
 const card={id:'unknown70',slot:'',name:'Vận động mới',goalIds:['137'],contentRefs:[],legacy:true}
 try{
 const result=await saveDoc(base,{activities:[...base.activities,card]});proof([result.status,result.errorCode,result.desc])
 const grid={hoc:{days:[{topic:'Nội dung không gắn',subject:'Khác'}]},chieu:{days:['QA70 nhập tay','','','','']}}
 ok(await saveDoc(await findDoc(week.id),{grid}))
 await login(page,t);await go(page,'/education/class/6/themes/11');await clickAction(page,'Chỉnh sửa')
 proof((await page.locator('main').innerText()).split('\n').filter(x=>/chưa rõ|Vận động mới/i.test(x)))
 await page.getByRole('tab',{name:/^Tuần 1/}).click();await settle(page)
 proof((await page.locator('main').innerText()).split('\n').filter(x=>/chưa gắn|gõ tay|khác|gắn MT/i.test(x)).slice(0,10))
 }finally{ok(await saveDoc(await findDoc(week.id),{grid:week.grid}));ok(await saveDoc(await findDoc(base.id),{activities:base.activities}))}
})
test('N56 NH-09 EDU-43 chọn áp dụng gợi ý, giữ ngày khi chưa bấm',async({page})=>{
 const src=await annualPage(page)
 const open=async()=>{await by(page,/Lấy chủ đề từ kế hoạch có sẵn/).click();await page.locator('#imt-year').selectOption('2026 – 2027');await settle(page)}
 await open()
 const dlg=page.getByRole('dialog'),cb=dlg.getByRole('checkbox',{disabled:false})
 await cb.first().check();await dlg.getByRole('button',{name:/Thêm .*dòng|Thêm dòng/}).last().click();await settle(page)
 const start=page.getByLabel('Từ ngày chủ đề 10',{exact:true}),end=page.getByLabel('Đến ngày chủ đề 10',{exact:true})
 await expect(start).toHaveText('14/12/2026');await expect(end).toHaveText('25/12/2026')
 const cell=start.locator('xpath=ancestor::td[1]');proof(await cell.innerText())
 await cell.getByRole('button',{name:'Áp dụng',exact:true}).click()
 proof([await start.innerText(),await end.innerText()]);await expect(start).toHaveText('13/12/2027');await expect(end).toHaveText('24/12/2027')
 await open();await expect(dlg.locator('tr').filter({hasText:'Gia đình'}).first()).toContainText('Đã có')
 expect((await fetchPlan(src.id)).themes).toEqual(src.themes)
})
test('N57 CT-12 CT-13 CT-08 QT-13 tiến độ và liên kết thật trên học kỳ',async({page})=>{
 const set=value=>sql("update edu_week_plans set week_start='"+value+"' where id=(select id from edu_plan_documents where code='wp_6_2027-01-04')")
 try{set('2027-02-01')
 await login(page,t);await at(page,'theme-plans/6?hk=1');await expect(page.locator('main')).not.toContainText('Tiến độ học kỳ')
 await by(page,/Gửi duyệt học kỳ/).click();await settle(page)
 const dlg=page.getByRole('dialog')
 if(await dlg.count()){const send=dlg.getByRole('button',{name:/Gửi duyệt/});if(await send.count())await send.last().click()}
 await settle(page)
 const rows=page.locator('main tr').filter({hasText:/Thiếu/})
 proof([await rows.allInnerTexts(),await rows.locator('a').evaluateAll(es=>es.map(e=>e.getAttribute('href')))])
 const info=await page.locator('main').innerText();proof(info.slice(0,810))
 const status=page.locator('.ga-plan-error-summary:visible,.field__error:visible,.text-success:visible')
 proof(await status.evaluateAll(es=>es.map(e=>[e.innerText.slice(0,60),getComputedStyle(e).color]).slice(0,14)))
 if(await rows.locator('a').count()){await rows.locator('a').first().click();await settle(page);await banner(page,'đích')}
 }finally{set('2027-01-04')}
})
test('N58 CT-14 NG-12 phục hồi liên kết cuối năm sau khi chặn',async()=>{
 const id='ds_6_20',docs=(await read()).dayPlans.filter(y=>y.classId==6&&y.themeId==20)
 const root=await findDoc(id);expect(root.status).toBe('DRAFT')
 const first=await act(t,root,'submit');proof([first.status,first.errorCode]);denied(first)
 for(const doc of docs){const w=await findDoc(doc.id.replace('dd_','wp_'));ok(await saveDoc(await findDoc(doc.id),{week:{...doc.week,picks:w.picks}}))}
 const r=await act(t,await findDoc(id),'submit');proof([r.status,r.errorCode,r.desc?.slice(0,250)])
 if(r.status===200)ok(await act(v,await queue(id,v),'reject','QA70 bổ sung lại'))
 else expect(r.desc).toMatch(/mục tiêu/)
})
test('N59 QT-01 PH-04 vai trò ở bốn trạng thái',async({page})=>{
 const draft=await original()
 const testAccess=async phase=>{
 const z=await fetchPlan(draft.id,v)
 const log=[]
 for(const [role,u] of [['GV',t2],['TT',t],['HT',h],['PHT',v]]){
 const r=await raw(u,'GET',g+'/'+draft.id);log.push([role,r.status,r.data?.permissions?.canEdit,r.data?.permissions?.canApprove])
 if(u===t||u===t2)denied(r)
 }
 proof([phase,z.status,log])
 await at(page,'school-year-plans/'+draft.id);await settle(page)
 const text=await page.locator('main').last().innerText();proof([phase,text.slice(0,110)])
 expect(text).not.toContain('QA70 chủ đề đã đổi')
 }
 await login(page,t);await pickYear(page,'2027-2028');await testAccess('nháp')
 const s=newSession();ok(await action(v,draft,'start-editing',s));ok(await action(v,await fetchPlan(draft.id),'submit',s));await testAccess('chờ')
 ok(await action(h,await fetchPlan(draft.id,h),'return',newSession(),'QA70 trả lại năm'))
 await testAccess('trả lại')
 const issued=await currentSource();await at(page,'school-year-plans/'+issued.id);await expect(page.locator('main th').first()).toBeVisible()
})
test('N60 UI-02 UI-03 kiểm Thu gọn tất cả theo từng màn',async({page})=>{
 test.setTimeout(90000)
 await login(page,t)
 for(const width of [1440,1139]){
 await page.setViewportSize({width,height:860})
 for(const path of ['theme-plans/6?hk=1','day-plans/6?week=2027-01-18']){
 await at(page,path);await expect(page.locator('main .ga-card-toggle').first()).toBeVisible();await page.waitForTimeout(600)
 const snap=()=>page.locator('main .ga-card-toggle').evaluateAll(es=>es.map(e=>[e.innerText.slice(0,23),e.ariaExpanded]))
 const btn=by(page,/Thu gọn tất cả/),state=await snap()
 const actions=async()=>page.locator('main .ga-year-toolbar').evaluate(e=>[e.dataset.compact,e.querySelectorAll('button').length,e.closest('.ga-page')?.querySelectorAll('.ga-card-toggle').length,e.innerText.slice(0,90)])
 proof([width,path,state,await actions()])
 if(!await btn.count()){const more=page.locator('.responsive-toolbar__trigger:visible').first();if(await more.count())await more.click()}
 if(!await btn.count()){proof(['ẩn',width,path]);continue}
 await btn.click();await page.waitForTimeout(550)
 const closed=await snap();proof([width,path,'sau bấm',closed,await actions()])
 if(closed.some(x=>x[1]==='true')){
 await page.locator('main .ga-card-toggle').first().click();await page.waitForTimeout(400);proof(['từng thẻ',await snap()])
 }
 expect.soft(closed.every(x=>x[1]==='false'),path+' '+width).toBe(true)
 }
 }
})
test('N61 CF-05 EDU-11 đối chiếu tên trên phiên bản đã ban hành',async({page})=>{
 const path='/education-plans/config',cfg=await get(path,h),source=await currentSource(),key=cfg.domains[0].name
 const base={domainLabels:Object.fromEntries(cfg.domains.map(a=>[a.name,a.displayLabel||a.name])),extraDomains:[],weekRows:cfg.weekRows,signers:cfg.signers}
 const marker='QA70 nhãn sau ban hành',before=source.domains[0].label
 try{
 ok(await raw(h,'PUT',path,{...base,domainLabels:{...base.domainLabels,[key]:marker}}))
 const after=await fetchPlan(source.id)
 await login(page,v);await pickYear(page,'2027-2028');await at(page,'school-year-plans/'+source.id)
 await expect(page.locator('main th').first()).toBeVisible()
 const view=(await page.locator('main').innerText()).toLowerCase()
 await clickAction(page,'Xuất file');const body=page.getByRole('dialog').frameLocator('iframe').locator('body')
 await expect(body).toContainText(/mục tiêu/i)
 const doc=(await body.innerText()).toLowerCase()
 proof([source.id,source.status,before,after.domains[0].label,view.includes(marker.toLowerCase()),doc.includes(marker.toLowerCase())])
 expect.soft(after.domains[0].label).toBe(before)
 expect.soft(view.includes(marker.toLowerCase())).toBe(false);expect.soft(doc.includes(marker.toLowerCase())).toBe(false)
 }finally{ok(await raw(h,'PUT',path,base));expect((await fetchPlan(source.id)).domains[0].label).toBe(before)}
})
test('N62 CT-12 CT-13 CT-14 gắn lại sau cảnh báo và bỏ tuần nghỉ',async({page})=>{
 const id='sp_6_2_1',start='2027-01-04'
 const before=await findDoc(id);expect(before.missing.some(x=>x.weekStart===start)).toBeTruthy()
 const off=(a,b)=>sql("update edu_breaks set start_date='"+a+"',end_date="+(b?"'"+b+"'":"null")+" where id=3")
 try{
 off(start,'2027-01-08')
 const r=await act(t,await findDoc(id),'submit')
 proof([r.status,r.errorCode,r.desc,r.data?.details]);if(r.status===200)ok(await act(v,await queue(id,v),'reject','QA70 phục hồi kỳ'))
 expect.soft((r.data?.details||[]).some(x=>x.weekStart===start)).toBe(false)
 }finally{off('2027-01-01',null)}
 const pack=await findDoc(id);proof(pack.missing)
 await login(page,t);await at(page,'theme-plans/6?hk=1')
 await expect(page.locator('main')).not.toContainText('Tiến độ học kỳ 1')
})
test('N63 HL-02 NH-02 TO-15 CT-15 vị trí công cụ theo loại hồ sơ',async({page})=>{
 await login(page,t)
 for(const path of ['branches/6','theme-plans/6?hk=1','day-plans/6?week=2027-02-15','goals/2','school-year-plans/1']){
 await at(page,path);await settle(page)
 const cols=await page.locator('main th:visible').allInnerTexts()
 const mediaButtons=await page.getByRole('button',{name:/Thêm học liệu/}).count()
 proof([path,cols.slice(0,16),mediaButtons])
 if(!path.includes('day-plans'))expect(mediaButtons).toBe(0)
 }
})

test('N64 UI-02 zoom Chromium thật 125%',async({baseURL})=>{
 const ext=mkdtempSync(join(tmpdir(),'qa70zoom-'))
 writeFileSync(join(ext,'manifest.json'),JSON.stringify({name:'Local zoom test',version:'1.0',manifest_version:3,background:{service_worker:'zoom.js'}}))
 writeFileSync(join(ext,'zoom.js'),'chrome.runtime.onInstalled.addListener(()=>{})')
 const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,baseURL,viewport:null,args:['--window-size=1440,900','--disable-extensions-except='+ext,'--load-extension='+ext]})
 try{
 const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:5000})
 const page=ctx.pages()[0];page.setDefaultTimeout(5000);await login(page,t)
 const factor=await sw.evaluate(async()=>{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});await chrome.tabs.setZoom(tab.id,1.25);return chrome.tabs.getZoom(tab.id)})
 expect(factor).toBeCloseTo(1.25)
 for(const path of ['theme-plans/6?hk=1']){
 await at(page,path)
 await expect(page.locator('main .ga-year-toolbar').first()).toBeVisible();await page.waitForTimeout(850)
 const info=await page.evaluate(()=>[devicePixelRatio,innerWidth,document.documentElement.scrollWidth-innerWidth,document.querySelector('.header').getBoundingClientRect().bottom,document.querySelector('main .ga-year-toolbar')?.getBoundingClientRect().top])
 proof([path,info]);expect.soft(info[0]).toBeCloseTo(1.25);expect.soft(info[2]).toBeLessThanOrEqual(1)
 const btn=page.locator('main .ga-year-toolbar button:visible').filter({hasText:'Thu gọn tất cả'}).first()
 await expect(btn).toBeVisible()
 const cards=page.locator('main .ga-card-toggle[aria-expanded=true]')
 expect(await cards.count()).toBeGreaterThan(0)
 await btn.press('Enter')
 await expect(cards).toHaveCount(0)
 } }finally{await ctx.close();unlinkSync(join(ext,'manifest.json'));unlinkSync(join(ext,'zoom.js'));rmdirSync(ext)}
})
test('N65 CT-03 quay lại khi đang sửa chủ đề',async({page})=>{
 await login(page,t);await at(page,'theme-plans');await at(page,'theme-plans/6?hk=1');await clickAction(page,'Chỉnh sửa')
 const field=page.locator('main textarea:visible').first()
 await field.fill('QA70 Back');await page.goBack()
 const dlg=page.getByRole('dialog');await expect(dlg).toBeVisible();proof((await dlg.innerText()).slice(0,180))
 await page.keyboard.press('Escape');await expect(field).toHaveValue('QA70 Back')
})

test('N66 UI-02 đối chứng zoom Chromium thật 125%',async({baseURL})=>{
 const ext=mkdtempSync(join(tmpdir(),'qa70zoom-'))
 writeFileSync(join(ext,'manifest.json'),JSON.stringify({name:'Local zoom test',version:'1.0',manifest_version:3,background:{service_worker:'zoom.js'}}))
 writeFileSync(join(ext,'zoom.js'),'chrome.runtime.onInstalled.addListener(()=>{})')
 const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:true,baseURL,viewport:null,args:['--window-size=1440,900','--disable-extensions-except='+ext,'--load-extension='+ext]})
 try{
 const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:5000})
 const page=ctx.pages()[0];page.setDefaultTimeout(5000);await login(page,t)
 const factor=await sw.evaluate(async()=>{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});await chrome.tabs.setZoom(tab.id,1.25);return chrome.tabs.getZoom(tab.id)})
 expect(factor).toBeCloseTo(1.25)
 for(const path of ['theme-plans/6?hk=1']){
 await at(page,path)
 await expect(page.locator('main .ga-year-toolbar').first()).toBeVisible();await page.waitForTimeout(850)
 const info=await page.evaluate(()=>[devicePixelRatio,innerWidth,document.documentElement.scrollWidth-innerWidth,document.querySelector('.header').getBoundingClientRect().bottom,document.querySelector('main .ga-year-toolbar')?.getBoundingClientRect().top])
 proof([path,info]);expect.soft(info[0]).toBeCloseTo(1.25);expect.soft(info[2]).toBeLessThanOrEqual(1)
 const btn=page.locator('main .ga-year-toolbar button:visible').filter({hasText:'Thu gọn tất cả'}).first()
 await expect(btn).toBeVisible()
 const cards=page.locator('main .ga-card-toggle[aria-expanded=true]')
 expect(await cards.count()).toBeGreaterThan(0)
  for(const z of [1,1.25]){
 await sw.evaluate(async z=>{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});await chrome.tabs.setZoom(tab.id,z)},z)
 await page.reload();await expect(btn).toBeVisible();await page.waitForTimeout(900)
 await btn.evaluate(el=>{el.dataset.n='0';el.addEventListener('click',()=>el.dataset.n++)})
 await btn.press('Enter');await page.waitForTimeout(750)
 proof([z,await cards.count(),await page.evaluate(()=>[devicePixelRatio,document.activeElement.innerText.slice(0,50),document.querySelector('[data-n]')?.dataset.n,document.querySelectorAll('[inert]').length])])
 if(await cards.count()){await btn.click();await page.waitForTimeout(600);proof(['click',z,await cards.count()])}
 }
 await expect(cards).toHaveCount(0)
 } }finally{await ctx.close();unlinkSync(join(ext,'manifest.json'));unlinkSync(join(ext,'zoom.js'));rmdirSync(ext)}
})
test('N67 UI-02 Enter và focus trong trình duyệt thường',async({page})=>{
 await login(page,t);await at(page,'theme-plans/6?hk=1')
 const btn=by(page,/Thu gọn tất cả/);await expect(btn).toBeVisible();await page.waitForTimeout(800)
 await btn.press('Enter');await expect(page.locator('main .ga-card-toggle[aria-expanded=true]')).toHaveCount(0)
 await expect(by(page,/Mở rộng tất cả/)).toBeFocused()
})
test('N68 CT-06 kiểm tên trong mỗi ô đã chọn',async({page})=>{
 const x=await findDoc('tp_6_11'),w=await findDoc('wp_6_2026-12-14'),pick=w.picks['hoc.0'][0]
 const put=async activities=>ok(await saveDoc(await findDoc(x.id),{activities}))
 proof([Object.keys(pick),pick.cardId,pick.id,x.activities.map(a=>a.id)])
 const changed=x.activities.map(a=>String(a.id)===String(pick.cardId??pick.id)?{...a,name:'QA70 renamed'}:a)
 expect(changed).not.toEqual(x.activities)
 try{await put(changed)
 await login(page,t);await go(page,'/education/class/6/themes/11');await page.getByRole('tab',{name:/^Tuần 1/}).click();await page.waitForTimeout(1500)
 const rows=page.locator('main tr').filter({hasText:/Hoạt động học/})
 proof(await rows.evaluateAll(es=>es.map(e=>[e.innerText.slice(0,250),[...e.querySelectorAll('[title]')].map(x=>x.title).slice(0,10)])))
 proof(await page.locator('main [title*="QA70 renamed"]').count())
 }finally{await put(x.activities)}
})

test('N69 NH-16 áp dụng metadata và lịch từ file Word',async({page})=>{
 const src=await annualPage(page)
 const table=rows=>'<table>'+rows.map(row=>'<tr>'+row.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</table>'
 for(const age of ['4-5 tuổi']){
 const html='<html><head><meta charset="utf-8"></head><body><p>KẾ HOẠCH GIÁO DỤC NĂM HỌC 2026-2027</p><p>Độ tuổi '+age+'</p>'+table([['Lĩnh vực','Loại dòng','Mục tiêu','Nội dung','Chủ đề'],['Phát triển thể chất','Mục tiêu','QA70 học','QA70 đi bộ','TM']])+table([['STT','Tên chủ đề','Viết tắt','Lễ hội','Từ ngày','Đến ngày','Ghi chú'],['1','Trường mới','TM','Khai giảng','07/09/2026','04/09/2026','Ghi chú'],['2','Nghỉ Tết','','','01/02/2027','05/02/2027','']])+'</body></html>'
 await by(page,/^Lấy và nhập nội dung/).click();await page.getByRole('menuitem',{name:'Nhập file',exact:true}).click()
 const dlg=page.getByRole('dialog'),res=page.waitForResponse(r=>r.url().includes('file-preview')&&r.request().method()==='POST')
 await dlg.locator('input[type=file]').setInputFiles({name:'qa70.doc',mimeType:'application/msword',buffer:Buffer.from(html)})
 const r=await res,body=await r.json();proof([age,r.status(),JSON.stringify(body).slice(0,600)]);await settle(page);proof((await dlg.innerText()).slice(0,490))
  proof((await dlg.innerText()).slice(-420))
 const apply=dlg.getByRole('button',{name:/Áp dụng vào kế hoạch/})
 if(await apply.isEnabled()){await apply.click();await settle(page);proof([await labels(page),(await page.locator('body').innerText()).slice(-370)])
 const d2=page.getByRole('dialog');if(await d2.count()){proof(await d2.innerText());await d2.getByRole('button').last().click();await settle(page)}
 proof(await page.locator('main tr').filter({has:page.locator('input')}).allInnerTexts().then(a=>a.slice(0,4)))
 }else proof('disabled')
 }
 expect((await fetchPlan(src.id)).domains).toEqual(src.domains)
})
test('N70 CT-12 CT-14 bổ sung đủ tuần khi đang mở',async({page})=>{
 test.setTimeout(80000)
 await login(page,t);await at(page,'theme-plans/6?hk=1')
 await by(page,/Gửi duyệt học kỳ/).click();await settle(page)
 const dlg=page.getByRole('dialog');if(await dlg.count()){const send=dlg.getByRole('button',{name:/Gửi duyệt/});if(await send.count())await send.last().click()}
 const pack=()=>findDoc('sp_6_2_1'),template=await findDoc('wp_6_2026-12-28')
 const rows=page.locator('main tr').filter({hasText:/Thiếu kế hoạch tuần/})
 await expect(rows).toHaveCount((await pack()).missing.length)
 for(const item of (await pack()).missing){
 const weekStart=item.weekStart,id='wp_6_'+weekStart
 expect(['2027-01-04','2027-01-11']).toContain(weekStart)
 const doc={...template,id,weekStart,version:-1,dossierVersion:(await pack()).version}
 const res=await saveDoc(doc);proof([id,res.status,res.desc]);ok(res)
 const left=(await pack()).missing;proof(left)
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await expect.soft(rows).toHaveCount(left.length,{timeout:22500})
 }
 expect((await pack()).missing).toEqual([])
 await expect(page.locator('main')).not.toContainText('Tiến độ học kỳ')
})

test('N71 NH-16 áp dụng metadata và lịch từ file Word',async({page})=>{
 const src=await annualPage(page)
 const table=rows=>'<table>'+rows.map(row=>'<tr>'+row.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</table>'
 for(const age of ['4-5 tuổi']){
 const html='<html><head><meta charset="utf-8"></head><body><p>KẾ HOẠCH GIÁO DỤC NĂM HỌC 2026-2027</p><p>Độ tuổi '+age+'</p>'+table([['Lĩnh vực','Loại dòng','Mục tiêu','Nội dung','Chủ đề'],['Phát triển thể chất','Mục tiêu','QA70 học','QA70 đi bộ','TM']])+table([['STT','Tên chủ đề','Viết tắt','Lễ hội','Từ ngày','Đến ngày','Ghi chú'],['1','Trường mới','TM','Khai giảng','07/09/2026','18/09/2026','Ghi chú'],['2','Nghỉ Tết','','','01/02/2027','05/02/2027','']])+'</body></html>'
 await by(page,/^Lấy và nhập nội dung/).click();await page.getByRole('menuitem',{name:'Nhập file',exact:true}).click()
 const dlg=page.getByRole('dialog'),res=page.waitForResponse(r=>r.url().includes('file-preview')&&r.request().method()==='POST')
 await dlg.locator('input[type=file]').setInputFiles({name:'qa70.doc',mimeType:'application/msword',buffer:Buffer.from(html)})
 const r=await res,body=await r.json();proof([age,r.status(),JSON.stringify(body).slice(0,600)]);await settle(page);proof((await dlg.innerText()).slice(0,490))
  proof((await dlg.innerText()).slice(-420))
 const apply=dlg.getByRole('button',{name:/Áp dụng vào kế hoạch/})
 if(await apply.isEnabled()){await apply.click();await settle(page);proof([await labels(page),(await page.locator('body').innerText()).slice(-370)])
 const d2=page.getByRole('dialog');if(await d2.count()){proof(await d2.innerText());await d2.getByRole('button').last().click();await settle(page)}
 proof(await page.locator('main tr').filter({has:page.locator('input')}).allInnerTexts().then(a=>a.slice(0,4)))
  const row=page.getByLabel('Tên đợt nghỉ 1',{exact:true}).locator('xpath=ancestor::tr[1]')
 await expect(row).toContainText('01/02/2027')
 await row.getByRole('button',{name:'Áp dụng',exact:true}).click()
 proof(await row.innerText())
 await expect(row).toContainText('01/02/2028');await expect(row).toContainText('05/02/2028')
 const th=page.getByLabel('Từ ngày chủ đề 1',{exact:true}).locator('xpath=ancestor::tr[1]')
 proof(await th.innerText());await th.getByRole('button',{name:'Áp dụng',exact:true}).click();proof(await th.innerText())
 await expect(th).toContainText('07/09/2027');await expect(th).toContainText('18/09/2027')
 }else throw Error('disabled')
 }
 expect((await fetchPlan(src.id)).domains).toEqual(src.domains)
})
test('N72 CT-12 lưu trực tiếp từ liên kết tuần còn thiếu',async({page})=>{
 const id='wp_6_2027-01-04'
 if(!(await findDoc('sp_6_2_1')).missing.length){
 sql("update edu_week_plans set week_start='2027-02-01' where id=(select id from edu_plan_documents where code='wp_6_2027-01-04');update edu_plan_documents set code='wp_6_2027-02-01' where code='wp_6_2027-01-04'")
 }
 await login(page,t);await at(page,'theme-plans/6?hk=1')
 await by(page,/Gửi duyệt học kỳ/).click();await settle(page)
 const dlg=page.getByRole('dialog');if(await dlg.count()){const send=dlg.getByRole('button',{name:/Gửi duyệt/});if(await send.count())await send.last().click()}
 await page.locator('main tr').filter({hasText:/Thiếu kế hoạch tuần/}).locator('a').first().click()
 await by(page,'Soạn').click();await settle(page)
 const inputs=page.locator('main textarea:visible:not([readonly]):enabled')
 proof([await labels(page),await inputs.evaluateAll(es=>es.slice(0,6).map(e=>[e.placeholder,e.getAttribute('aria-label')]))])
 await inputs.first().fill('QA70 bổ sung nội dung tuần')
 await page.keyboard.press('Control+s');await page.waitForTimeout(1800)
 const pack=await findDoc('sp_6_2_1');proof([pack.missing,(await page.locator('body').innerText()).slice(-180)])
 expect(pack.missing).toEqual([]);await expect(page.locator('main')).not.toContainText('Tiến độ học kỳ')
 expect((await findDoc(id)).id).toBe(id)
})
test('N73 CT-06 đổi tên thẻ trên web rồi mở lại tuần',async({page})=>{
 const x=await findDoc('tp_6_11'),id='wp_6_2026-12-14'
 await login(page,t);await go(page,'/education/class/6/themes/11');await clickAction(page,'Chỉnh sửa')
 const btn=page.locator('[aria-label^="Sửa hoạt động "]').first()
 proof(await btn.getAttribute('aria-label'));await btn.click()
 const dlg=page.getByRole('dialog');await dlg.getByRole('textbox').first().fill('QA70 thẻ sửa trên web')
 await dlg.getByRole('button',{name:'Lưu',exact:true}).click()
 await page.keyboard.press('Control+s');await page.waitForTimeout(1700)
 const card=(await findDoc(x.id)).activities.find(a=>a.name==='QA70 thẻ sửa trên web');expect(card).toBeTruthy()
 const picks=Object.values((await findDoc(id)).picks).flat().filter(a=>a.cardId===card.id)
 proof([card.id,picks]);expect(picks.length).toBeGreaterThan(0)
 await page.reload();await page.getByRole('tab',{name:/^Tuần 1/}).click();await page.waitForTimeout(1100)
 const slot=page.locator('main tr').filter({hasText:/Hoạt động học/}).first()
 proof([await slot.innerText(),await slot.locator('[title]').first().getAttribute('title')])
})
test('N74 CT-14 gán lại thẻ ở học kỳ cuối',async({page})=>{
 ok(await act(t,await findDoc(sp),'revise'))
 try{
 const old=await findDoc(wp);ok(await saveDoc(old,{picks:{}}))
 const r=await act(t,await findDoc(sp),'submit');proof([r.status,r.desc]);denied(r)
 await login(page,t);await go(page,'/education/class/6/themes/12')
 await page.getByRole('tab',{name:/^Tuần 2/}).click();await settle(page);await clickAction(page,'Chỉnh sửa')
 const row=page.locator('main tr').filter({has:page.locator('select[aria-label^="Chọn hoạt động"]')}).filter({hasText:/^\s*Hoạt động học/}).first()
 const selects=row.locator('select:visible')
 proof([await selects.count(),Object.keys(old.picks)])
 const opts=await selects.first().locator('option').evaluateAll(es=>es.map(e=>[e.value,e.innerText.slice(0,28)]));proof(opts)
 const missing=opts.filter(([id,label])=>id&&/MT(31|41|51|61|71|81|91)\b/.test(label))
 expect(missing.length).toBeGreaterThan(0)
 for(const [i,[id]] of missing.entries())await selects.nth(i%await selects.count()).selectOption(id)
 await page.keyboard.press('Control+s');await page.waitForTimeout(1800)
 const now=await findDoc('wp_6_2027-01-04');proof(Object.keys(now.picks));expect(Object.keys(now.picks).length).toBeGreaterThan(0);ok(await saveDoc(await findDoc(wp),{picks:old.picks}))
 const again=await act(t,await findDoc(sp),'submit');proof([again.status,again.desc]);if(again.status===200)ok(await act(v,await queue(sp,v),'reject','QA70 kết thúc'))
 }finally{const cur=await findDoc(sp);if(cur.status==='DRAFT')ok(await act(t,cur,'discard_revision'))}
})
test('N75 PH-01 QT-01 điều chỉnh từ tổ đã thay thế',async({page})=>{
 const team=await findTeam(),old=(await list('TEAM',t)).find(x=>x.ageGroupId===3&&x.status==='APPROVED')
 expect([team.id,old.id]).toEqual([118,110])
 // Fixture for a superseded team version. The approval workflow is tested separately.
 sql("update edu_plan_documents set status='APPROVED',completed_at=now() where id=118 and source_id=110 and status='DRAFT'")
 const versions=await list('TEAM',t)
 proof(versions.map(x=>[x.id,x.status,x.current]))
 expect(versions.find(x=>x.id===118).current).toBe(true)
 expect(versions.find(x=>x.id===110)?.current).not.toBe(true)
 const current=await fetchPlan(team.id,t);expect(current.status).toBe('APPROVED')
 const res=await action(t,await fetchPlan(old.id,t),'versions');proof([old.id,current.id,res.status,res.desc]);denied(res)
 await login(page,t);await pickYear(page,'2027-2028');await at(page,'goals/'+old.id)
 await expect(page.locator('main')).not.toContainText('Tạo phiên bản điều chỉnh')
})
test('N76 PH-14 liên kết từ thông báo theo người nhận',async({browser,baseURL})=>{
 test.setTimeout(220000)
 for(const [role,user] of [['HT',h],['PHT',v],['TT',t],['GV',t2]]){
 const items=(await get('/me/notifications?limit=100',user)).items.filter(x=>x.type?.startsWith('EDU_')&&x.createdAt.includes('2026-12-14'))
 if(!items.length)continue
 const page=await browser.newPage({baseURL});await login(page,user)
 for(const path of new Set(items.map(x=>x.link).filter(p=>p?.startsWith('/education/')))){
 await pickYear(page,path.includes('/class/')||path.includes('day-plans')?'2026-2027':'2027-2028');await at(page,path.slice(11));await page.waitForTimeout(450)
 const text=await page.locator('main').innerText();proof([role,path,new URL(page.url()).pathname,text.slice(0,52)])
 }
 await page.close()
 }
})
test('N77 QT-01 cùng một hồ sơ năm qua các vai trò và trạng thái',async({browser,baseURL})=>{
 test.setTimeout(170000)
 const draft=await original(),s=newSession()
 const users=[['PHT',v],['HT',h],['TT',t],['GV',t2]]
 for(const pair of users){
 const page=await browser.newPage({baseURL});page.setDefaultTimeout(5500);await login(page,pair[1]);await settle(page);if(await page.locator('option').filter({hasText:'2027 - 2028'}).count())await pickYear(page,'2027-2028');pair.push(page)
 }
 const phase=async step=>{
 for(const [role,u,p] of users){
 const res=await raw(u,'GET',g+'/'+draft.id)
 const visible=(await raw(u,'GET',g+'?schoolYearId=3&planLevel=SCHOOL_YEAR&size=100')).data?.items?.some(x=>x.id===draft.id)??false
 await at(p,'school-year-plans').catch(()=>{});await p.waitForTimeout(350)
 const count=await p.locator('main tr').filter({hasText:draft.title}).count()
 await at(p,'school-year-plans/'+draft.id).catch(()=>{});await p.waitForTimeout(350)
 const hasTable=await p.locator('main th:visible').count()>0
 proof([step,role,res.status,visible,count,hasTable,(await p.locator('main').innerText()).slice(0,62)])
 if(res.status===403||res.status===404)expect.soft(hasTable).toBe(false)
 }
 }
 await phase('trả lại')
 ok(await action(v,draft,'start-editing',s));ok(await action(v,await fetchPlan(draft.id),'submit',s))
 await phase('chờ')
 ok(await action(h,await fetchPlan(draft.id,h),'issue'))
 await phase('ban hành')
 for(const pair of users)await pair[2].close()
})
test('N78 UI-02 thanh thao tác, chuyển tuần và xác nhận bằng phím',async({page})=>{
 await login(page,t);await at(page,'theme-plans/6?hk=1')
 const tab=page.getByRole('tab',{name:/^Tuần 1/})
 await tab.press('Enter');await expect(tab).toHaveAttribute('aria-selected','true')
 const week2=page.getByRole('tab',{name:/^Tuần 2/})
 await week2.press('Enter');await expect(week2).toHaveAttribute('aria-selected','true')
 const edit=by(page,'Chỉnh sửa');await edit.press('Enter')
 const field=page.locator('main textarea:visible:enabled').first()
 await field.focus();await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab')
 await expect(field).toBeFocused()
 const coords=await field.evaluate(e=>[e.getBoundingClientRect().top,document.querySelector('main .ga-year-toolbar').getBoundingClientRect().bottom])
 proof(coords);expect(coords[0]).toBeGreaterThanOrEqual(coords[1]-1)
 await field.fill('QA70 phím')
 await page.getByRole('tab',{name:/Bảng phủ MT/}).press('Enter')
 const dlg=page.getByRole('dialog')
 if(await dlg.count()){await page.keyboard.press('Escape');await expect(field).toHaveValue('QA70 phím')}
})
