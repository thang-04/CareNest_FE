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


test('S01 DG-04 DG-01 NG-16 điểm danh, đánh giá và đọc lại',async()=>{
 const path='/classes/6/daily-assessment', date='2026-12-14', sheet=()=>get(path+'?date='+date)
 const att="classroom_id=6 and date='2026-12-14'"
 sql("insert into attendance_records(child_id,classroom_id,campus_id,date,recorded_by,recorded_at,status,meals) select child_id,6,campus_id,'2026-12-14',9,now(),'PRESENT',meals from attendance_records where classroom_id=6 and date='2026-12-11' and child_id in (42,43) on conflict do nothing")
 sql('create table if not exists qa_presence132 as select * from attendance_records where '+att)
 try{
 sql('delete from attendance_records where '+att)
 const before=await sheet();expect(before.attendanceTaken).toBe(false);expect(before.rows).toHaveLength(0)
 sql('insert into attendance_records overriding system value select * from qa_presence132')
 const draft=await sheet(); expect(draft.lesson).toBeNull()
 sql("update edu_plan_documents set status='APPROVED' where code='wp_6_2026-12-14'")
 const z=await sheet();expect(z.rows.some(x=>x.childId===42)).toBeTruthy();expect(z.absentChildren.some(x=>x.childId===49)).toBeTruthy()
 const skill=id=>raw(t,'PUT',path+'/skills',{date,entries:[{childId:id,activities:[{key:'hoc',goalsMet:[137],goalsEffort:[],goalsNotMet:[]}]}]})
 expect(z.lesson.activities[0].goals.map(x=>x.id)).toContain(137);denied(await skill(49));ok(await skill(42))
 const after=await sheet();const row=after.rows.find(r=>r.childId===42)
 proof({attendance:after.rows.length,absent:after.absentChildren.length,activity:row.activities})
 expect(row.skillsRecorded).toBeTruthy();expect(JSON.stringify(row.activities)).toContain('137');expect(after.rows.find(r=>r.childId===43).activities).toEqual([])
 }finally{sql('insert into attendance_records overriding system value select * from qa_presence132 on conflict do nothing');sql("update edu_plan_documents set status='DRAFT' where code='wp_6_2026-12-14'")}
})
test('S02 HL-02 tải ảnh thật qua kho S3 local và đọc lại',async()=>{
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRwoAAAAASUVORK5CYII=','base64')
 const fileName='test132.png',contentType='image/png'
 const link=await call('POST',media+'/upload-url',{fileName,contentType,size:png.length})
 expect(new URL(link.url).origin).toBe('http://127.0.0.1:19104')
 const put=await fetch(link.url,{method:'PUT',headers:{...link.headers,'Content-Type':contentType},body:png});expect(put.status).toBe(200)
 const title='QA132 ảnh lớp',uploadId=link.uploadId
 const a=await call('POST',media+'/confirm',{fileName,uploadId,title,activityKey:'2027-01-18#hoc',activityLabel:'Hoạt động học',tags:{themeId:13,themeName:'Động vật',goalIds:[139]}},t,{'Idempotency-Key':newSession()})
 try{
 expect((await get(library+'?q=QA132')).items.some(x=>x.id===a.itemId&&x.title===title)).toBe(true)
 expect((await get(media)).some(x=>x.itemId===a.itemId)).toBe(true)
 const src=await get(media+'/'+a.id+'/url');expect(new URL(src.url).origin).toBe('http://127.0.0.1:19104')
 expect(Buffer.from(await (await fetch(src.url)).arrayBuffer())).toEqual(png)
 proof({bytes:png.length,confirmed:true})
 }finally{await call('DELETE',library+'/'+a.itemId)}
})
test('S03 CF-08 CF-09 sai vai trò, lưu hai chuỗi và khôi phục',async()=>{
 const base=await roles(),key='SEMESTER_PACKAGE', logs=[]
 try{
 for(const [cs,rs] of [[[T,P],[V]],[[V],[V]],[[V],[L]],[[T],[T]],[[T],[]]]){
 const r=await setRoles(policy(base,key,cs,rs));logs.push([cs,rs,r.status]);denied(r)}
 for(const rs of [[L,V,P],[V]]){ok(await setRoles(policy(base,key,[T],rs)));expect((await get(w,h)).policies.branch.reviewers).toEqual(rs)}
 }finally{proof(logs);ok(await setRoles(base))}
})
test('S04 CF-11 ma trận vai trò soạn học kỳ ở lớp 6',async()=>{
 const base=await roles(), logs=[]
 try{for(const [creator,rev,user] of [[T,[L,V],t],[L,[V],t],[V,[P],v],[P,[],h]]){
 ok(await setRoles(policy(policy(base,'SEMESTER_PACKAGE',[creator],rev),'THEME_PLAN',[creator],rev)))
 for(const u of [t,t2,v,h]){const x=await findDoc('tp_6_11',u);logs.push([creator,u,!!x?.permissions?.canEdit]);expect.soft(!!x?.permissions?.canEdit,creator+' '+u).toBe(u===user)}
 }}finally{proof(logs);ok(await setRoles(base))}
})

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
test('S05 CF-02 NH-01 NH-17 ngày chuẩn bị, khác nhóm và xóa nháp',async()=>{
 const b=await annual()
 try{sql("update school_years set prep_date='2026-12-15' where id=3");denied(await create(b))}finally{init()}
 const s=newSession(), a=ok(await create(b,s))
 try{denied(await create(b));const s2=newSession(),a2=ok(await create({...b,ageGroupId:4},s2))
 expect(a2.id).not.toBe(a.id);expect(a2.title).toBe(a.title);ok(await delPlan(v,a2,s2));proof([a.id,a2.id])}finally{ok(await delPlan(v,a,s))}
})
test('S06 NH-05 NH-10 NH-11 NH-12 NH-13 kiểm tra từng biến thể lịch và cây',async()=>{
 init();const results=[]
 const br=(a,b)=>({key:'n1',themeKey:'t0',name:'Nhánh một',startDate:a,endDate:b})
 for(const [name,change] of Object.entries({
 reverse:b=>b.themes[0].endDate='2027-09-03',
 outside:b=>b.themes[0].startDate='2026-09-07',
 overlap:b=>b.themes[1].startDate='2027-09-13',
 group:b=>b.domains[0].rows.shift(),
 duplicate:b=>b.domains[0].rows.push({...b.domains[0].rows[1],text:' TRẺ  TỰ PHỤC VỤ (E2E) '}),
 abbr:b=>b.themes[1].abbr=' ct0 ',
 tue:b=>b.branchTemplates=[br('2027-09-07','2027-09-10')],
 thu:b=>b.branchTemplates=[br('2027-09-06','2027-09-09')],
 cross:b=>b.branchTemplates=[br('2027-09-06','2027-09-17'),{...br('2027-09-13','2027-09-17'),key:'n2',name:'Nhánh hai'}],
 long:b=>b.branchTemplates=[br('2027-09-06','2027-09-24')]
 })){
 const b=await annual(),s=newSession();change(b);let r=await create(b,s)
 if(r.status===201){const x=r.data;try{r=await action(v,x,'submit',s);if(r.status===200)await action(h,await fetchPlan(x.id),'return',newSession(),'Kiểm tra lại')}finally{ok(await delPlan(v,await fetchPlan(x.id),s))}}
 results.push([name,r.status,r.errorCode,r.desc]);expect.soft(r.status,name).toBe(400)
 }
 proof(results)
})
test('S07 CF-12 HT tự ban hành khi nháp và đang chờ',async()=>{
 init();const base=await roles(),htOnly=policy(base,'SCHOOL_YEAR_PLAN',[P],[]),log=[]
 try{
 for(const ageGroupId of [4,2]){
 if(!teamLeaderOf(ageGroupId,3))sql("insert into staff_assignments (user_id,staff_role,age_group_id,school_year_id,valid_from) values (10,'AGE_GROUP_TEAM_LEADER',"+ageGroupId+",3,'2026-01-01')")
 const b={...await annual(),ageGroupId},s=newSession()
 if(ageGroupId===4)ok(await setRoles(htOnly))
 const user=ageGroupId===4?h:v
 const old=(await list('SCHOOL_YEAR',user)).find(y=>y.ageGroupId===ageGroupId)
 if(old?.status==='APPROVED'){ok(await setRoles(base));continue}
 const x=old||ok(await raw(user,'POST',g,b,editHeaders(s,0)))
 if(old&&old.status==='DRAFT')ok(await action(user,await fetchPlan(x.id,user),'start-editing',s))
 if(user===v){ok(await action(v,x,'submit',s));ok(await setRoles(htOnly))}
 let cur=await fetchPlan(x.id,h)
 if(user===v){const l=await action(h,cur,'start-editing',s);log.push(['lease',l.status]);cur=await fetchPlan(x.id,h)}
 const r=await action(h,cur,'principal-publish',s)
 log.push([cur.status,r.status,r.errorCode,r.desc]);ok(r)
 const saved=await fetchPlan(x.id,h);expect(saved.status).toBe('APPROVED');expect(saved.history.length).toBeGreaterThan(0)
 ok(await setRoles(base))
 }
 }finally{proof(log);ok(await setRoles(base))}
})
test('S08 QT-01 QT-02 QT-07 QT-09 NH-17 TO-01 TO-02 TO-16 gửi lặp và ban hành một lần',async()=>{
 init()
 const b=await annual(),s=newSession(),x=ok(await create(b,s))
 const teams=async()=> (await list('TEAM',t)).filter(y=>y.ageGroupId===3)
 expect(await teams()).toHaveLength(0)
 for(const u of [t,t2,h]){denied(await raw(u,'GET',g+'/'+x.id));expect((await list('SCHOOL_YEAR',u)).some(y=>y.id===x.id)).toBe(false)}
 const hs=editHeaders(s,x.revision)
 const send=()=>raw(v,'POST',g+'/'+x.id+'/submit',{note:'QA132'},hs)
 ok(await send());const repeated=await send()
 let review=await fetchPlan(x.id)
 proof([repeated.status,review.history.map(y=>y.action)])
 expect(review.history.filter(y=>y.action.toLowerCase().includes('submit'))).toHaveLength(1)
 denied(await raw(v,'PUT',g+'/'+x.id,b,editHeaders(s,x.revision)))
 denied(await delPlan(v,review,s));denied(await action(v,review,'issue'));denied(await action(h,review,'return',newSession(),'  '))
 ok(await action(h,review,'return',newSession(),'Cần sửa'))
 const draft=await fetchPlan(x.id);expect(draft.lastReturnNote).toBe('Cần sửa')
 ok(await action(v,draft,'start-editing',s));ok(await action(v,await fetchPlan(x.id),'submit',s))
 review=await fetchPlan(x.id,h);const hdr=editHeaders(newSession(),review.revision)
 const issue=()=>raw(h,'POST',g+'/'+x.id+'/issue',{note:'OK'},hdr)
 ok(await issue());await issue()
 const team=await teams();expect(team).toHaveLength(1);expect(team[0].curriculumSourcePlanId).toBe(x.id)
 expect(team[0].status).toBe('DRAFT');denied(await delPlan(v,await fetchPlan(x.id)))
 const draftTeam=await fetchPlan(team[0].id,t)
 expect(goal(draftTeam).text).toBe(goal(review).text);expect(draftTeam.themes.map(y=>y.name)).toEqual(review.themes.map(y=>y.name))
 for(const u of [h,v,t2])denied(await raw(u,'GET',g+'/'+team[0].id))
})


const saveDoc=async (x,over={},u=t)=>{
 const {version,dossierVersion,review,permissions,...body}=x
 if(x.kind==='day')for(const k of Object.keys(body))if(!['classId','yearPlanId','themeId','weekStart','days','dayGoals','week'].includes(k))delete body[k]
 const hdr={'X-Class-Doc-Version':String(version)}
 if(dossierVersion!=null)hdr['X-Dossier-Version']=String(dossierVersion)
 return raw(u,'PUT',d+'/'+x.kind+'/'+x.id,{...body,...over},hdr)
}
const ds='ds_6_13',sp='sp_6_2_2',dd='dd_6_2027-01-18',wp='wp_6_2027-01-18'
test('S09 NG-09 NG-10 NG-11 NG-12 nháp thiếu từng mục, điền lần lượt rồi lưu',async()=>{
 const check=async()=>act(t,await findDoc(ds),'submit')
 for(const start of ['2027-01-18','2027-01-25']){
 const x=await findDoc('dd_6_'+start)
 const missing=await check()
 proof([start,missing.errorCode,missing.data?.details?.length])
 expect(missing.errorCode).toBe(7390)
 expect(missing.data.details.some(a=>a.date===start)).toBeTruthy()
 for(const day of x.days)for(const sc of Object.values(day.sections)){if(!sc.aims)sc.aims='Trẻ biết chia sẻ đồ chơi với bạn'}
 ok(await saveDoc(x))
 const after=await findDoc(x.id);expect(after.days[0].sections.goc.aims).toContain('Trẻ')
 }
})
test('S10 TO-03 TO-04 TO-05 TO-16 QT-08 một dấu và quyền trong khi duyệt',async()=>{
 const team=(await list('TEAM',t)).find(x=>x.ageGroupId===3), s=newSession()
 const x=await fetchPlan(team.id,t)
 expect(x.status).toBe('DRAFT')
 const withTicks=await updatePlan(t,x,b=>{const c=goal(b).contents;c[0].themeKeys=b.themes.slice(0,2).map(y=>y.key);if(c.length===1)c.push({text:'Dòng riêng',themeKeys:[]});else c[1].themeKeys=[]})
 const single=await updatePlan(t,withTicks,b=>{goal(b).contents[0].themeKeys=b.themes.slice(0,1).map(y=>y.key)})
 expect(goal(single).contents.map(c=>c.themeIds.length)).toEqual([1,0])
 ok(await action(t,single,'start-editing',s))
 const incomplete=await action(t,await fetchPlan(team.id,t),'submit',s);expect(incomplete.status).toBe(400)
 await action(t,await fetchPlan(team.id,t),'finish-editing',s)
 const filled=await updatePlan(t,await fetchPlan(team.id,t),b=>{const c=goal(b).contents;c[1].themeKeys=b.themes.slice(1).map(y=>y.key);c.push({text:'Chưa tích',themeKeys:[]})})
 ok(await action(t,filled,'start-editing',s))
 const r=await action(t,await fetchPlan(team.id,t),'submit',s)
 proof([r.status,r.errorCode,r.desc]);ok(r)
 const review=await fetchPlan(team.id,t)
 expect(review.status).toBe('REVIEW')
 for(const u of [h,t,v])denied(await delPlan(u,review))
 denied(await action(t,review,'issue'));denied(await action(h,review,'issue'))
 ok(await action(v,await fetchPlan(team.id,v),'issue'))
 const final=await fetchPlan(team.id,t);expect(final.status).toBe('APPROVED')
 for(const u of [h,t,v])denied(await delPlan(u,final))
})
test('S11 PH-01 PH-02 PH-05 CT-15 CN-07 bản học kỳ điều chỉnh và hủy',async()=>{
 const old=await findDoc(sp),wk=await findDoc(wp)
 expect(old.status).toBe('APPROVED');expect(old.releases.length).toBeGreaterThan(0)
 ok(await act(t,old,'revise'))
 try{
 const x=await findDoc(sp);denied(await act(t,x,'revise'))
 const doc=await findDoc(wp);proof([x.status,x.canDiscardRevision,doc.version,doc.dossierVersion])
 ok(await saveDoc(doc,{aims:{...doc.aims,knowledge:'QA thử hủy thay đổi'}}))
 expect((await findDoc(wp)).aims.knowledge).toBe('QA thử hủy thay đổi')
 const view=await findDoc(wp,t2);expect(view?.aims?.knowledge).not.toBe('QA thử hủy thay đổi')
 }finally{const cur=await findDoc(sp);if(cur.status==='DRAFT')ok(await act(t,cur,'discard_revision'))}
 expect((await findDoc(sp)).status).toBe('APPROVED');expect((await findDoc(wp)).aims).toEqual(wk.aims)
})

