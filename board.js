/* 素材剧目指挥台 —— 渲染层
   数据：data/latest.json（window.__DATA）；后期名单映射：done_map.json（打开页面时自取，可用「同步映射」手动重拉）
   口径：后期只认 GAP_STAFF（默认栾家林 / 胡忠燕 / 刘明宇）；体裁以组内表为准（漫表=动态漫，普通表=仿真人） */

var SNAP_STAMP = (window.__SNAP_STAMP || '');
var DATA = window.__DATA || [];
var DM = window.__DM || {};
var DMQ = window.__DMQ || {};
var DM_SRC = 'live';

var DM_URLS = ['https://lmyhmn.github.io/cidp-board/done_map.json','../done_map.json','./done_map.json'];
var GAP_STAFF = (DM.staff || []).slice();
var COV_FROM = '';
var gapStaff = '';
var gapWin = '';
var opened = {};
var sortK = 'score', asc = false, tw = 0, tf = '';
var TAB = 'today';

/* ---------------- 基础工具 ---------------- */
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){
  return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function toast(t){var el=document.getElementById('toast');if(!el)return;el.textContent=t;el.classList.add('on');
  clearTimeout(toast._t);toast._t=setTimeout(function(){el.classList.remove('on');},1700);}
function copy(v,tip){
  var done=false;
  try{ if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(v);done=true;} }catch(e){}
  if(!done){var a=document.createElement('textarea');a.value=v;document.body.appendChild(a);a.select();
    try{document.execCommand('copy');}catch(e){}a.remove();}
  toast(tip||('已复制 '+v.split(/\s+/).filter(Boolean).length+' 条 CID'));
}
function allCids(d){var o=[];[1000,500,300,100,50,10].forEach(function(k){o=o.concat(d.cids[k]||[]);});return o;}
function topTier(d){if(d.t1000)return 1000;if(d.t500)return 500;if(d.t300)return 300;if(d.t100)return 100;if(d.t50)return 50;if(d.t10)return 10;return 0;}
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

