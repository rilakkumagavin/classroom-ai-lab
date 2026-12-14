const $=id=>document.getElementById(id);
const lessons=[
['拆解班務需求','畫出早晨的工作流程','早自習的第一個問題','導師先看誰來了，再拿出另一張表記錄作業。兩張名單都有座號，能不能只找一次？先把一個早晨縮成四個座號、一天、一份國語作業。',[
'在紙上寫下「座號、出席、國語已交」。一列代表一位學生。只用 01 至 04，不放姓名、信箱或真實紀錄。',
'將出席分成到校、未到、請假。作業用獨立勾選框。請假也可能先交作業，不能由其中一欄推算另一欄。',
'到<a href="#lab">模擬教室</a>試一次。觀察 02 號：掃碼紀錄只能說明是否掃過，誰能確認孩子真的到了？'],
'把「沒掃碼」和「老師已確認未到」分開說明。寫下一條只有老師能決定的規則。',
'你是國小導師的流程設計助手。請將點名與收一份國語作業整合成一張四人表。只用虛構座號，列出欄位、可填值、誰負責核對，以及兩種可能誤判的情況。不要推測學生行為原因。'],
['寫出第一個提示詞','角色、任務與驗收條件','讓 AI 知道怎樣才算做對','如果只說「做一個打卡系統」，AI 可能自行加入登入、排行榜或寄信。先定義完成條件，讓每次修改都能核對。',[
'把下方示範指令貼到你使用的 AI 工具。記錄日期、工具與模型版本，保留第一版回答。全課指令都是新編練習。',
'檢查回答能否說明資料流向。瀏覽器負責顯示，google.script.run 呼叫後端，後端驗證後才寫入試算表。',
'挑一項建議反問 AI：「若按兩次儲存，會多出四列嗎？請只說明寫入位置。」用第三課教材比對它的回答。'],
'能指出前端的操作、後端的檢查，以及試算表裡真正改變的儲存格。',
'你是 Google Apps Script 教練。請設計一個僅限本人練習的四人點名網頁，綁定空白 Google 試算表。A 欄放座號，B 欄只允許到校、未到、請假，C 欄是國語已交的布林值。只更新練習工作表 B2:C5，不追加、不清空。先列資料流程，再提供 Code.gs 與 Index.html，包含失敗提示，最後列出重複儲存及重新整理的驗收案例。不要加入外部服務或學生個資。'],
['建立雲端練習版','從空白試算表到網頁','把四個座號放進自己的試算表','準備可使用 Apps Script 的 Google 帳號與電腦。教學版只存一份目前狀態，不含掃碼、多人登入或歷史紀錄。',[
'到<a href="#kit">教材下載</a>取得兩個文字檔，用文字編輯器開啟。另開<a href="https://sheets.new" target="_blank" rel="noopener">空白試算表 ↗</a>，命名「點名練習」，從「擴充功能」開啟 Apps Script。',
'在新專案將預設程式換成 Code.gs 內容。按檔案旁的＋，新增 HTML，名稱輸入 Index。用 Index.html.txt 全文取代預設 HTML，儲存。檔名大小寫要相同。',
'選 setup 並執行，確認授權範圍與你的測試檔相符。若學校政策限制，改用本站模擬教室。回試算表確認「練習」分頁有四筆資料。',
'選「部署 → 新增部署作業 → 網頁應用程式」，執行身分選自己，存取設為「僅限自己」。若無此選項，請改用測試部署，不要公開資料。開啟部署網址。',
'把 02 改成到校，勾選國語並儲存。重新整理，確認 B3 為到校、C3 為 TRUE。若畫面空白，檢查 Index 名稱及 setup 是否已完成。'],
'儲存兩次後仍只有四筆，重新開啟讀得到剛才的結果。網址由自己保存。',
'請擔任程式導讀老師。根據以下兩份練習程式，逐步追蹤 02 號按下儲存後，資料如何從勾選框經 saveClass 寫入 C3，再由 loadClass 讀回。請引用函式名稱並指出失敗時畫面如何提示。程式如下：'],
['修改與驗收','讓 AI 一次只改一件事','從改一句話開始','在能運作的版本上練習小改動。先記下目前網址與版本，另存原始碼，保留可以復原的起點。',[
'將下載的 Index.html.txt 內容附在下方指令之後。先閱讀 AI 給的差異，確認只影響標題。',
'在 Index.html 把「早安，請點名」改成「早安，請核對出席與國語」。儲存，用測試部署查看標題，確認原來的 02 號狀態仍在。',
'依序測試請假但已交、到校但未交、連按儲存。若有非預期變動，還原備份，記下重現步驟再請 AI 協助。',
'通過後到「部署 → 管理部署作業」，編輯既有部署並選新版本。用原網址重新載入，確認新標題與舊資料都在。'],
'寫下版本、修改目的、預期與實際結果。能說明為何改標題不需要重新初始化。',
'你是程式碼審查員。只改 h1 的「早安，請點名」為「早安，請核對出席與國語」。不要改標籤、事件、函式或資料欄位。只列修改前後各一行，再給我兩項確保儲存功能正常的測試。以下為練習前端：'],
['追查漏打卡問題','從真實改版學例外處理','沒掃碼，為什麼卻顯示到校？','完整版第 61 版的案例：平時由老師點名，預設全班到校。某天改用學生掃碼，沒掃的人仍可能沿用到校預設。老師若直接儲存，就會留下錯誤紀錄。',[
'先重現舊規則。假設 01 已掃碼、02 沒有紀錄、03 已請假。若把所有空白都補成到校，02 就會被誤記。',
'比較修正後的行為。當天已有 QR 掃碼或教室姓名自助打卡時，無紀錄者預設未到，保留既有請假與打卡。老師再逐一核對。',
'回到<a href="#lab">模擬教室</a>處理忘記掃碼的 02。它模擬老師核對的步驟，沒有連線到真實掃碼設備。',
'再測零人掃碼的情境。系統還沒有自助打卡的證據，可能沿用原班級預設。儲存前先確認點名模式。已經寫入的錯誤紀錄需由老師更正。'],
'能寫出「全班零筆、已有一筆、已有請假、老師更正」四種情境的預期結果。',
'請用測試表審查點名預設規則。班級原本預設全到，當天已有一筆自助打卡時，無紀錄者改為預設未到。不得覆蓋已有的請假與人工紀錄。請列出零筆、一筆、已有請假、教師更正四個案例的輸入、預期結果、需由教師判斷的地方，指出仍無法自動判定的情況。'],
['記錄減量成效','整理證據與教學分享','究竟省下了多少時間？','用同一組測試條件比較紙本和系統。把觀察、推論與尚未測量的項目分開，才有辦法把這堂課分享給下一位老師。',[
'請同一人用紙本與模擬教室處理同一組四人情境。從開始核對到出席與未交名單正確為止，含更正時間。記下兩次秒數與錯誤筆數，建置時間另列。',
'計算（原秒數－新秒數）÷ 原秒數 × 100%。標明是模擬測試，不能直接推算全校成效。若新方法較慢，找出最耗時的一步。',
'記下導師核對後的處理方式。例如 02 忘記掃碼，確認人在教室後更正紀錄。04 未交國語，先私下詢問是否遇到困難。不要只憑未交紀錄推斷原因。記錄成效時，只寫實際做過的事。',
'整理工作痛點、實際提示詞與模型版本、AI 回覆、教師修正、計時結果。分享前移除可辨識資料、帳號、網址列及可用的 QR 碼。',
'以三分鐘短片為例：前 20 秒展示重複核對的問題，接著 40 秒看提示詞，80 秒示範更正與儲存，最後 40 秒呈現實測和限制。'],
'讓另一位老師只看講義，用自己的測試檔重做一次，記下需要補充的步驟。',
'請將下列去識別化計時紀錄整理成工作痛點、AI 協作步驟、教師查核與實測結果四段。保留樣本數及測試條件，列出計算式。缺資料請標待測，不得虛構數字、引言或將模擬結果當作實班成果。紀錄如下：']
];
let current=0;
function read(k,f){try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}}
function store(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}
const done=new Set(read('lessons',[]));
function show(i){
 current=i;
 $('cards').innerHTML=lessons.map(([t,s],j)=>'<a href="#lesson" data-i="'+j+'" class="'+(i===j?'active':'')+'"><b>'+(done.has(j)?'✓':'0'+(j+1))+'</b><div>'+t+'<small>'+s+'</small></div><span>→</span></a>').join('');
 $('progress').textContent='已完成 '+done.size+' / 6 課';
 const [title,sub,h,p,steps,test,prompt]=lessons[i];
 $('lesson').innerHTML='<small>第 0'+(i+1)+' 課　 /　'+title+'</small><h2>'+h+'</h2><p>'+p+'</p><ol>'+steps.map(s=>'<li>'+s+'</li>').join('')+'</ol><h3>試著這樣問 AI</h3><blockquote>'+prompt+'</blockquote><button id="copy">複製提示詞</button><h3>課後自我檢查</h3><p>'+test+'</p><button id="finish" class="primary">'+(done.has(i)?'已完成 ✓　取消標記':'標記完成 ✓')+'</button>'+(i?'<button id="prev">上一課</button>':'')+(i<5?'<button id="next">下一課 →</button>':'<a href="#kit">下載教材 ↓</a>');
 $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(prompt);$('copy').textContent='已複製 ✓'}catch{$('copy').textContent='請選取上方文字複製'}};
 $('finish').onclick=()=>{done.has(i)?done.delete(i):done.add(i);store('lessons',[...done]);show(i);$('finish').focus({preventScroll:true})};
 if(i)$('prev').onclick=()=>go(i-1);
 if(i<5)$('next').onclick=()=>go(i+1);
}
function go(i){show(i);location.hash='lesson';$('lesson').scrollIntoView()}
$('cards').onclick=e=>{const link=e.target.closest('a');if(link){e.preventDefault();go(+link.dataset.i)}};
$('start').onclick=()=>show(0);
show(0);
const initial=()=>[['到校',false],['未到',false],['請假',false],['到校',false]];
let rows=read('class',initial());
function stats(){
 $('stats').textContent=['到校','未到','請假'].map(s=>s+' '+rows.filter(r=>r[0]===s).length+' 人').join('　')+'　國語已交 '+rows.filter(r=>r[1]).length+' 份';
}
function render(){
 $('desk').innerHTML=rows.map((r,i)=>'<div><strong>0'+(i+1)+' 號　'+['已掃碼','無打卡紀錄','已請假','已掃碼'][i]+'</strong><select aria-label="0'+(i+1)+' 號出席">'+['到校','未到','請假'].map(s=>'<option '+(s===r[0]?'selected':'')+'>'+s+'</option>').join('')+'</select><label><input type="checkbox" '+(r[1]?'checked':'')+'> 國語已交</label></div>').join('');
 stats();
}
render();
$('desk').onchange=()=>{rows=Array.from($('desk').children,d=>[d.querySelector('select').value,d.querySelector('input').checked]);stats();$('feedback').textContent='尚未儲存'};
$('check').onclick=()=>{
 const wrong=rows.flatMap(([s,h],i)=>[s!==(i===2?'請假':'到校')?'0'+(i+1)+' 出席':'',h!==(i!==3)?'0'+(i+1)+' 國語':''].filter(Boolean));
 $('feedback').textContent=wrong.length?'再核對一下：'+wrong.join('、')+'。03 已請假，也已交作業。':'核對完成！到校 3 人，請假 1 人。02 已更正。04 尚未交國語，可以私下問：「今天的國語作業有哪一部分需要幫忙嗎？」'+(store('class',rows)?'已存到此瀏覽器。':'目前無法儲存。');
};
$('reset').onclick=()=>{rows=initial();store('class',rows);render();$('feedback').textContent='已還原練習情境'};
$('notes').onclick=()=>{
 const a=document.createElement('a');a.download='班務實驗室.txt';
 a.href=URL.createObjectURL(new Blob(['\ufeffA 組｜班級經營・班務實驗室｜用 AI 打造學生打卡系統\nhttps://rilakkumagavin.github.io/classroom-ai-lab/\n',...lessons.map(([t,s,h,p,steps,test,q],i)=>['',i+1+'. '+t,h,p,...steps.map((x,j)=>(j+1)+'. '+x.replace(/<[^>]*>/g,'')),'練習指令',q,'自我檢查',test,''].join('\n'))],{type:'text/plain;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
};