const queue=(id,u)=>findDoc(id,u,'?view=REVIEW')
const bind={activityKey:'2027-01-18#hoc',activityLabel:'Hoạt động học',tags:{themeId:13,themeName:'Động vật',goalIds:[139]}}
const addMedia=i=>call('POST',media+'/links',{...bind,title:'QA132 video '+i,url:'https://youtu.be/CnQA132000'+i})
test('S12 QT-08 QT-09 QT-10 QT-12 thay người duyệt trong lúc chờ rồi trả lại',async()=>{
 const base=await roles(),log=[]
 try{
 let x=await findDoc(ds)
 if(x.status==='DRAFT')ok(await act(t,x,'submit'))
 x=await findDoc(ds);expect(x.review.waitingRole).toBe(V)
 denied(await act(t,x,'approve'));denied(await act(h,x,'approve'))
 ok(await setRoles(policy(base,'THEME_PLAN',[T],[P])))
 let changed=await findDoc(ds);log.push(changed.review.waitingRole)
 expect(changed.review.waitingRole).toBe(P);denied(await act(v,changed,'approve'))
 expect((await queue(ds,h)).permissions.canApprove).toBe(true)
 denied(await act(h,changed,'reject','   '));ok(await act(h,changed,'reject','Cần xem ngày 18'))
 let after=await findDoc(ds);expect(after.status).toBe('DRAFT');expect(JSON.stringify(after.history)).toContain('Cần xem ngày 18')
 }finally{proof(log);ok(await setRoles(base))}
})
test('S13 HL-05 HL-06 nhãn tay, lọc tuổi, tháo gắn và giữ kho',async()=>{
 const a=await addMedia(1),path=library+'/'+a.itemId
 try{
 const query=async i=>(await get(library+'?q=QA132&ageGroupId='+i)).items.filter(v=>v.id===a.itemId)
 await call('PATCH',path,{ageGroupId:3,themes:[{themeId:14,name:'Chủ đề riêng',schoolYearId:1}]})
 expect(await query(3)).toHaveLength(1);expect(await query(4)).toHaveLength(0)
 const before=(await query(3))[0];proof(before.tags)
 await call('DELETE',media+'/'+a.id)
 const after=(await query(3))[0]
 expect(after.tags.length).toBeLessThan(before.tags.length)
 expect(after.tags.some(x=>x.themeId===14||x.refId===14||x.name==='Chủ đề riêng')).toBe(true)
 }finally{await call('DELETE',path)}
})
test('S14 NG-14 QT-08 QT-09 QT-10 PH-14 HL-09 phê duyệt hai bước và lưu hai tuần',async()=>{
 const base=await roles(),log=[]
 const other=await findDoc('ds_6_14')
 try{
 ok(await setRoles(policy(base,'THEME_PLAN',[T],[L,V,P])))
 let x=await findDoc(ds);expect(x.status).toBe('DRAFT')
 if(!(await get(media)).some(a=>a.title==='QA132 video 2')){await addMedia(2);await addMedia(3)}
 const rows=(await get(media)).filter(a=>a.activityKey===bind.activityKey)
 await call('PUT',media+'/order',{activityKey:bind.activityKey,ids:rows.map(a=>a.id).reverse()})
 ok(await act(t,x,'submit'))
 x=await findDoc(ds);log.push(x.review.waitingRole);expect(x.review.waitingRole).toBe(V)
 denied(await act(h,x,'approve'));denied(await act(t,x,'approve'))
 ok(await act(v,await queue(ds,v),'approve','Duyệt bước 1'))
 x=await findDoc(ds);expect(x.status).toBe('REVIEW');log.push(x.review.waitingRole);expect(x.review.waitingRole).toBe(P)
 denied(await act(v,x,'approve'));ok(await act(h,await queue(ds,h),'reject','Bổ sung hoạt động'))
 x=await findDoc(ds);expect(x.status).toBe('DRAFT')
 ok(await act(t,x,'submit'));x=await findDoc(ds);expect(x.review.waitingRole).toBe(V)
 ok(await act(v,await queue(ds,v),'approve'));ok(await act(h,await queue(ds,h),'approve'))
 const after=await findDoc(ds);expect(after.status).toBe('APPROVED');log.push(after.history.map(y=>y.action))
 expect((await findDoc('ds_6_14')).status).toBe(other.status)
 const b=await read(t2)
 for(const date of ['2027-01-18','2027-01-25'])expect(b.dayPlans.find(a=>a.id==='dd_6_'+date).status).toBe('APPROVED')
 const attached=await get(media,t2)
 for(const a of attached.filter(a=>a.title?.startsWith('QA132'))){expect((await get(media+'/'+a.id+'/url',t2)).url).toMatch(/youtu/);expect((await get(library+'?q=QA132',t2)).items.some(x=>x.id===a.itemId)).toBe(false)}
 }finally{proof(log);ok(await setRoles(base))}
})


const by=(page,name)=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
const go=async(page,url)=>{await spaGo(page,url);await page.locator('main .ga-page').first().waitFor({timeout:15000});await page.waitForTimeout(400)}
const lessonPage=async(page,u)=>{await login(page,u);await go(page,day('2027-01-18'));await page.getByRole('tab',{name:/Thứ 2/}).click()}
test('S15 HL-03 HL-04 HL-10 trình chiếu đúng thứ tự sau duyệt',async({page})=>{
 await lessonPage(page,t)
 await clickAction(page,'Dạy học ngày này')
 await expect(page.locator('.ga-teaching')).toBeVisible()
 const files=page.locator('.ga-teaching-files button')
 await expect(files).toHaveCount(2)
 proof(await files.allTextContents())
 const frame=page.locator('iframe').first()
 for(const i of [0,1]){await files.nth(i).click()
 await expect(frame).toHaveAttribute('src',new RegExp('youtube-nocookie.com/embed/CnQA132000'+(3-i)))
 expect(await frame.getAttribute('src')).not.toContain('autoplay=1')}
 await shot(page,'slides');await by(page,/Hoạt động tiếp/).click();await expect(files).toHaveCount(0)
 await by(page,/Hoạt động trước/).click();await expect(files).toHaveCount(2)
})
test('S16 HL-09 HL-10 người dạy cùng xem nhưng không điều khiển lớp',async({page})=>{
 await lessonPage(page,t2)
 const menu=by(page,'Thao tác')
 if(await menu.isVisible())await menu.click()
 const a=page.getByText(/Dạy học ngày này/).first()
 await expect(a).toBeVisible();expect(await a.evaluate(e=>!!e.closest('[disabled],[aria-disabled=true]'))).toBeTruthy()
 await shot(page,'viewer')
})
test('S17 NG-01 NG-02 UI-05 tuần, tab và đường dẫn cũ',async({page})=>{
 await login(page,t);await go(page,'/education/day-plans')
 const row=page.locator('main tr').filter({hasText:/Thế giới động vật/}).first()
 await expect(row).toBeVisible();await row.click({timeout:3500})
 await expect(page.locator('.ga-week-hero__meta').first()).toBeVisible()
 await page.getByText(/^Tuần 2$/).first().click()
 await expect(page.locator('.ga-week-hero__meta').first()).toContainText('29/01/2027')
 await page.getByRole('tab',{name:/Thứ 3/}).click();await expect(page.getByRole('tab',{name:/Thứ 3/})).toHaveAttribute('aria-selected','true')
 await page.reload();await expect(page.locator('.ga-week-hero__meta').first()).toContainText('29/01/2027')
 proof({tabAfterReload:await page.locator('[role=tab][aria-selected=true]').first().innerText()})
 await go(page,'/education/class/6/weeks/2026-12-14')
 await expect(page.locator('main')).toContainText('Gia đình')
})
test('S18 CT-01 CT-02 CT-03 CT-11 CT-15 PH-03 mở chủ đề, tuần, phủ và các lần ban hành',async({page})=>{
 // Prepare independent releases through the normal approval flow (EDU-77).
 const semester=await findDoc(sp)
 expect(semester.status).toBe('APPROVED')
 for(let n=semester.releases.length;n<3;n++){
   ok(await act(t,await findDoc(sp),'revise'))
   const week=await findDoc(wp)
   ok(await saveDoc(week,{aims:{...week.aims,knowledge:'QA S18 mục đích phiên bản '+(n+1)}}))
   ok(await act(t,await findDoc(sp),'submit'))
   ok(await act(v,await queue(sp,v),'approve'))
   expect((await findDoc(sp)).releases).toHaveLength(n+1)
 }
 await login(page,t);await go(page,'/education/theme-plans/6?hk=2')
 const main=page.locator('main');await expect(main).toContainText('Thế giới động vật')
 await by(page,/Thế giới thực vật/).click();await expect(main.locator('h1').first()).toContainText('Thế giới thực vật')
 await by(page,/Thế giới động vật/).click()
 await page.getByRole('tab',{name:/^Tuần 2:/}).click();await expect(main).toContainText('29/01/2027')
 await page.getByRole('tab',{name:/Bảng phủ MT/}).click();await expect(main).toContainText('MT2')
 await shot(page,'coverage')
 await page.getByRole('tab',{name:'Kế hoạch chủ đề'}).click()
 const releases=main.getByRole('button',{name:/Bản ban hành [0-9]/})
 const n=await releases.count();expect(n).toBeGreaterThanOrEqual(3)
 for(let i=0;i<n;i++){await releases.nth(i).click()
 const dlg=page.getByRole('dialog');await expect(dlg.frameLocator('iframe').locator('body')).toContainText('MỤC TIÊU')
 const dl=page.waitForEvent('download');await dlg.getByRole('button',{name:'Xuất Word'}).click();expect(await (await dl).failure()).toBeNull()
 await page.keyboard.press('Escape');await expect(dlg).toHaveCount(0)}
 proof({releases:n})
})
test('S19 XF-03 XF-04 file ngày không chứa học liệu hoặc ghi chú, in nhiều trang',async({page})=>{
 await lessonPage(page,t);await clickAction(page,'Xuất file')
 const dlg=page.getByRole('dialog'),body=dlg.frameLocator('iframe').locator('body')
 await expect(body).toContainText('18/01');await expect(body).not.toContainText('QA132 video')
 await dlg.locator('.ga-export-name input').fill('QA132')
 const dl=page.waitForEvent('download');await dlg.getByRole('button',{name:'Xuất Word'}).click()
 const file=await dl;expect(file.suggestedFilename()).toBe('QA132.doc')
 const html=await (await import('node:fs/promises')).readFile(await file.path(),'utf8')
 expect(html).not.toMatch(/QA132 video|CnQA132|Ghi chú tuần/);expect(html).toContain('Hoạt động góc')
 const pdfPage=await page.context().newPage();await pdfPage.setContent(html)
 const pdf=await pdfPage.pdf({format:'A4'});expect(pdf.length).toBeGreaterThan(10000);proof({pdfBytes:pdf.length})
})


