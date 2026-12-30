/* 素材剧目指挥台 —— 渲染层
   数据：data/latest.json（window.__DATA）；后期名单映射：done_map.json（打开页面时自取，可用「同步映射」手动重拉）
   口径：后期只认 GAP_STAFF（默认栾家林 / 胡忠燕 / 刘明宇）；体裁以组内表为准（漫表=动态漫，普通表=仿真人） */

var SNAP_STAMP = (window.__SNAP_STAMP || '');
var DATA_RAW = window.__DATA || [];
/* 只显示「本轮真的拉到素材」的剧（n>0）。
   以前把恢复自上次的库存剧也全摆出来（n=0、档位全空），看着就是一片「未验出档位」，
   其实只是历史库存，现在没有剧在跑 —— 明细不摆它们，只留空态里一句库存说明。 */
var DATA = DATA_RAW.filter(function(d){ return (Number(d && d.n) || 0) > 0; });
var DROPPED = DATA_RAW.length - DATA.length;
/* 顶部「部数」跟明细口径一致，不然会出现「顶上说 102 部、明细空」的矛盾 */
(function(){ var el=document.getElementById('mTot'); if(el) el.textContent=DATA.length; })();
var DM = window.__DM || {};
var DMQ = window.__DMQ || {};
var DM_SRC = 'live';
var BIDNAME = {};                    /* bid→剧名：映射表(bn) + 明细 + 消耗行，都往里并 */

var DM_URLS = ['./done_map.json','../done_map.json','https://lmyhmn.github.io/cidp-board/done_map.json'];
var GAP_STAFF = (DM.staff || []).slice();
var COV_FROM = '';
var gapStaff = '';
var gapWin = '';
var gapMaxDays = 0;        /* 0=按默认窗口（近10天+老剧例外）；>0=只要近 N 天 */
var gapStrongOnly = false;  /* 只看老剧里 ≥1000 档且素材 ≥3 条的 */
/* 统一读开关状态：按钮（data-on）和老勾选框都认 */
function onOf(id){
  var el=document.getElementById(id);
  if(!el) return false;
  if(el.dataset&&el.dataset.on!=null) return el.dataset.on==='1';
  return !!el.checked;
}
function setOn(id,v){
  var el=document.getElementById(id);
  if(!el) return;
  if(el.dataset&&el.dataset.on!=null){ el.dataset.on=v?'1':'0'; }
  else { el.checked=!!v; }
  el.classList.toggle('on',!!v);
}
var opened = {};
var sortK = 'score', asc = false, tw = 0, tf = '', dq = '';
var TAB = 'today';
var PRIO_DAYS = 10, PRIO_TIER = 1000;   /* 「优先补」默认只留近 10 天，例外是 ≥1000 档的强数据 */
/* 勾「看全部」时的范围：当月；月初（15 号之前）不够看，就放宽到近 15 天 */
function allWindowDays(){
  var d=new Date();
  return Math.max(d.getDate(), 15);
}

/* ---------------- 基础工具 ---------------- */
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){
  return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function toast(t){var el=document.getElementById('toast');if(!el)return;el.textContent=t;el.classList.add('on');
  clearTimeout(toast._t);toast._t=setTimeout(function(){el.classList.remove('on');},1700);}
function copy(v,tip){
  v=String(v==null?'':v);
  var msg=tip||('已复制 '+v.split(/\s+/).filter(Boolean).length+' 条 CID');
  function legacy(){
    var a=document.createElement('textarea');a.value=v;a.style.position='fixed';a.style.top='-1000px';
    document.body.appendChild(a);a.select();
    var ok=false; try{ok=document.execCommand('copy');}catch(e){}
    a.remove();
    toast(ok?msg:'复制失败，请手动选中复制');
  }
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(v).then(function(){toast(msg);},legacy);
  } else { legacy(); }
}
function allCids(d){var o=[];[1000,500,100,50,10].forEach(function(k){o=o.concat(d.cids[k]||[]);});return o;}
/* 一切 id 都做成「点一下就复制」——bid、作品 id、CID 统一走这条 */
function cpCode(v,cls){var s=String(v==null?'':v).trim(); if(!s) return '';
  return '<code class="cp'+(cls?(' '+cls):'')+'" title="点击复制" data-copy="'+esc(s)+'">'+esc(s)+'</code>';}
