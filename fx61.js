
window.FX = (function(){
  var overlay, canvas, ctx, parts = [], raf = null, closeTimer = null, onClose = null;

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

  function ensure(){
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.className = 'fx-overlay';
    overlay.addEventListener('click', close);
    document.body.appendChild(overlay);
    canvas = document.createElement('canvas');
    canvas.id = 'fxCanvas';
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');
  }

  function chime(late){
    try {
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      var ac = new A(), notes = late ? [523.25, 659.25] : [523.25, 659.25, 783.99, 1046.5];
      notes.forEach(function(f, i){
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = 'triangle'; o.frequency.value = f;
        var t = ac.currentTime + i * 0.11;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
        o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.5);
      });
    } catch(e){}
  }

  function confetti(n, colors){
    ensure();
    var dpr = window.devicePixelRatio || 1;
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var cx = innerWidth / 2, cy = innerHeight * 0.42;
    for (var i = 0; i < n; i++){
      var a = Math.random() * Math.PI * 2, sp = 6 + Math.random() * 10;
      parts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 6, w: 6 + Math.random() * 7, h: 8 + Math.random() * 10,
                   r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: colors[i % colors.length], life: 0 });
    }
    if (!raf) loop();
  }
  function loop(){
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts.forEach(function(p){
      p.vy += 0.32; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.life++;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.globalAlpha = Math.max(0, 1 - p.life / 160);
      ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.life / 8)));
      ctx.restore();
    });
    parts = parts.filter(function(p){ return p.life < 160 && p.y < innerHeight + 40; });
    raf = parts.length ? requestAnimationFrame(loop) : (ctx.clearRect(0, 0, innerWidth, innerHeight), null);
  }

  /** r: {status, seat, name, order, added, total, already, time} */
  function celebrate(r, opts){
    ensure(); opts = opts || {};
    var late = r.status === '遲到', hideLateLabel = !!opts.hideLateLabel, color = late && !hideLateLabel ? 'var(--late)' : 'var(--ok)';
    var stroke = late && !hideLateLabel ? '#d97706' : '#16a34a';
    var stamp = r.already ? '今天已經打過卡' : (late ? (hideLateLabel ? '打卡成功' : '遲到・已到') : '準時到校');
    var line = r.already ? ('打卡時間 ' + esc(String(r.time || '').slice(0, 5)))
             : r.order === 1 ? '🥇 你是今天第一個到的！'
             : late ? (hideLateLabel ? '已記錄你的打卡時間' : '明天早一點來喔，加油！')
             : '你是今天第 ' + r.order + ' 位到的';
    var plus = (!r.already && r.added) ? '<div class="fx-plus">' + (r.added > 0 ? '+' : '') + r.added + '<small>累積 ' + r.total + ' 分</small></div>' : '';
    overlay.innerHTML =
      '<div class="fx-pop" role="dialog" aria-live="assertive">' +
        '<svg class="fx-check" viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" stroke="' + stroke + '"/><path d="M36 62 L54 79 L86 44" stroke="' + stroke + '"/></svg>' +
        '<div class="fx-who">' + esc(r.seat) + ' ' + esc(r.name) + '</div>' +
        '<div class="fx-stamp" style="color:' + color + '">' + stamp + '</div>' +
        '<div class="fx-line">' + line + '</div>' + plus +
        '<div class="fx-hint">點一下畫面關閉</div>' +
      '</div>';
    overlay.classList.add('show');
    onClose = opts.onClose || null;
    if (!r.already){
      chime(late);
      setTimeout(function(){ confetti(late ? 50 : (r.order === 1 ? 220 : 140), late ? ['#f59e0b','#fbbf24','#fde68a'] : ['#6d4aff','#22c55e','#f472b6','#facc15','#38bdf8','#fb923c']); }, 650);
    }
    clearTimeout(closeTimer);
    if (opts.autoClose) closeTimer = setTimeout(close, opts.autoClose);
  }
  function close(){
    if (!overlay) return;
    overlay.classList.remove('show'); clearTimeout(closeTimer);
    var cb = onClose; onClose = null; if (cb) cb();
  }

  var toastEl, toastTimer;
  function toast(msg, err){
    if (!toastEl){ toastEl = document.createElement('div'); toastEl.className = 'fx-toast'; document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.toggle('err', !!err); toastEl.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function(){ toastEl.classList.remove('show'); }, err ? 4200 : 2400);
  }

  function errMsg(e){
    var m = (e && e.message) || String(e);
    if (m.indexOf('NOT_TEACHER:') >= 0) return '這個帳號（' + m.split('NOT_TEACHER:')[1] + '）沒有老師權限';
    if (m.indexOf('TEACHER_LOGIN_REQUIRED:') >= 0){
      var em = m.split('TEACHER_LOGIN_REQUIRED:')[1].trim();
      return !em || em === '未登入' ? '沒有偵測到學校老師帳號' : '這個帳號（' + em + '）不是老師帳號';
    }
    return m.replace(/^Exception:\s*/, '').replace(/^Error:\s*/, '');
  }
  function isLoginError(e){ return String((e && e.message) || e).indexOf('TEACHER_LOGIN_REQUIRED') >= 0; }
  /**
   * 老師登入失敗畫面：顯示系統實際看到的帳號，並說明多帳號問題的解法。
   * 瀏覽器同時登入多個 Google 帳號時，Apps Script 常會用「預設帳號」（第一個登入的）執行，
   * 若那是學校以外的帳號，系統就看不到 email。
   */
  function loginHelp(e, url){
    var m = String((e && e.message) || e), em = (m.split('TEACHER_LOGIN_REQUIRED:')[1] || '').trim();
    var seen = !em || em === '未登入'
      ? '系統<b>看不到你的學校帳號</b>，通常是瀏覽器目前用的是學校以外的 Google 帳號。'
      : '系統看到的帳號是 <b>' + esc(em) + '</b>，不是 授權的老師帳號。';
    var bs = 'display:inline-block;border-radius:12px;padding:10px 16px;font-weight:900;text-decoration:none;margin:4px;cursor:pointer;font-size:15px;';
    return '<div style="max-width:620px;margin:50px auto;padding:0 16px;text-align:center">' +
      '<h2 style="margin:0 0 10px">🔐 老師帳號才能進入</h2><p style="font-size:16px">' + seen + '</p>' +
      '<ol style="text-align:left;line-height:1.9;font-size:15px;background:#fff;border-radius:16px;padding:14px 18px 14px 36px;box-shadow:0 2px 12px rgba(43,35,80,.06)">' +
        '<li>瀏覽器同時登入好幾個 Google 帳號時，Apps Script 會用<b>預設帳號</b>（最先登入的那個）。</li>' +
        '<li>最快的方法：開<b>無痕視窗</b>（Ctrl＋Shift＋N），只登入授權的老師帳號，再開這個網址。</li>' +
        '<li>或按「切換 Google 帳號」選學校帳號；如果還是不行，先把其他帳號登出，再用學校帳號登入。</li>' +
        '<li>教室電腦建議在 Chrome 建立一個只登入學校帳號的使用者設定檔。</li></ol>' +
      '<p><a style="' + bs + 'background:#6d4aff;color:#fff" href="https://accounts.google.com/AccountChooser?continue=' + encodeURIComponent(url) + '" target="_top">切換 Google 帳號</a>' +
      '<button style="' + bs + 'border:1px solid #e6e1f7;background:#fff;color:#2b2350" onclick="location.reload()">重新整理</button></p></div>';
  }

  /* ── 中文數字、日期 ── */
  function cnNum(n){
    var d = '〇一二三四五六七八九'; n = Number(n) || 0;
    if (n <= 10) return n === 10 ? '十' : d.charAt(n);
    if (n < 20) return '十' + d.charAt(n - 10);
    return d.charAt(Math.floor(n / 10)) + '十' + (n % 10 ? d.charAt(n % 10) : '');
  }
  function dow(date){ var d = new Date(date + 'T12:00:00+08:00'); return isNaN(d) ? '' : '日一二三四五六'.charAt(d.getUTCDay()); }
  function md(date){ var p = String(date || '').split('-'); return p.length < 3 ? '' : Number(p[1]) + '/' + Number(p[2]) + '（' + dow(date) + '）'; }

  /* ── 直式黑板 ── */
  var NUMBERED = /^([一二三四五六七八九十]+|\d+|[①-⑳])\s*[、.．)）]/;
  /* 英數符號（含全形～）連成一串時橫著寫：太長就在 ~ - / , . 後面切開，每段最多 5 個字 */
  var HZ_CH = /[\x21-\x7e～]/;
  function hzChunks(run){
    var out = [];
    while (run.length > 5){
      var cut = 5;
      for (var i = 5; i >= 2; i--) if (/[~～\-\/,.]/.test(run.charAt(i - 1))) { cut = i; break; }
      out.push(run.slice(0, cut)); run = run.slice(cut);
    }
    out.push(run);
    return out;
  }
  function hzSpan(s){ return '<span class="hz" style="--n:' + Math.max(1, s.length) + '">' + esc(s) + '</span>'; }
  function chalkLine(t){
    // 直式時，中文和英數之間的空格會變成大空隙，先拿掉
    t = String(t).replace(/([^\x00-\xff])\s+(?=[\x21-\x7e])/g, '$1').replace(/([\x21-\x7e])\s+(?=[^\x00-\xff])/g, '$1');
    return t.split(/([\x21-\x7e～]+)/).map(function(part, i){
      if (!(i % 2)) return esc(part);
      if (/^\d{1,2}$/.test(part)) return '<span class="tcy">' + part + '</span>';
      if (part.length === 1) return esc(part);
      return hzChunks(part).map(hzSpan).join('');
    }).join('');
  }
  /**
   * opts.zy        是否顯示注音
   * opts.readings  老師存好的注音：每項作業一個陣列，對應那一行的每個字（含老師改過的破音字）
   * opts.pick      老師預覽用：中文字可以點選改讀音
   * opts.from      作業其實是哪一天登記的（黑板日期顯示今天、作業沿用之前時，最後加一行小字說明）
   */
  function board(date, items, opts){
    opts = opts || {};
    var zyOn = !!opts.zy, grid = !!opts.grid, cells = zyOn || grid;   // 格子模式：沒有注音也一字一格
    var p = String(date || '').split('-'), body = '';
    if (p.length === 3){
      var dt = cnNum(Number(p[1])) + '月' + cnNum(Number(p[2])) + '日' + (grid ? '' : '　') + '星期' + dow(date);
      body += '<p class="bb-date">' + (cells ? zyLine(dt, zyOn ? Array.from(dt).map(function(c){ return DATE_ZY[c] || ''; }) : [], -1) : esc(dt)) + '</p>';
    }
    if (items && items.length){
      body += items.map(function(t, i){
        var no = NUMBERED.test(t) ? '' : cnNum(i + 1) + '、';
        if (!cells) return '<p>' + (no ? '<span class="bb-no">' + no + '</span>' : '') + chalkLine(t) + '</p>';
        var r = zyOn ? (validReadings(opts.readings && opts.readings[i], t) || autoZhuyin(t) || []) : [];
        return '<p>' + (no ? '<span class="bb-no">' + zyLine(no, [], -1) + '</span>' : '') + zyLine(t, r, opts.pick ? i : -1, opts.overrides && opts.overrides[i]) + '</p>';
      }).join('');
      var fp = String(opts.from || '').split('-');
      if (fp.length === 3 && opts.from !== date) body += '<p class="bb-from">（以上是' + cnNum(Number(fp[1])) + '月' + cnNum(Number(fp[2])) + '日登記的作業）</p>';
    } else {
      body += '<p class="bb-empty">' + esc(opts.empty || '今天還沒有登記作業') + '</p>';
    }
    return '<div class="bb"><i class="bb-c tl"></i><i class="bb-c tr"></i><i class="bb-c bl"></i><i class="bb-c br"></i>' +
           '<div class="bb-s"' + (opts.ratio ? ' style="aspect-ratio:' + opts.ratio + '"' : '') + '><div class="bb-t' + (cells ? ' zym' : '') + (grid ? ' bbgrid' : '') + (grid && !zyOn ? ' nozy' : '') + '">' + body + '</div></div></div>';
  }

  /* ── 注音 ── */
  var ZY_LIB = 'https://cdn.jsdelivr.net/npm/pinyin-pro@3.24.2/dist/index.js', zyWait = null;
  var ZY_INI = { b:'ㄅ',p:'ㄆ',m:'ㄇ',f:'ㄈ',d:'ㄉ',t:'ㄊ',n:'ㄋ',l:'ㄌ',g:'ㄍ',k:'ㄎ',h:'ㄏ',j:'ㄐ',q:'ㄑ',x:'ㄒ',zh:'ㄓ',ch:'ㄔ',sh:'ㄕ',r:'ㄖ',z:'ㄗ',c:'ㄘ',s:'ㄙ' };
  var ZY_FIN = { a:'ㄚ',o:'ㄛ',e:'ㄜ','ê':'ㄝ',ai:'ㄞ',ei:'ㄟ',ao:'ㄠ',ou:'ㄡ',an:'ㄢ',en:'ㄣ',ang:'ㄤ',eng:'ㄥ',ong:'ㄨㄥ',er:'ㄦ',
    i:'ㄧ',ia:'ㄧㄚ',io:'ㄧㄛ',ie:'ㄧㄝ',iai:'ㄧㄞ',iao:'ㄧㄠ',iou:'ㄧㄡ',ian:'ㄧㄢ',in:'ㄧㄣ',iang:'ㄧㄤ',ing:'ㄧㄥ',iong:'ㄩㄥ',
    u:'ㄨ',ua:'ㄨㄚ',uo:'ㄨㄛ',uai:'ㄨㄞ',uei:'ㄨㄟ',uan:'ㄨㄢ',uen:'ㄨㄣ',uang:'ㄨㄤ',ueng:'ㄨㄥ',v:'ㄩ',ve:'ㄩㄝ',van:'ㄩㄢ',vn:'ㄩㄣ' };
  var ZY_TONE = ['˙', '', 'ˊ', 'ˇ', 'ˋ', '˙'];
  var DATE_ZY = { '〇':'ㄌㄧㄥˊ','一':'ㄧ','二':'ㄦˋ','三':'ㄙㄢ','四':'ㄙˋ','五':'ㄨˇ','六':'ㄌㄧㄡˋ','七':'ㄑㄧ','八':'ㄅㄚ','九':'ㄐㄧㄡˇ','十':'ㄕˊ',
                  '月':'ㄩㄝˋ','日':'ㄖˋ','星':'ㄒㄧㄥ','期':'ㄑㄧˊ' };
  /** 數字聲調拼音（zhang3）轉注音（ㄓㄤˇ）。 */
  function py2zy(py){
    var m = String(py || '').toLowerCase().replace(/ü|u:/g, 'v').match(/^([a-zê]+)([0-5]?)$/);
    if (!m) return '';
    var s = m[1], tone = m[2] === '' ? 5 : Number(m[2]), ini = '';
    if (s === 'er' || s === 'r') return 'ㄦ' + ZY_TONE[tone];
    if (s.charAt(0) === 'y') s = /^yu/.test(s) ? 'v' + s.slice(2) : (/^yi/.test(s) ? s.slice(1) : 'i' + s.slice(1));
    else if (s.charAt(0) === 'w') s = /^wu/.test(s) ? s.slice(1) : 'u' + s.slice(1);
    var im = s.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])(.*)$/);
    if (im && !(im[2] === '' && /^[mn]$/.test(im[1]))){ ini = im[1]; s = im[2]; }
    if (/^[jqx]$/.test(ini) && s.charAt(0) === 'u') s = 'v' + s.slice(1);
    if (s === 'iu') s = 'iou'; else if (s === 'ui') s = 'uei'; else if (s === 'un') s = 'uen';
    var fin = /^(zh|ch|sh|r|z|c|s)$/.test(ini) && (s === 'i' || s === '') ? '' : ZY_FIN[s];
    if (fin === undefined) return '';
    var body = (ini ? ZY_INI[ini] : '') + fin;
    if (!body) return '';
    return tone === 0 || tone === 5 ? '˙' + body : body + ZY_TONE[tone];
  }
  function zyReady(){ return !!(window.pinyinPro && window.pinyinPro.pinyin); }
  /** 需要時才載入拼音字典（約 320KB），載好後執行 cb。 */
  function withZhuyin(cb){
    if (zyReady()){ cb(); return; }
    if (zyWait){ zyWait.push(cb); return; }
    zyWait = [cb];
    var s = document.createElement('script'); s.src = ZY_LIB;
    s.onload = function(){ var w = zyWait; zyWait = null; w.forEach(function(f){ f(); }); };
    s.onerror = function(){ zyWait = null; toast('注音資料載入失敗，請檢查網路後重新整理', true); };
    document.head.appendChild(s);
  }
  function isHan(c){ return /[\u3400-\u9fff\uf900-\ufaff]/.test(c) || /[\ud840-\ud87f]/.test(c.charAt(0)); }
  /** 依詞語判斷讀音（不做一、不變調，跟課本一樣標本調）；字典還沒載入時回傳 null。 */
  function autoZhuyin(line){
    if (!zyReady()) return null;
    var chars = Array.from(String(line)), r;
    try { r = pinyinPro.pinyin(String(line), { type:'all', toneType:'num', toneSandhi:false }); } catch(e){ r = null; }
    if (!r || r.length !== chars.length){
      r = chars.map(function(c){ return { origin:c, isZh:isHan(c), pinyin: isHan(c) ? pinyinPro.pinyin(c, { toneType:'num', toneSandhi:false }) : '' }; });
    }
    return r.map(function(x){ return x.isZh ? py2zy(x.pinyin) : ''; });
  }
  /** 一個字所有可能的讀音（破音字選單用）。 */
  function zhuyinOptions(ch){
    if (!zyReady() || !isHan(ch)) return [];
    var list = [];
    try { (pinyinPro.polyphonic(ch, { type:'array', toneType:'num' })[0] || []).forEach(function(p){ var z = py2zy(p); if (z && list.indexOf(z) < 0) list.push(z); }); } catch(e){}
    return list;
  }
  function validReadings(r, line){
    return Array.isArray(r) && r.length === Array.from(String(line)).length ? r : null;
  }
  function zyCell(inner, zy, cls, data){
    var syms = String(zy || ''), light = '', tone = '';
    if (syms.charAt(0) === '˙'){ light = '˙'; syms = syms.slice(1); }
    var last = syms.slice(-1);
    if (last && 'ˊˇˋ'.indexOf(last) >= 0){ tone = last; syms = syms.slice(0, -1); }
    var z = zy ? '<i class="zy" style="--n:' + Math.max(1, Array.from(syms).length) + '">' + light + esc(syms) + (tone ? '<em class="zt">' + tone + '</em>' : '') + '</i>' : '';
    return '<span class="zc' + (cls ? ' ' + cls : '') + '"' + (data || '') + '><b>' + inner + '</b>' + z + '</span>';
  }
  /** 一行字切成「字＋注音」小格；line < 0 表示不能點選。 */
  function zyLine(text, readings, line, ov){
    var chars = Array.from(String(text)), out = '';
    for (var j = 0; j < chars.length; j++){
      var c = chars[j];
      if (/\s/.test(c)) continue; // 直式不留空格
      if (HZ_CH.test(c)){
        var k = j; while (k < chars.length && HZ_CH.test(chars[k])) k++;
        var run = chars.slice(j, k).join('');
        j = k - 1;
        if (/^\d{1,2}$/.test(run)) { out += zyCell('<span class="tcy">' + run + '</span>', ''); continue; }
        if (run.length === 1) { out += zyCell(esc(run), ''); continue; }
        hzChunks(run).forEach(function(s){ out += zyCell(hzSpan(s), '', 'zh'); });   // 一段橫寫佔一格
        continue;
      }
      var z = readings[j] || '';
      if (line >= 0 && isHan(c)) out += zyCell(esc(c), z, 'zk' + (ov && ov[j] != null ? ' zov' : ''), ' data-l="' + line + '" data-c="' + j + '"');
      else out += zyCell(esc(c), z);
    }
    return out;
  }
  /** 依黑板大小自動縮放字級，讓所有作業都放得下。 */
  function fitBoards(root){
    Array.prototype.forEach.call((root || document).querySelectorAll('.bb-t'), function(t){
      var h = t.clientHeight, w = t.clientWidth; if (!h || !w) return;
      var ps = t.querySelectorAll('p'), longest = 1, zym = t.classList.contains('zym'), sq = t.classList.contains('nozy'), gr = t.classList.contains('bbgrid');
      Array.prototype.forEach.call(ps, function(p){ longest = Math.max(longest, zym ? p.querySelectorAll('.zc').length : p.textContent.length); });
      // 格子模式四周留白 .6em：字級要扣掉上下、左右各 1.2em 再算（否則最長一行會被擠成兩欄）
      var pad = gr ? 1.2 : 0;
      var fs = Math.floor(Math.min(h / (longest * (gr ? 1.2 : zym ? 1.14 : 1.02) + pad), w / (ps.length * (sq ? 1.25 : zym ? 1.8 : 1.6) + pad), h / 4));
      fs = Math.max(fs, 12);
      t.style.fontSize = fs + 'px';
      while (fs > 12 && (t.scrollWidth > w + 1 || t.scrollHeight > h + 1)){ fs -= 1; t.style.fontSize = fs + 'px'; }
    });
  }
  var fitTimer;
  window.addEventListener('resize', function(){ clearTimeout(fitTimer); fitTimer = setTimeout(function(){ fitBoards(); }, 150); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ fitBoards(); });

  /* ── 小怪獸蛋：能量 0–24 安靜的蛋、25 有裂痕、50 偷看、80 探頭、100 誕生 ── */
  // 24 種主色：相鄰座號的顏色差很多（色相跳著排），全班幾乎不會撞色
  var MCOL = ['#8b5cf6','#f97316','#14b8a6','#ec4899','#84cc16','#3b82f6','#ef4444','#06b6d4','#eab308','#d946ef','#10b981','#fb7185',
              '#6366f1','#f59e0b','#0ea5e9','#be185d','#65a30d','#a855f7','#b45309','#0f766e','#e11d48','#38bdf8','#4338ca','#ca8a04'];
  var MCOL_NAME = ['紫','橘','青綠','粉紅','萊姆綠','藍','紅','青','黃','洋紅','翠綠','珊瑚','靛','琥珀','天藍','莓紅','橄欖綠','紫羅蘭','咖啡','深青','玫瑰紅','淺藍','深靛','芥末黃'];
  var HORNS = ['#fcd34d','#fda4af','#a5f3fc','#d9f99d'];
  var EYE_NAMES = ['圓眼睛','亮晶晶大眼','笑瞇瞇','獨眼','眨眼','睏睏眼'];   // 角的顏色：另外依座號排，和主色組合出更多樣子
  var STAGES = ['安靜的蛋', '蛋殼有動靜', '裂縫裡在偷看', '快要出來了', '小怪獸誕生！'];
  function monsterStage(e){ e = Number(e) || 0; return e >= 100 ? 4 : e >= 80 ? 3 : e >= 50 ? 2 : e >= 25 ? 1 : 0; }
  function monster(energy, seed, cls){
    var n = Math.abs(Number(seed) || 0), st = monsterStage(energy), c = MCOL[n % MCOL.length];
    var SF = '#fffaf0', SS = '#e2c9a0', CK = '#b98552', INK = '#2b2350', HORN = HORNS[Math.floor(n / 2) % HORNS.length];
    var EGG = 'M50 6 C29 6 14 46 14 72 C14 98 30 114 50 114 C70 114 86 98 86 72 C86 46 71 6 50 6Z';
    function shell(d){ return '<path d="' + d + '" fill="' + SF + '" stroke="' + SS + '" stroke-width="2.5" stroke-linejoin="round"/>'; }
    function line(d){ return '<path d="' + d + '" fill="none" stroke="' + CK + '" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>'; }
    var EYE = (n + Math.floor(n / MCOL.length)) % EYE_NAMES.length;   // 眼睛造型，和顏色、角錯開排
    function eyeOpen(x, y, r, big){
      var k = big ? 1.15 : 1;
      return '<circle cx="' + x + '" cy="' + y + '" r="' + (r * k) + '" fill="#fff"/><circle cx="' + (x + r * .12) + '" cy="' + (y + r * .12) + '" r="' + (r * (big ? .66 : .55)) + '" fill="' + INK + '"/>' +
             '<circle cx="' + (x - r * .12) + '" cy="' + (y - r * .24) + '" r="' + (r * (big ? .26 : .2)) + '" fill="#fff"/>' +
             (big ? '<circle cx="' + (x + r * .3) + '" cy="' + (y + r * .3) + '" r="' + (r * .12) + '" fill="#fff"/>' : '');
    }
    function eyeArc(x, y, r){   // 笑瞇瞇／眨眼：彎彎的線
      return '<path d="M' + (x - r) + ' ' + (y + r * .2) + ' Q' + x + ' ' + (y - r * 1.1) + ' ' + (x + r) + ' ' + (y + r * .2) + '" fill="none" stroke="' + INK + '" stroke-width="' + (r * .42) + '" stroke-linecap="round"/>';
    }
    function eyeSleepy(x, y, r){   // 睏睏眼：上半部蓋著眼皮
      return eyeOpen(x, y, r) + '<path d="M' + (x - r - .5) + ' ' + y + ' A' + (r + .5) + ' ' + (r + .5) + ' 0 0 1 ' + (x + r + .5) + ' ' + y + 'Z" fill="' + c + '"/>' +
             '<path d="M' + (x - r) + ' ' + y + ' L' + (x + r) + ' ' + y + '" stroke="' + INK + '" stroke-width="' + (r * .3) + '" stroke-linecap="round"/>';
    }
    function eyes(y, r, dx){
      var L = 50 - dx, R = 50 + dx;
      if (EYE === 1) return eyeOpen(L, y, r, true) + eyeOpen(R, y, r, true);
      if (EYE === 2) return eyeArc(L, y, r) + eyeArc(R, y, r);
      if (EYE === 3) return eyeOpen(50, y, r * 1.55);
      if (EYE === 4) return eyeOpen(L, y, r) + eyeArc(R, y, r);
      if (EYE === 5) return eyeSleepy(L, y, r) + eyeSleepy(R, y, r);
      return eyeOpen(L, y, r) + eyeOpen(R, y, r);
    }
    var s = '<ellipse cx="50" cy="115" rx="27" ry="4" fill="#000" opacity=".08"/>';
    if (st <= 2){
      s += shell(EGG) +
        '<g fill="' + c + '" opacity=".3"><circle cx="34" cy="40" r="6"/><circle cx="64" cy="52" r="8"/><circle cx="37" cy="88" r="7"/><circle cx="66" cy="95" r="5"/><circle cx="52" cy="25" r="3.5"/></g>' +
        '<path d="M30 33 Q37 20 45 22" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>';
      if (st >= 1) s += line('M24 58 L33 64 L28 71 L39 77');
      if (st >= 2) s += '<path d="M37 64 L44 57 L50 64 L57 56 L65 63 L57 70 L50 65 L43 71Z" fill="#3b2b4a"/>' +
                         '<circle cx="45.5" cy="64" r="2.3" fill="#fde047"/><circle cx="56" cy="63" r="2.3" fill="#fde047"/>' + line('M68 36 L62 44 L69 50');
    } else if (st === 3){
      s += '<path d="M33 47 L27 30 L42 40Z" fill="' + HORN + '"/><path d="M67 47 L73 30 L58 40Z" fill="' + HORN + '"/>' +
           '<circle cx="50" cy="64" r="27" fill="' + c + '"/>' + eyes(58, 6.5, 10) +
           shell('M14 72 L22 64 L30 72 L38 63 L46 72 L54 63 L62 72 L70 63 L78 72 L86 66 C86 98 70 114 50 114 C30 114 14 98 14 72Z') +
           '<g fill="' + c + '" opacity=".3"><circle cx="37" cy="92" r="7"/><circle cx="66" cy="97" r="5"/></g>' +
           '<g transform="rotate(-16 50 34)">' + shell('M27 40 C30 16 70 16 73 40 L65 34 L57 42 L50 34 L43 42 L35 34Z') + '<circle cx="58" cy="26" r="4" fill="' + c + '" opacity=".3"/></g>';
    } else {
      var spark = function(x, y, k){ return '<path transform="translate(' + x + ' ' + y + ') scale(' + k + ')" d="M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2Z" fill="#fcd34d"/>'; };
      s += spark(12, 24, 1) + spark(88, 16, .8) + spark(90, 46, .55) +
           '<path d="M35 34 L30 13 L46 28Z" fill="' + HORN + '"/><path d="M65 34 L70 13 L54 28Z" fill="' + HORN + '"/>' +
           '<ellipse cx="21" cy="66" rx="6" ry="9" fill="' + c + '" transform="rotate(-28 21 66)"/><ellipse cx="79" cy="66" rx="6" ry="9" fill="' + c + '" transform="rotate(28 79 66)"/>' +
           '<path d="M22 86 C18 46 32 24 50 24 C68 24 82 46 78 86Z" fill="' + c + '"/>' +
           '<ellipse cx="50" cy="74" rx="15" ry="11" fill="#fff" opacity=".3"/>' + eyes(46, 8, 9.5) +
           '<ellipse cx="32" cy="57" rx="4.5" ry="3" fill="#f9a8d4" opacity=".85"/><ellipse cx="68" cy="57" rx="4.5" ry="3" fill="#f9a8d4" opacity=".85"/>' +
           '<path d="M42 60 Q50 68 58 60" fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/><path d="M45 62 L47 67 L49 63.6Z" fill="#fff"/>' +
           shell('M18 84 L26 76 L34 84 L42 76 L50 84 L58 76 L66 84 L74 76 L82 84 C82 103 68 114 50 114 C32 114 18 103 18 84Z') +
           '<g fill="' + c + '" opacity=".3"><circle cx="38" cy="98" r="6"/><circle cx="64" cy="100" r="4"/></g>';
    }
    return '<svg class="mEgg' + (st === 2 || st === 3 ? ' wob' : '') + (cls ? ' ' + cls : '') + '" viewBox="0 0 100 120" role="img" aria-label="小怪獸蛋：' +
           STAGES[st] + '，能量 ' + (Number(energy) || 0) + '">' + s + '</svg>';
  }

  return { celebrate: celebrate, close: close, confetti: confetti, toast: toast, esc: esc, errMsg: errMsg, isLoginError: isLoginError, loginHelp: loginHelp,
           cnNum: cnNum, md: md, dow: dow, board: board, fitBoards: fitBoards, monster: monster, monsterStage: monsterStage, STAGES: STAGES, MCOL: MCOL, MCOL_NAME: MCOL_NAME, EYE_NAMES: EYE_NAMES,
           withZhuyin: withZhuyin, zyReady: zyReady, autoZhuyin: autoZhuyin, zhuyinOptions: zhuyinOptions, py2zy: py2zy, validReadings: validReadings };
})();