test('S20 PH-01 PH-04 PH-05 NG-08 bản điều chỉnh ngày không xóa bản đã ban hành',async()=>{
 const old=await findDoc(ds),oldDay=await findDoc(dd)
 expect(old.status).toBe('APPROVED');expect(old.canRevise).toBe(true)
 ok(await act(t,old,'revise'))
 try{
 const x=await findDoc(ds);denied(await act(t,x,'revise'));denied(await act(h,x,'discard_revision'))
 const doc=await findDoc(dd)
 const text='QA132 sửa chờ bỏ';doc.days[0].sections.hoc.aims=text
 ok(await saveDoc(doc));expect((await findDoc(dd)).days[0].sections.hoc.aims).toBe(text)
 const before=await findDoc(dd,t2);proof({viewer:before?.status,old:oldDay.version,now:doc.version})
 expect(before?.days[0].sections.hoc.aims).not.toBe(text)
 }finally{const cur=await findDoc(ds);if(cur.status==='DRAFT')ok(await act(t,cur,'discard_revision'))}
 expect((await findDoc(ds)).status).toBe('APPROVED');expect((await findDoc(dd)).days).toEqual(oldDay.days)
})
test('S21 PH-06 CT-15 CN-06 CN-09 EDU-77 phát hành lại kỳ với hai tuần đã duyệt',async()=>{
 const second='dd_6_2027-01-25',before=await findDoc(ds),start=await findDoc(sp)
 expect(before.status).toBe('APPROVED')
 for(const key of [dd,second])expect((await findDoc(key)).status).toBe('APPROVED')
 for(const change of [false,true]){
 const root=await findDoc(sp);if(root.status==='APPROVED')ok(await act(t,root,'revise'))
 const x=await findDoc(wp)
 const patch=change?{grid:{hoc:{days:Array.from({length:5},(_,i)=>({subject:'Vận động',topic:'QA132 học ngày '+i}))}}}:{aims:{...x.aims,knowledge:'QA132 chỉ sửa mục đích'}}
 ok(await saveDoc(x,patch))
 const current=await findDoc(sp)
 const send=await act(t,current,'submit');proof([change,send.status,send.errorCode,send.desc?.slice(0,150)]);ok(send)
 const submitted=await findDoc(sp)
 expect(submitted.status).toBe('REVIEW');denied(await act(t,current,'submit'))
 const branch=await findDoc('bp_6_2');proof({branch:branch.permissions.canEdit})
 ok(await act(v,await queue(sp,v),'approve'))
 const z=await read(),getState=(k)=>[...z.dayPlans,...z.themeDossiers].find(y=>y.id===k).status
 const states=[ds,dd,second].map(getState)
 proof({change,states,releases:z.semesterPackages.find(y=>y.id===sp).releases.length,history:z.themeDossiers.find(y=>y.id===ds).history.map(y=>y.action)})
 expect(states).toEqual(change?['DRAFT','DRAFT','APPROVED']:['APPROVED','APPROVED','APPROVED'])
 }
 expect((await findDoc(sp)).releases.length).toBe(start.releases.length+2)
})
test('S22 TO-06 TO-13 PH-02 bản tổ đang dùng giữ nguyên khi nhận năm thay thế',async()=>{
 const find=async(level,u)=>(await list(level,u)).find(x=>x.ageGroupId===3&&x.status==='APPROVED'&&x.current!==false)
 const source=await fetchPlan((await find('SCHOOL_YEAR',v)).id,v),team=await fetchPlan((await find('TEAM',t)).id,t)
 const ver=ok(await action(v,source,'versions'))
 denied(await action(v,source,'versions'))
 const saved=await updatePlan(v,await fetchPlan(ver.id),body=>{goal(body).contents[0].text='Năm thay thế QA132'})
 expect((await fetchPlan(team.id,t)).curriculumSourcePlanId).toBe(source.id)
 const s=newSession();ok(await action(v,saved,'start-editing',s));ok(await action(v,await fetchPlan(saved.id),'submit',s))
 ok(await action(h,await fetchPlan(saved.id,h),'issue'))
 const old=await fetchPlan(team.id,t),newTeam=(await list('TEAM',t)).find(y=>y.curriculumSourcePlanId===ver.id)
 proof({old:old.status,new:newTeam?.status,oldSource:old.curriculumSourcePlanId})
 expect(old.status).toBe('APPROVED');expect(old.curriculumSourcePlanId).toBe(source.id);expect(newTeam.status).toBe('DRAFT')
 const pending=await fetchPlan(newTeam.id,t);expect(pending.permissions.canDelete).toBe(false)
 expect(goal(pending).contents.some(c=>c.text==='Dòng riêng')).toBe(true)
 denied(await delPlan(t,pending))
})

const settle=async(page)=>{await page.waitForTimeout(400);await expect(page.locator('main .state--loading,main .skeleton').first()).not.toBeVisible();await page.waitForLoadState('networkidle',{timeout:2000}).catch(()=>{})}
test('S23 CF-01 CF-03 CF-04 UI-05 đổi năm và nhóm trên danh sách',async({page})=>{
 test.setTimeout(140000);await login(page,h)
 const paths=['school','school-year-plans','goals','branches','theme-plans','day-plans','plan-reviews','overdue']
 const log=[];const errors=[];page.on('pageerror',e=>errors.push(e.message))
 const calls=[];page.on('request',r=>{const u=new URL(r.url());if(u.pathname.includes('education-plans')&&u.searchParams.has('schoolYearId'))calls.push(u.searchParams.get('schoolYearId'))})
 try{for(const [year,id] of [['2026-2027','1'],['2027-2028','3'],['2025-2026','2']]){
 await pickYear(page,year);await settle(page)
 for(const path of paths){
 calls.length=0;await spaGo(page,'/education/'+path);await settle(page)
 const main=page.locator('main');const title=(await main.innerText()).trim().slice(0,40)
 log.push([id,path,title,[...new Set(calls)]])
 await expect(page.locator('.header__year-select option:checked')).toContainText(year.replace('-',' - '))
 expect.soft(title).not.toMatch(/Không có quyền|Đã xảy ra lỗi|Không tải được/)
 if(id==='1'&&['branches','theme-plans','day-plans'].includes(path)){
 const selects=main.locator('select:visible')
 const age=selects.filter({has:page.locator('option',{hasText:/4.*5 tuổi/})}).first()
 if(await age.count()){
 const options=await age.locator('option').evaluateAll(os=>os.filter(o=>o.value&&o.value!=='all').map(o=>o.value))
 for(const opt of options.slice(0,3)){await age.selectOption(opt);await page.waitForTimeout(200)
 const classes=selects.filter({has:page.locator('option',{hasText:/Lớp /})}).first()
 if(await classes.count()){const available=await classes.locator('option').allTextContents();log.push([path,opt,available])
 const cls=await classes.locator('option').nth(1).getAttribute('value');await classes.selectOption(cls)
 }}
 }}
 }}
 expect(errors).toEqual([])
 }finally{proof(log)}
})
test('S24 CF-09 HL-01 quyền mặc định, ngoại lệ và kho',async({page})=>{
 await login(page,h);await spaGo(page,'/school/roles');await settle(page)
 const main=page.locator('main');await expect(main).toContainText(/Mặc định theo vai trò/)
 await expect(main).toContainText(/Ngoại lệ/);await main.getByText('Ngoại lệ nhân sự',{exact:true}).first().click();await settle(page)
 await expect(main).not.toContainText(/Soạn kế hoạch năm học|Duyệt kế hoạch giáo dục tổ/)
 for(const u of [t,t2,v,h]){const ctx=await page.context().browser().newContext({baseURL:'http://localhost:5191'});try{
 const pg=await ctx.newPage();await login(pg,u);await spaGo(pg,'/education/resources');await settle(pg)
 const txt=await pg.locator('main').first().innerText();proof([u,txt.slice(0,80)])
 if([t,t2].includes(u)){expect(txt).toMatch(/Kho học liệu/);await expect(pg.getByRole('button',{name:/Thêm học liệu|Kho lớp|Kho trường|Chia sẻ|Gửi duyệt/})).toHaveCount(0)}
 else expect(txt).not.toMatch(/Kho học liệu của tôi|Tất cả học liệu/)
 }finally{await ctx.close()}}
})
test('S25 CT-16 CT-17 NG-15 UI-01 UI-03 tiêu đề và khung cuộn ba độ rộng',async({page})=>{
 test.setTimeout(100000);await login(page,t);const log=[]
 try{for(const width of [1440,1024,390]){
 await page.setViewportSize({width,height:850})
 for(const [url,mode] of [['/education/branches/6','branch'],['/education/class/6/themes/11','theme'],['/education/class/6/weeks/2026-12-14','week'],[day('2027-01-18'),'dayWeek'],[day('2027-01-18'),'day']]){
 await go(page,url);await settle(page)
 if(mode==='day')await page.getByRole('tab',{name:/Thứ 2/}).click()
 if(mode==='dayWeek')await page.getByRole('tab',{name:/Kế hoạch tuần/}).click()
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
 expect.soft(overflow,width+' '+mode).toBeLessThanOrEqual(1)
 const tables=page.locator(mode==='day'?'.ga-day-activity-tables table:visible':'main table:visible')
 const idx=await tables.evaluateAll(all=>all.map((x,i)=>[i,x.tHead?.innerText||'']).filter(([i,t])=>t).map(a=>a[0]))
 for(const n of mode==='day'?idx:idx.slice(-1)){
 const table=tables.nth(n),head=table.locator('thead th').first()
 await table.evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));await page.mouse.wheel(0,90);await page.waitForTimeout(140)
 const r=await head.evaluate(el=>{const y=e=>Math.round(e.getBoundingClientRect().top);return [getComputedStyle(el).position,y(el),Math.round(el.closest('table').getBoundingClientRect().bottom),getComputedStyle(el).top]})
 log.push([width,mode,n,overflow,...r])
 if(width>=1024&&mode==='day')expect.soft(r[0]).toBe('sticky')
 }
 if(width===390&&mode==='theme')await shot(page,'theme390')
 }}
 }finally{proof(log)}
})
test('S26 QT-03 QT-05 QT-06 UI-02 lưu bằng bàn phím và kiểm tra phiên khác',async({page})=>{
 await login(page,t);await go(page,'/education/branches/6');await clickAction(page,'Chỉnh sửa')
 const field=page.getByRole('textbox',{name:/^Ghi chú chủ đề nhánh/}).last()
 const old=await field.inputValue(),marker='QA132 Ctrl S'
 await field.fill(marker);const snapshot=async()=>JSON.stringify(await findDoc('bp_6_2'))
 expect(await snapshot()).not.toContain(marker)
 const saved=page.waitForResponse(r=>r.url().endsWith('/branch/bp_6_2')&&r.request().method()==='PUT',{timeout:6000})
 await field.press('Control+s');expect((await saved).status()).toBe(200);expect(await snapshot()).toContain(marker)
 await page.reload();await clickAction(page,'Chỉnh sửa');await expect(field).toHaveValue(marker)
 await field.fill(old);await clickAction(page,'Lưu');await expect.poll(snapshot).not.toContain(marker)
})

