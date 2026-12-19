var SNAP_STAMP = (window.__SNAP_STAMP || '');
var DATA = window.__DATA || [];
var DM = window.__DM || {};
var DMQ = window.__DMQ || {};
var DM_SRC = 'live';

// 线上映射：每天早 9 点由本机任务重建并提交，页面打开时自己取一次；取不到就用内嵌快照
var DM_URLS = ['https://lmyhmn.github.io/cidp-board/done_map.json','../done_map.json','./done_map.json'];
var GAP_STAFF = (DM.staff || []).slice();
var COV_FROM = '';
var gapStaff = '';
var gapWin = '';
var opened = {};
var sortK = 'score', asc = false, tw = 0, tf = '';

function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){
  return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function toast(t){var el=document.getElementById('toast');el.textContent=t;el.classList.add('on');
  clearTimeout(toast._t);toast._t=setTimeout(function(){el.classList.remove('on');},1600);}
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

function pass(d){
  if(tw && !(d.days!=null && d.days>=0 && d.days<=tw)) return false;
  if(tf && (d.type||'未分类')!==tf) return false;
  if(document.getElementById('onlyA').checked && !(d.days!=null&&d.days>=0&&d.days<=3)) return false;
  if(document.getElementById('onlyU').checked && d.done) return false;
  var q=String(document.getElementById('q').value||'').trim().toLowerCase();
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
function typeCls(t){return t==='仿真人'?'ai':(t==='动态漫'?'man':'unk');}
function cardHtml(d,opt){
  var t=d.type||'未分类';
  var tags='<span class="tag '+typeCls(t)+'">'+esc(t)+'</span>';
  if(d.days!=null&&d.days>=0&&d.days<=3) tags+='<span class="tag new">新上架 '+d.days+'天</span>';
  else if(d.days!=null&&d.days>=0) tags+='<span class="tag">'+d.days+'天前</span>';
  if(opt&&opt.undo) tags+='<span class="tag undo">没做过</span>';
  var line='';
  if(opt&&opt.market){
    line='<div class="r">'+tags+'<span>上架 <b>'+(d.online||'未知')+'</b></span>'+
      (d.n?(' · 我们已有 <b>'+d.n+'</b> 条'):' · 我们<b>还没圈到</b>素材')+'</div>';
  }else{
    line='<div class="r">'+tags+'<span>素材 <b>'+d.n+'</b> 条</span>·<span class="tag tier">'+tierTag(d)+'</span>'+
      (d.unv?('·<span style="color:#b45309">未验 '+d.unv+'</span>'):'')+'</div>';
  }
  var acts='';
  if(!opt||!opt.market){
    acts='<div class="acts"><button class="btn" data-copy="'+allCids(d).join(' ')+'">复制 CID（'+d.n+'）</button>'+
      (d.t1000?'<button class="btn" data-copy="'+(d.cids[1000]||[]).join(' ')+'">只复制 ≥1000</button>':'')+'</div>';
  }
  return '<div class="cd"><div class="n">'+esc(d.name||'（未命名）')+'</div>'+line+acts+'</div>';
}

function paintA(){
  var a=DATA.filter(function(d){return d.days!=null&&d.days>=0&&d.days<=3&&d.n>0;})
    .sort(function(x,y){return y.score-x.score||y.n-x.n;});
  document.getElementById('cA').textContent=a.length;
  document.getElementById('listA').innerHTML=a.length?a.map(function(d){return cardHtml(d);}).join(''):
    '<div class="empty">最近 3 天没有新上架又跑到素材的剧</div>';
}
function paintGap(){
  var box=document.getElementById('tbC'), head=document.getElementById('thC'), sum=document.getElementById('sumC');
  var staff=GAP_STAFF;
  if(!staff.length){ box.innerHTML=''; document.getElementById('cC').textContent='0';
    document.getElementById('ctempty').innerHTML='<div class="empty">没有后期名单</div>'; return; }
  var h='<th>剧名</th><th>上架</th><th class="r">档位</th><th class="r">素材</th>';
  staff.forEach(function(s){ h+='<th class="ctr">'+esc(s)+'</th>'; });
  h+='<th>缺口</th>';
  head.innerHTML=h;

  // 汇总按全量在跑剧算，不受筛选影响
  var tot=0, noneN=0, partN=0, fullN=0, otherN=0, nfN=0, noRecN=0, oldN=0, cnt={};
  staff.forEach(function(s){ cnt[s]=0; });
  DATA.forEach(function(d){
    if(!(d.n>0)) return;
    if(gapWin==='up7' && !(d.days!=null && d.days>=0 && d.days<=7)) return;
    if(gapWin==='new7' && !(d.newN>0)) return;
    tot++;
    var did=d.ds||[];
    var mine=did.filter(function(s){return staff.indexOf(s)>=0;});
    var others=did.filter(function(s){return staff.indexOf(s)<0;});
    if(!mine.length){
      noneN++;
      if(others.length) otherN++;          // 三位没做，但别人做过
      else if(d.dnf) nfN++;                // 表里登记了，没写后期
      else if(COV_FROM && d.online && String(d.online)<COV_FROM) oldN++;   // 上架早于表起始
      else if(!did.length && d.dsf!=='nofill') noRecN++;   // 表里查无此剧
    }
    else if(staff.every(function(s){return did0(did,s);})) fullN++;
    else partN++;
    staff.forEach(function(s){ if(did.indexOf(s)<0) cnt[s]++; });
  });
  sum.innerHTML='<span class="chip">在跑<b>'+tot+'</b>部</span>'+
    '<span class="chip">三位都做过<b>'+fullN+'</b>部</span>'+
    '<span class="chip">三位里有人做过<b>'+partN+'</b>部</span>'+
    '<span class="chip'+(noneN?' hot':'')+'">三位都没做<b>'+noneN+'</b>部</span>'+
    '<span class="chip">其中别人做过<b>'+otherN+'</b>部</span>'+
    '<span class="chip">表里没填后期<b>'+nfN+'</b>部</span>'+
    '<span class="chip">上线早于表起始<b>'+oldN+'</b>部</span>'+
    '<span class="chip">表里查无此剧<b>'+noRecN+'</b>部</span>'+
    staff.map(function(s){return '<span class="chip">'+esc(s)+'缺<b>'+cnt[s]+'</b>部</span>';}).join('');

  var a=[];
  DATA.forEach(function(d){
    if(!(d.n>0)) return;
    if(gapWin==='up7' && !(d.days!=null && d.days>=0 && d.days<=7)) return;
    if(gapWin==='new7' && !(d.newN>0)) return;
    var did=d.ds||[];
    var miss=staff.filter(function(s){return did.indexOf(s)<0;});
    if(!miss.length) return;
    if(gapStaff && did.indexOf(gapStaff)>=0) return;
    if(document.getElementById('onlyNone').checked && did.filter(function(s){return staff.indexOf(s)>=0;}).length) return;
    a.push({d:d,did:did,miss:miss});
  });
  a.sort(function(x,y){ return x.did.length-y.did.length || y.d.score-x.d.score || y.d.n-x.d.n; });
  document.getElementById('cC').textContent=a.length;

  box.innerHTML=a.map(function(r){
    var d=r.d;
    var did=r.did;
    var mine=did.filter(function(s){return staff.indexOf(s)>=0;});
    var others=did.filter(function(s){return staff.indexOf(s)<0;});
    var cells=staff.map(function(s){
      return did0(did,s)?'<td class="ctr"><span class="ok">✓</span></td>':'<td class="ctr"><span class="miss">缺</span></td>';
    }).join('');
    var gapTxt;
    if(mine.length) gapTxt='<span class="miss soft">缺 '+esc(r.miss.join('、'))+'</span>';
    else if(others.length) gapTxt='<span class="tag" style="background:rgba(148,163,184,.16);color:#cbd5e1;border-color:rgba(148,163,184,.3)">已有人做：'+esc(others.join('、'))+'</span>';
    else if(d.dnf||d.dsf==='nofill') gapTxt='<span class="tag" style="background:rgba(251,191,36,.14);color:#fcd34d;border-color:rgba(251,191,36,.3)" title="组内表里有这部剧，但那一行没写后期">表里有·没填后期</span>';
    else if(COV_FROM && d.online && String(d.online)<COV_FROM) gapTxt='<span class="tag" title="这部剧上架比组内表最早的日子表还早，表里根本没有那几天的记录">上线早于表起始·查不到</span>';
    else gapTxt='<span class="tag undo">表里查无此剧</span>';
    return '<tr class="main"><td class="name">'+esc(d.name||'（未命名）')+
      (d.days!=null&&d.days>=0&&d.days<=3?' <span class="tag new">新</span>':'')+
      (d.dsf==='similar'||d.dsf==='contain'
        ? ' <span class="tag" style="background:rgba(251,191,36,.15);color:#fcd34d;border-color:rgba(251,191,36,.3)" title="'+
          esc('按'+(d.dsf==='contain'?'剧名包含':'相似度')+'对上的组内记录：'+d.dmn+'（'+(d.dss||0)+'）')+'">≈'+(d.dss||'')+'</span>'
        : (d.dsf==='bid'?' <span class="tag" style="background:rgba(96,165,250,.14);color:#93c5fd" title="按 bid 对上的组内记录：'+esc(d.dmn)+'">bid对上</span>':''))+
      '</td><td class="num">'+(d.online||'<span class="z">未知</span>')+'</td>'+
      '<td class="r num">'+tierTag(d)+'</td><td class="r num ton">'+d.n+'</td>'+cells+
      '<td>'+gapTxt+'</td></tr>';
  }).join('');
  document.getElementById('ctempty').innerHTML=a.length?'':'<div class="empty" style="margin-top:10px">'+
    (document.getElementById('onlyNone').checked?'当前筛选下没有“三位都没做”的剧':'当前筛选下没有缺口')+'</div>';
}
function did0(arr,s){ for(var i=0;i<arr.length;i++){ if(arr[i]===s) return true; } return false; }

/* ---------- 页面侧自己判“谁做过”，这样拉到线上映射就能当场重算 ---------- */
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
  /* bid 只当加速：命中 bid 之后还要并上按剧名命中的那一份，
     否则「一张表填了 bid、另一张表只写剧名」时会把另一个人漏掉 */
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
       先按剧名（整部剧在漫画表/真人表里的多数归属），再退到 bid，最后退到相似命中的那条 */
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
    var sf=document.getElementById('sf');
    if(sf) sf.innerHTML=[['','三位都看']].concat(GAP_STAFF.map(function(s){return [s,s];}))
      .map(function(o,i){return '<b data-sf="'+o[0]+'"'+(i===0?' class="on"':'')+'>'+esc(o[1])+'</b>';}).join('');
    gapStaff='';
  }
  DM_SRC=src;
  showDmUp(); paintGap();
  try{ if(typeof paintA==='function') paintA(); }catch(e){}
  try{ if(typeof paintTable==='function') paintTable(); }catch(e){}
  return true;
}
function pullDQ(btn){
  var i=0;
  if(typeof fetch!=='function'){ if(btn){ btn.textContent='不支持'; } return; }
  function next(){
    if(i>=DM_URLS.length){
      if(btn){ btn.textContent='没取到'; setTimeout(function(){ btn.textContent='立即同步'; },2200); }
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
      toast('已用线上映射重算缺口');
    }).catch(function(){ next(); });
  }
  next();
}

