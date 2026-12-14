const $=id=>document.getElementById(id);
const files=['Code.gs','FX.html','Teacher.html','Kiosk.html','Student.html','Qr.html'];
const nn=i=>String(i+1).padStart(2,'0');
function read(){try{return JSON.parse(localStorage.getItem('course61'))||[]}catch{return []}}
const done=new Set(read());
function promptFor(i){
 const [title,,question,,steps,test,src]=lessons[i];
 return '你是熟悉 Google Apps Script 與班級經營的程式教練。請針對「'+title+'」協助我完成以下任務。\n'+question+'\n依據 '+src+' 與我稍後提供的去識別化片段，先追蹤資料如何進出，再列修改位置和最小差異。\n操作情境：'+steps[1].replace(/<[^>]*>/g,'')+'\n驗收要求：'+test+'\n只用虛構資料，保留原有權限與其他班級紀錄。資料不足時列出缺少的函式。請輸出操作步驟、預期結果、例外測試及復原方式，勿要求提供金鑰或正式網址。';
}
async function copyText(btn,str){
 try{await navigator.clipboard.writeText(str);btn.textContent='已複製 ✓'}
 catch{const field=document.createElement('textarea');field.value=str;btn.after(field);field.select();btn.textContent='請手動複製下方文字'}
}
function show(i){
 if(!lessons[i])i=0;
 $('cards').innerHTML=lessons.map(([t,s],j)=>'<a href="#lesson-'+(j+1)+'" class="'+(i===j?'active':'')+'"><b>'+(done.has(j)?'✓':nn(j))+'</b><div>'+t+'<small>'+s+'</small></div><span>→</span></a>').join('');
 $('progress').textContent='已完成 '+done.size+' / '+lessons.length+' 課';
 const [title,sub,h,p,steps,test,src]=lessons[i];
 const file=src.split('｜')[0];
 $('lesson').innerHTML='<small>第 '+nn(i)+' 課　 /　'+title+'</small><h2>'+h+'</h2><p>'+p+'</p><ol>'+steps.map(s=>'<li>'+s+'</li>').join('')+'</ol><div class="ref">'+src+'<br><button id="see">查看對應原始碼 ↓</button> <a href="#kit">下載建置包</a>　<a href="#lab">體驗教室</a></div><details><summary>AI 實作提示詞</summary><blockquote id="prompt"></blockquote><button id="copy">複製提示詞</button></details><h3>驗收任務</h3><p>'+test+'</p><button id="finish" class="primary">'+(done.has(i)?'已完成 ✓　取消標記':'標記完成 ✓')+'</button>'+(i?'<button id="prev">上一課</button>':'')+(i<lessons.length-1?'<button id="next">下一課 →</button>':'')+' <a href="#map">回到地圖</a>';
 $('prompt').textContent=promptFor(i);
 $('copy').onclick=()=>copyText($('copy'),promptFor(i));
 $('see').onclick=()=>{openSource(file,src.split('｜')[1].split('、')[0]);location.hash='source'};
 $('finish').onclick=()=>{done.has(i)?done.delete(i):done.add(i);try{localStorage.setItem('course61',JSON.stringify([...done]))}catch{}show(i);$('finish').focus({preventScroll:true})};
 if(i)$('prev').onclick=()=>location.hash='lesson-'+i;
 if(i<lessons.length-1)$('next').onclick=()=>location.hash='lesson-'+(i+2);
}
function route(){
 const n=location.hash.match(/^#lesson-(\d+)$/);
 if(n){show(Number(n[1])-1);$('lesson').scrollIntoView()}
}
show(0);route();window.addEventListener('hashchange',route);
$('cards').onclick=e=>{if(e.target.closest('a')?.hash===location.hash)route()};
$('start').onclick=()=>{if(location.hash==='#lesson-1')route()};
function egg(){
 const score=+$('score').value,seat=+$('seat').value;
 $('pet').innerHTML=FX.monster(score,seat);
 $('stage').textContent=score+' 點 · '+FX.STAGES[FX.monsterStage(score)];
}
$('score').oninput=$('seat').onchange=egg;
$('milestones').innerHTML=[0,25,50,80,100].map(n=>'<button data-score="'+n+'">'+n+' 點</button>').join('');
$('milestones').onclick=e=>{if(e.target.dataset.score){$('score').value=e.target.dataset.score;egg()}};
egg();
$('file').innerHTML=files.map(f=>'<option>'+f+'</option>').join('');
let serial=0;
async function openSource(file,fn){
 const n=++serial;
 $('file').value=file;
 const pre=$('code');pre.textContent='載入中…';
 $('copyfile').disabled=true;$('copyfile').textContent='複製整份檔案';
 try{
 const res=await fetch('v61/main/'+file);if(!res.ok)throw Error();
 const content=await res.text();if(n!==serial)return;
 pre.textContent=content;
 const line=fn?content.split('\n').findIndex(l=>l.includes('function '+fn+'(')):0;
 pre.scrollTop=Math.max(0,line-1)*22;
 $('copyfile').disabled=false;
 $('copyfile').onclick=()=>copyText($('copyfile'),content);
 }catch{pre.textContent='無法讀取，請使用上方 ZIP。'}
}
$('file').onchange=()=>openSource($('file').value);
openSource(files[0]);