test('S27 CF-03 CF-04 lọc lớp thuộc nhóm trên ba danh sách',async({page})=>{
 await login(page,h)
 for(const path of ['branches','theme-plans','day-plans']){
 await go(page,'/education/'+path)
 const age=page.getByRole('combobox',{name:/Nhóm tuổi/})
 await age.selectOption({label:'Mẫu giáo 4–5'})
 const selected=page.getByRole('combobox',{name:/^Lớp/})
 await selected.selectOption({label:'Lớp Chồi 1'});await settle(page)
 await age.selectOption({label:'Mẫu giáo 3–4'});await settle(page)
 const list=await selected.locator('option').allTextContents()
 proof([path,list]);expect(await selected.inputValue()).not.toBe('6')
 expect(list.join(' ')).not.toContain('Chồi')
 expect(list.join(' ')).toContain('Mầm')
 }
})
test('S28 QT-05 QT-06 UI-02 mở lại bản chưa lưu, không tự ghi lên máy chủ',async({page})=>{
 await login(page,t);await go(page,'/education/branches/6');await clickAction(page,'Chỉnh sửa')
 const marker='QA132 bản chưa lưu', field=page.getByRole('textbox',{name:/Ghi chú chủ đề nhánh/}).last()
 await field.fill(marker);await field.blur();await page.waitForTimeout(1800)
 let prompt=false;page.on('dialog',async d=>{prompt=true;await d.accept()})
 await page.reload();await page.waitForTimeout(800)
 const dialog=page.getByRole('dialog')
 await expect(page.locator('main')).toContainText(/Chủ đề|chủ đề/)
 proof({prompt,restoreVisible:await dialog.count()})
 if(await dialog.count())await dialog.getByRole('button',{name:/Khôi phục/}).click()
 else{
 await clickAction(page,'Chỉnh sửa')
 await by(page,/Lịch sử phiên bản/).click()
 await dialog.locator('.ga-history-item').filter({hasText:'Chưa lưu'}).first().click()
 await dialog.getByRole('button',{name:'Dùng bản này'}).click()
 }
 await expect(field).toHaveValue(marker)
 expect(JSON.stringify(await findDoc('bp_6_2'))).not.toContain(marker)
 await spaGo(page,'/education/resources').catch(()=>{})
})
test('S29 PH-07 PH-08 PH-09 PH-10 PH-11 PH-12 PH-13 PH-14 mở hạn hai lần và khóa lại',async()=>{
 const id='sp_6_2_1',x=await findDoc(id)
 const lookup=async()=>findDoc(id,h,'/overdue?schoolYearId=1')
 const ext=(user,x,date,note='QA132 mở hạn')=>act(user,x,'extend',note,{deadline:date})
 const date='2026-12-14',next='2026-12-19'
 expect(x.deadlineState).toBe('OVERDUE');denied(await act(t,x,'submit'))
 const late=await lookup();expect(late.canExtend).toBe(true)
 for(const u of [t,v])denied(await ext(u,late,next))
 for(const [when,why] of [[date,'QA'],['2026-12-13','QA'],[next,'  ']])denied(await ext(h,late,when,why))
 ok(await ext(h,late,next))
 let fresh=await findDoc(id);expect(fresh.extendedTo).toBe(next)
 sql("update edu_plan_events set deadline='2026-12-14' where document_id=3 and action='EXTEND' and note='QA132 mở hạn'")
 fresh=await findDoc(id);expect(fresh.deadlineState).toBe('OVERDUE');denied(await act(t,fresh,'submit'))
 ok(await ext(h,await lookup(),'2026-12-21'))
 const open=await findDoc(id);proof({extended:open.extendedTo,events:open.history.map(x=>x.action)})
 expect(open.extendedTo).toBe('2026-12-21');expect(+sql("select count(*) from edu_plan_events where document_id=3 and action='EXTEND' and note='QA132 mở hạn'")).toBe(2)
 const sent=await act(t,open,'submit');proof([sent.status,sent.errorCode,sent.desc?.slice(0,150)]);ok(sent)
 const pending=await queue(id,v);denied(await act(h,pending,'approve'))
 sql("update edu_plan_events set deadline='2026-12-14' where document_id=3 and action='EXTEND' and note='QA132 mở hạn'")
 for(const op of ['approve','reject'])denied(await act(v,await queue(id,v),op,'QA'))
 ok(await ext(h,await lookup(),'2026-12-23'))
 ok(await act(v,await queue(id,v),'reject','QA132 trả lại để kiểm tra'))
 expect((await findDoc(id)).status).toBe('DRAFT')
})
test('S30 CT-17 UI-01 UI-03 tiêu đề 4 cột khi cuộn trên ba màn hình',async({page})=>{
 await login(page,t);await go(page,'/education/class/6/themes/11')
 for(const width of [1440,1024,390]){
 await page.setViewportSize({width,height:800});await settle(page)
 const table=page.locator('main table').first(),head=table.locator('thead th').first()
 await expect(table.locator('thead th')).toHaveCount(4)
 await table.evaluate(e=>e.scrollIntoView({block:'start'}));await page.mouse.wheel(0,240);await page.waitForTimeout(400)
 const check=await head.evaluate(e=>[getComputedStyle(e).position,e.getBoundingClientRect().top,parseFloat(getComputedStyle(e).top),e.closest('table').getBoundingClientRect().bottom,document.documentElement.scrollWidth-innerWidth])
 proof([width,check]);expect(check[4]).toBeLessThanOrEqual(1)
 if(width>=1024){expect.soft(check[0]).toBe('sticky');if(check[3]>check[2]+80)expect.soft(check[1]).toBeGreaterThanOrEqual(check[2]-1)}
 await table.evaluate(e=>e.scrollIntoView({block:'end'}));await page.mouse.wheel(0,900);await page.waitForTimeout(300)
 expect(await head.evaluate(e=>e.getBoundingClientRect().bottom<=e.closest('table').getBoundingClientRect().bottom+2)).toBeTruthy()
 }
})
test('S31 QT-03 NG-02 NG-04 NG-05 NG-06 UI-02 sửa tay, chuyển tab, kiểm hộp rời tuần',async({page})=>{
 await lessonPage(page,t);await clickAction(page,'Chỉnh sửa')
 const box=page.locator('.ga-day-activity-tables textarea:visible').first()
 const prev=await box.inputValue(),marker='QA132 chỉnh tay'
 await box.fill(marker)
 await page.getByRole('tab',{name:/Thứ 3/}).click();await page.getByRole('tab',{name:/Thứ 2/}).click()
 await expect(box).toHaveValue(marker)
 expect(JSON.stringify(await findDoc(dd))).not.toContain(marker)
 await page.getByText(/^Tuần 2$/).first().click()
 const dialog=page.getByRole('dialog')
 await expect(dialog).toBeVisible()
 await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab')
 proof([prev.length,await dialog.innerText(),await page.evaluate(()=>!!document.activeElement.closest('[role=dialog]'))])
 await dialog.getByRole('button',{name:/Hủy/}).click();await expect(box).toHaveValue(marker)
 await box.press('Control+s')
 await expect.poll(async()=>JSON.stringify(await findDoc(dd)).includes(marker)).toBe(true)
 await page.reload();await page.getByRole('tab',{name:/Thứ 2/}).click();await clickAction(page,'Chỉnh sửa')
 await expect(box).toHaveValue(marker);await box.fill(prev);await box.press('Control+s')
 await expect.poll(async()=>JSON.stringify(await findDoc(dd)).includes(marker)).toBe(false)
})

const currentSource=async()=>fetchPlan((await list('SCHOOL_YEAR',v)).find(x=>x.ageGroupId===3&&x.current&&x.status==='APPROVED').id)
test('S32 CF-05 lưu cấu hình và đối chiếu bản chụp',async()=>{
 const path='/education-plans/config',cfg=await get(path,h),source=await currentSource()
 const {weekRows,signers}=cfg,base={domainLabels:{},extraDomains:[],weekRows,signers},put=b=>raw(h,'PUT',path,b)
 const label='QA132 vận động',key=cfg.domains[0].name
 const patch={...base,domainLabels:{[key]:label},weekRows:[...weekRows,{...weekRows[0],key:'qa132',label:'QA132 hoạt động'}]}
 try{
 denied(await raw(v,'PUT',path,patch));ok(await put(patch))
 const re=await get(path,h);expect(re.domains[0].displayLabel).toBe(label)
 expect(re.weekRows.some(r=>r.label==='QA132 hoạt động')).toBeTruthy()
 const after=await fetchPlan(source.id);proof([source.domains[0].label,after.domains[0].label]);expect(after.domains.map(d=>d.rows)).toEqual(source.domains.map(d=>d.rows))
 for(const body of [{...patch,weekRows:[]},{...patch,weekRows:[...weekRows,weekRows[0]]}]){
 const r=await put(body);proof([r.status,r.errorCode,r.desc]);denied(r)}
 }finally{ok(await put({...base,domainLabels:{[key]:key}}))}
})
test('S33 CF-07 đổi cha và năm giữ nguồn',async({page})=>{
 await login(page,v)
 const labels=[]
 for(const year of ['2026-2027','2027-2028']){
 await pickYear(page,year);await spaGo(page,'/education/curriculum-sources?ageGroup=3&tab=contents');await settle(page)
 const top=page.locator('#src-domain'),sub=page.locator('#src-sub')
 await top.selectOption({index:1});await sub.selectOption({index:1})
 labels.push([await top.inputValue(),await sub.inputValue(),await sub.locator('option').allTextContents()])
 await top.selectOption({index:2});if(await sub.count())expect(await sub.inputValue()).toBe('')
 }
 proof(labels.map(x=>x.slice(0,2)));expect(labels[0]).toEqual(labels[1])
})
test('S34 CF-10 quyền chuyên môn theo phân công của cùng PHT',async()=>{
 const src=await currentSource();expect(src.permissions.canCreateVersion).toBe(true)
 const clear=()=>sql("delete from permission_grants where user_id=3 and reason='QA132'")
 try{
 sql("insert into permission_grants(user_id,permission_code,effect,reason,granted_by) values(3,'EDU_ACADEMIC_DUTY','REVOKE','QA132',2)")
 const dd=await fetchPlan(src.id);proof(dd.permissions);expect(dd.permissions.canCreateVersion).toBe(false)
 denied(await action(v,dd,'versions'));clear()
 sql("update staff_assignments set valid_to='2026-12-13' where id=10 and user_id=3")
 const r=await raw(v,'GET',g+'/'+src.id);proof([r.status,r.data?.permissions])
 if(r.status===200)expect(r.data.permissions.canCreateVersion).toBe(false);else denied(r)
 }finally{clear();sql("update staff_assignments set valid_to=null where id=10 and user_id=3")}
 expect((await fetchPlan(src.id)).permissions.canCreateVersion).toBe(true)
})
test('S35 TO-07 TO-11 TO-12 kiểm dòng đổi nguồn ở chế độ xem và sửa',async({page})=>{
 const x=(await list('TEAM',t)).find(a=>a.ageGroupId===3&&a.status==='DRAFT')
 await login(page,t);await pickYear(page,'2027-2028')
 const path='/education/goals/'+x.id
 await spaGo(page,path);await settle(page)
 const keep=by(page,/Giữ dấu tích hiện tại/)
 await expect(keep).toHaveCount(0);proof((await page.locator('main').innerText()).slice(0,270))
 await spaGo(page,path+'/edit')
 const cell=page.locator('.ga-source-review-cell').first();await expect(cell).toBeVisible()
 proof(await cell.evaluate(e=>[getComputedStyle(e).backgroundColor,e.innerText]))
 await keep.first().click();await expect(cell).not.toBeVisible()
 await page.reload();await settle(page);expect((await fetchPlan(x.id,t)).reviewItems.filter(y=>!y.resolved)).toEqual([])
})