function paintTable(){
  var a=filtered();
  var h='';
  a.forEach(function(d,idx){
    var t=d.type||'未分类';
    h+='<tr class="main" data-i="'+idx+'"><td class="name">'+esc(d.name||'（未命名）')+
      (d.done?' <span class="tag" style="background:rgba(96,165,250,.14);color:#93c5fd;border-color:rgba(96,165,250,.28)">做过</span>':'')+
      (d.days!=null&&d.days>=0&&d.days<=3?' <span class="tag new">新</span>':'')+
      '</td><td class="num">'+(d.online||'<span class="z">未知</span>')+'</td>'+
      '<td class="r num">'+(d.days==null?'<span class="z">-</span>':d.days)+'</td>'+
      '<td><span class="tag '+typeCls(t)+'">'+esc(t)+'</span></td>'+
      '<td class="r num ton">'+d.n+'</td>'+
      '<td class="r num">'+tierTag(d)+'</td>'+
      '<td class="r num'+(d.t1000?' ton':'')+'">'+d.t1000+'</td>'+
      '<td class="r num">'+d.t500+'</td>'+
      '<td class="r num">'+d.t300+'</td>'+
      '<td class="r num">'+d.t100+'</td>'+
      '<td class="r num">'+((d.cids[50]||[]).length?d.t50:'<span class="z">-</span>')+'</td>'+
      '<td class="r num">'+((d.cids[10]||[]).length?d.t10:'<span class="z">-</span>')+'</td></tr>';
    if(opened[idx]) h+=detail(d);
  });
  document.getElementById('tb').innerHTML=h;
  document.getElementById('cnt').textContent='共 '+a.length+' / '+DATA.length+' 部';
  document.getElementById('tempty').innerHTML=a.length?'':'<div class="empty" style="margin-top:10px">当前筛选条件下没有剧</div>';
}
function detail(d){
  var rows='';
  [1000,500,300,100,50,10].forEach(function(k){
    if(!(d.cids[k]||[]).length&&k!==100&&k!==300&&k!==500&&k!==1000) return;
    var cs=d.cids[k]||[];
    rows+='<div class="drow"><div class="k" style="color:#7dd3fc">≥'+k+'</div><div class="cs">'+
      (cs.length?cs.map(function(c){return '<code data-copy="'+c+'">'+c+'</code>';}).join(''):
        '<span style="color:#3f4a63;font-size:11px">0 条</span>')+'</div></div>';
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
    '<span>体裁 <b>'+(d.type||'未分类')+'</b></span>'+
    '<span>共 <b>'+d.n+'</b> 条</span>'+
    '<span>'+(d.done?'<b style="color:#93c5fd">我们做过</b>':'<b style="color:#fda4af">没做过</b>')+'</span></div>'+
    rows+'<div class="dacts"><button class="btn pri" data-copy="'+allCids(d).join(' ')+'">复制全部（'+d.n+'）</button>'+btns+'</div>'+
    '</div></td></tr>';
}
function refresh(){ paintA(); paintGap(); paintTable(); }

document.getElementById('mCid').textContent=DATA.reduce(function(a,d){return a+d.n;},0);

document.addEventListener('click',function(ev){
  var cp=ev.target.closest('[data-copy]');
  if(cp){ev.stopPropagation();var v=cp.dataset.copy||'';
    copy(v, v.length>44?(v.split(/\s+/).filter(Boolean).length+' 条 CID 已复制'):'已复制');return;}
  var tr=ev.target.closest('tr.main');
  if(tr){opened[tr.dataset.i]=!opened[tr.dataset.i];paintTable();}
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
document.getElementById('tw').addEventListener('click',function(ev){
  var b=ev.target.closest('b[data-tw]'); if(!b) return;
  tw=Number(b.dataset.tw)||0;
  this.querySelectorAll('b').forEach(function(x){x.classList.toggle('on',x===b);});
  paintTable();
});
document.getElementById('tf').addEventListener('click',function(ev){
  var b=ev.target.closest('b[data-tf]'); if(!b) return;
  tf=b.dataset.tf||'';
  this.querySelectorAll('b').forEach(function(x){x.classList.toggle('on',x===b);});
  paintTable();
});
['q','onlyA','onlyU'].forEach(function(id){
  var e=document.getElementById(id);
  e.addEventListener('input',paintTable); e.addEventListener('change',paintTable);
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
/* 后期缺口：后期筛选 + 只看一个都没做 + 导出 */
(function(){
  var sf=document.getElementById('sf');
  if(sf){
    var opts=[['','三位都看']].concat(GAP_STAFF.map(function(s){return [s,s];}));
    sf.innerHTML=opts.map(function(o,i){return '<b data-sf="'+o[0]+'"'+(i===0?' class="on"':'')+'>'+esc(o[1])+'</b>';}).join('');
    sf.addEventListener('click',function(ev){
      var b=ev.target.closest('b[data-sf]'); if(!b) return;
      gapStaff=b.dataset.sf||'';
      sf.querySelectorAll('b').forEach(function(x){x.classList.toggle('on',x===b);});
      paintGap();
    });
  }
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
      var did=d.ds||[];
      var miss=GAP_STAFF.filter(function(s){return did.indexOf(s)<0;});
      if(!miss.length) return;
      if(gapStaff && did.indexOf(gapStaff)>=0) return;
      if(document.getElementById('onlyNone').checked && did.length) return;
      rows.push([d.name,d.online,(d.days==null?'':d.days),tierTag(d),d.n]
        .concat(GAP_STAFF.map(function(s){return did.indexOf(s)>=0?'已做':'缺';}))
        .concat([did.length?('缺 '+miss.join('、')):'全员未做']));
    });
    var csv=rows.map(function(r){return r.map(function(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"';}).join(',');}).join('\n');
    var a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
    a.download='后期缺口_'+SNAP_STAMP.replace(/[: ]/g,'-')+'.csv';
    document.body.appendChild(a);a.click();setTimeout(function(){a.remove();},2000);
    toast('已导出缺口 CSV');
  });
})();
refresh();
setTimeout(function(){ pullDQ(null); },120);