function workIds(d){
  var a=[];
  if(Array.isArray(d.wolist)) a=a.concat(d.wolist.map(String).filter(Boolean));
  if(d.aweme && a.indexOf(String(d.aweme))<0) a.unshift(String(d.aweme));
  for(var i=0;i<a.length;i++) for(var j=i+1;j<a.length;j++) if(a[i]===a[j]){a.splice(j,1);j--;}
  return a;
}
/* 一条剧的 bid / 作品 id 行（明细详情、消耗详情共用） */
function idRow(d,showCopyAll){
  var ws=workIds(d), h='<div class="idrow"><span class="k">bid</span>'+
    (d.bid?cpCode(d.bid):'<span class="z">未取到</span>')+
    '<span class="k" style="margin-left:14px">作品 id</span>'+
    (ws.length?ws.slice(0,4).map(function(w){return cpCode(w);}).join(''):'<span class="z">未取到</span>')+
    (ws.length>4?'<span class="z">+'+(ws.length-4)+'</span>':'')+
    ((showCopyAll&&ws.length>1)?('<button class="btn ghost" data-copy="'+esc(ws.join(' '))+'">复制全部作品 id</button>'):'')+
    '</div>';
  return h;
}
function topTier(d){if(d.t1000)return 1000;if(d.t500)return 500;if(d.t100)return 100;if(d.t50)return 50;if(d.t10)return 10;return 0;}
function tierTag(d){var t=topTier(d);return t?('≥'+t):'未验到';}
function typeCls(t){return t==='仿真人'?'ai':(t==='动态漫'?'man':'unk');}
function tierBar(d){
  var t=topTier(d); if(!t) return '';
  var w=Math.max(6,Math.min(46,Math.round(t/1000*46)));
  return '<span class="mini'+(t>=1000?' k1':'')+'"><i style="width:'+w+'px"></i></span>';
}
function setTxt(id,v){var el=document.getElementById(id); if(el) el.textContent=v;}
function countUp(id,to){
  var el=document.getElementById(id); if(!el) return;
  var from=Number(String(el.textContent).replace(/[^\d]/g,''))||0;
  if(from===to){el.textContent=to;return;}
  var t0=performance.now(), dur=520;
  function step(t){
    var p=Math.min(1,(t-t0)/dur), e=1-Math.pow(1-p,3);
    el.textContent=Math.round(from+(to-from)*e);
    if(p<1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
  /* 后台标签页里 rAF 会被暂停，兜一层：800ms 后直接写终值 */
  setTimeout(function(){ if(el.textContent!==String(to)) el.textContent=to; },800);
}
function setBar(id,pct){
  var el=document.getElementById(id);
  if(el) el.style.width=Math.max(0,Math.min(100,pct))+'%';
}
function bidName(bid,nm){
  bid=String(bid||'').replace(/[^\d]/g,'');
  if(bid&&nm) BIDNAME[bid]=nm;
}
function learnBids(){
  DATA.forEach(function(d){ if(d.bid&&d.name) bidName(d.bid,d.name); });
  if(SPEND&&SPEND.staff) SPEND.staff.forEach(function(p){
    (p.rows||[]).forEach(function(r){ if(r.bid&&r.name) bidName(r.bid,r.name); });
  });
}
/* 分布条：rows=[{k,label,n,color}]，max 取最大项 */
function distHtml(rows){
  var max=1; rows.forEach(function(r){ if(r.n>max) max=r.n; });
  return rows.map(function(r){
    var w=Math.round(r.n/max*100);
    return '<div class="row"><span>'+esc(r.label)+'</span>'+
      '<div class="bar"><i style="width:'+w+'%;--c1:'+(r.c1||'#22d3ee')+';--c2:'+(r.c2||'#a78bfa')+'"></i></div>'+
      '<b>'+r.n+'</b></div>';
  }).join('');
}
/* 区块入场：先摘 .in 再补回，transition 不吃 rAF，后台标签页也不会卡在透明 */
var fadeTimer={};
function fadeIn(id){
  var el=document.getElementById(id); if(!el) return;
  el.classList.remove('in');
  clearTimeout(fadeTimer[id]);
  fadeTimer[id]=setTimeout(function(){ el.classList.add('in'); },30);
}

/* ---------------- 筛选（明细） ---------------- */
function pass(d){
  if(tw && !(d.days!=null && d.days>=0 && d.days<=tw)) return false;
  if(tf && (d.type||'未分类')!==tf) return false;
  if(dq){
    var mine=staffOf(d), oth=othersOf(d);
    if(dq==='none'){ if(mine.length||oth.length) return false; }
    else if(dq.indexOf('miss')===0){
      var i=Number(dq.slice(4))||0, who=GAP_STAFF[i];
      if(!who||mine.indexOf(who)>=0) return false;
    }
  }
  if(onOf('onlyA') && !(d.days!=null&&d.days>=0&&d.days<=3)) return false;
  if(onOf('onlyU') && d.done) return false;
  var qe=document.getElementById('q');
  var q=String(qe?qe.value:'').trim().toLowerCase();
  if(q){
    var hay=(d.name+' '+d.bid+' '+d.aweme).toLowerCase();
    if(hay.indexOf(q)<0) return false;
  }
  return true;
}
function filtered(){
  var a=DATA.filter(pass);
  a.sort(function(x,y){
    var u=x[sortK],v=y[sortK];
    if(typeof u==='string'||typeof v==='string'){u=String(u||'');v=String(v||'');
      return asc? (u>v?1:-1) : (u<v?1:-1);}
    u=(u==null?-1:u); v=(v==null?-1:v);
    return asc? u-v : v-u;
  });
  return a;
}

/* ---------------- KPI ---------------- */
function staffOf(d){ return (d.ds||[]).filter(function(s){return GAP_STAFF.indexOf(s)>=0;}); }
function othersOf(d){ return (d.ds||[]).filter(function(s){return GAP_STAFF.indexOf(s)<0;}); }
function paintKPI(){
  var run=DATA.filter(function(d){return d.n>0;});
  var cid=DATA.reduce(function(a,d){return a+d.n;},0);
  var nw=DATA.filter(function(d){return d.n>0&&d.days!=null&&d.days>=0&&d.days<=3;}).length;
  var none=run.filter(function(d){return !staffOf(d).length;}).length;
  var tier=DATA.filter(function(d){return d.t1000>0;}).length;
  countUp('kRun',run.length); countUp('kCid',cid); countUp('kNew',nw);
  countUp('kNone',none); countUp('kTier',tier);
  var m=Math.max(1,run.length);
  setBar('kRunB',100); setBar('kCidB',100); setBar('kNewB',Math.round(nw/m*100));
  setBar('kNoneB',Math.round(none/m*100)); setBar('kTierB',Math.round(tier/m*100));
  setTxt('mCid',cid);
  setTxt('tA',nw); setTxt('tC','(…)'); setTxt('tT',DATA.length);
}

/* ---------------- 卡片 ---------------- */
function cardHtml(d){
  var t=d.type||'未分类';
  var tags='<span class="tag '+typeCls(t)+'">'+esc(t)+'</span>';
  if(d.days!=null&&d.days>=0&&d.days<=3) tags+='<span class="tag new">'+(d.days===0?'今天上架':'新上架 '+d.days+' 天')+'</span>';
  else if(d.days!=null&&d.days>=0) tags+='<span class="tag">'+d.days+' 天前</span>';
  tags+='<span class="tag tier">'+tierTag(d)+'</span>';
  return '<div class="cd"><div class="cdt" data-nm="'+esc(d.name||'')+'" title="点一下复制剧名">'+esc(d.name||'（未命名）')+'</div>'+
    '<div class="tags">'+tags+'</div>'+
    '<div class="info"><span>素材 <b>'+d.n+'</b> 条</span><span>上架 <b>'+(d.online||'未知')+'</b></span>'+
    (d.unv?('<span style="color:#b45309">未验 '+d.unv+'</span>'):'')+'</div>'+
    '<div class="acts"><button class="btn" data-copy="'+allCids(d).join(' ')+'">复制 CID（'+d.n+'）</button>'+
    (d.t1000?'<button class="btn ghost" data-copy="'+(d.cids[1000]||[]).join(' ')+'">只复制 ≥1000</button>':'')+
    '</div></div>';
}
function cardPrio(d,rank){
  var t=d.type||'未分类';
  var did=staffOf(d).concat(othersOf(d));
  var tail=did.length?('<span>已有人做：<b>'+esc(othersOf(d).join('、'))+'</b></span>')
                     :(d.dnf?('<span style="color:#fcd34d">表里有·没填后期</span>')
                     :(COV_FROM&&d.online&&String(d.online)<COV_FROM?('<span style="color:#fbbf24">上线早于表起始</span>')
                     :'<span style="color:#fda4af">表里查无此剧</span>'));
  return '<div class="cd"><div class="rank">'+rank+'</div>'+
    '<div class="cdt" data-nm="'+esc(d.name||'')+'" title="点一下复制剧名">'+esc(d.name||'（未命名）')+'</div>'+
    '<div class="tags"><span class="tag '+typeCls(t)+'">'+esc(t)+'</span>'+
      '<span class="tag tier">'+tierTag(d)+'</span>'+
      (d.days!=null&&d.days>=0&&d.days<=3?'<span class="tag new">新 '+d.days+' 天</span>':'')+
      (did.length?'<span class="tag do">别人做过</span>':'<span class="tag undo">没人做过</span>')+'</div>'+
    '<div class="info"><span>素材 <b>'+d.n+'</b> 条</span><span>上架 <b>'+(d.online||'未知')+'</b></span>'+tail+'</div>'+
    '<div class="acts"><button class="btn pri" data-copy="'+allCids(d).join(' ')+'">复制 CID（'+d.n+'）</button></div></div>';
}
function paintA(){
  var a=DATA.filter(function(d){return d.days!=null&&d.days>=0&&d.days<=3&&d.n>0;})
    .sort(function(x,y){return y.score-x.score||y.n-x.n;});
  setTxt('cA',a.length);
  document.getElementById('listA').innerHTML=a.length?a.map(function(d){return cardHtml(d);}).join(''):
    '<div class="empty">最近 3 天没有新上架又跑到素材的剧</div>';

  /* 优先补：三位都没做（含“别人做过”的也排后面？不——这里严格是三位都没碰过） */
  var all=DATA.filter(function(d){return d.n>0 && !staffOf(d).length && !othersOf(d).length && !d.dnf;})
    .sort(function(x,y){return y.score-x.score||y.n-x.n;});
  var recent=[], strong=[], rest=[];
  all.forEach(function(d){
    var isNew=(d.days!=null&&d.days>=0&&d.days<=PRIO_DAYS);
    if(isNew) recent.push(d);
    /* 老剧例外收紧：光有一条过千不算“数据特别好”，容易把九十月的老库塞满。
       现在要求 ≥1000 档且素材 ≥3 条（说明这条剧还在放量） */
    else if(d.t1000>0 && (d.n||0)>=3) strong.push(d);
    else rest.push(d);
  });
  var show=recent.concat(strong);
  /* 两个范围按钮：看本月（当月，月初不足 15 天按 15 天）/ 看 20 天以上（更早的老库），默认都不开 */
  var win=allWindowDays();
  var aged=rest.filter(function(d){ return !(d.days!=null&&d.days>=0) || d.days<=win; });
  var older=rest.filter(function(d){ return !(d.days!=null&&d.days>=0) || d.days>20; });
  var pMonth=onOf('prioMonth'), pOld=onOf('prioOld');
  var list=pMonth?recent.concat(strong,aged):(pOld?older:show);
  paintScopeBtns('prioMonth',aged.length,'看本月','prioOld',older.length,'看 20 天以上');
  setTxt('cP',list.length);
  document.getElementById('listP').innerHTML=list.length?list.map(function(d,i){return cardPrio(d,i+1);}).join(''):
    '<div class="empty">'+(pOld?'20 天以上没有“三位都没做”的剧':'近 '+PRIO_DAYS+' 天没有“三位都没做”的在跑剧')+'</div>';
  var ph=document.getElementById('prioHint');
  if(ph) ph.innerHTML='近 '+PRIO_DAYS+' 天 <b>'+recent.length+'</b> 部 · 老剧里 ≥1000 档且素材 ≥3 条 <b>'+strong.length+'</b> 部'
    +(pMonth?' · 已展开到近 '+win+' 天':'')+(pOld?' · 只看 20 天以上':'');
  var hd=document.getElementById('prioHide');
  if(hd){
    hd.className='chip'+(rest.length?' warn':'');
    hd.innerHTML=pOld
      ?('20 天以上共 <b>'+older.length+'</b> 部')
      :(pMonth?(rest.length-aged.length?('另有 <b>'+(rest.length-aged.length)+'</b> 部超过 '+win+' 天（点「看 20 天以上」）'):'当月范围内已经全在这里了')
        :(rest.length?('已收起 <b>'+rest.length+'</b> 部更早的窄数据'):''));
  }
  paintTodo(recent,strong,rest);
  paintDist();
}
/* 两个范围按钮的文案/高亮：开着的加个 ✓，数字实时算 */
function paintScopeBtns(idA,nA,labelA,idB,nB,labelB){
  [[idA,nA,labelA],[idB,nB,labelB]].forEach(function(x){
    var el=document.getElementById(x[0]); if(!el) return;
    var on=onOf(x[0]);
    el.dataset.on=on?'1':'0';
    el.classList.toggle('on',on);
    el.textContent=(on?'✓ ':'')+x[2]+'（'+x[1]+'）';
  });
}
/* 今日待办：4 个数字，口径和列表一致（近 10 天 + 老剧强数据），点一下直接落到对应清单 */
function paintTodo(recent,strong,rest){
  var box=document.getElementById('todo'); if(!box) return;
  var run=DATA.filter(function(d){return d.n>0;});
  var n3=DATA.filter(function(d){return d.n>0&&d.days!=null&&d.days>=0&&d.days<=3&&!staffOf(d).length;});
  var none=run.filter(function(d){return !staffOf(d).length;});
  /* 「三位都没做」默认只数近 10 天 + 老剧强数据，和下面列表看到的一致 */
  var noneWin=none.filter(function(d){
    return (d.days!=null&&d.days>=0&&d.days<=PRIO_DAYS) || (d.t1000>0&&(d.n||0)>=3);
  });
  var nameWait=(SPEND&&SPEND.staff?SPEND.staff:[]).reduce(function(n,p){
    return n+(p.rows||[]).filter(function(r){return !r.name&&!BIDNAME[String(r.bid||'')]&&!hasDataName(r.bid);}).length;},0);
  var cards=[
    {k:'近3天新上·三位没做',v:n3.length,s:'点开缺口页只看这些',c:'#fb7185',act:'n3'},
    {k:'三位都没做（近10天）',v:noneWin.length,s:'全量 '+none.length+' 部（含老剧）',c:'#a78bfa',act:'none'},
    {k:'老剧·≥1000 档且 ≥3 条',v:(strong||[]).length,s:'这些还在放量，值得回头',c:'#34d399',act:'strong'},
    {k:'消耗待补剧名',v:nameWait,s:nameWait?'去消耗页补':'名字都齐了',c:'#fbbf24',act:'name'}
  ];
  box.innerHTML=cards.map(function(c){
    return '<div class="td" data-todo="'+c.act+'" style="--c:'+c.c+'">'+
      '<i>'+esc(c.k)+'</i><b>'+c.v+'</b><s>'+esc(c.s)+'</s><span class="go">查看 →</span></div>';
  }).join('');
}
function hasDataName(bid){ bid=String(bid||''); for(var i=0;i<DATA.length;i++){ if(String(DATA[i].bid||'')===bid) return true; } return false; }
function paintDist(){
  var tb=document.getElementById('distType'), tt=document.getElementById('distTier');
  if(tb){
    var c={'仿真人':0,'动态漫':0,'未分类':0};
    DATA.forEach(function(d){ var t=d.type||'未分类'; c[t]=(c[t]||0)+1; });
    tb.innerHTML=distHtml([
      {label:'仿真人',n:c['仿真人']||0,c1:'#34d399',c2:'#22d3ee'},
      {label:'动态漫',n:c['动态漫']||0,c1:'#a78bfa',c2:'#818cf8'},
      {label:'未分类',n:c['未分类']||0,c1:'#94a3b8',c2:'#64748b'}
    ]);
  }
  if(tt){
    var run=DATA.filter(function(d){return d.n>0;});
    var b={'≥1000':0,'500–999':0,'100–499':0,'50–99':0,'<50':0};
    run.forEach(function(d){
      var t=topTier(d);
      if(t>=1000) b['≥1000']++;
      else if(t>=500) b['500–999']++;
      else if(t>=100) b['100–499']++;
      else if(t>=50) b['50–99']++;
      else b['<50']++;
    });
    tt.innerHTML=distHtml([
      {label:'≥1000',n:b['≥1000'],c1:'#fb7185',c2:'#f43f5e'},
      {label:'500–999',n:b['500–999'],c1:'#fbbf24',c2:'#f59e0b'},
      {label:'100–499',n:b['100–499'],c1:'#22d3ee',c2:'#0ea5e9'},
      {label:'50–99',n:b['50–99'],c1:'#a78bfa',c2:'#8b5cf6'},
      {label:'<50',n:b['<50'],c1:'#94a3b8',c2:'#64748b'}
    ]);
  }
}

/* ---------------- 人员矩阵 ---------------- */
function paintCrew(){
  var box=document.getElementById('crew'); if(!box) return;
  var run=DATA.filter(function(d){return d.n>0;});
  box.innerHTML=GAP_STAFF.map(function(s){
    var done=0; run.forEach(function(d){ if((d.ds||[]).indexOf(s)>=0) done++; });
    var miss=run.length-done;
    var pct=run.length?Math.round(done/run.length*100):0;
    return '<div class="cw'+(pct<50?' warn':'')+(gapStaff===s?' on':'')+'" data-sf="'+esc(s)+'">'+
      '<div class="n"><span>'+esc(s)+'</span><i>做了 '+pct+'%</i></div>'+
      '<div class="pg"><i style="width:'+pct+'%"></i></div>'+
      '<div class="s"><span>已做 <b style="color:#6ee7b7">'+done+'</b> 部</span><span>缺 <b>'+miss+'</b> 部</span></div>'+
      '</div>';
  }).join('')+'<div class="cw'+(gapStaff===''?' on':'')+'" data-sf="">'+
    '<div class="n"><span>三位一起看</span><i>合计</i></div>'+
    '<div class="pg"><i style="width:100%"></i></div>'+
    '<div class="s"><span>在跑 <b style="color:#7dd3fc">'+run.length+'</b> 部</span><span>点卡片可只看该人缺口</span></div></div>';
}

/* ---------------- 缺口分类 ---------------- */
function classify(d){
  var did=d.ds||[];
  var mine=did.filter(function(s){return GAP_STAFF.indexOf(s)>=0;});
  var others=did.filter(function(s){return GAP_STAFF.indexOf(s)<0;});
  var kind;
  if(mine.length && mine.length===GAP_STAFF.length) kind='full';
  else if(mine.length) kind='partial';
  else if(others.length) kind='other';
  else if(d.dnf||d.dsf==='nofill') kind='nofill';
  else if(COV_FROM && d.online && String(d.online)<COV_FROM) kind='old';
  else kind='missing';
  return {did:did,mine:mine,others:others,kind:kind};
}
function paintGap(){
  var box=document.getElementById('tbC'), head=document.getElementById('thC'), sum=document.getElementById('sumC');
  var staff=GAP_STAFF;
  paintCrew();
  if(!staff.length){ box.innerHTML=''; head.innerHTML=''; setTxt('cC',0);
    document.getElementById('ctempty').innerHTML='<div class="empty">没有后期名单</div>'; return; }
  head.innerHTML='<th>剧名</th><th>上架</th><th class="r">档位</th><th class="r">素材</th>'+
    staff.map(function(s){return '<th class="ctr">'+esc(s)+'</th>';}).join('')+'<th>缺口</th>';

  var tot=0,noneN=0,partN=0,fullN=0,otherN=0,nfN=0,noRecN=0,oldN=0,cnt={};
  var gWin0=allWindowDays();
  var gMonth0=onOf('gapMonth'), gOld0=onOf('gapOld');
  /* 顶部胶囊跟着列表同一套口径走：默认近 10 天 + 老剧强数据；开了范围按钮就按按钮的窗口 */
  function inScope(d){
    if(gapWin==='up7') return !!(d.days!=null&&d.days>=0&&d.days<=7);
    if(gapWin==='new7') return !!(d.newN>0);
    if(gapMaxDays>0) return !!(d.days!=null&&d.days>=0&&d.days<=gapMaxDays);
    var isNew=(d.days!=null&&d.days>=0&&d.days<=PRIO_DAYS);
    var strong=(d.t1000>0&&(d.n||0)>=3);
    var inWin0=(d.days==null||d.days<0)||d.days<=gWin0;
    var isOlder0=!(d.days!=null&&d.days>=0)||d.days>20;
    if(gapStrongOnly) return strong;
    if(gOld0) return isOlder0;
    if(gMonth0) return inWin0||strong;
    return isNew||strong;
  }
  staff.forEach(function(s){ cnt[s]=0; });
  DATA.forEach(function(d){
    if(!(d.n>0)) return;
    if(!inScope(d)) return;
    tot++;
    var c=classify(d);
    if(c.kind==='full') fullN++;
    else if(c.kind==='partial') partN++;
    else {
      noneN++;
      if(c.kind==='other') otherN++;
      else if(c.kind==='nofill') nfN++;
      else if(c.kind==='old') oldN++;
      else noRecN++;
    }
    staff.forEach(function(s){ if(c.did.indexOf(s)<0) cnt[s]++; });
  });
  sum.innerHTML='<span class="chip">在跑<b>'+tot+'</b>'+(gapWin===''&&gapMaxDays===0&&!gapStrongOnly&&!gMonth0&&!gOld0?'<i style="font-style:normal;opacity:.55;font-size:11px">近10天</i>':'')+'</span>'+
    '<span class="chip ok">三位都做过<b>'+fullN+'</b></span>'+
    '<span class="chip warn">有人做过<b>'+partN+'</b></span>'+
    '<span class="chip'+(noneN?' hot':'')+'">三位都没做<b>'+noneN+'</b></span>'+
    '<span class="chip">别人做过<b>'+otherN+'</b></span>'+
    '<span class="chip">表里没填后期<b>'+nfN+'</b></span>'+
    '<span class="chip">上线早于表起始<b>'+oldN+'</b></span>'+
    '<span class="chip">查无此剧<b>'+noRecN+'</b></span>'+
    staff.map(function(s){return '<span class="chip">'+esc(s)+'缺<b>'+cnt[s]+'</b></span>';}).join('');
  setTxt('kNone',noneN); setBar('kNoneB',tot?Math.round(noneN/tot*100):0);

  var a=[];
  var gWin=allWindowDays();
  var gMonth=onOf('gapMonth'), gOld=onOf('gapOld');
  var gHidden=0, gBeyond=0, gOldN=0;
  DATA.forEach(function(d){
    if(!(d.n>0)) return;
    if(gapWin==='up7' && !(d.days!=null && d.days>=0 && d.days<=7)) return;
    if(gapWin==='new7' && !(d.newN>0)) return;
    if(gapMaxDays>0 && !(d.days!=null && d.days>=0 && d.days<=gapMaxDays)) return;
    var c=classify(d);
    if(c.kind==='full') return;
    if(gapStaff && c.did.indexOf(gapStaff)>=0) return;
    if(onOf('onlyNone') && c.mine.length) return;
    /* 和「优先补」同一套口径：默认近 10 天；老剧只留 ≥1000 档且素材 ≥3 条的 */
    var isNew=(d.days!=null&&d.days>=0&&d.days<=PRIO_DAYS);
    var strong=(d.t1000>0 && (d.n||0)>=3);
    var inWin=(d.days==null||d.days<0)||d.days<=gWin;
    var isOlder=!(d.days!=null&&d.days>=0)||d.days>20;
    if(isOlder && !strong) gOldN++;
    if(!isNew && !strong){ if(inWin) gHidden++; else gBeyond++; }
    if(gapWin==='' && gapMaxDays===0){
      if(gapStrongOnly && !strong) return;
      if(gOld){ if(!isOlder) return; }
      else if(gMonth){ if(!(inWin||strong)) return; }
      else if(!isNew && !strong) return;
    }
    a.push({d:d,c:c});
  });
  var gHideEl=document.getElementById('gapHide');
  paintScopeBtns('gapMonth',gHidden,'看本月','gapOld',gOldN,'看 20 天以上');
  var gmEl=document.getElementById('gapMonth'), goEl=document.getElementById('gapOld');
  var hideScope=(gapWin!==''||gapMaxDays>0||gapStrongOnly);
  if(gmEl) gmEl.style.display=hideScope?'none':'';
  if(goEl) goEl.style.display=hideScope?'none':'';
  if(gHideEl){
    if(hideScope){ gHideEl.innerHTML=''; gHideEl.className='chip'; }
    else if(gOld){
      gHideEl.className='chip';
      gHideEl.innerHTML='20 天以上共 <b>'+gOldN+'</b> 部';
    }
    else if(gMonth){
      gHideEl.className='chip'+(gBeyond?' warn':'');
      gHideEl.innerHTML=gBeyond?('另有 <b>'+gBeyond+'</b> 部超过 '+gWin+' 天（点「看 20 天以上」）'):'当月范围内已全在这里';
    }else{
      gHideEl.className='chip'+(gHidden?' warn':'');
      gHideEl.innerHTML=gHidden?('已收起 <b>'+gHidden+'</b> 部更早的剧'):'';
    }
  }
  a.sort(function(x,y){ return x.c.did.length-y.c.did.length || y.d.score-x.d.score || y.d.n-x.d.n; });
  setTxt('cC',a.length); setTxt('tC',a.length);

  box.innerHTML=a.map(function(r){
    var d=r.d,c=r.c;
    var miss=staff.filter(function(s){return c.did.indexOf(s)<0;});
    var cells=staff.map(function(s){
      return c.did.indexOf(s)>=0
        ? '<td class="ctr"><span class="ok">✓</span></td>'
        : '<td class="ctr"><span class="miss">缺</span></td>';
    }).join('');
    var gapTxt;
    if(c.mine.length) gapTxt='<span class="miss soft">缺 '+esc(miss.join('、'))+'</span>';
    else if(c.kind==='other') gapTxt='<span class="tag oth">已有人做</span> '+othChips(c.others,4);
    else if(c.kind==='nofill') gapTxt='<span class="tag" style="background:rgba(251,191,36,.14);color:#fcd34d;border-color:rgba(251,191,36,.3)" title="组内表里有这部剧，但那行没写后期">表里有·没填后期</span>';
    else if(c.kind==='old') gapTxt='<span class="tag" title="上架比组内表最早的日子表还早，表里没有那几天记录">上线早于表起始·查不到</span>';
    else gapTxt='<span class="tag undo">表里查无此剧</span>';
    var mk='';
    if(d.dsf==='similar'||d.dsf==='contain')
      mk=' <span class="tag sim" title="'+esc('按'+(d.dsf==='contain'?'剧名包含':'相似度')+'对上的组内记录：'+d.dmn+'（'+(d.dss||0)+'）')+'">≈'+(d.dss||'')+'</span>';
    else if(d.dsf==='bid')
      mk=' <span class="tag bid" title="'+esc('按 bid 对上的组内记录：'+(d.dmn||''))+'">bid</span>';
    else if(d.dsf==='exact')
      mk=' <span class="tag" style="opacity:.5">剧名对上</span>';
    return '<tr class="main"><td class="name" data-nm="'+esc(d.name||'')+'" title="点一下复制剧名">'+esc(d.name||'（未命名）')+
      (d.days!=null&&d.days>=0&&d.days<=3?' <span class="tag new">新</span>':'')+mk+'</td>'+
      '<td class="num">'+(d.online||'<span class="z">未知</span>')+'</td>'+
      '<td class="r num">'+tierTag(d)+tierBar(d)+'</td>'+
      '<td class="r num ton">'+d.n+'</td>'+cells+'<td>'+gapTxt+'</td></tr>';
  }).join('');
  document.getElementById('ctempty').innerHTML=a.length?'':
    '<div class="empty" style="margin-top:10px">'+
    (onOf('onlyNone')?'当前筛选下没有“三位都没做”的剧':'当前筛选下没有缺口')+'</div>';
}
function did0(arr,s){ for(var i=0;i<arr.length;i++){ if(arr[i]===s) return true; } return false; }

/* ---------------- 页面侧自己判“谁做过” ---------------- */
function nrm(s){
  var t=String(s==null?'':s);
  try{ t=t.normalize('NFKC'); }catch(e){}
  t=t.replace(/[^\p{L}\p{N}]+/gu,'').toLowerCase();
  return t.replace(/(第[一二三四五六七八九十\d]+[季部]|全集|合集|大结局|完结|上集|下集)$/g,'');
}
function bgs(s){ var a=[],i; for(i=0;i<s.length-1;i++) a.push(s.slice(i,i+2)); return a.length?a:[s]; }
function dic(a,b){
  var A=bgs(a),B=bgs(b),m={},i,c,n=0;
  for(i=0;i<A.length;i++) m[A[i]]=(m[A[i]]||0)+1;
  for(i=0;i<B.length;i++){ c=m[B[i]]||0; if(c>0){ n++; m[B[i]]=c-1; } }
  return 2*n/(A.length+B.length);
}
function buildIdx(q){
  var idx={byName:{},list:[],byBid:(q&&q.b)||{},nf:{},g:{}};
  var d=(q&&q.d)||{};
  Object.keys(d).forEach(function(n){
    var k=nrm(n); if(!k) return;
    var did=String(d[n]).split('|').filter(Boolean);
    if(idx.byName[k]){ did.forEach(function(s){ if(idx.byName[k].did.indexOf(s)<0) idx.byName[k].did.push(s); }); }
    else idx.byName[k]={did:did.slice(),name:n};
    idx.list.push([n,k]);
  });
  (q&&q.nf||[]).forEach(function(n){ var k=nrm(n); if(k) idx.nf[k]=n; });
  var g=(q&&q.g)||{};
  Object.keys(g).forEach(function(n){ var k=nrm(n); if(k) idx.g[k]=g[n]; });
  idx.bg=(q&&q.bg)||{};
  return idx;
}
function matchOne(idx,name,bid){
  var out={did:[],how:'none',score:0,hit:'',nf:false};
  var k=nrm(name);
  function mergeBy(did,how,hit){
    out.did=did.slice(); out.how=how; out.hit=hit;
    if(k&&idx.byName[k]){
      idx.byName[k].did.forEach(function(s){ if(out.did.indexOf(s)<0) out.did.push(s); });
      if(how==='bid'&&out.did.length) out.how='bid';
    }
    return out;
  }
  var b=String(bid||'').replace(/\D/g,'');
  if(b&&idx.byBid[b]){
    var v=idx.byBid[b], s=String(v.staff||v||'');
    out.score=1;
    return mergeBy(s.split('|').filter(Boolean),'bid',(v.name||b));
  }
  if(!k) return out;
  if(idx.byName[k]){ out.score=1; return mergeBy(idx.byName[k].did,'exact',idx.byName[k].name); }
  if(idx.nf[k]){ out.how='nofill'; out.hit=idx.nf[k]; out.nf=true; return out; }
  var best=null,bs=0,bhow='';
  idx.list.forEach(function(it){
    var n2=it[0],k2=it[1];
    if(k2===k||k2.length<3||k.length<3) return;
    var sc;
    if(k.indexOf(k2)>=0||k2.indexOf(k)>=0){
      sc=0.85+0.15*Math.min(k.length,k2.length)/Math.max(k.length,k2.length);
      if(sc>bs){bs=sc;best=n2;bhow='contain';}
    }else{
      sc=dic(k,k2);
      if(sc>bs){bs=sc;best=n2;bhow='similar';}
    }
  });
  if(best&&bs>=0.72){
    var rec=idx.byName[nrm(best)];
    out.did=rec?rec.did.slice():[]; out.how=bhow; out.score=Math.round(bs*100)/100; out.hit=best;
  }else if(idx.nf[k]){
    out.how='nofill'; out.hit=idx.nf[k]; out.nf=true;
  }
  return out;
}
function showDmUp(){
  var el=document.getElementById('dmUp'); if(!el) return;
  var tag=DM_SRC==='live'?'实时':'内嵌快照';
  el.innerHTML=DM.updated
    ? ('· '+tag+' <b>'+esc(DM.updated)+'</b>'+(DM.from?('（从 '+esc(DM.from)+' 起的日子表）'):''))
    : '· 没有后期名单';
}
function applyDQ(q,src){
  if(!q||(!q.d&&!q.b)) return false;
  var idx=buildIdx(q);
  DATA.forEach(function(d){
    var bid=(d.bid||'')||((d.bids&&d.bids[0])||'');
    var so=matchOne(idx,d.name,bid);
    d.ds=so.did; d.dsf=so.how; d.dss=so.score; d.dmn=so.hit; d.dnf=!!so.nf;
    /* 体裁以组内表为准：漫表里的剧=动态漫，普通表=仿真人；表里没有才用采集来的。
       先按剧名（整部剧在漫表/普通表的多数归属），再退到 bid，最后退到相似命中的那条 */
    var gk=nrm(d.name), gt=idx.g[gk];
    if(!gt&&bid) gt=idx.bg&&idx.bg[String(bid).replace(/\D/g,'')];
    if(!gt&&so.hit){ gt=idx.g[nrm(so.hit)]; }
    if(gt){ if(d.type!==gt){ d.tRaw=d.type||''; } d.type=gt; d.tsrc='表'; }
  });
  if(q.updated) DM.updated=q.updated;
  if(q.from) DM.from=q.from;
  if(q.cov) COV_FROM=q.cov;
  if(q.bn){ Object.keys(q.bn).forEach(function(k){ bidName(k,q.bn[k]); }); }   /* bid→剧名，治「待补剧名」 */
  learnBids();
  if(Array.isArray(q.focus)&&q.focus.length&&q.focus.join('|')!==GAP_STAFF.join('|')){
    GAP_STAFF=q.focus.slice();
    gapStaff='';
  }
  DM_SRC=src;
  showDmUp(); refresh();
  paintTypeSeg();            // 体裁被表覆盖后，明细的体裁计数要跟着变
  return true;
}
function pullDQ(btn){
  var i=0;
  if(typeof fetch!=='function'){ if(btn){ btn.textContent='不支持'; } return; }
  function next(){
    if(i>=DM_URLS.length){
      if(btn){ btn.textContent='没取到'; setTimeout(function(){ btn.textContent='同步映射'; },2200); }
      if(DM_SRC!=='live') showDmUp();
      return;
    }
    var base=DM_URLS[i++];
    var u=base+(base.indexOf('?')<0?'?t='+Date.now():'&t='+Date.now());
    fetch(u,{cache:'no-store'}).then(function(r){
      if(!r.ok) throw new Error('http '+r.status);
      return r.json();
    }).then(function(q){
      if(!applyDQ(q,'live')) throw new Error('empty');
      if(btn) btn.textContent='已同步';
      toast('已用线上映射重算');
    }).catch(function(){ next(); });
  }
  next();
}

/* ---------------- 明细表 ---------------- */
function paintTable(){
  var a=filtered(), h='';
  a.forEach(function(d,idx){
    var t=d.type||'未分类';
    h+='<tr class="main" data-i="'+idx+'"><td class="name" data-nm="'+esc(d.name||'')+'" title="点一下复制剧名">'+esc(d.name||'（未命名）')+
      (staffOf(d).length?' <span class="tag do">做过</span>':'')+
      (d.days!=null&&d.days>=0&&d.days<=3?' <span class="tag new">新</span>':'')+
      '</td><td class="num">'+(d.online||'<span class="z">未知</span>')+'</td>'+
      '<td class="r num">'+(d.days==null?'<span class="z">-</span>':d.days)+'</td>'+
      '<td><span class="tag '+typeCls(t)+'">'+esc(t)+'</span></td>'+
      '<td class="r num ton">'+d.n+'</td>'+
      '<td class="r num">'+tierTag(d)+tierBar(d)+'</td>'+
      '<td>'+postCell(d)+'</td>'+
      '<td class="r num'+(d.t1000?' ton':'')+'">'+d.t1000+'</td>'+
      '<td class="r num">'+d.t500+'</td>'+
      '<td class="r num">'+d.t100+'</td>'+
      '<td class="r num">'+((d.cids[50]||[]).length?d.t50:'<span class="z">-</span>')+'</td>'+
      '<td class="r num">'+((d.cids[10]||[]).length?d.t10:'<span class="z">-</span>')+'</td></tr>';
    if(opened[idx]) h+=detail(d);
  });
  document.getElementById('tb').innerHTML=h;
  setTxt('cnt',a.length+' / '+DATA.length+' 部');
  setTxt('tT',DATA.length);
  var te=document.getElementById('tempty');
  if(te){
    if(!DATA.length) te.innerHTML=emptyStockHtml();
    else te.innerHTML=a.length?'':'<div class="empty" style="margin-top:10px">当前筛选条件下没有剧</div>';
  }
}
/* 这一轮确实没拉到素材时的空态：说清「现在没有剧在跑」以及上次是什么时候拉到的 */
function emptyStockHtml(){
  var s=window.__STOCK||{}, t=Number(s.lastAt)||0, when='';
  if(t){
    var d=new Date(t), p=function(n){return String(n).padStart(2,'0');};
    when=(' '+(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes()));
  }
  var stocked = Number(s.g) || DROPPED || 0;
  return '<div class="empty" style="margin-top:18px;line-height:1.9">'+
    '<b style="font-size:14px">这一轮没有拉到素材 · 现在没有剧在跑</b><br>'+
    '看板只列「本轮真的拉到素材」的剧，所以这里是空的，不是出故障。<br>'+
    (when?('<span style="opacity:.7">上次拉到素材：'+when+'</span>')
         :(SNAP_STAMP?('<span style="opacity:.7">这份快照：'+SNAP_STAMP+'</span>'):''))+
    (stocked?('<br><span style="opacity:.55">库存里另有 '+stocked+' 部剧'+(Number(s.n)?(' / '+s.n+' 条历史素材'):'')+'，没有摆到看板上</span>'):'')+
    '</div>';
}
/* 「做过没做过」以映射（组内表）为准，采集自带的 done 只当补充 —— 否则会出现
   表格行里写着栾家林、点开详情却说「没做过」的矛盾 */
function doneInfo(d){
  var mine=staffOf(d), oth=othersOf(d);
  if(mine.length) return {txt:'我们做过',who:mine.join('、'),color:'#93c5fd',ok:true};
  if(oth.length) return {txt:'别人做过',who:oth.join('、'),color:'#cbd5e1',ok:true};
  if(d.dnf) return {txt:'表里有·没填后期',who:'',color:'#fcd34d',ok:false};
  if(d.done) return {txt:'我们做过',who:'采集标记',color:'#93c5fd',ok:true};
  return {txt:'没做过',who:'',color:'#fda4af',ok:false};
}
function detail(d){
  var dI=doneInfo(d);
  var rows='';
  [1000,500,100,50,10].forEach(function(k){
    var cs=d.cids[k]||[]; if(!cs.length) return;
    rows+='<div class="drow"><div class="k" style="color:#7dd3fc">≥'+k+'（'+cs.length+'）</div><div class="cs">'+
      cs.map(function(c){return '<code data-copy="'+c+'">'+c+'</code>';}).join('')+'</div></div>';
  });
  if(d.unv) rows+='<div class="drow"><div class="k" style="color:#b45309">未验到</div><div class="cs">'+
    '<span style="color:#b45309;font-size:11px">'+d.unv+' 条本轮没验到档位，下一轮重验</span></div></div>';
  var btns=[1000,500,100,50,10].filter(function(k){return (d.cids[k]||[]).length;}).map(function(k){
    var cs=d.cids[k]||[];
    return '<button class="btn" data-copy="'+cs.join(' ')+'">复制 ≥'+k+'（'+cs.length+'）</button>';
  }).join('');
  return '<tr class="det"><td></td><td colspan="12"><div class="dbox">'+
    idRow(d,true)+
    '<div class="dmeta">'+
    '<span>上线 <b>'+(d.online||'未知')+'</b></span>'+
    '<span>体裁 <b>'+(d.type||'未分类')+'</b>'+(d.tsrc==='表'?' <span class="tag man">按组内表</span>':'')+'</span>'+
    '<span>共 <b>'+d.n+'</b> 条</span>'+
    '<span style="color:'+dI.color+'"><b>'+esc(dI.txt)+'</b>'+(dI.who?('（'+esc(dI.who)+'）'):'')+'</span></div>'+
    (rows||'<div class="drow"><div class="k">-</div><div class="cs"><span class="z">没有档位数据</span></div></div>')+
    '<div class="dacts"><button class="btn pri" data-copy="'+allCids(d).join(' ')+'">复制全部（'+d.n+'）</button>'+btns+'</div>'+
    '</div></td></tr>';
}

function refresh(){ paintKPI(); paintA(); paintGap(); paintTable(); }
/* 非三位的其他后期：直接显示名字，但用灰底虚线标签和三位（蓝）区分开 */
function othChips(oth,max){
  if(!oth||!oth.length) return '';
  var lim=max||3, show=oth.slice(0,lim);
  var h=show.map(function(s){return '<span class="tag oth" title="非红果后期">'+esc(s)+'</span>';}).join('');
  if(oth.length>lim) h+='<span class="tag oth" title="'+esc(oth.join('、'))+'">+'+(oth.length-lim)+'</span>';
  return h;
}
/* 明细里的「后期」格：谁做过一眼看到 */
function postCell(d){
  var mine=staffOf(d), oth=othersOf(d), h='';
  mine.forEach(function(s){ h+='<span class="tag do">'+esc(s)+'</span>'; });
  if(oth.length) h+=othChips(oth);
  if(!mine.length&&!oth.length){
    if(d.dnf) h='<span class="tag old">表里有·没填</span>';
    else h='<span class="tag undo">三位都没做</span>';
  }
  return h||'<span class="z">-</span>';
}
function paintDqSeg(){
  var box=document.getElementById('dq'); if(!box) return;
  var run=DATA.filter(function(d){return d.n>0;});
  var c={'':0}; GAP_STAFF.forEach(function(s,i){ c['miss'+i]=0; });
  c['none']=0;
  run.forEach(function(d){
    var mine=staffOf(d), oth=othersOf(d);
    c['']++;
    if(!mine.length&&!oth.length) c['none']++;
    GAP_STAFF.forEach(function(s,i){ if(mine.indexOf(s)<0) c['miss'+i]++; });
  });
  box.innerHTML='<b data-dq=""'+(dq===''?' class="on"':'')+'>后期全部<i>'+c['']+'</i></b>'+
    '<b data-dq="none"'+(dq==='none'?' class="on"':'')+'>三位都没做<i>'+c['none']+'</i></b>'+
    GAP_STAFF.map(function(s,i){
      return '<b data-dq="miss'+i+'"'+(dq==='miss'+i?' class="on"':'')+'>缺'+esc(s)+'<i>'+c['miss'+i]+'</i></b>';
    }).join('');
}

/* ---------------- 消耗（五人：刘明宇 H1143 / 胡忠燕 H1430 / 栾家林 H1411 / 邢超凡 H1205 / 刘清云 H898） ---------------- */
var SPEND = null, spStaff = '', spTier = 0, spOpen = {};
function spCtName(ct){ return ({1:'累计',2:'今天',3:'昨天'})[ct]||'今天'; }
function spLoad(btn){
  if(typeof fetch!=='function') return;
  if(btn){ btn.disabled=true; btn.textContent='刷新中…'; }
  fetch('data/spend.json?t='+Date.now(),{cache:'no-store'})
    .then(function(r){ if(!r.ok) throw new Error('http '+r.status); return r.json(); })
    .then(function(q){ SPEND=q; learnBids(); paintSpend(); toast('消耗数据已更新'); })
    .catch(function(){ paintSpend(); toast('还没有消耗数据'); })
    .then(function(){ if(btn){ btn.disabled=false; btn.textContent='刷新消耗数据'; } });
}
function spName(row){
  if(row.name) return row.name;
  var bid=String(row.bid||'').replace(/[^\d]/g,'');
  if(bid){
    if(BIDNAME[bid]) return BIDNAME[bid];                       /* 组内表 bid→剧名（映射 bn），覆盖最广 */
    for(var i=0;i<DATA.length;i++){ if(String(DATA[i].bid||'')===bid) return DATA[i].name||bid; }
    if(SPEND&&SPEND.staff){                                     /* 同 bid 其它行带名字就借过来 */
      for(var j=0;j<SPEND.staff.length;j++){
        var rs=SPEND.staff[j].rows||[];
        for(var k=0;k<rs.length;k++){ if(String(rs[k].bid||'')===bid&&rs[k].name) return rs[k].name; }
      }
    }
  }
  return bid?('待补剧名（…'+bid.slice(-6)+'）'):'（无剧集归属）';
}
/* 消耗行只有 bid：回明细里把这部儿的作品 id 找回来 */
function worksOfBid(bid){
  bid=String(bid||'').replace(/[^\d]/g,'');
  if(!bid) return [];
  for(var i=0;i<DATA.length;i++){
    var d=DATA[i];
    if(String(d.bid||'')===bid || (Array.isArray(d.wolist)&&d.wolist.indexOf(bid)>=0)) return workIds(d);
  }
  return [];
}
/* 这一行对应的剧上了几天：先按 bid 认剧，再按剧名认 */
function spDays(bid,name){
  bid=String(bid||'').replace(/[^\d]/g,'');
  var nm=name||BIDNAME[bid]||'';
  for(var i=0;i<DATA.length;i++){
    var d=DATA[i];
    if((bid&&String(d.bid||'')===bid)||(nm&&d.name===nm)){
      return (d.days==null?-1:d.days);
    }
  }
  return -1;   /* -1=不知道上架日期，按“别藏起来”处理 */
}
/* 一条素材只归一个档：1000 以上的就不再算进 100 / 500（各档互斥，加起来等于素材总数） */
function tierBucket(t,tiers){
  t=Number(t)||0;
  var s=(tiers||[]).slice().sort(function(a,b){return a-b;});
  var k=0;
  for(var i=0;i<s.length;i++){ if(t>=s[i]) k=s[i]; }
  return k;
}
function bucketCounts(rows,tiers){
  var c={};
  (tiers||[]).forEach(function(t){ c[t]=0; });
  (rows||[]).forEach(function(r){
    var b=tierBucket(r.t,tiers);
    if(b) c[b]=(c[b]||0)+1;
  });
  return c;
}
/* 破档时间戳：MM-DD HH:mm（short=true 只留 MM-DD HH:mm 的简写形式，够看） */
function spTs(ms,short){
  var d=new Date(Number(ms)||0);
  if(!ms) return '—';
  var md=String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  var hm=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
  return md+' '+hm;
}
/* ---------------- 全组总量（标签 qyqf）：跟单人消耗分开的一块 ---------------- */
var GP_ROSTER=[{id:'H1143',name:'刘明宇'},{id:'H1430',name:'胡忠燕'},{id:'H1411',name:'栾家林'},
  {id:'H1205',name:'邢超凡'},{id:'H898',name:'刘清云'},{id:'H1310',name:'张冉冉'},{id:'H1490',name:'王辰磊'},
  {id:'H202',name:'陶正凯'}];
function paintGroup(){
  var crew=document.getElementById('gpCrew'); if(!crew) return;
  var G=(SPEND&&SPEND.group)?SPEND.group:null;
  var emptyEl=document.getElementById('gpEmpty');
  var sumEl=document.getElementById('gpSum');
  var tbEl=document.getElementById('gpTb');
  if(!G||!G.staff||!G.staff.length){
    crew.innerHTML=''; if(sumEl) sumEl.innerHTML=''; if(tbEl) tbEl.innerHTML='';
    setTxt('gpC','—');
    if(emptyEl) emptyEl.innerHTML='<div class="empty">还没有全组数据：油猴里「采集五人消耗→看板」会顺带按标签 qyqf 拉一次全组，采完刷新这里就有</div>';
    return;
  }
  if(emptyEl) emptyEl.innerHTML='';
  var tiers=(G.tiers||[100,500,1000,10000]).slice().sort(function(a,b){return a-b;});
  var top=tiers[tiers.length-1];
  /* 名单以脚本给的为准，缺的补「暂无」，保证七个人都露出来 */
  var list=G.staff.slice();
  GP_ROSTER.forEach(function(r){
    var hit=false;
    for(var i=0;i<list.length;i++){ if(list[i].id===r.id){ hit=true; break; } }
    if(!hit) list.push({id:r.id,name:r.name,total:0,rows:[],counts:{},missing:true});
  });
  list.sort(function(a,b){ return (b.total||0)-(a.total||0); });
  var total=Number(G.total)||0;
  setTxt('gpC',total);
  var at=G.at?new Date(G.at):null;
  var atTxt=at?(at.getFullYear()+'-'+String(at.getMonth()+1).padStart(2,'0')+'-'+String(at.getDate()).padStart(2,'0')+' '+
    String(at.getHours()).padStart(2,'0')+':'+String(at.getMinutes()).padStart(2,'0')):'—';
  var noteEl=document.getElementById('gpNote');
  if(noteEl) noteEl.innerHTML='整个组按标签 <b>'+(G.tag||'qyqf')+'</b> 拉一次，不看是谁的；再按每条素材上的工号（标签或文件名里的 Hxxxx）归到人。'+
    '口径 '+spCtName(G.ct)+' · 过审≤'+(G.days||'—')+'天 · 档位 '+tiers.map(function(t){return '≥'+t;}).join(' / ')+
    '　·　数据时间 <b>'+atTxt+'</b>　·　这跟下面「单人消耗」是两回事：这里是全组总量'+
    (G.unknown?('，其中 '+G.unknown+' 条没标后期'):'')+(G.multi?('，'+G.multi+' 条标了多个工号（只算第一个）'):'');

  /* 汇总条 */
  if(sumEl){
    sumEl.innerHTML=list.map(function(p){
      return '<span class="chip">'+esc(p.name||'未标注后期')+' <b>'+(p.total||0)+'</b> 条</span>';
    }).join('')+'<span class="chip">全组合计<b>'+total+'</b>条素材</span>';
  }

  /* 卡片：有数据的实心，没数据的写「暂无」 */
  crew.innerHTML=list.map(function(p){
    if(!p.total){
      return '<div class="cw" style="opacity:.62">'+
        '<div class="n"><span>'+esc(p.name)+'</span><i>'+esc(p.id||'—')+'</i></div>'+
        '<div class="pg"><i style="width:0%"></i></div>'+
        '<div class="s"><span style="color:#94a3b8">暂无</span><span>这个标签下没见到他的素材</span></div>'+
        '</div>';
    }
    var c=bucketCounts(p.rows||[],tiers);
    var pct=total?Math.round((p.total||0)/total*100):0;
    var tiersTxt=tiers.slice().reverse().map(function(t){
      var v=c[t]; var bad=((p.counts||{})[t]===-1);
      return '<span>≥'+t+' <b>'+(bad?'—':(v||0))+'</b></span>';
    }).join('');
    var hi=c[top]||0;
    return '<div class="cw">'+
      '<div class="n"><span>'+esc(p.name||'未标注后期')+'</span><i>'+esc(p.id||'—')+'</i></div>'+
      '<div class="pg"><i style="width:'+pct+'%"></i></div>'+
      '<div class="s"><span>素材 <b style="color:#7dd3fc">'+(p.total||0)+'</b> 条</span><span>≥'+top+' 仅 '+hi+' 条</span></div>'+
      '<div class="s" style="margin-top:4px;flex-wrap:wrap;gap:8px">'+tiersTxt+'</div>'+
      '</div>';
  }).join('');

  /* 表：人一行，列出最高档和剧名 */
  if(tbEl){
    tbEl.innerHTML=list.map(function(p){
      var rows=(p.rows||[]).slice().sort(function(a,b){ return (b.t||0)-(a.t||0); });
      var max=0; rows.forEach(function(r){ if((r.t||0)>max) max=r.t||0; });
      var c=bucketCounts(rows,tiers);
      var dist=tiers.slice().reverse().filter(function(t){ return (c[t]||0)>0; })
        .map(function(t){ return '<span class="tag '+(t>=1000?'undo':'tier')+'">≥'+t+' · '+c[t]+'</span>'; }).join('');
      var names=[], seen={};
      rows.forEach(function(r){
        var nm=spName(r);
        if(!nm||seen[nm]) return;
        seen[nm]=1; names.push(nm);
      });
      var nameTxt=names.length?(esc(names.slice(0,3).join(' / '))+(names.length>3?(' 等 '+names.length+' 部'):'')):
        (p.total?'<span class="z">剧名待补</span>':'<span class="z">暂无</span>');
      return '<tr class="main"><td class="name">'+esc(p.name||'未标注后期')+
        (p.total?'':' <span class="tag unk">暂无</span>')+'</td>'+
        '<td class="num" style="color:#8ea0bd">'+esc(p.id||'—')+'</td>'+
        '<td class="r num ton">'+(p.total||0)+'</td>'+
        '<td class="r num">'+(max?('≥'+max):'<span class="z">—</span>')+'</td>'+
        '<td>'+(dist||'<span class="z">—</span>')+'</td>'+
        '<td style="font-size:12px;color:#a9b6cc">'+nameTxt+'</td></tr>';
    }).join('');
  }
}

function paintSpend(){
  var crew=document.getElementById('spCrew'); if(!crew) return;
  try{ paintGroup(); }catch(e){ /* 全组那块出错不能把单人消耗整页带崩 */ }
  var emptyEl=document.getElementById('spEmpty');
  if(!SPEND||!SPEND.staff||!SPEND.staff.length){
    crew.innerHTML=''; setTxt('spC','—'); setTxt('tS','—');
    document.getElementById('spSum').innerHTML='';
    document.getElementById('spTier').innerHTML='';
    document.getElementById('spTb').innerHTML='';
    emptyEl.innerHTML='<div class="empty">还没有消耗数据：到油猴面板「检测」页点一下「采集五人消耗→看板」，半分钟后再刷新这里</div>';
    var tbx=document.getElementById('spTier'); if(tbx){ tbx.innerHTML=''; tbx.style.display='none'; }
    return;
  }
  emptyEl.innerHTML='';
  var tiers=(SPEND.tiers||[100,300,500,1000]).slice().sort(function(a,b){return a-b;});
  var low=tiers[0], top=tiers[tiers.length-1];
  var at=SPEND.ts?new Date(SPEND.ts):(SPEND.at?new Date(SPEND.at):null);
  var atTxt=at?(at.getFullYear()+'-'+String(at.getMonth()+1).padStart(2,'0')+'-'+String(at.getDate()).padStart(2,'0')+' '+
    String(at.getHours()).padStart(2,'0')+':'+String(at.getMinutes()).padStart(2,'0')):'—';
  var noteEl=document.getElementById('spNote');
  if(noteEl) noteEl.innerHTML='按工号看素材消耗：刘明宇 H1143 / 胡忠燕 H1430 / 栾家林 H1411 / 邢超凡 H1205 / 刘清云 H898。口径 '+spCtName(SPEND.ct)+
    ' · 过审≤'+(SPEND.days||'—')+'天 · 档位 '+tiers.map(function(t){return '≥'+t;}).join(' / ')+
    '　·　数据时间 <b>'+atTxt+'</b>（脚本每轮巡检顺手采集）';

  var total=0, geTop=0, uniq=0;
  SPEND.staff.forEach(function(p){ total+=p.total||0; (p.rows||[]).forEach(function(r){ if(r.t>=top) geTop++; }); });
  var cntTxt=[];
  tiers.forEach(function(t){
    var n=0, bad=false;
    SPEND.staff.forEach(function(p){
      var v=(p.counts||{})[t];
      if(v===-1) bad=true;
      n+=bucketCounts(p.rows||[],tiers)[t]||0;   /* 互斥档：≥1000 的不再进 100/500 */
    });
    cntTxt.push('<span class="chip">≥'+t+'且&nbsp;'+(tiers[tiers.indexOf(t)+1]?('<'+tiers[tiers.indexOf(t)+1]):'以上')+'<b>'+(bad?'—':n)+'</b></span>');
  });
  document.getElementById('spSum').innerHTML=
    SPEND.staff.map(function(p){ return '<span class="chip'+(spStaff===p.name?' ok':'')+'">'+esc(p.name)+
      ' <b>'+(p.total||0)+'</b> 条</span>'; }).join('')+
    '<span class="chip">合计<b>'+total+'</b>条素材</span>'+cntTxt.join('');

  /* 卡片 */
  crew.innerHTML=SPEND.staff.map(function(p){
    var c=bucketCounts(p.rows||[],tiers);
    var base=(c[low]>0?c[low]:0);
    var hi=(c[top]>0?c[top]:0);
    var pct=total?(Math.round((p.total||0)/total*100)):(base?Math.round(hi/base*100):0);
    var tiersTxt=tiers.slice().reverse().map(function(t){
      var v=c[t];
      var bad=((p.counts||{})[t]===-1);
      return '<span>≥'+t+' <b>'+(bad?'—':(v||0))+'</b></span>';
    }).join('');
    return '<div class="cw'+(spStaff===p.name?' on':'')+'" data-sp="'+esc(p.name)+'">'+
      '<div class="n"><span>'+esc(p.name)+'</span><i>'+esc(p.id)+'</i></div>'+
      '<div class="pg"><i style="width:'+pct+'%"></i></div>'+
      '<div class="s"><span>素材 <b style="color:#7dd3fc">'+(p.total||0)+'</b> 条</span><span>≥'+top+' 仅 '+hi+' 条</span></div>'+
      '<div class="s" style="margin-top:4px;flex-wrap:wrap;gap:8px">'+tiersTxt+'</div>'+
      (p.err?'<div class="s" style="color:#fda4af;margin-top:4px">这轮没拉到，看脚本日志</div>':'')+
      '</div>';
  }).join('');

  /* 档位筛选 */
  var box=document.getElementById('spTier');
  box.style.display='';
  box.innerHTML='<b data-st="0"'+(spTier?'':' class="on"')+'>全部档位</b>'+
    tiers.slice().reverse().map(function(t){
      return '<b data-st="'+t+'"'+(spTier===t?' class="on"':'')+'>≥'+t+'</b>';
    }).join('');

  /* 表：人 × 剧 */
  var rows=[], hidden=0;
  var onlyRecent=onOf('spRecent');
  SPEND.staff.forEach(function(p){
    if(spStaff && spStaff!==p.name) return;
    var g={};
    (p.rows||[]).forEach(function(r){
      if(spTier && !(r.t>=spTier)) return;
      var k=String(r.bid||r.cid||'');
      if(!g[k]) g[k]={name:spName(r),bid:String(r.bid||''),cids:[],max:0,dist:{},days:spDays(r.bid,r.name),wolist:worksOfBid(r.bid),hist:[]};
      g[k].cids.push(String(r.cid||''));
      if((r.t||0)>g[k].max) g[k].max=r.t||0;
      var tt=r.t||0; var bk=tierBucket(tt,tiers)||tt; g[k].dist[bk]=(g[k].dist[bk]||0)+1;
      /* 破档轨迹：脚本把每条素材的「哪一刻到了哪一档」都记下来了（只记当天，跨天重置） */
      if(r.h&&r.h.length){
        r.h.forEach(function(e){ if(e&&e[1]) g[k].hist.push([Number(e[0])||0, Number(e[1])||0, String(r.cid||'')]); });
      }
    });
    Object.keys(g).forEach(function(k){
      var it=g[k];
      /* 同一部剧多条素材：时间正序、去掉连续重复档位 */
      it.hist.sort(function(a,b){ return a[0]-b[0]; });
      /* 只留最近那一天（凌晨那批可能带着昨天的尾巴，混在一起就会出现 10000→100） */
      if(it.hist.length){
        var dk=function(ms){var d=new Date(ms);return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();};
        var lastDay=dk(it.hist[it.hist.length-1][0]);
        it.hist=it.hist.filter(function(e){return dk(e[0])===lastDay;});
      }
      var seen=[];
      it.hist.forEach(function(e){
        var last=seen[seen.length-1];
        if(last && last[1]===e[1] && (e[0]-last[0])<3*60*1000) return;
        seen.push(e);
      });
      it.hist=seen.slice(-14);
      /* 这个勾现在默认不勾：勾上才只看近 10 天（≥1000 档始终保留） */
      if(onlyRecent && it.days>PRIO_DAYS && it.max<PRIO_TIER){ hidden++; return; }
      it.p=p; rows.push(it);
    });
  });
  rows.sort(function(x,y){ return y.max-x.max || y.cids.length-x.cids.length; });
  setTxt('spC',rows.length); setTxt('tS',rows.length);
  var hEl=document.getElementById('spHide');
  if(hEl){
    hEl.className='chip'+(hidden?' warn':'');
    hEl.innerHTML=hidden?('已收起 <b>'+hidden+'</b> 条更早的剧（取消勾选看全部）'):'';
    hEl.style.display=hidden?'':'none';
  }

  document.getElementById('spTb').innerHTML=rows.length?rows.map(function(g,i){
    var key='sp'+i;
    var dist=tiers.slice().reverse().filter(function(t){ return (g.dist[t]||0)>0; })
      .map(function(t){ return '<span class="tag '+(t>=1000?'undo':'tier')+'">≥'+t+' · '+(g.dist[t]||0)+'</span>'; }).join('');
    /* 最近一次破档：主表直接露出来，不用点开 */
    var lastB=g.hist.length?g.hist[g.hist.length-1]:null;
    var bh=lastB?('<span class="bh" title="'+g.hist.map(function(e){return spTs(e[0])+' ≥'+e[1];}).join('\n').replace(/"/g,'')+'">'
      +'<i>破</i>'+'≥'+lastB[1]+' · '+spTs(lastB[0],true)+'</span>'):'';
    var det='';
    if(spOpen[key]){
      var tl=g.hist.length?('<div class="tl">'+g.hist.map(function(e){
        return '<span class="tle'+(e[1]>=1000?' hot':'')+'"><b>≥'+e[1]+'</b><i>'+spTs(e[0])+'</i></span>';
      }).join('<span class="tlar"></span>')+'</div>'):'<div class="dempty">这条素材还没破过档（脚本每轮会记一次档位变化）</div>';
      det='<tr class="det"><td></td><td colspan="5"><div class="dbox">'+
        idRow({bid:g.bid,wolist:g.wolist,aweme:g.aweme},false)+
        '<div class="cs">'+g.cids.map(function(c){return '<code data-copy="'+c+'">'+c+'</code>';}).join('')+'</div>'+
        '<div class="tlhd">破档记录 <span>（每轮采集时记一次，跨天自动重置基线）</span></div>'+tl+
        '<div class="dacts"><button class="btn pri" data-copy="'+g.cids.join(' ')+'">复制这些 CID（'+g.cids.length+'）</button>'+
        (g.bid?'<button class="btn" data-copy="'+g.bid+'">复制 bid</button>':'')+'</div></div></td></tr>';
    }
    return '<tr class="main" data-spk="'+key+'"><td class="name" data-nm="'+esc(g.name)+'" title="点一下复制剧名">'+esc(g.name)+
      (g.bid?'':' <span class="tag unk">无 bid</span>')+bh+'</td>'+
      '<td><span class="tag do">'+esc(g.p.name)+'</span></td>'+
      '<td class="num" style="color:#8ea0bd">'+esc(g.p.id)+'</td>'+
      '<td class="r num ton">'+g.cids.length+'</td>'+
      '<td class="r num">'+(g.max?('≥'+g.max):'<span class="z">未验到</span>')+tierBar({t1000:g.max>=1000?1:0,t500:g.max>=500,t300:g.max>=300,t100:g.max>=100,t50:g.max>=50,t10:g.max>=10})+'</td>'+
      '<td>'+dist+'</td></tr>'+det;
  }).join(''):'<tr><td colspan="6"><div class="empty">当前筛选下没有消耗数据</div></td></tr>';
}

/* ---------------- 交互 ---------------- */
document.addEventListener('click',function(ev){
  /* 剧名：点一下直接复制（不让它触发整行展开/跳转） */
  var nm=ev.target.closest('[data-nm]');
  if(nm){
    ev.stopPropagation(); ev.preventDefault();
    var nv=(nm.dataset.nm||nm.textContent||'').trim();
    if(nv){ copy(nv,'已复制剧名：'+(nv.length>18?nv.slice(0,18)+'…':nv)); }
    return;
  }
  var cp=ev.target.closest('[data-copy]');
  if(cp){ev.stopPropagation();var v=cp.dataset.copy||'';
    copy(v, v.length>44?(v.split(/\s+/).filter(Boolean).length+' 条 CID 已复制'):'已复制');
    return;}
  var cw=ev.target.closest('.cw');
  if(cw){
    if(cw.dataset.sp!==undefined&&cw.closest('#spCrew')){
      spStaff=(spStaff===cw.dataset.sp?'':cw.dataset.sp); paintSpend(); return;
    }
    gapStaff=cw.dataset.sf||''; paintGap(); return;
  }
  var tr=ev.target.closest('tr.main');
  if(tr&&tr.dataset.spk){ spOpen[tr.dataset.spk]=!spOpen[tr.dataset.spk]; paintSpend(); return; }
  if(tr&&tr.closest('#tb')){opened[tr.dataset.i]=!opened[tr.dataset.i];paintTable();}
});
document.querySelectorAll('th.s').forEach(function(th){
  th.addEventListener('click',function(){
    var k=th.dataset.k;
    if(sortK===k) asc=!asc; else {sortK=k;asc=(k==='name');}
    document.querySelectorAll('th.s .ar').forEach(function(x){x.textContent='↕';});
    var ar=th.querySelector('.ar'); if(ar) ar.textContent=asc?'↑':'↓';
    paintTable();
  });
});
/* tabs */
function showTab(v){
  TAB=v;
  document.querySelectorAll('.tabs b').forEach(function(b){b.classList.toggle('on',b.dataset.v===v);});
  document.querySelectorAll('.view').forEach(function(s){s.classList.toggle('on',s.id==='v-'+v);});
  var TAB_TITLES={today:'素材情报总览',gap:'后期缺口雷达',all:'全量素材明细',spend:'五人消耗监测',jd:'魔剪剧单'};
  var pgTitle=document.getElementById('pageTitle');
  if(pgTitle) pgTitle.textContent=TAB_TITLES[v]||TAB_TITLES.today;
  document.title=(TAB_TITLES[v]||TAB_TITLES.today)+' · 素材总看板'+(SNAP_STAMP?(' '+SNAP_STAMP):'');
  if(v==='gap') paintGap();
  if(v==='spend') paintSpend();
  if(v==='all'){ paintTable(); paintDqSeg(); }
  if(v==='today') paintA();
  if(v==='jd') loadJd();
  fadeIn('v-'+v);
  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({top:0,behavior:reduce?'auto':'smooth'});
}
/* 魔剪剧单：同源 iframe，第一次点开才加载；每次切回来带上时间戳，保证看到的是最新那版 */
function jdFit(f){
  try{
    var d=f.contentDocument; if(!d||!d.documentElement) return;
    var h=d.documentElement.scrollHeight;
    if(h>300) f.style.height=(h+6)+'px';
  }catch(e){}
}
function loadJd(){
  var f=document.getElementById('jdFrame'); if(!f) return;
  f.onload=function(){ jdFit(f); setTimeout(function(){ jdFit(f); },400); };
  f.src='./jd/?t='+Date.now();
}
window.addEventListener('resize',function(){
  var f=document.getElementById('jdFrame'); if(f&&f.contentDocument) jdFit(f);
});
document.getElementById('tabs').addEventListener('click',function(ev){
  var b=ev.target.closest('b[data-v]'); if(!b) return;
  showTab(b.dataset.v);
});
document.getElementById('tabs').addEventListener('keydown',function(ev){
  if(ev.key!=='Enter'&&ev.key!==' ') return;
  var b=ev.target.closest('b[data-v]'); if(!b) return;
  ev.preventDefault(); showTab(b.dataset.v);
});
/* 体裁筛选按钮自带计数 */
function paintTypeSeg(){
  var box=document.getElementById('tf'); if(!box) return;
  var cnt={'':DATA.length};
  DATA.forEach(function(d){var t=d.type||'未分类';cnt[t]=(cnt[t]||0)+1;});
  var opts=[['','全体裁']].concat([['仿真人','仿真人'],['动态漫','动态漫'],['未分类','未分类']]);
  box.innerHTML=opts.map(function(o){
    return '<b data-tf="'+o[0]+'"'+(tf===o[0]?' class="on"':'')+'>'+o[1]+
      '<i>'+(cnt[o[0]]||0)+'</i></b>';
  }).join('');
}
document.getElementById('tw').addEventListener('click',function(ev){
  var b=ev.target.closest('b[data-tw]'); if(!b) return;
  tw=Number(b.dataset.tw)||0;
  this.querySelectorAll('b').forEach(function(x){x.classList.toggle('on',x===b);});
  paintTable();
});
document.getElementById('tf').addEventListener('click',function(ev){
  var b=ev.target.closest('b[data-tf]'); if(!b) return;
  tf=b.dataset.tf||'';
  paintTypeSeg(); paintTable();
});
var qe=document.getElementById('q');
if(qe){
  var qTimer=null;
  qe.addEventListener('input',function(){
    clearTimeout(qTimer);
    var hasQuery=!!String(qe.value).trim();
    if(TAB!=='all'&&hasQuery) showTab('all');
    // 输入时不再每个字符都重绘整张明细表；110ms 停笔后再筛选。
    qTimer=setTimeout(function(){ paintTable(); },hasQuery?110:0);
  });
}
document.addEventListener('keydown',function(ev){
  var ae=document.activeElement, typing=!!(ae&&/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName||''));
  if((ev.key==='/'&&!typing)||((ev.key==='k'||ev.key==='K')&&(ev.metaKey||ev.ctrlKey))){ ev.preventDefault(); if(qe){qe.focus();qe.select();} }
  else if(ev.key==='Escape'){ if(qe&&document.activeElement===qe){ qe.value=''; paintTable(); qe.blur(); } }
  else if(!typing&&!ev.ctrlKey&&!ev.metaKey&&!ev.altKey){
    if(ev.key==='1') showTab('today');
    else if(ev.key==='2') showTab('gap');
    else if(ev.key==='3') showTab('all');
    else if(ev.key==='4') showTab('spend');
    else if(ev.key==='5') showTab('jd');
  }
});
document.getElementById('allcopy').addEventListener('click',function(){
  var a=filtered(); var v=[]; a.forEach(function(d){v=v.concat(allCids(d));});
  copy(v.join(' '),'已复制 '+a.length+' 部 / '+v.length+' 条 CID');
});
document.getElementById('exp').addEventListener('click',function(){
  var rows=[['剧名','bid','作品id','上架','天数','体裁','做过','素材','最高档','>=1000','>=500','>=100','>=50','仅>=10','全部CID']];
  filtered().forEach(function(d){
    rows.push([d.name,d.bid,d.aweme,d.online,(d.days==null?'':d.days),d.type,(staffOf(d).length||othersOf(d).length?'是':'否'),d.n,tierTag(d),
      d.t1000,d.t500,d.t100,d.t50,d.t10,allCids(d).join(' ')]);
  });
  var csv=rows.map(function(r){return r.map(function(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"';}).join(',');}).join('\n');
  var a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
  a.download='素材剧目看板_'+SNAP_STAMP.replace(/[: ]/g,'-')+'.csv';
  document.body.appendChild(a);a.click();setTimeout(function(){a.remove();},2000);
  toast('已导出 CSV');
});
/* 缺口区 */
(function(){
  showDmUp();
  var ds=document.getElementById('dmSync');
  if(ds) ds.addEventListener('click',function(){ ds.textContent='同步中…'; pullDQ(ds); });
  var gw=document.getElementById('gw');
  if(gw) gw.addEventListener('click',function(ev){
    var b=ev.target.closest('b[data-gw]'); if(!b) return;
    gapWin=b.dataset.gw||'';
    gapMaxDays=0; gapStrongOnly=false;
    gw.querySelectorAll('b').forEach(function(x){x.classList.toggle('on',x===b);});
    paintGap();
  });
  var ex=document.getElementById('expGap');
  if(ex) ex.addEventListener('click',function(){
    var rows=[['剧名','上架','天数','档位','素材数'].concat(GAP_STAFF).concat(['缺口'])];
    DATA.forEach(function(d){
      if(!(d.n>0)) return;
      if(gapWin==='up7' && !(d.days!=null && d.days>=0 && d.days<=7)) return;
      if(gapWin==='new7' && !(d.newN>0)) return;
      var c=classify(d);
      if(c.kind==='full') return;
      if(gapStaff && c.did.indexOf(gapStaff)>=0) return;
      if(onOf('onlyNone') && c.mine.length) return;
      var miss=GAP_STAFF.filter(function(s){return c.did.indexOf(s)<0;});
      rows.push([d.name,d.online,(d.days==null?'':d.days),tierTag(d),d.n]
        .concat(GAP_STAFF.map(function(s){return c.did.indexOf(s)>=0?'已做':'缺';}))
        .concat([c.mine.length?('缺 '+miss.join('、')):(c.kind==='other'?'别人做过':'无人做过')]));
    });
    var csv=rows.map(function(r){return r.map(function(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"';}).join(',');}).join('\n');
    var a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
    a.download='后期缺口_'+SNAP_STAMP.replace(/[: ]/g,'-')+'.csv';
    document.body.appendChild(a);a.click();setTimeout(function(){a.remove();},2000);
    toast('已导出缺口 CSV');
  });
})();

/* 消耗页 */
(function(){
  var st=document.getElementById('spTier');
  if(st) st.addEventListener('click',function(ev){
    var b=ev.target.closest('b[data-st]'); if(!b) return;
    spTier=Number(b.dataset.st)||0;
    spTierChip(); paintSpend();
  });
  var rf=document.getElementById('spRefresh');
  if(rf) rf.addEventListener('click',function(){ spLoad(rf); });
})();
function spTierChip(){
  var st=document.getElementById('spTier'); if(!st) return;
  st.querySelectorAll('b').forEach(function(x){ x.classList.toggle('on', Number(x.dataset.st||0)===spTier); });
}

/* 今日待办 → 直接落到清单 */
(function(){
  var td=document.getElementById('todo');
  if(td) td.addEventListener('click',function(ev){
    var c=ev.target.closest('[data-todo]'); if(!c) return;
    var a=c.dataset.todo;
    if(a==='name'){ showTab('spend'); return; }
    gapStaff=''; gapWin='';
    gapMaxDays=(a==='n3')?3:0;
    gapStrongOnly=(a==='strong');
    setOn('gapMonth',false); setOn('gapOld',false);
    setOn('onlyNone',true);
    var gw=document.getElementById('gw');
    if(gw) gw.querySelectorAll('b').forEach(function(x){ x.classList.toggle('on',x.dataset.gw===''); });
    showTab('gap');
  });
  /* 范围按钮：两个互斥，再点一次回到默认近 10 天 */
  ['prioMonth','prioOld'].forEach(function(id){
    var el=document.getElementById(id); if(!el) return;
    el.addEventListener('click',function(){
      var v=!onOf(id);
      setOn('prioMonth',false); setOn('prioOld',false);
      setOn(id,v);
      paintA();
    });
  });
  ['gapMonth','gapOld'].forEach(function(id){
    var el=document.getElementById(id); if(!el) return;
    el.addEventListener('click',function(){
      var v=!onOf(id);
      setOn('gapMonth',false); setOn('gapOld',false);
      setOn(id,v);
      paintGap();
    });
  });
  /* 其余开关：统一按按钮处理 */
  ['onlyNone','onlyA','onlyU','spRecent'].forEach(function(id){
    var el=document.getElementById(id); if(!el) return;
    el.addEventListener('click',function(){
      var v=!onOf(id);
      setOn(id,v);
      if(id==='spRecent') paintSpend();
      else if(id==='onlyNone'||id==='onlyA'||id==='onlyU'){ paintGap(); paintTable(); }
    });
  });
  var dqq=document.getElementById('dq');
  if(dqq) dqq.addEventListener('click',function(ev){
    var b=ev.target.closest('b[data-dq]'); if(!b) return;
    dq=b.dataset.dq||''; paintDqSeg(); paintTable();
  });
  /* 鼠标跟随光斑（纯装饰，pointer 事件失败也不影响功能） */
  var gl=document.getElementById('glow');
  if(gl&&window.matchMedia&&!window.matchMedia('(prefers-reduced-motion:reduce)').matches){
    document.addEventListener('pointermove',function(ev){
      gl.style.transform='translate('+ev.clientX+'px,'+ev.clientY+'px) translate(-50%,-50%)';
      gl.style.opacity='1';
    },{passive:true});
    document.addEventListener('pointerleave',function(){ gl.style.opacity='0'; });
  }
})();

if(DMQ.bn){ Object.keys(DMQ.bn).forEach(function(k){ bidName(k,DMQ.bn[k]); }); }
learnBids();
paintTypeSeg();
refresh();
paintDqSeg();
document.querySelectorAll('.view').forEach(function(s){
  if(s.classList.contains('on')) s.classList.add('in'); else s.classList.remove('in');
  s.classList.add('fade');
});
showTab('today');
setTimeout(function(){ pullDQ(null); },120);
setTimeout(function(){ spLoad(null); },800);