test('S36 TO-15 CN-01 QT-11 lớp đổi nguồn khi duyệt xong bản tổ',async()=>{
 const x=(await list('TEAM',t)).find(a=>a.ageGroupId===3&&a.status==='DRAFT')
 const classes=async()=> (await read(t,'?schoolYearId=3')).branchPlans.map(y=>y.id)
 const before=await classes();expect(before).not.toContain('bp_22_'+x.id)
 const s=newSession();ok(await action(t,await fetchPlan(x.id,t),'start-editing',s));const first=await action(t,await fetchPlan(x.id,t),'submit',s)
 proof([first.status,first.errorCode,first.desc])
 if(first.errorCode===7212){
 const old=await fetchPlan(x.id,t);expect(old.reviewItems.every(y=>y.resolved)).toBe(true)
 await action(t,old,'finish-editing',s)
 const fixed=await updatePlan(t,old,b=>{const items=goal(b).contents;items[1].themeKeys=[];items[0].themeKeys=b.themes.map(y=>y.key)})
 ok(await action(t,fixed,'start-editing',s));ok(await action(t,await fetchPlan(x.id,t),'submit',s))
 }else ok(first)
 expect(await classes()).toEqual(before)
 const review=await fetchPlan(x.id,v);expect(review.permissions.canIssue).toBeTruthy()
 ok(await action(v,review,'issue'));const after=await classes()
 proof([before,after]);expect(after).toContain('bp_22_'+x.id);expect((await fetchPlan(x.id,v)).permissions.canIssue).toBe(false)
})
test('S37 NH-02 NH-03 NH-04 NH-06 NH-08 NH-09 tạo bản, lưu thứ tự cây và nhãn',async({page})=>{
 const src=await currentSource(),x=(await list('SCHOOL_YEAR',v)).find(a=>a.ageGroupId===3&&a.status==='DRAFT')||ok(await action(v,src,'versions'))
 const saved=await updatePlan(v,await fetchPlan(x.id),b=>{
 b.domains[0].rows=b.domains[0].rows.filter(a=>a.text!=='QA132 đổi thứ tự');goal(b).displayLabel='QA132'
 b.domains[0].rows.push({kind:'goal',text:'QA132 đổi thứ tự',contents:[{text:'Kiểm tra nhánh',themeKeys:[]}]})
 })
 const moved=await updatePlan(v,await fetchPlan(x.id),b=>{const a=b.domains[0].rows;a.splice(1,0,a.pop())})
 const rows=(await fetchPlan(x.id)).domains[0].rows;proof([x.id,rows.map(y=>[y.kind,y.goalNo,y.displayLabel])])
 expect(rows[1].goalNo).toBe(1);expect(rows[2].goalNo).toBe(2);expect(rows[2].displayLabel).toBe('QA132')
 expect((await fetchPlan(src.id)).domains).toEqual(src.domains)
 await login(page,v);await pickYear(page,'2027-2028');await spaGo(page,'/education/school-year-plans/'+x.id+'/edit');await settle(page)
 await expect(page.locator('#desc')).toBeVisible();const head=await page.locator('.ga-plan-section--goals').allTextContents();proof(head.map(s=>s.slice(0,130)))
 await expect(page.locator('main')).toContainText(/Mục tiêu/);expect(head.join(' ')).toMatch(/nội dung/i)
})
test('S38 CN-02 CN-03 CN-10 kiểm lịch nhánh, ghi chú và phạm vi lớp',async()=>{
 const id='bp_6_2',x=await findDoc(id),other=await findDoc('bp_3_2'),src=await fetchPlan(2,t)
 const idx=x.branches.findIndex(b=>b.themeId===14)
 expect(idx).toBeGreaterThan(-1)
 const trial=async(branches)=>saveDoc(await findDoc(id),{branches,names:undefined,notes:undefined})
 for(const patch of [{startDate:'2027-02-01'},{endDate:'2027-03-05'},{startDate:'2027-02-16'},{endDate:'2027-02-18'},{endDate:'2027-02-26'}]){
 const arr=structuredClone(x.branches);Object.assign(arr[idx],patch);const r=await trial(arr);proof([patch,r.status,r.errorCode,r.desc]);if(r.status===200){ok(await trial(x.branches))}else denied(r)
 }
 const arr=structuredClone(x.branches);arr[idx].name='QA132 mẫu lớp';arr[idx].note='QA132 ghi chú'
 ok(await trial(arr));try{
 expect((await findDoc(id)).branches.find(y=>y.name===arr[idx].name).note).toBe(arr[idx].note)
 expect((await fetchPlan(2,t)).branchTemplates).toEqual(src.branchTemplates)
 expect((await findDoc('bp_3_2'))?.branches).toEqual(other?.branches)
 }finally{ok(await trial(x.branches))}
})
import JSZip from 'jszip'
const annualPage=async page=>{
 const x=(await list('SCHOOL_YEAR',v)).find(a=>a.ageGroupId===3&&a.status==='DRAFT')
 await login(page,v);await pickYear(page,'2027-2028');await spaGo(page,'/education/school-year-plans/'+x.id+'/edit')
 await expect(page.locator('#desc')).toBeEditable({timeout:13000});return fetchPlan(x.id)
}
test('S39 NH-14 NH-15 NH-16 nhập Excel, CSV, giới hạn và hủy',async({page})=>{
 const src=await annualPage(page)
 const rows=[['Lĩnh vực','Loại dòng','Mục tiêu','Nội dung','Chủ đề'],['Phát triển thể chất','Mục tiêu','QA132 đọc bảng','Hoạt động QA132','CT0']]
 const z=new JSZip(),base='http://schemas.openxmlformats.org/',rel=base+'officeDocument/2006/relationships',ss=base+'spreadsheetml/2006/main'
 const link=(type,target)=>'<Relationships xmlns="'+base+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>'
 z.file('[Content_Types].xml','<Types xmlns="'+base+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>')
 z.file('_rels/.rels',link('officeDocument','xl/workbook.xml'));z.file('xl/_rels/workbook.xml.rels',link('worksheet','worksheets/sheet1.xml'))
 z.file('xl/workbook.xml','<workbook xmlns="'+ss+'" xmlns:r="'+rel+'"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>')
 z.file('xl/worksheets/sheet1.xml','<worksheet xmlns="'+ss+'"><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>'<c r="'+'ABCDE'[j]+(i+1)+'" t="inlineStr"><is><t>'+v+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>')
 const modal=page.getByRole('dialog',{name:'Nhập file mục tiêu'}),apply=modal.getByRole('button',{name:/Áp dụng vào kế hoạch/})
 for(const [name,buffer,valid] of [['loi.txt',Buffer.from('test'),false],['lon.csv',Buffer.alloc(2097153),false],['mt.csv',Buffer.from(rows.map(x=>x.join(',')).join('\n')),true],['mt.xlsx',await z.generateAsync({type:'nodebuffer'}),true]]){
 await by(page,/^Lấy và nhập nội dung/).click();await page.getByRole('menuitem',{name:'Nhập file',exact:true}).click()
 await modal.locator('input[type=file]').setInputFiles({name,buffer,mimeType:name.endsWith('.csv')?'text/csv':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
 if(valid){await page.waitForTimeout(900);proof([name,await modal.innerText()]);await modal.getByRole('radio',{name:/Chỉ thay phần/}).check();await expect(apply).toBeEnabled()}
 else{await expect(apply).toBeDisabled();await expect(modal).toContainText(name==='lon.csv'?/nhỏ hơn/:/Chọn file/)}
 proof([name,(await modal.innerText()).slice(-350)])
 await modal.getByRole('button',{name:'Hủy',exact:true}).click()
 }
 const end=await fetchPlan(src.id);for(const k of ['revision','title','ageGroupId','status','history','domains','themes'])expect(end[k]).toEqual(src[k])
})
test('S40 NH-07 NH-08 lấy mục tiêu Bộ rồi kiểm dữ liệu đích trước lưu',async({page})=>{
 const src=await annualPage(page)
 await by(page,/^Lấy và nhập nội dung/).click();await page.getByRole('menuitem',{name:/Chương trình của Bộ/}).click()
 const dlg=page.getByRole('dialog');await dlg.getByRole('checkbox').first().check()
 const add=dlg.getByRole('button',{name:/Thêm .*mục tiêu/});proof(await add.innerText());await add.click()
 await expect(dlg).not.toBeVisible()
 expect((await fetchPlan(src.id)).domains).toEqual(src.domains)
})
test('S41 CT-04 CT-05 CT-06 CT-07 CT-09 CT-10 sửa thẻ và xếp trùng trong hai ngày',async()=>{
 const tp='tp_6_11',week='wp_6_2026-12-14',base=await findDoc(tp),w0=await findDoc(week),src=await fetchPlan(2,t)
 const marker='QA132 hoạt động mới',card={id:'test132',name:marker,slot:'hoc',goalIds:['137','244'],contentRefs:[]}
 const save=async activities=>ok(await saveDoc(await findDoc(tp),{activities}))
 try{
 await save([...base.activities,card]);let x=await findDoc(tp)
 expect(x.activities.find(a=>a.name===marker).goalIds).toEqual(card.goalIds)
 const pick={cardId:card.id,text:card.name,goalIds:card.goalIds}
 const p={...w0.picks,'hoc.0':[pick],'hoc.1':[pick]}
 ok(await saveDoc(await findDoc(week),{picks:p}))
 const wk=await findDoc(week);proof([wk.picks['hoc.0'],wk.picks['hoc.1']]);expect(wk.picks['hoc.1'][0].cardId).toBe(card.id)
 await save([...base.activities,{...card,name:'QA132 đổi tên',goalIds:['137']}])
 const y=await findDoc(tp);expect(y.activities.find(a=>a.id===card.id).goalIds).toEqual(['137'])
 proof((await findDoc(week)).picks['hoc.0'])
 expect((await fetchPlan(2,t)).domains).toEqual(src.domains)
 }finally{ok(await saveDoc(await findDoc(week),{picks:w0.picks}));await save(base.activities)}
 expect((await findDoc(tp)).activities.some(a=>a.id===card.id)).toBe(false)
})
test('S42 CT-08 CT-12 CT-13 CT-14 QT-13 NG-03 gửi khi thiếu ở học kỳ một',async()=>{
 const id='sp_6_2_1',x=await findDoc(id),b=await findDoc('bp_6_2')
 const submit=async()=>act(t,await findDoc(id),'submit')
 const missing=async()=>{const r=await submit();proof([r.status,r.errorCode,r.desc,r.data?.details?.slice(0,2)]);if(r.status===200){ok(await act(v,await queue(id,v),'reject','QA132 trả lại'))}else denied(r)}
 try{
 const clone=structuredClone(b.branches);clone.find(a=>a.themeId===12).name=''
 const r=await saveDoc(b,{branches:clone,names:undefined,notes:undefined});proof([r.status,r.errorCode]);if(r.status===200)await missing()
 }finally{const after=await findDoc(b.id);if(after.version!==b.version)ok(await saveDoc(after,{branches:b.branches,names:undefined,notes:undefined}))}
 for(const [table,code] of [['edu_theme_plans','tp_6_12'],['edu_week_plans','wp_6_2027-01-04']]){
 const where="id=(select id from edu_plan_documents where code='"+code+"')"
 sql("create table if not exists qa132_"+table+" as select * from "+table+" where "+where+";update "+table+" set content='{}' where "+where)
 try{await missing()}finally{sql("update "+table+" as t set content=b.content from qa132_"+table+" b where b.id=t.id")}
 }
 expect((await findDoc(id)).status).toBe('DRAFT')
 const day=await findDoc('dd_6_2026-12-28');proof([day.permissions,(await findDoc('ds_6_12')).permissions])
 denied(await act(t,await findDoc('ds_6_12'),'submit'))
})
test('S43 NG-06 NG-07 NG-11 NG-12 kiểm nhiều bước và ghi lại trong hai ngày',async()=>{
 const base=await findDoc(dd),days=structuredClone(base.days)
 for(const [i,day] of days.slice(0,2).entries()){
 const sec=day.sections.hoc
 sec.rows=[{...sec.rows[0],id:newSession(),title:'QA132 thêm '+i},...sec.rows]
 sec.aims='QA132 giữ tay '+i
 }
 try{ok(await saveDoc(base,{days}))
 const saved=await findDoc(dd);for(let i=0;i<2;i++){const sec=saved.days[i].sections.hoc;expect(sec.aims).toBe('QA132 giữ tay '+i);expect(sec.rows[0].title).toBe('QA132 thêm '+i)}
 const again=structuredClone(saved.days);again[0].sections.hoc.rows.reverse();again[1].sections.hoc.rows.shift()
 ok(await saveDoc(saved,{days:again}));const z=await findDoc(dd);expect(z.days[0].sections.hoc.rows.at(-1).title).toBe('QA132 thêm 0')
 expect(z.days[1].sections.hoc.rows).toHaveLength(base.days[1].sections.hoc.rows.length)
 }finally{ok(await saveDoc(await findDoc(dd),{days:base.days}))}
})
test('S44 DG-01 DG-02 DG-03 đánh giá ngày trước và sau đổi bản tuần',async()=>{
 const path='/classes/6/daily-assessment?date=',state=async date=>get(path+date)
 const dates=['2026-12-14','2026-12-11','2026-12-13']
 const set=status=>sql("update edu_plan_documents set status='"+status+"' where code='wp_6_2026-12-14'")
 const draft=await state(dates[0])
 try{set('APPROVED')
 for(const date of dates){if(date==='2026-12-13'){expect((await raw(t,'GET',path+date)).errorCode).toBe(7302);continue}const x=await state(date);proof([date,x.lesson?.activities?.map(a=>a.key),x.rows.length,x.lesson!=null])}
 const saved=await state(dates[0]);expect(saved.lesson).not.toBeNull()
 set('DRAFT');expect((await state(dates[0])).lesson).toEqual(draft.lesson);set('APPROVED')
 expect((await state(dates[0])).rows).toEqual(saved.rows)
 }finally{set('DRAFT')}
})
test('S45 UI-04 lỗi mạng khi tải và thử lại',async({page,context})=>{
 await login(page,t);await go(page,'/education/branches')
 await context.setOffline(true)
 try{await spaGo(page,'/education/day-plans');await page.waitForTimeout(1300);proof((await page.locator('main').first().innerText()).slice(0,180))}
 finally{await context.setOffline(false)}
 const retry=by(page,/Thử lại|Tải lại/)
 if(await retry.isVisible())await retry.click();else await page.reload()
 await expect(page.locator('main').first()).toContainText(/Kế hoạch giáo dục ngày/)
})
test('S46 NH-16 CSV không có cột Chủ đề không được trả lỗi máy chủ',async({page})=>{
 await annualPage(page);await by(page,/^Lấy và nhập nội dung/).click();await page.getByRole('menuitem',{name:'Nhập file',exact:true}).click()
 const dlg=page.getByRole('dialog'),res=page.waitForResponse(r=>r.url().includes('education-plans')&&r.request().method()==='POST'&&r.url().includes('preview'),{timeout:7000})
 await dlg.locator('input[type=file]').setInputFiles({name:'missing.csv',mimeType:'text/csv',buffer:Buffer.from('Lĩnh vực,Loại dòng,Mục tiêu,Nội dung\nPhát triển thể chất,Mục tiêu,QA132 đọc bảng,Hoạt động QA132')})
 const r=await res;proof([r.status(),new URL(r.url()).pathname]);expect(r.status()).toBeLessThan(500)
})
test('S47 CT-12 CT-13 QT-13 thiếu liên kết chủ đề hoặc tuần tại thời điểm gửi',async()=>{
 for(const [field,value,code,kind] of [['theme_id',11,'tp_6_12','theme'],['week_start','2027-02-01','wp_6_2027-01-04','week']]){
 const tab=kind==='theme'?'edu_plan_documents':'edu_week_plans'
 const where=" where id=(select id from edu_plan_documents where code='"+code+"')"
 const original=sql('select '+field+' from '+tab+where)
 const change=arg=>sql('update '+tab+' set '+field+"='"+arg+"'"+where)
 try{if(kind==='theme')change(21);else change(value)
 const r=await act(t,await findDoc('sp_6_2_1'),'submit');proof([r.status,r.errorCode,r.data?.details?.slice(0,3)])
 if(r.status===200)ok(await act(v,await queue('sp_6_2_1',v),'reject','QA132 trả lại'))
 expect(r.errorCode).toBe(7387);expect(r.data.details.some(x=>x.kind===kind)).toBe(true)
 }finally{change(original)}
 }
})
test('S48 XF-01 XF-02 CN-05 phạm vi xuất theo vai trò và bản cũ',async()=>{
 for(const user of [v,h,t,t2]){
 for(const level of ['TEAM','SCHOOL_YEAR']){
 const plans=(await list(level,user)).filter(x=>x.ageGroupId===3&&x.status==='APPROVED')
 for(const x of plans){const r=await raw(user,'GET',g+'/'+x.id);proof([user,level,x.id,r.status,r.data?.permissions?.canExport]);if(r.status!==200)denied(r);else expect(typeof r.data.permissions.canExport).toBe('boolean')}
 }
 const z=await read(user);proof([user,...[z.branchPlans,z.classThemePlans,z.weekPlans,z.dayPlans].map(a=>a.find(y=>y.classId=='6')?.permissions?.canExport)])
 }
})
test('S49 NG-03 NG-07 HL-10 trước khi duyệt và các công cụ trên hai ngày',async({page})=>{
 await lessonPage(page,t)
 await clickAction(page,'Dạy học ngày này')
 await expect(page.locator('.ga-teaching')).toBeVisible()
 await expect(page.getByText(/Xem thử bản đã lưu/)).toBeVisible()
 await page.getByRole('link',{name:'Quay lại kế hoạch'}).click()
 await clickAction(page,'Chỉnh sửa')
 for(const label of [/Thứ 2/,/Thứ 3/]){
 await page.getByRole('tab',{name:label}).click()
 const buttons=await page.locator('main button:visible').evaluateAll(els=>els.map(e=>e.title||e.getAttribute('aria-label')||e.innerText).filter(x=>x.trim()).slice(0,35))
 proof(buttons)
 await expect(page.locator('.ga-day-activity-tables textarea:visible').first()).toBeEditable()
 }
})
test('S50 DK-03 XF-01 CT-15 bản trước thiếu lịch vẫn đọc và tải Word được',async({page})=>{
 const versions=(await findDoc(sp)).releases,release=versions.slice().sort((a,b)=>a.version-b.version)[0],id=Number(release.id)
 expect(id).toBeGreaterThan(0)
 const path=d+'/releases/'+id,old=await get(path),key=old.members.findIndex(y=>y.kind==='branch')
 expect(key).toBeGreaterThanOrEqual(0)
 const where=" where doc_type='RELEASE' and id="+id
 sql('create table if not exists qa132_release as select id,print_snapshot from edu_plan_documents'+where)
 try{
 sql("update edu_plan_documents set print_snapshot=print_snapshot #- '{members,"+key+",content,themeSchedules}'"+where)
 const z=await get(path);expect(z.members[key].content.themeSchedules).toBeUndefined();expect(z.members[key].names).toEqual(old.members[key].names)
 await login(page,t);await go(page,'/education/theme-plans/6?hk=2');await by(page,/Bản ban hành 1\b/).click()
 const modal=page.getByRole('dialog');await expect(modal.frameLocator('iframe').locator('body')).toContainText('MỤC TIÊU')
 const dl=page.waitForEvent('download');await modal.getByRole('button',{name:/Xuất Word/}).click()
 const file=await dl;proof([id,file.suggestedFilename()]);expect(await file.failure()).toBeNull()
 }finally{sql("update edu_plan_documents d set print_snapshot=s.print_snapshot from qa132_release s where d.id=s.id and d.id="+id)}
 expect((await get(path)).members).toEqual(old.members)
})
test('S51 NG-05 NG-07 NG-04 lấy từ tuần giữ nội dung gõ tay sau lưu',async({page})=>{
 const x=await findDoc(dd),days=structuredClone(x.days)
 for(const [i,day] of days.slice(0,2).entries()){day.sections.hoc.prep='QA132 tay '+i;day.sections.hoc.aims='';day.prefilled=(day.prefilled||[]).filter(k=>k!=='hoc')}
 ok(await saveDoc(x,{days}))
 try{await lessonPage(page,t);await clickAction(page,'Chỉnh sửa')
 for(const label of [/Thứ 2/,/Thứ 3/]){
 await page.getByRole('tab',{name:label}).click()
 await expect(by(page,/Lấy từ kế hoạch tuần/)).toHaveCount(0);await expect(by(page,/AI soạn giáo án/)).toBeEnabled()
 }
 await page.keyboard.press('Control+s')
 await expect.poll(async()=> (await findDoc(dd)).days.slice(0,2).filter(day=>day.sections.hoc.aims).length).toBe(2)
 const saved=await findDoc(dd);for(let i=0;i<2;i++)expect(saved.days[i].sections.hoc.prep).toBe('QA132 tay '+i)
 }finally{ok(await saveDoc(await findDoc(dd),{days:x.days}))}
})
test('S52 TO-07 TO-08 TO-09 TO-11 TO-14 NH-04 phiên bản năm thay nội dung và chủ đề',async()=>{
 const src=(await list('SCHOOL_YEAR',v)).find(y=>y.ageGroupId===3&&y.status==='DRAFT')
 const x=await updatePlan(v,await fetchPlan(src.id),body=>{
 const rows=body.domains[0].rows
 rows[2].text='QA132 thay câu mục tiêu'
 rows[2].contents.push({text:'QA132 bổ sung',themeKeys:[]})
 body.themes[0].name='QA132 thay tên chủ đề'
 })
 const s=newSession();ok(await action(v,x,'start-editing',s));ok(await action(v,await fetchPlan(x.id),'submit',s));ok(await action(h,await fetchPlan(x.id,h),'issue'))
 const team=(await list('TEAM',t)).find(y=>y.curriculumSourcePlanId===x.id),draft=await fetchPlan(team.id,t)
 proof([draft.id,draft.reviewItems.map(i=>i.itemKind),draft.newItems.map(i=>i.itemKind),draft.domains[0].rows.map(a=>[a.goalNo,a.displayLabel])])
 expect(draft.status).toBe('DRAFT');expect(draft.reviewItems.length).toBeGreaterThan(0)
 expect(draft.domains[0].rows.some(a=>a.displayLabel==='QA132')).toBe(true)
 try{
 sql("update school_years set start_date='2026-12-14' where id=3")
 const late=await fetchPlan(team.id,t);proof([late.timeLock,late.permissions])
 expect(late.timeLock.deadlineState).toBe('OVERDUE');denied(await action(t,late,'submit'))
 const principal=await raw(h,'GET',g+'/'+team.id);proof([principal.status,principal.data?.timeLock?.canUnlock])
 }finally{sql("update school_years set start_date='2027-09-01' where id=3")}
})
test('S53 TO-08 TO-11 TO-12 QT-13 ô giao dòng và cột đỏ',async({page})=>{
 const y=(await list('TEAM',t)).find(x=>x.ageGroupId===3&&x.status==='DRAFT'),team=await fetchPlan(y.id,t)
 await login(page,t);await pickYear(page,'2027-2028');await spaGo(page,'/education/goals/'+team.id+'/edit')
 const header=page.locator('th.ga-source-review-cell').first()
 await expect(header).toBeVisible()
 const row=page.locator('tr').filter({has:page.getByRole('button',{name:/Giữ dấu tích hiện tại/})}).first()
 const tick=row.locator('td.ga-theme-tick-cell').first()
 await expect(tick).toBeVisible()
 const other=page.locator('.ga-theme-tick-cell:not(.ga-source-review-cell) button').last()
 await other.click()
 const before=await fetchPlan(y.id,t);expect(before.domains).toEqual(team.domains)
 const response=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().endsWith('/goals/'+y.id),{timeout:8000})
 await tick.locator('button').click()
 const r=await response;proof([r.status(),team.reviewItems.map(i=>i.itemKind)])
 expect(r.status()).toBe(200)
 const after=await fetchPlan(y.id,t);proof(after.reviewItems.map(i=>[i.itemKind,i.resolved]))
 expect(after.reviewItems.every(i=>i.resolved)).toBe(true)
 const ticks=x=>x.domains.flatMap(d=>d.rows.flatMap(a=>a.contents.map(c=>c.themeIds.length)))
 expect(ticks(after).filter((n,i)=>n!==ticks(team)[i])).toHaveLength(1)
})
test('S54 NG-03 CN-06 CT-08 trước duyệt chặn tạo mới ngày nhưng lưu được ngày cũ',async()=>{
 const old=await findDoc('dd_6_2026-12-28'),base=await findDoc('sp_6_2_1')
 expect(base.status).toBe('DRAFT');expect(old.permissions.canEdit).toBe(true)
 ok(await saveDoc(old))
 const start='2027-01-04',id='dd_6_'+start;expect(await findDoc(id)).toBeFalsy()
 const days=old.days.map((day,i)=>({...day,date:'2027-01-0'+(4+i)}))
 const r=await saveDoc({...old,id,weekStart:start,days,version:-1,dossierVersion:(await findDoc('ds_6_12')).version})
 proof([r.status,r.errorCode,r.desc]);denied(r);expect(await findDoc(id)).toBeFalsy()
})
test('S55 CN-07 CN-06 PH-05 CT-15 xóa nhánh có ngày Nháp, đối chiếu bản đã phát hành',async()=>{
 const branch=await findDoc('bp_6_2'),old=await findDoc(sp),other=await findDoc('dd_6_2027-01-25')
 const url=d+'/releases/'+old.releases.at(-1).id,prior=await get(url)
 const write=async branches=>saveDoc(await findDoc(branch.id),{branches,names:undefined,notes:undefined})
 const next=branch.branches.filter(y=>y.startDate!=='2027-01-18')
 const r=await write(next);proof([r.status,r.errorCode,r.desc])
 if(r.status===200)try{
 const after=await findDoc(dd);proof([after?.status,after?.version]);expect((await get(url)).members).toEqual(prior.members)
 expect((await findDoc(other.id)).days).toEqual(other.days)
 }finally{ok(await write(branch.branches))}
 else denied(r)
})
test('S56 NG-01 CT-02 UI-01 UI-03 năm, tổ và chọn tuần trên điện thoại',async({page})=>{
 await login(page,t);await pickYear(page,'2027-2028')
 const y=(await list('TEAM',t)).find(x=>x.ageGroupId===3&&x.status==='APPROVED'&&x.current)
 for(const path of ['/education/goals/'+y.id,'/education/school-year-plans/'+y.curriculumSourcePlanId]){
 await spaGo(page,path);await settle(page)
 const heads=page.locator('main table:visible thead th:visible')
 await expect(heads.first()).toBeVisible()
 await heads.last().evaluate(e=>e.scrollIntoView({block:'start'}))
 proof([path,await heads.evaluateAll(es=>[...new Set(es.map(e=>getComputedStyle(e).position))])])
 }
 await pickYear(page,'2026-2027');await page.setViewportSize({width:390,height:844})
 for(const path of [day('2027-01-18'),'/education/theme-plans/6?hk=2']){
 await go(page,path);await settle(page)
 const main=page.locator('main');proof([path,await main.locator('select:visible').count(),(await main.innerText()).slice(0,140)])
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
 }
})
test('S57 CT-14 CT-09 NG-12 đầu kỳ và cuối năm với cùng dữ liệu bỏ gắn mục tiêu',async()=>{
 for(const id of ['sp_6_2_1',sp]){
 const final=id===sp,x=await findDoc(id)
 if(final)ok(await act(t,x,'revise'))
 const where=" where id in (select id from edu_plan_documents where classroom_id=6 and doc_type='WEEK')"
 sql("create table if not exists qa132_weeks_before as select id,content from edu_week_plans"+where)
 try{
 sql("update edu_week_plans set content=content-'picks'"+where)
 const r=await act(t,await findDoc(id),'submit')
 proof([id,r.status,r.errorCode,r.desc,r.data?.details?.slice(0,2)])
 if(r.status===200)ok(await act(v,await queue(id,v),'reject','QA132 trả lại'))
 if(final){denied(r);expect(r.desc).toMatch(/mục tiêu/i)}else ok(r)
 }finally{
 sql("update edu_week_plans w set content=b.content from qa132_weeks_before b where w.id=b.id")
 if(final)ok(await act(t,await findDoc(id),'discard_revision'))
 }
 }
})
test('S58 CN-07 NG-03 NG-08 NG-09 NG-10 NG-11 NG-12 thiếu cả tuần rồi bổ sung lại tuần',async()=>{
 const start='2027-01-18',other=await findDoc('dd_6_2027-01-25'),root=await findDoc(ds),wk=await findDoc(wp)
 expect(wk.status).toBe('APPROVED');expect(await findDoc(dd)).toBeFalsy()
 const submit=async()=>act(t,await findDoc(ds),'submit')
 const r=await submit();proof([r.status,r.errorCode,r.desc,r.data?.details?.length]);denied(r)
 const days=other.days.map((z,i)=>({...z,date:'2027-01-'+(18+i)}));days[0].sections.hoc.aims='  '
 const fresh={...other,id:dd,days,weekStart:start,version:-1,dossierVersion:root.version,dayGoals:undefined}
 const created=await saveDoc(fresh);proof([created.status,created.errorCode,created.desc]);ok(created)
 const missing=await submit();proof([missing.status,missing.errorCode,missing.data?.details?.length]);expect(missing.errorCode).toBe(7390)
 const y=await findDoc(dd);y.days[0].sections.hoc.aims='QA132 tự viết'
 ok(await saveDoc(y));expect((await findDoc(dd)).days[0].sections.hoc.aims).toBe('QA132 tự viết')
 expect((await findDoc(wp)).grid).toEqual(wk.grid)
})
test('S59 CF-10 CN-05 CT-15 QT-01 QT-12 PHT thu quyền trên bản đã ban hành và nháp',async({page})=>{
 const inspect=async()=>{const x=await read(v),pick=key=>Object.values(x).filter(Array.isArray).flat().find(a=>a.id===key)
 const result=['bp_6_2','tp_6_11','tp_6_13',sp,ds].map(id=>{const a=pick(id);return [id,a?.status,a?.permissions?.canEdit,a?.history?.length]});proof(result);return pick}
 await inspect()
 try{
 sql("insert into permission_grants(user_id,permission_code,effect,reason,granted_by) values(3,'EDU_ACADEMIC_DUTY','REVOKE','QA132',2)")
 await login(page,v);await go(page,'/education/theme-plans/6?hk=2')
 const visible=await inspect()
 expect(visible('bp_6_2')).toBeTruthy();expect(visible('tp_6_13').status).toBe('APPROVED');expect(visible('tp_6_11')?.status).not.toBe('DRAFT')
 expect(visible('tp_6_13').permissions.canEdit).toBeFalsy();denied(await saveDoc(visible('tp_6_13'),{},v));await expect(by(page,'Chỉnh sửa')).not.toBeVisible()
 }finally{sql("delete from permission_grants where user_id=3 and reason='QA132'")}
})
test('S60 PH-09 PH-13 UI-05 năm thiếu mốc học kỳ và màn quá hạn',async({page})=>{
 const getLate=async u=>raw(u,'GET',d+'/overdue?schoolYearId=1')
 denied(await getLate(t));denied(await getLate(v));ok(await getLate(h))
 const cols=['semester1_start','semester1_end','semester2_start','semester2_end']
 const dates=sql('select '+cols.join(',')+' from school_years where id=1').split('|')
 const set=vals=>sql("update school_years set "+cols.map((c,i)=>c+'='+vals[i]).join(',')+" where id=1")
 try{set(cols.map(()=>'null'));const r=await raw(t,'GET',d);proof([r.status,r.errorCode,r.data?.semesterPackages?.map(x=>x.deadlineState)]);expect(r.status).toBeLessThan(500)}
 finally{set(dates.map(x=>"'"+x+"'"))}
 await login(page,h);await spaGo(page,'/education/overdue');await settle(page);await expect(page.locator('main')).toContainText(/quá hạn/i)
 proof((await page.locator('main').innerText()).slice(0,120))
})
test('S61 NG-07 NG-08 PH-05 tạo phần tuần riêng và dùng lại bài cùng tên',async({page})=>{
 const other=await findDoc('dd_6_2027-01-25'),wk=await findDoc(wp),base=await findDoc(dd)
 const days=structuredClone(other.days)
 for(const [i,day] of days.slice(0,2).entries())day.sections.hoc.rows[0].teacher='QA132 cô dạy '+i
 const week={grid:wk.grid,picks:wk.picks,aims:wk.aims,cards:[]}
 const r=await saveDoc(other,{week,days});proof([r.status,r.errorCode,r.desc]);ok(r)
 expect((await findDoc(other.id)).effectiveWeek).toBe('dossier')
 expect((await findDoc(wp)).grid).toEqual(wk.grid)
 await lessonPage(page,t);await clickAction(page,'Chỉnh sửa')
 for(const label of [/Thứ 2/,/Thứ 3/]){
 await page.getByRole('tab',{name:label}).click()
 const reuse=by(page,/Dùng lại bài đã soạn/)
 await reuse.click()
 }
 expect((await findDoc(dd)).days).toEqual(base.days)
 await page.keyboard.press('Control+s')
 await expect.poll(async()=> (await findDoc(dd)).days[0].sections.hoc.rows[0].teacher).toBe('QA132 cô dạy 0')
 const saved=await findDoc(dd);expect(saved.days[1].sections.hoc.rows[0].teacher).toBe('QA132 cô dạy 1');expect(saved.days[0].sections.hoc.aims).toBe(base.days[0].sections.hoc.aims)
})
test('S62 PH-04 PH-05 xác nhận hủy rồi bỏ phiên bản ngày, dọn tuần riêng',async({page})=>{
 const before=await findDoc(ds);expect(before.canDiscardRevision).toBe(true)
 const prior=await findDoc('dd_6_2027-01-25'),branch=await findDoc('bp_6_2')
 await lessonPage(page,t)
 const open=by(page,/Xóa phiên bản điều chỉnh/),dlg=page.getByRole('dialog')
 await open.click();await dlg.getByRole('button',{name:'Quay lại',exact:true}).click()
 expect((await findDoc('dd_6_2027-01-25')).days).toEqual(prior.days)
 await open.click();await dlg.getByRole('button',{name:'Xóa phiên bản',exact:true}).click()
 await expect.poll(async()=> (await findDoc(ds)).status).toBe('APPROVED')
 const after=await findDoc('dd_6_2027-01-25')
 proof([prior.effectiveWeek,after.effectiveWeek]);expect(after.effectiveWeek).toBe('semester')
 expect(JSON.stringify(after.days)).not.toContain('QA132 cô dạy');expect((await findDoc(branch.id)).branches).toEqual(branch.branches)
})
test('S63 PH-04 PH-05 xác nhận hủy rồi bỏ điều chỉnh học kỳ',async({page})=>{
 const pkg=await findDoc(sp),before=await findDoc(wp);if(pkg.status==='APPROVED')ok(await act(t,pkg,'revise'))
 const key='QA132 thay riêng',doc=await findDoc(wp)
 ok(await saveDoc(doc,{aims:{...doc.aims,knowledge:key}}))
 await login(page,t);await go(page,'/education/theme-plans/6?hk=2')
 const open=by(page,/Xóa phiên bản điều chỉnh/),dlg=page.getByRole('dialog')
 await open.click();await dlg.getByRole('button',{name:'Quay lại',exact:true}).click()
 expect((await findDoc(wp)).aims.knowledge).toBe(key)
 await open.click();await dlg.getByRole('button',{name:'Xóa phiên bản',exact:true}).click()
 await expect.poll(async()=> (await findDoc(sp)).status).toBe('APPROVED')
 expect((await findDoc(wp)).aims.knowledge).not.toBe(key)
})
test('S64 XF-01 XF-02 NH-02 tải Word từ năm và tổ, mở bản cũ',async({page})=>{
 await login(page,v);await pickYear(page,'2027-2028')
 for(const [level,url] of [['SCHOOL_YEAR','school-year-plans'],['TEAM','goals']]){
 const group=(await list(level,v)).filter(x=>x.ageGroupId===3&&x.status==='APPROVED')
 for(const x of group.slice(0,2)){
 await spaGo(page,'/education/'+url+'/'+x.id);await settle(page)
 await clickAction(page,'Xuất file')
 const dlg=page.getByRole('dialog');await expect(dlg.frameLocator('iframe').locator('body')).toContainText(/mục tiêu/i)
 const pr=page.waitForEvent('download',{timeout:10000});await dlg.getByRole('button',{name:/Xuất Word/}).click()
 const f=await pr;expect(await f.failure()).toBeNull();proof([x.id,f.suggestedFilename()])
 await page.keyboard.press('Escape')
 }
 }
})
test('S65 CT-11 CT-03 lọc MT và mở liên kết ngày của tuần',async({page})=>{
 await login(page,t);await go(page,'/education/theme-plans/6?hk=2')
 await page.getByRole('tab',{name:/Bảng phủ MT/}).click()
 const filter=page.locator('select').filter({has:page.locator('option[value=missing]')})
 const days=page.getByRole('button',{name:/Mở tuần/});await expect(days.first()).toBeVisible()
 const all=await days.count();await filter.selectOption('missing')
 expect(await days.count()).toBe(0);await filter.selectOption('contents');await filter.selectOption('all')
 const link=await days.first().getAttribute('aria-label');proof([all,link])
 await days.first().click();await settle(page);await expect(page.locator('main')).toContainText(/Thứ 2/)
})
test('S66 CT-04 CT-05 CT-06 NH-02 tùy chọn MT và khôi phục sau lưu',async({page})=>{
 const source=await fetchPlan(2,t),orig=await findDoc('tp_6_11')
 await login(page,t);await go(page,'/education/class/6/themes/11');await clickAction(page,'Chỉnh sửa')
 const open=async()=>{await page.locator('.ga-theme-goal-head button').filter({hasText:'Mục tiêu'}).first().click()
 await page.getByRole('menuitem',{name:'Tùy chọn mục tiêu'}).click()}
 await open();const dlg=page.getByRole('dialog'),apply=dlg.getByRole('button',{name:/Áp dụng/})
 const check=dlg.getByRole('checkbox',{checked:true}).first()
 proof([await apply.innerText(),await dlg.getByRole('checkbox').count()])
 await check.click();await apply.click();await page.keyboard.press('Control+s')
 await expect.poll(async()=> (await findDoc(orig.id)).version).toBeGreaterThan(orig.version)
 expect((await fetchPlan(2,t)).domains).toEqual(source.domains)
 await page.reload();await clickAction(page,'Chỉnh sửa');await open()
 await dlg.getByRole('button',{name:/Khôi phục về mặc định/}).click();await apply.click()
 await page.keyboard.press('Control+s');await settle(page)
 proof([(await findDoc(orig.id)).version,orig.version])
})
test('S67 NH-03 NH-06 NH-07 NH-08 NH-09 chọn toàn bộ nguồn Bộ, hủy xóa rồi bỏ cha giữ con',async({page})=>{
 const src=await currentSource()
 if(!(await list('SCHOOL_YEAR',v)).some(y=>y.status==='DRAFT'&&y.ageGroupId===3))ok(await action(v,src,'versions'))
 const draft=await annualPage(page)
 const menu=by(page,/^Lấy và nhập nội dung/)
 await menu.click();await page.getByRole('menuitem',{name:/Chương trình của Bộ/}).click()
 const dlg=page.getByRole('dialog')
 await dlg.getByRole('button',{name:'Chọn tất cả',exact:true}).click()
 const add=dlg.getByRole('button',{name:/Thêm .*mục tiêu/});proof(await add.innerText());await add.click()
 const del=by(page,/Xóa lĩnh vực con/);await del.click()
 await dlg.getByRole('button',{name:/Quay lại|Hủy/}).first().click()
 const n=await page.locator('textarea').count();await del.click()
 await dlg.getByRole('button',{name:'Bỏ lĩnh vực con'}).click()
 proof([n,await page.locator('textarea').count()]);expect((await fetchPlan(draft.id)).domains).toEqual(draft.domains)
})
test('S68 PH-09 PH-10 PH-13 lọc lớp, kỳ, loại ở danh sách và đi tới chi tiết',async({page})=>{
 await login(page,h);await spaGo(page,'/education/overdue');await settle(page)
 const main=page.locator('main'),row=main.locator('tbody tr.row-click').first()
 await expect(row).toBeVisible()
 for(const field of ['age','class','kind','hk']){
 if(field==='kind')await main.locator('summary').first().click()
 const box=main.locator('select[id$="-'+field+'"]')
 if(await box.count()){
 const vals=await box.locator('option').allTextContents();proof([field,vals.slice(0,8)])
 if(vals.length>1 && await box.isEnabled()){await box.selectOption({index:field==='age'?5:1});await settle(page);if(field!=='age')await box.selectOption({index:0});await settle(page)}
 }}
 await main.locator('summary').first().click();await main.locator('select').filter({has:page.locator('option',{hasText:'Mẫu giáo 4–5'})}).first().selectOption({index:0});await settle(page);
 const docKey=await row.getAttribute('data-doc-key')
 await row.locator('.ga-cell-title').click();await settle(page)
 const actual=new URL(page.url());proof(actual.pathname)
 expect(actual.searchParams.get('overdue')).toBe('1')
 if(docKey)expect(actual.searchParams.get('deadlineDoc')).toBe(docKey)
 await expect(page.locator('main')).not.toContainText(/không có quyền|không tìm thấy/i)
})
test('S69 NH-08 NH-09 chọn nguồn từng phần, kiểm lịch và hủy',async({page})=>{
 const src=await annualPage(page)
 const modal=page.getByRole('dialog')
 for(const kind of ['goals','themes']){
 if(kind==='goals'){await by(page,/^Lấy và nhập nội dung/).click();await page.getByRole('menuitem',{name:'Lấy kế hoạch năm'}).click()}
 else await by(page,/Lấy chủ đề từ kế hoạch có sẵn/).click()
 await settle(page)
 const opt=modal.getByRole('checkbox',{disabled:false})
 const summary=(await modal.innerText()).slice(0,250);proof([kind,summary,await opt.count()])
 if(await opt.count())await opt.first().click()
 await modal.getByRole('button',{name:'Hủy',exact:true}).click()
 }
 const unchanged=await fetchPlan(src.id)
 for(const key of ['domains','themes','breaks','branchTemplates','revision'])expect(unchanged[key]).toEqual(src[key])
})
test('S70 UI-02 UI-04 QT-06 QT-13 xung đột hai phiên nhập cùng lịch',async({page})=>{
 await login(page,t);await go(page,'/education/branches/6');await clickAction(page,'Chỉnh sửa')
 const x=await findDoc('bp_6_2'),notes=page.locator('main textarea:visible')
 const first=notes.first()
 await first.fill('QA132 bản B')
 const arr=structuredClone(x.branches);arr.find(y=>y.themeId===14).note='QA132 bản A'
 const patch=async branches=>saveDoc(await findDoc(x.id),{branches,names:undefined,notes:undefined})
 ok(await patch(arr))
 try{
 const resp=page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('class-docs/branch'),{timeout:9000})
 await page.keyboard.press('Control+s');const r=await resp;proof(r.status());expect(r.status()).toBe(409)
 await settle(page);expect((await findDoc(x.id)).branches.find(y=>y.themeId===14).note).toBe('QA132 bản A')
 const boxes=await notes.evaluateAll(es=>es.map(e=>e.value))
 proof([boxes.includes('QA132 bản B'),(await page.locator('main').innerText()).slice(0,160)])
 expect(boxes).toContain('QA132 bản B')
 }finally{ok(await patch(x.branches))}
})
test('S71 QT-08 QT-11 QT-12 CF-10 CN-06 CT-15 ba người duyệt độc lập và hàng chờ',async()=>{
 const id='sp_6_2_1',base=await roles()
 expect((await findDoc(id)).status).toBe('DRAFT')
 const undo=()=>sql("delete from permission_grants where reason='QA132 CM' and user_id=3")
 try{
 sql("update staff_assignments set user_id=10 where id=17 and user_id=9")
 ok(await setRoles(policy(base,'SEMESTER_PACKAGE',[T],[L,V,P])))
 ok(await act(t,await findDoc(id),'submit'))
 for(const [user,role] of [[t2,L],[v,V],[h,P]]){
 const x=await findDoc(id);proof([user,x.status,x.review.waitingRole]);expect(x.review.waitingRole).toBe(role)
 denied(await act(t,x,'approve'))
 const inQ=await queue(id,user);expect(inQ.permissions.canApprove).toBeTruthy()
 if(role===L){
 const b=await findDoc('bp_6_2'),rows=structuredClone(b.branches);rows.find(a=>a.themeId===12).note='QA132 khóa kỳ'
 const r=await saveDoc(b,{branches:rows,names:undefined,notes:undefined});proof([r.status,r.errorCode]);denied(r)
 }
 if(role===V){
 sql("insert into permission_grants(user_id,permission_code,effect,reason,granted_by) values(3,'EDU_ACADEMIC_DUTY','REVOKE','QA132 CM',2)")
 denied(await act(v,inQ,'approve'));undo()
 }
 ok(await act(user,await queue(id,user),'approve','QA132 nội bộ '+role))
 const after=await queue(id,user);proof([user,after?.status,after?.permissions?.canApprove])
 expect(after?.permissions?.canApprove).toBeFalsy()
 }
 const final=await findDoc(id);expect(final.status).toBe('APPROVED');proof(final.history.map(y=>y.action))
 }finally{undo();sql("update staff_assignments set user_id=9 where id=17 and user_id=10");ok(await setRoles(base))}
})
test('S72 CF-02 PH-12 năm đóng chặn thay đổi ở hồ sơ đang làm',async()=>{
 const plans=await list('SCHOOL_YEAR',v),x=await fetchPlan(plans.find(y=>y.ageGroupId===3&&y.status==='DRAFT').id)
 const session=newSession()
 try{
 sql("update school_years set status='CLOSED' where id=3")
 for(const a of ['start-editing','submit','versions','issue','return']){
 const r=await action(['issue','return'].includes(a)?h:v,x,a,session,'QA132 thử khi đã đóng')
 proof([a,r.status,r.errorCode]);denied(r)
 }
 const saved=await raw(v,'PUT',g+'/'+x.id,toRequest(x),editHeaders(session,x.revision))
 denied(saved);denied(await delPlan(v,x))
 }finally{sql("update school_years set status='PLANNED' where id=3")}
 expect((await fetchPlan(x.id)).domains).toEqual(x.domains)
})
test('S73 UI-01 UI-03 CN-10 CT-16 NG-15 đo thanh đầu, khung tương đương zoom 125% và tên dài',async({page})=>{
 await login(page,t)
 for(const path of ['/education/branches/6','/education/theme-plans/6?hk=2',day('2027-01-18')]){
 await go(page,path)
 if(path.includes('theme-plans'))await page.getByRole('tab',{name:/^Tuần 2:/}).click()
 if(path.includes('day-plans'))await page.getByRole('tab',{name:/Thứ 2/}).click()
 for(const w of [1440,1152,1024,819,390,312]){
 await page.setViewportSize({width:w,height:860});await page.waitForTimeout(350)
 const metrics=await page.evaluate(()=>{
 const head=document.querySelector('main h1');if(!head)return null
 const old=head.textContent;head.textContent=old+' '+('Kế hoạch cho trẻ lớp Chồi '.repeat(6))
 const result=[document.documentElement.scrollWidth-innerWidth,[...document.querySelectorAll('main thead')].filter(x=>x.offsetWidth).map(x=>getComputedStyle(x.querySelector('th')||x).position)]
 head.textContent=old;return result
 })
 proof([path,w,metrics]);if(metrics)expect.soft(metrics[0]).toBeLessThanOrEqual(1)
 }
 await page.setViewportSize({width:1440,height:900})
 }
})
test('S74 CF-02 TO-14 PH-07 PH-08 PH-12 chạm mốc năm và thử mở hạn tổ',async()=>{
 const team=(await list('TEAM',t)).find(y=>y.ageGroupId===3&&y.status==='DRAFT')
 const old=await fetchPlan(team.id,t),extension=()=>raw(h,'POST',g+'/'+team.id+'/unlock',{note:'QA132 thử hạn tổ',deadline:'2026-12-20'})
 try{
 sql("update school_years set status='CLOSED' where id=3")
 const closed=await extension();proof(['closed',closed.status,closed.errorCode]);denied(closed)
 sql("update school_years set status='PLANNED',start_date='2026-12-15' where id=3")
 const before=await fetchPlan(team.id,t);expect(before.timeLock.timeLocked).toBe(false)
 sql("update school_years set start_date='2026-12-14' where id=3")
 const late=await fetchPlan(team.id,t);expect(late.timeLock.timeLocked).toBe(true);denied(await action(t,late,'submit'))
 const r=await extension();proof(['overdue',r.status,r.errorCode,r.desc]);if(r.status===200){expect((await fetchPlan(team.id,t)).timeLock.timeLocked).toBe(false)}else denied(r)
 }finally{sql("update school_years set status='PLANNED',start_date='2027-09-01' where id=3")}
 expect((await fetchPlan(team.id,t)).domains).toEqual(old.domains)
})
test('S75 CN-05 CN-06 PH-12 CT-15 khóa nhánh đã duyệt và gói sau ngày bắt đầu',async()=>{
 const x=await findDoc('bp_6_2'),root=await findDoc('sp_6_2_1')
 expect(root.status).toBe('APPROVED');proof([root.extendedTo,root.canRevise])
 const latest=sql("select max(id) from edu_plan_events where document_id=3 and action='EXTEND'")
 const set=day=>sql("update edu_plan_events set deadline='"+day+"' where id="+Number(latest))
 try{set('2026-12-14');const locked=await findDoc(root.id);expect(locked.canRevise).toBe(false);denied(await act(t,locked,'revise'))}finally{set(root.extendedTo)}
 const original=x.branches.find(y=>y.themeId===13)
 for(const mode of ['rename','remove','add']){
 const branches=structuredClone(x.branches),k=branches.findIndex(y=>y.key===original.key)
 if(mode==='rename')branches[k].name='QA132 khóa'
 if(mode==='remove')branches.splice(k,1)
 if(mode==='add')branches.push({...original,key:newSession(),name:'QA132 thêm'})
 const r=await saveDoc(x,{branches,names:undefined,notes:undefined});proof([mode,r.status,r.errorCode,r.desc]);denied(r)
 }
 expect((await findDoc(x.id)).branches).toEqual(x.branches)
 const peer=await findDoc(x.id,t2);expect(peer.branches.map(a=>a.name)).toEqual(x.branches.map(a=>a.name))
})
test('S76 CT-16 NG-15 UI-03 ghim và nhả ở phần cuối trong chế độ chỉnh sửa',async({page})=>{
 const x=await findDoc(sp);ok(await act(t,x,'revise'))
 try{
 await login(page,t);await go(page,'/education/theme-plans/6?hk=2');await clickAction(page,'Chỉnh sửa')
 await page.getByRole('tab',{name:/^Tuần 2:/}).click()
 const table=page.locator('main table:visible').filter({hasText:/Thứ 6/}).last()
 const th=table.locator('thead th').first();await expect(th).toBeVisible()
 await table.evaluate(e=>e.scrollIntoView({block:'start'}));await page.mouse.wheel(0,160);await page.waitForTimeout(400)
 const pos=await th.evaluate(e=>[getComputedStyle(e).position,e.getBoundingClientRect().top,parseFloat(getComputedStyle(e).top)])
 proof(pos);expect(pos[0]).toBe('sticky');expect(Math.abs(pos[1]-pos[2])).toBeLessThan(3)
 await table.evaluate(e=>e.scrollIntoView({block:'end'}));await page.mouse.wheel(0,900);await page.waitForTimeout(350)
 expect(await th.evaluate(e=>e.getBoundingClientRect().bottom<=e.closest('table').getBoundingClientRect().bottom+2)).toBe(true)
 }finally{ok(await act(t,await findDoc(sp),'discard_revision'))}
})
test('S77 PH-03 CT-01 CT-02 NG-01 UI-05 bộ lọc phiên bản và chọn trên điện thoại',async({page})=>{
 await login(page,t)
 for(const path of ['theme-plans','day-plans']){
 await go(page,'/education/'+path)
 const box=page.getByRole('combobox',{name:/Phiên bản/}).first()
 const labels=await box.locator('option').allTextContents()
 await expect(box.locator('option')).toHaveCount(3)
 for(const i of [1,2,0]){await box.selectOption({index:i});await settle(page);proof([path,labels[i],await page.locator('main tbody tr').count()]);expect(await box.evaluate(e=>e.selectedIndex)).toBe(i)}
 }
 await page.setViewportSize({width:390,height:844})
 for(const path of ['/education/theme-plans/6?hk=2',day('2027-01-18')]){
 await go(page,path);const picker=page.locator('main select:visible').first()
 await picker.selectOption({index:1});await settle(page)
 if(path.includes('day-plans'))expect(page.url()).toContain('2027-01-25')
 else await expect(page.locator('main')).toContainText(/Thế giới thực vật/)
 }
})
test('S78 NG-15 UI-03 điểm ghim và nhả cả bốn mục trong xem và sửa',async({page})=>{
 ok(await act(t,await findDoc(ds),'revise'))
 try{
 await lessonPage(page,t)
 for(const edit of [false,true]){
 if(edit)await clickAction(page,'Chỉnh sửa')
 const tables=page.locator('.ga-day-activity-tables table:visible')
 await expect(tables).toHaveCount(4)
 for(const tab of await tables.all()){
 const head=tab.locator('thead th').first()
 await tab.evaluate(e=>e.scrollIntoView({block:'start'}));await page.waitForTimeout(350)
 const val=await head.evaluate(e=>[getComputedStyle(e).position,e.getBoundingClientRect().top,parseFloat(getComputedStyle(e).top)])
 expect(val[0]).toBe('sticky');proof([edit,val])
 await tab.evaluate(e=>e.scrollIntoView({block:'end'}));await page.mouse.wheel(0,850);await page.waitForTimeout(280)
 expect(await head.evaluate(e=>e.getBoundingClientRect().bottom<=e.closest('table').getBoundingClientRect().bottom+2)).toBeTruthy()
 }
 }
 }finally{ok(await act(t,await findDoc(ds),'discard_revision'))}
})
test('S79 NH-17 PH-04 CF-10 hủy xóa, thu chuyên môn và xác nhận xóa bản năm',async({page})=>{
 const x=(await list('SCHOOL_YEAR',v)).find(y=>y.ageGroupId===3&&y.status==='DRAFT')
 const source=await currentSource()
 await login(page,v);await pickYear(page,'2027-2028');await spaGo(page,'/education/school-year-plans/'+x.id)
 const del=by(page,/Xóa phiên bản điều chỉnh/);await del.click()
 const dlg=page.getByRole('dialog');await dlg.getByRole('button',{name:'Giữ lại'}).click()
 const saved=await fetchPlan(x.id);expect(saved.status).toBe('DRAFT')
 try{
 sql("insert into permission_grants(user_id,permission_code,effect,reason,granted_by) values (3,'EDU_ACADEMIC_DUTY','REVOKE','QA132 xóa',2)")
 denied(await delPlan(v,saved))
 }finally{sql("delete from permission_grants where user_id=3 and reason='QA132 xóa'")}
 await del.click();await dlg.getByRole('button',{name:'Xóa phiên bản',exact:true}).click()
 await expect.poll(async()=> (await list('SCHOOL_YEAR',v)).some(a=>a.id===x.id)).toBe(false)
 expect((await fetchPlan(source.id)).status).toBe('APPROVED')
})
test('S80 CF-04 CF-11 CN-05 HL-09 XF-02 UI-05 QT-01 đổi phạm vi lớp và tổ ở hai cơ sở',async({page})=>{
 const url=day('2027-01-18')
 await login(page,t2);await go(page,url);await expect(page.locator('main')).toContainText('Lớp Chồi 1')
 const shared=await findDoc('bp_6_2',t2);expect(shared).toBeTruthy()
 try{
 for(const [cls,team] of [[7,false],[4,true]]){
 sql('update staff_assignments set classroom_id='+cls+' where user_id=10 and id=22')
 if(team)sql("update staff_assignments set user_id=10 where id=4 and user_id=21")
 const view=await read(t2);proof([cls,team,view.classes.map(a=>a.id)])
 for(const key of ['6','3'])expect(view.classes.some(c=>String(c.id)===key)).toBeFalsy()
 for(const a of [view.branchPlans,view.dayPlans,view.classThemePlans])expect(a.some(y=>y.classId==='6')).toBe(false)
 denied(await raw(t2,'GET',media));denied(await saveDoc(shared,{},t2))
 await page.reload();await settle(page)
 await expect(page.locator('.ga-day-activity-tables')).toHaveCount(0);await expect(by(page,'Xuất file')).not.toBeVisible()
 }
 }finally{sql('update staff_assignments set classroom_id=6 where id=22 and user_id=10;update staff_assignments set user_id=21 where id=4 and user_id=10')}
 expect((await findDoc('bp_6_2',t2)).id).toBe('bp_6_2')
})
test('S81 CF-07 nguồn Bộ khớp cả hai cận tháng của nhóm',async()=>{
 const rawRows=sql('select id,age_from_months,age_to_months from age_groups order by id')
 for(const line of rawRows.split(/\r?\n/)){
 const [id,min,max]=line.split('|').map(Number)
 if(!min||!max)continue
 for(const path of ['goals','contents']){
 const expected=+sql('select count(*) from edu_curriculum_'+path+' where age_from_months='+min+' and age_to_months='+max)
 const val=await get('/education-plans/curriculum/'+path+'?ageGroupId='+id,v)
 proof([id,min,max,path,expected,val.length])
 expect.soft(val.length).toBe(expected)
 }
 }
})
test('S82 UI-04 QT-06 mất quyền khi đang sửa, không ghi đè máy chủ',async({page})=>{
 sql("update edu_plan_documents set status='DRAFT' where id=3 and code='sp_6_2_1'")
 test.info().annotations.push({type:'actual',description:'Dựng lại gói HK1 nháp trên bản sao'})
 await login(page,t);await go(page,'/education/branches/6');await clickAction(page,'Chỉnh sửa')
 const note=page.getByRole('textbox',{name:/^Ghi chú chủ đề nhánh/}).last()
 const old=await findDoc('bp_6_2'),base=await roles()
 await note.fill('QA132 đổi quyền')
 try{
 ok(await setRoles(policy(policy(base,'SEMESTER_PACKAGE',[V],[P]),'THEME_PLAN',[V],[P])))
 const result=page.waitForResponse(r=>r.url().endsWith('/branch/bp_6_2')&&r.request().method()==='PUT',{timeout:8000})
 await note.press('Control+s');const r=await result;proof([r.status()]);expect([400,403,409]).toContain(r.status())
 await settle(page);proof([(await page.locator('main').innerText()).slice(0,160),await note.count()])
 }finally{ok(await setRoles(base))}
 expect((await findDoc(old.id)).branches).toEqual(old.branches)
 await page.reload()
 const recovery=page.getByRole('dialog',{name:'Khôi phục thay đổi chưa lưu?'})
 await expect(recovery).toBeVisible()
 // Dismiss without discarding, then recover from local history (EDU-22).
 await page.keyboard.press('Escape')
 await expect(recovery).toBeHidden()
 await clickAction(page,'Chỉnh sửa')
 await by(page,/Lịch sử phiên bản/).click()
 const dlg=page.getByRole('dialog')
 const item=dlg.locator('.ga-history-item').filter({hasText:'Chưa lưu'}).first()
 proof(['local',await item.count()]);await item.click();await dlg.getByRole('button',{name:'Dùng bản này'}).click()
 await expect(note).toHaveValue('QA132 đổi quyền')
 expect((await findDoc(old.id)).branches).toEqual(old.branches)
})