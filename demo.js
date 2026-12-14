// Offline classroom adapter. No real identity, spreadsheet or network writes.
(()=>{
const mode=new URLSearchParams(location.search).get('mode');
window.labMode=['board','boardroll','roll','checkin','stats'].includes(mode)?mode:'board';
const day=n=>new Date(Date.now()+28800000+n*86400000).toISOString().slice(0,10);
const students=Array.from('甲乙丙丁戊己庚辛壬癸子丑',(n,i)=>({seat:String(i+1).padStart(2,'0'),name:'測試'+n,email:'demo'+i+'@example.org',gender:i%2?'男':'女',raw:i===2?'請假':i!==6&&i<11?'準時':'',total:[24,25,45,50,55,79,80,98,100,112,3,8][i]}));
const data={className:'體驗班・模擬',classId:'LAB61',today:day(0),window:{open:'00:00',close:'23:59',ontime:'23:59',ok:true,phase:'open',status:'準時'},kioskMode:'黑板座號',accountMode:false,hwOn:true,rollDefault:'全部未到',rollSelf:true,hwDefault:'全部未交',collectOn:true,exam:{title:'期末評量',items:[{subject:'國語',start:'08:45',end:'09:25'},{subject:'數學',start:'09:45',end:'10:25'}]},groupRules:{apart:[['01','02']],together:[['04','05']]},draw:{auto:1,egg:true},board:{date:day(0),items:['國語習作 P5~P6','數學練習第二回','閱讀故事書二十分鐘','明天帶彩色筆']},due:{date:day(-1),items:['國語生字','數學習作','聯絡簿'].map((text,idx)=>({text,idx,lb:idx===2,status:{}}))},students};
const find=id=>students.find(s=>s.email===id);
function snapshot(){
 for(const it of data.due.items){
 it.counts={已交:0,補交:0,自填:0,未交:0,未登記:0};
 for(const s of students)it.counts[it.status[s.email]||'未登記']++;
 it.recorded=it.counts.未登記<students.length;
 }
 return structuredClone(data);
}
function mark(i,miss){
 const item=data.due.items[i==='lb'?2:i];
 for(const s of students){
 const done=!miss.includes(s.email);
 s.total+=Number(done)-Number(item.status[s.email]==='已交');
 item.status[s.email]=done?'已交':'未交';
 }
}
const ledger=new Map();
function rpc(name,a,b,c,d){
 if(name==='saveKioskRollAndHomework'||name==='saveKioskRollCall'){
 for(const s of students){
 const status=a.includes(s.email)?'未到':b.includes(s.email)?'請假':'準時';
 s.total+=Number(status==='準時')-Number(s.raw==='準時');s.raw=status;
 }
 if(name==='saveKioskRollAndHomework')Object.entries(d).forEach(([i,m])=>mark(i,m));
 }
 if(name==='saveKioskHomework')mark(b,c);
 if(name==='saveKioskLb')mark(2,a);
 if(name==='kioskCheckIn'){
 const s=find(a),already=s.raw==='準時';
 if(s.raw==='請假')throw Error('今天已請假');
 if(!already)s.total++;
 s.raw='準時';
 return {student:s,record:{status:s.raw,time:new Date().toLocaleTimeString()},total:s.total,already,added:already?0:1,order:students.filter(x=>x.raw==='準時').length,due:{date:data.due.date,items:data.due.items.slice(0,2).map(x=>({...x,status:x.status[a]}))}};
 }
 if(name==='kioskHomeworkSelfReport')for(const i of c)data.due.items[i].status[a]||='自填';
 if(name==='kioskGivePoints'||name==='kioskRemovePoints'){
 const ts=Date.now()+Math.random();let removed=0;
 if(name==='kioskGivePoints')for(const id of a){find(id).total+=c;ledger.set(ts+'|'+id,c)}
 else for(const e of a){const key=e.ts+'|'+e.id;if(ledger.has(key)){find(e.id).total-=ledger.get(key);ledger.delete(key);removed++}}
 return {ts,removed,totals:Object.fromEntries(students.map(s=>[s.email,s.total]))};
 }
 return snapshot();
}
window.labData=snapshot();
window.google={script:{get run(){
 let ok=()=>{},fail=()=>{};
 return new Proxy({},{get(_,name){return function(...args){
 if(name==='withSuccessHandler'){ok=args[0];return this}
 if(name==='withFailureHandler'){fail=args[0];return this}
 setTimeout(()=>{try{ok(rpc(name,...args))}catch(e){fail(e)}},100)
 }}});
}}};
})();