/* ---------------- 筛选（明细） ---------------- */
function pass(d){
  if(tw && !(d.days!=null && d.days>=0 && d.days<=tw)) return false;
  if(tf && (d.type||'未分类')!==tf) return false;
  var oa=document.getElementById('onlyA'), ou=document.getElementById('onlyU');
  if(oa && oa.checked && !(d.days!=null&&d.days>=0&&d.days<=3)) return false;
  if(ou && ou.checked && d.done) return false;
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
  if(d.days!=null&&d.days>=0&&d.days<=3) tags+='<span class="tag new">新上架 '+d.days+' 天</span>';
  else if(d.days!=null&&d.days>=0) tags+='<span class="tag">'+d.days+' 天前</span>';
  tags+='<span class="tag tier">'+tierTag(d)+'</span>';
  return '<div class="cd"><div class="cdt">'+esc(d.name||'（未命名）')+'</div>'+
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
    '<div class="cdt">'+esc(d.name||'（未命名）')+'</div>'+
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

  var p=DATA.filter(function(d){return d.n>0 && !staffOf(d).length && !othersOf(d).length && !d.dnf;})
    .sort(function(x,y){return y.score-x.score||y.n-x.n;});
  setTxt('cP',p.length);
  document.getElementById('listP').innerHTML=p.length?p.map(function(d,i){return cardPrio(d,i+1);}).join(''):
    '<div class="empty">没有“三位都没做”的在跑剧</div>';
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
  staff.forEach(function(s){ cnt[s]=0; });
  DATA.forEach(function(d){
    if(!(d.n>0)) return;
    if(gapWin==='up7' && !(d.days!=null && d.days>=0 && d.days<=7)) return;
    if(gapWin==='new7' && !(d.newN>0)) return;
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
  sum.innerHTML='<span class="chip">在跑<b>'+tot+'</b></span>'+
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
  DATA.forEach(function(d){
    if(!(d.n>0)) return;
    if(gapWin==='up7' && !(d.days!=null && d.days>=0 && d.days<=7)) return;
    if(gapWin==='new7' && !(d.newN>0)) return;
    var c=classify(d);
    if(c.kind==='full') return;
    if(gapStaff && c.did.indexOf(gapStaff)>=0) return;
    var onlyNone=document.getElementById('onlyNone');
    if(onlyNone && onlyNone.checked && c.mine.length) return;
    a.push({d:d,c:c});
  });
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
    else if(c.kind==='other') gapTxt='<span class="tag do">已有人做：'+esc(c.others.join('、'))+'</span>';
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
    return '<tr class="main"><td class="name">'+esc(d.name||'（未命名）')+
      (d.days!=null&&d.days>=0&&d.days<=3?' <span class="tag new">新</span>':'')+mk+'</td>'+
      '<td class="num">'+(d.online||'<span class="z">未知</span>')+'</td>'+
      '<td class="r num">'+tierTag(d)+tierBar(d)+'</td>'+
      '<td class="r num ton">'+d.n+'</td>'+cells+'<td>'+gapTxt+'</td></tr>';
  }).join('');
  document.getElementById('ctempty').innerHTML=a.length?'':
    '<div class="empty" style="margin-top:10px">'+
    ((document.getElementById('onlyNone')||{}).checked?'当前筛选下没有“三位都没做”的剧':'当前筛选下没有缺口')+'</div>';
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
    h+='<tr class="main" data-i="'+idx+'"><td class="name">'+esc(d.name||'（未命名）')+
      (d.done?' <span class="tag do">做过</span>':'')+
      (d.days!=null&&d.days>=0&&d.days<=3?' <span class="tag new">新</span>':'')+
      '</td><td class="num">'+(d.online||'<span class="z">未知</span>')+'</td>'+
      '<td class="r num">'+(d.days==null?'<span class="z">-</span>':d.days)+'</td>'+
      '<td><span class="tag '+typeCls(t)+'">'+esc(t)+'</span></td>'+
      '<td class="r num ton">'+d.n+'</td>'+
      '<td class="r num">'+tierTag(d)+tierBar(d)+'</td>'+
      '<td class="r num'+(d.t1000?' ton':'')+'">'+d.t1000+'</td>'+
      '<td class="r num">'+d.t500+'</td><td class="r num">'+d.t300+'</td>'+
      '<td class="r num">'+d.t100+'</td>'+
      '<td class="r num">'+((d.cids[50]||[]).length?d.t50:'<span class="z">-</span>')+'</td>'+
      '<td class="r num">'+((d.cids[10]||[]).length?d.t10:'<span class="z">-</span>')+'</td></tr>';
    if(opened[idx]) h+=detail(d);
  });
  document.getElementById('tb').innerHTML=h;
  setTxt('cnt',a.length+' / '+DATA.length+' 部');
  setTxt('tT',DATA.length);
  var te=document.getElementById('tempty');
  if(te) te.innerHTML=a.length?'':'<div class="empty" style="margin-top:10px">当前筛选条件下没有剧</div>';
}
function detail(d){
  var rows='';
  [1000,500,300,100,50,10].forEach(function(k){
    var cs=d.cids[k]||[]; if(!cs.length) return;
    rows+='<div class="drow"><div class="k" style="color:#7dd3fc">≥'+k+'（'+cs.length+'）</div><div class="cs">'+
      cs.map(function(c){return '<code data-copy="'+c+'">'+c+'</code>';}).join('')+'</div></div>';
  });
  if(d.unv) rows+='<div class="drow"><div class="k" style="color:#b45309">未验到</div><div class="cs">'+
    '<span style="color:#b45309;font-size:11px">'+d.unv+' 条本轮没验到档位，下一轮重验</span></div></div>';
  var btns=[1000,500,300,100,50,10].filter(function(k){return (d.cids[k]||[]).length;}).map(function(k){
    var cs=d.cids[k]||[];
    return '<button class="btn" data-copy="'+cs.join(' ')+'">复制 ≥'+k+'（'+cs.length+'）</button>';
  }).join('');
  return '<tr class="det"><td></td><td colspan="11"><div class="dbox">'+
    '<div class="dmeta"><span>bid <b>'+(d.bid?esc(d.bid):'未取到')+'</b></span>'+
    '<span>作品 id <b>'+(d.aweme?esc(d.aweme):'未取到')+'</b></span>'+
    '<span>上线 <b>'+(d.online||'未知')+'</b></span>'+
    '<span>体裁 <b>'+(d.type||'未分类')+'</b>'+(d.tsrc==='表'?' <span class="tag man">按组内表</span>':'')+'</span>'+
    '<span>共 <b>'+d.n+'</b> 条</span>'+
    '<span>'+(d.done?'<b style="color:#93c5fd">我们做过</b>':'<b style="color:#fda4af">没做过</b>')+'</span></div>'+
    (rows||'<div class="drow"><div class="k">-</div><div class="cs"><span class="z">没有档位数据</span></div></div>')+
    '<div class="dacts"><button class="btn pri" data-copy="'+allCids(d).join(' ')+'">复制全部（'+d.n+'）</button>'+btns+'</div>'+
    '</div></td></tr>';
}

function refresh(){ paintKPI(); paintA(); paintGap(); paintTable(); }

/* ---------------- 消耗（三人：刘明宇 H1143 / 胡忠燕 H1430 / 栾家林 H1411） ---------------- */
var SPEND = null, spStaff = '', spTier = 0, spOpen = {};
function spCtName(ct){ return ({1:'累计',2:'今天',3:'昨天'})[ct]||'今天'; }
function spLoad(btn){
  if(typeof fetch!=='function') return;
  if(btn){ btn.disabled=true; btn.textContent='刷新中…'; }
  fetch('data/spend.json?t='+Date.now(),{cache:'no-store'})
    .then(function(r){ if(!r.ok) throw new Error('http '+r.status); return r.json(); })
    .then(function(q){ SPEND=q; paintSpend(); toast('消耗数据已更新'); })
    .catch(function(){ paintSpend(); toast('还没有消耗数据'); })
    .then(function(){ if(btn){ btn.disabled=false; btn.textContent='刷新消耗数据'; } });
}
function spName(row){
  if(row.name) return row.name;
  var bid=String(row.bid||'');
  if(bid){
    for(var i=0;i<DATA.length;i++){ if(String(DATA[i].bid||'')===bid) return DATA[i].name||bid; }
  }
  return bid?('待补剧名（…'+bid.slice(-6)+'）'):'（无剧集归属）';
}
function paintSpend(){
  var crew=document.getElementById('spCrew'); if(!crew) return;
  var emptyEl=document.getElementById('spEmpty');
  if(!SPEND||!SPEND.staff||!SPEND.staff.length){
    crew.innerHTML=''; setTxt('spC','—'); setTxt('tS','—');
    document.getElementById('spSum').innerHTML='';
    document.getElementById('spTier').innerHTML='';
    document.getElementById('spTb').innerHTML='';
    emptyEl.innerHTML='<div class="empty">还没有消耗数据：到油猴面板「检测」页点一下「采集三人消耗→看板」，半分钟后再刷新这里</div>';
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
  if(noteEl) noteEl.innerHTML='按工号看素材消耗：刘明宇 H1143 / 胡忠燕 H1430 / 栾家林 H1411。口径 '+spCtName(SPEND.ct)+
    ' · 过审≤'+(SPEND.days||'—')+'天 · 档位 '+tiers.map(function(t){return '≥'+t;}).join(' / ')+
    '　·　数据时间 <b>'+atTxt+'</b>（脚本每轮巡检顺手采集）';

  var total=0, geTop=0, uniq=0;
  SPEND.staff.forEach(function(p){ total+=p.total||0; (p.rows||[]).forEach(function(r){ if(r.t>=top) geTop++; }); });
  var cntTxt=[];
  tiers.forEach(function(t){
    var n=0, bad=false;
    SPEND.staff.forEach(function(p){ var v=(p.counts||{})[t]; if(v===-1) bad=true; n+=(v>0?v:0); });
    cntTxt.push('<span class="chip">≥'+t+'<b>'+(bad?'—':n)+'</b></span>');
  });
  document.getElementById('spSum').innerHTML=
    SPEND.staff.map(function(p){ return '<span class="chip'+(spStaff===p.name?' ok':'')+'">'+esc(p.name)+
      ' <b>'+(p.total||0)+'</b> 条</span>'; }).join('')+
    '<span class="chip">合计<b>'+total+'</b>条素材</span>'+cntTxt.join('');

  /* 卡片 */
  crew.innerHTML=SPEND.staff.map(function(p){
    var c=p.counts||{};
    var base=(c[low]>0?c[low]:0);
    var hi=(c[top]>0?c[top]:0);
    var pct=base?Math.round(hi/base*100):0;
    var tiersTxt=tiers.slice().reverse().map(function(t){
      var v=c[t]; return '<span>≥'+t+' <b>'+(v===-1?'—':(v||0))+'</b></span>';
    }).join('');
    return '<div class="cw'+(spStaff===p.name?' on':'')+'" data-sp="'+esc(p.name)+'">'+
      '<div class="n"><span>'+esc(p.name)+'</span><i>'+esc(p.id)+'</i></div>'+
      '<div class="pg"><i style="width:'+pct+'%"></i></div>'+
      '<div class="s"><span>素材 <b style="color:#7dd3fc">'+(p.total||0)+'</b> 条</span><span>≥'+top+' 占 '+pct+'%</span></div>'+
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
  var rows=[];
  SPEND.staff.forEach(function(p){
    if(spStaff && spStaff!==p.name) return;
    var g={};
    (p.rows||[]).forEach(function(r){
      if(spTier && !(r.t>=spTier)) return;
      var k=String(r.bid||r.cid||'');
      if(!g[k]) g[k]={name:spName(r),bid:String(r.bid||''),cids:[],max:0,dist:{}};
      g[k].cids.push(String(r.cid||''));
      if((r.t||0)>g[k].max) g[k].max=r.t||0;
      var tt=r.t||0; g[k].dist[tt]=(g[k].dist[tt]||0)+1;
    });
    Object.keys(g).forEach(function(k){ g[k].p=p; rows.push(g[k]); });
  });
  rows.sort(function(x,y){ return y.max-x.max || y.cids.length-x.cids.length; });
  setTxt('spC',rows.length); setTxt('tS',rows.length);

  document.getElementById('spTb').innerHTML=rows.length?rows.map(function(g,i){
    var key='sp'+i;
    var dist=tiers.slice().reverse().filter(function(t){ return (g.dist[t]||0)>0; })
      .map(function(t){ return '<span class="tag '+(t>=1000?'undo':'tier')+'">≥'+t+' · '+(g.dist[t]||0)+'</span>'; }).join('');
    var det='';
    if(spOpen[key]){
      det='<tr class="det"><td></td><td colspan="5"><div class="dbox">'+
        '<div class="cs">'+g.cids.map(function(c){return '<code data-copy="'+c+'">'+c+'</code>';}).join('')+'</div>'+
        '<div class="dacts"><button class="btn pri" data-copy="'+g.cids.join(' ')+'">复制这些 CID（'+g.cids.length+'）</button>'+
        '<button class="btn" data-copy="'+g.bid+'">复制 bid</button></div></div></td></tr>';
    }
    return '<tr class="main" data-spk="'+key+'"><td class="name">'+esc(g.name)+
      (g.bid?'':' <span class="tag unk">无 bid</span>')+'</td>'+
      '<td><span class="tag do">'+esc(g.p.name)+'</span></td>'+
      '<td class="num" style="color:#8ea0bd">'+esc(g.p.id)+'</td>'+
      '<td class="r num ton">'+g.cids.length+'</td>'+
      '<td class="r num">'+(g.max?('≥'+g.max):'<span class="z">未验到</span>')+tierBar({t1000:g.max>=1000?1:0,t500:g.max>=500,t300:g.max>=300,t100:g.max>=100,t50:g.max>=50,t10:g.max>=10})+'</td>'+
      '<td>'+dist+'</td></tr>'+det;
  }).join(''):'<tr><td colspan="6"><div class="empty">当前筛选下没有消耗数据</div></td></tr>';
}

/* ---------------- 交互 ---------------- */
document.addEventListener('click',function(ev){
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
  if(v==='gap') paintGap();
  if(v==='spend') paintSpend();
  if(v==='all') paintTable();
  if(v==='today') paintA();
  window.scrollTo({top:0,behavior:'smooth'});
}
document.getElementById('tabs').addEventListener('click',function(ev){
  var b=ev.target.closest('b[data-v]'); if(!b) return;
  showTab(b.dataset.v);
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
['onlyA','onlyU'].forEach(function(id){
  var e=document.getElementById(id);
  if(e){ e.addEventListener('input',paintTable); e.addEventListener('change',paintTable); }
});
var qe=document.getElementById('q');
if(qe){
  qe.addEventListener('input',function(){
    paintTable();
    if(TAB!=='all'&&String(qe.value).trim()) showTab('all');
  });
}
document.addEventListener('keydown',function(ev){
  if(ev.key==='/'&&document.activeElement!==qe){ ev.preventDefault(); if(qe) qe.focus(); }
  else if(ev.key==='Escape'){ if(qe&&document.activeElement===qe){ qe.value=''; paintTable(); qe.blur(); } }
  else if(ev.key==='1') showTab('today');
  else if(ev.key==='2') showTab('gap');
  else if(ev.key==='3') showTab('spend');
  else if(ev.key==='4') showTab('all');
  else if((ev.key==='k'||ev.key==='K')&&(ev.metaKey||ev.ctrlKey)){ ev.preventDefault(); if(qe)qe.focus(); }
});
document.getElementById('allcopy').addEventListener('click',function(){
  var a=filtered(); var v=[]; a.forEach(function(d){v=v.concat(allCids(d));});
  copy(v.join(' '),'已复制 '+a.length+' 部 / '+v.length+' 条 CID');
});
document.getElementById('exp').addEventListener('click',function(){
  var rows=[['剧名','bid','作品id','上架','天数','体裁','做过','素材','最高档','>=1000','>=500','>=300','>=100','>=50','仅>=10','全部CID']];
  filtered().forEach(function(d){
    rows.push([d.name,d.bid,d.aweme,d.online,(d.days==null?'':d.days),d.type,(d.done?'是':'否'),d.n,tierTag(d),
      d.t1000,d.t500,d.t300,d.t100,d.t50,d.t10,allCids(d).join(' ')]);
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
  var on=document.getElementById('onlyNone');
  if(on) on.addEventListener('change',paintGap);
  var gw=document.getElementById('gw');
  if(gw) gw.addEventListener('click',function(ev){
    var b=ev.target.closest('b[data-gw]'); if(!b) return;
    gapWin=b.dataset.gw||'';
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
      var on2=document.getElementById('onlyNone');
      if(on2 && on2.checked && c.mine.length) return;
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

paintTypeSeg();
refresh();
showTab('today');
setTimeout(function(){ pullDQ(null); },120);
setTimeout(function(){ spLoad(null); },800);
