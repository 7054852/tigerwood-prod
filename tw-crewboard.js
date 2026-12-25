/* Доска расстановки «человек × время» (владелец 22.11.2026): строка — человек из табеля дня, по горизонтали — время,
   блок — работа. Блок тянут мышью (по времени и на другого человека), растягивают за правый край; людей переставляют за ⋮⋮.
   Сервер (prohub src/production/crewBoard.ts): crewboard — день, crewtask / crewtaskdel — один блок, crewsort — порядок людей,
   crewrefs — работы всех открытых заказов (поиск и подсказки считаются здесь, без запроса на каждую букву), crewcarry — недоделанное.
   Запретов нет: «перед операцией нечего брать» — только пометка ⚠. На телефоне блоки не тянут — тап открывает окно с теми же полями.
   twCrewBoard.mount(el, { api, post, date:'гггг-мм-дд', actions:<элемент для кнопок> }); twCrewBoard.setDate(d). */
(function(){
  var S={ el:null, o:null, date:'', d:null, refs:null, refsAt:0, undo:[], msg:'', msgT:0, drag:null, dlg:null, touch:false, busy:0, clip:null, pt:null, rev:0, pollT:0, polling:0, actAt:0, lastX:0, lastY:0 };
  var esc=function(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  var lc=function(s){ return String(s==null?'':s).trim().toLowerCase().replace(/ё/g,'е'); };
  var num=function(v){ return Number(String(v==null?'':v).replace(/\s/g,'').replace(',','.'))||0; };
  var n1=function(x){ return (Math.round(x*10)/10).toLocaleString('ru-RU'); };
  var money=function(x){ return (Math.round(x*100)/100).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2}); };
  var r2=function(x){ return Math.round(x*100)/100; };
  var qtyS=function(x){ return (Math.round(x*100)/100).toLocaleString('ru-RU'); };
  var hm=function(m){ m=Math.round(m); return (Math.floor(m/60)%24)+':'+('0'+(m%60)).slice(-2); };
  var hm2=function(m){ return ('0'+(Math.floor(m/60)%24)).slice(-2)+':'+('0'+(m%60)).slice(-2); };
  var durS=function(m){ var h=Math.floor(m/60), r=m%60; return (h?h+' ч':'')+(h&&r?' ':'')+(r||!h?r+' мин':''); };
  var dmy=function(iso){ return iso?iso.slice(8,10)+'.'+iso.slice(5,7):''; };
  var ruD=function(iso){ return iso.slice(8,10)+'.'+iso.slice(5,7)+'.'+iso.slice(0,4); };
  var shIco=function(s){ return s==='ночь'?'🌙':(s==='2 смена'?'🌇':''); };
  // «Иванов Иван Иванович» → «Иванов И.»: строка узкая, полное имя — в подсказке
  // на доске ФИО без отчества — как у всех (владелец 30.11.2026); полное — в подсказке у имени и в кадрах
  var nm2=function(n){ return String(n==null?'':n).trim().split(/\s+/).slice(0,2).join(' '); };
  var shortName=function(n){ var p=String(n).trim().split(/\s+/); return p.length>1?p[0]+' '+p[1].charAt(0)+'.':n; };
  var store=function(k,v){ try{ if(v===undefined) return localStorage.getItem(k); localStorage.setItem(k,v); }catch(e){} return null; };
  var $=function(id){ return document.getElementById(id); };
  var narrow=function(){ return window.innerWidth<=640; };
  // телефон лёжа: высоты мало — верх экрана в одну строку
  var low=function(){ try{ return !!(window.matchMedia&&window.matchMedia('(max-height:500px) and (orientation:landscape) and (any-pointer:coarse)').matches); }catch(e){ return false; } };
  // «подробно» — текст блоков переносится, строки растут под него; выбор помнится в этом браузере, на телефоне подробный вид — сразу
  function isDet(){ var v=store('tw_cb_det'); return v==null?narrow():v==='1'; }
  // лупа на телефоне: «−» — весь день на экране, «＋» — обратно к шести часам. Владелец 30.11.2026: лупа только отдаляет то, что на экране
  // (масштаб всей доски), «Кратко / Подробно» она не трогает — раньше «−» включала компактный вид, и два переключателя спорили
  // масштаб помнится в этом браузере: '0' (или нет) — обычный, '1' — весь день на экране, число — свой масштаб после жеста двумя пальцами
  // лёжа (владелец 01.12.2026: «в горизонтальном положении не работает жест масштаба») — тот же жест: весь день и так на экране,
  // поэтому там только крупнее (до двукратного) и обратно; масштаб лёжа помнится отдельно от вертикального
  var ZMAX=2, touchy=function(){ return narrow()||low(); }, zKey=function(){ return narrow()?'tw_cb_zoom':'tw_cb_zoomL'; };
  function zoomVal(){ var v=store(zKey()); return v==='1'?'fit':(+v>0?+v:1); }
  function isZoom(){ return narrow()&&(S.z||1)<0.99; }
  function zoom(){ store('tw_cb_zoom',(S.z||1)<0.99||(S.z||1)>1.01?'0':'1'); draw(); follow(true); }
  // масштаб — CSS zoom на всю доску: шрифты, строки и блоки мельчают вместе, раскладка (переносы, высоты строк) та же, что без лупы
  function applyZoom(){
    var w=$('cbWrap'), cb=w&&w.querySelector('.cb'); S.z=1; if(!cb) return; cb.style.zoom='';
    if(S.pr||!touchy()) return;
    S.zFit=Math.min(1,(w.clientWidth-2)/cb.offsetWidth); if(!narrow()) S.zFit=1;
    var v=zoomVal(); S.z=v==='fit'?S.zFit:Math.max(S.zFit,Math.min(ZMAX,v));
    if(Math.abs(S.z-1)>0.01) cb.style.zoom=S.z.toFixed(3);
  }
  // жест двумя пальцами (владелец 30.11.2026): развёл — крупнее, свёл — мельче, от «весь день на экране» до двукратного;
  // точка между пальцами остаётся на месте. Браузеру масштаб страницы на доске не отдаём (touch-action в теме)
  function pinchStart(e){
    if(e.touches.length!==2||S.pr||!touchy()||S.dlg) return; lpStop(); mvOff();
    var w=$('cbWrap'), a=e.touches[0], b=e.touches[1]; if(!w||!w.querySelector('.cb')) return;
    var r=w.getBoundingClientRect(), cbr=w.querySelector('.cb').getBoundingClientRect(), cx=(a.clientX+b.clientX)/2-r.left, cy=(a.clientY+b.clientY)/2-r.top, z0=S.z||1;
    S.pz={ d0:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1, z0:z0, cx:cx, cy:cy, px:(w.scrollLeft+cx)/z0, py:(w.scrollTop+cy)/z0,
      sx:w.scrollLeft, sy:w.scrollTop, W:Math.max(w.scrollWidth,cbr.width)/z0, H:cbr.height/z0, cw:w.clientWidth, ch:w.clientHeight, mh:(parseFloat(getComputedStyle(w).maxHeight)||1e6)-(w.offsetHeight-w.clientHeight) }; S.actAt=Date.now(); hideTip();
  }
  // пока пальцы на экране — только transform: scale (видеокарта, без пересчёта раскладки: CSS zoom на каждое движение
  // перекладывал всю доску, и жест дёргался — владелец 30.11.2026); пальцы отпустили — один раз ставим настоящий масштаб (zoom)
  function pinchMove(e){
    var g=S.pz; if(!g) return; if(e.touches.length!==2){ pinchEnd(); return; } e.preventDefault();
    var a=e.touches[0], b=e.touches[1];
    g.z=Math.max(S.zFit||0.3,Math.min(ZMAX,g.z0*Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)/g.d0));
    if(g.raf) return;
    g.raf=(window.requestAnimationFrame||function(f){ return setTimeout(f,16); })(function(){ g.raf=0; if(S.pz!==g) return;
      var cb=$('cbWrap')&&$('cbWrap').querySelector('.cb'); if(!cb) return;
      if(!g.on){ g.on=1; cb.style.willChange='transform'; }
      // точка опоры такая, чтобы картинка жеста совпала с тем, что встанет после отпускания: прокрутка там упрётся в край доски —
      // здесь та же граница, иначе в конце жеста доска прыгала (на 80 px по высоте)
      var z=g.z, a=pinchAt(g,z);
      if(Math.abs(z-g.z0)<1e-4){ cb.style.transform=''; return; }
      cb.style.transformOrigin=((g.sx-a.x)/(g.z0-z)).toFixed(2)+'px '+((g.sy-a.y)/(g.z0-z)).toFixed(2)+'px';
      cb.style.transform='scale('+(z/g.z0).toFixed(4)+')'; });
  }
  // прокрутка окна после жеста: точка между пальцами на месте, но не дальше краёв доски
  function pinchAt(g,z){ var cl=function(v,mx){ return Math.max(0,Math.min(Math.max(0,mx),v)); };
    // короткий день: окно доски растёт вместе с ней (до своей предельной высоты) — прокрутки по высоте тогда нет
    return { x:cl(g.px*z-g.cx,g.W*z-g.cw), y:cl(g.py*z-g.cy,g.H*z-Math.min(g.mh,Math.max(g.ch,g.H*z))) }; }
  function pinchEnd(){
    var g=S.pz; if(!g) return; S.pz=null;
    var w=$('cbWrap'), cb=w&&w.querySelector('.cb'), z=g.z||g.z0; S.z=z;
    if(cb){ cb.style.transform=''; cb.style.transformOrigin=''; cb.style.willChange='';
      cb.style.zoom=Math.abs(z-1)>0.01?z.toFixed(3):'';
      var at=pinchAt(g,z); w.scrollLeft=at.x; w.scrollTop=at.y; S.lastX=w.scrollLeft; S.lastY=w.scrollTop; }
    store(zKey(),Math.abs(z-1)<0.02?'0':(Math.abs(z-(S.zFit||1))<0.02?'1':z.toFixed(3)));
    var fab=S.el.querySelector('.cb-fab'); if(fab) fab.outerHTML=zoomBtn();   // значок лупы: «−» или «＋» по новому масштабу
    stick();
  }
  function viewSeg(det){ return '<span class="seg cb-vseg" role="group" aria-label="вид доски"><button class="'+(det?'on':'')+'" onclick="twCrewBoard._view(1)" title="текст задач целиком, строки выше">Подробно</button>'
    +'<button class="'+(det?'':'on')+'" onclick="twCrewBoard._view(0)" title="строка на человека — вся бригада на экране">'+(narrow()?'Кратко':'Компактно')+'</button></span>'; }
  function setView(v){ store('tw_cb_det',v?'1':'0'); draw(); }
  function zoomBtn(){ if(S.pr||!narrow()) return ''; var z=isZoom();
    return '<div class="cb-fab">'+viewSeg(isDet())+'<button class="cb-zoom" onclick="twCrewBoard._zoom()" aria-label="'+(z?'крупнее: шесть часов на экран':'мельче: весь день на экране')+'" title="'+(z?'крупнее':'весь день')+'">'
      +'<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.5 15.5L21 21M7.5 10.5h6'+(z?'M10.5 7.5v6':'')+'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>'; }
  // состояние работы в блоке (владелец 29.11.2026): один знак вместо линий по краям. plan — день впереди или отметок ещё нет, no — день прошёл,
  // а работа не начата, part / done / over — по сданному, nack — рабочий не согласен с записью. Один расчёт на блок, раскрытие и легенду.
  // chk (владелец 10.12.2026) — рабочий сдал, бригадир ещё не принял: блок зелёный только после «Принять»; st.chk — сколько штук ждёт приёмки.
  // приёмка (14.12.2026): принятые и возвращённые на доработку (t.ret) вместе закрывают задание — все эти штуки проверены
  function isSand(t){ return /^(склад|при[её]мка) шлифовки$/i.test(String(t.op||'').trim()); }
  function isRet(t){ return isSand(t)||/^при[её]мка (на сборку|покраски)$/i.test(String(t.op||'').trim()); }
  // одна формулировка на плитке и в окне (21.12.2026): «подано 70 из 100 · принято 15 · на доработку 5 · ждёт 50»
  function subS(t,chk){ var all=r2(t.done+(t.ret||0)); return '<b class="cb-left">подано '+qtyS(all)+'</b>'+(all<t.qty?' из '+qtyS(t.qty):' шт')+(t.done>chk?' · принято '+qtyS(r2(t.done-chk)):'')+(t.ret>0?' · '+retS(t):'')+' · ждёт '+qtyS(chk); }
  function retS(t){ return t.ret>0?(isRet(t)&&!isSand(t)?'вернули ':'на доработку ')+qtyS(t.ret):''; }
  // доработка с именем (21.12.2026): своя — без доплаты, чужая — доля расценки исходной операции
  function rwS(t){ return t.rw?' · <b class="cb-left" title="'+esc(t.rw.own?'своя доработка: без доплаты, после приёмки — оплата исходной работы':'доработка за другого: '+t.rw.owner)+'">'+(t.rw.own?'своя, 0 ₽':'чужая: '+esc(shortName(t.rw.owner)))+'</b>':''; }
  function stateOf(t){
    var free=!t.op, past=!!(S.d&&S.d.date<S.d.today), pct=free?(t.dn>0?100:0):0, did=(t.done||0)+(t.ret||0);
    // торцы после ручной перетирки закрывает сама перетирка (24.12.2026)
    if(t.byHand>0) did=Math.max(did,t.byHand);
    if(!free&&t.qty>0&&did>0) pct=did>=t.qty?100:Math.max(1,Math.min(99,Math.round(did/t.qty*100)));
    var left=(!free&&pct>0&&pct<100)?Math.max(0,r2(t.qty-did)):0, over=(!free&&t.done>t.qty)?(t.done-t.qty):0;
    var chk=(!free&&t.chk>0&&t.done>0)?Math.min(t.chk,t.done):0, okPct=(chk&&t.qty>0)?Math.max(0,Math.min(pct,Math.floor((did-chk)/t.qty*100))):pct;
    return { k:t.nack?'nack':(chk?'chk':(pct>=100?(over?'over':'done'):(pct?'part':(past?'no':'plan')))), pct:pct, left:left, over:over, chk:chk, okPct:okPct };
  }
  var GT={ no:'не начато', part:'сделана часть', chk:'подано, ждёт приёмки', done:'принято', over:'принято сверх плана', nack:'рабочий не согласен с записью' };
  var GL={ no:'<circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/>',
    chk:'<circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7 3.9V7l2.3 1.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
    done:'<circle cx="7" cy="7" r="6.4" fill="currentColor"/><path d="M4 7.2l2.1 2.1L10 5.1" fill="none" stroke="var(--card)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    nack:'<circle cx="7" cy="7" r="6.4" fill="currentColor"/><path d="M7 3.7v4M7 10.1v.2" fill="none" stroke="var(--card)" stroke-width="1.7" stroke-linecap="round"/>' };
  function glyph(st){
    if(st.k==='plan') return '';
    var b=GL[st.k==='over'?'done':st.k], a;
    if(st.k==='part'){ a=st.pct/100*2*Math.PI;
      b='<circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7 7V3A4 4 0 '+(st.pct>50?1:0)+' 1 '+(7+4*Math.sin(a)).toFixed(2)+' '+(7-4*Math.cos(a)).toFixed(2)+'Z" fill="currentColor"/>'; }
    return '<svg class="cb-g'+(st.k==='nack'?' bad':(st.k==='no'?' no':(st.k==='chk'?' chk':'')))+'" width="12" height="12" viewBox="0 0 14 14"><title>'+GT[st.k]+'</title>'+b+'</svg>';
  }
  function closest(t,cls){ while(t&&t!==document){ if(t.classList&&t.classList.contains(cls)) return t; t=t.parentNode; } return null; }

  /* ── данные ── */
  function cfg(){ return (S.d&&S.d.cfg)||{ from:480, to:1080, snap:15, efficiency:0.7, hourRate:15 }; }
  function people(){ return (S.d&&S.d.people)||[]; }
  function person(name){ var ps=people(); for(var i=0;i<ps.length;i++) if(ps[i].name===name) return ps[i]; return null; }
  function taskBy(id){ var ps=people(); for(var i=0;i<ps.length;i++) for(var j=0;j<ps[i].tasks.length;j++) if(ps[i].tasks[j].id===id) return { p:ps[i], t:ps[i].tasks[j] }; return null; }
  function load(keepMsg){
    S.rev++;
    if(!keepMsg) S.msg='';
    return S.o.api({ vapi:'crewboard', date:S.date }).then(function(r){
      if(!r||!r.ok){ S.d=null; S.el.innerHTML='<div class="center err">'+esc((r&&r.error)||'Не загрузилось')+'</div>'; return; }
      S.d=r; S.gh=null; draw(); carryCount(); packLoad(); flowLoad(); rwLoad(); if(!S.refs||Date.now()-S.refsAt>90000) loadRefs();
    }).catch(function(){ S.el.innerHTML='<div class="center err">Связь оборвалась. <a href="javascript:void(0)" onclick="twCrewBoard.reload()">Повторить</a></div>'; });
  }
  // счётчик на кнопке «Недоделанное» (владелец 29.11.2026): сколько работ ждёт переноса на этот день; в прошедших днях переносить некуда.
  // считается при открытии дня, после переноса и после каждой записи блоков (владелец 01.12.2026: поставил работу вручную — она должна уйти из счётчика)
  var carryT=0;
  function carryCount(){
    var date=S.date; clearTimeout(carryT);
    // другой день — число прошлого дня не показываем, пока не пришло своё
    if(S.carryDate!==date){ S.carryDate=date; S.carryN=0; S.carryFrom=''; }
    if(!S.d||S.d.date<S.d.today){ S.carryN=0; S.carryFrom=''; return; }
    carryT=setTimeout(function(){ S.o.api({ vapi:'crewcarry', date:date, dry:'1' }).then(function(r){
      if(!r||!r.ok||date!==S.date) return;
      S.carryN=r.count>0?r.count:0; S.carryFrom=r.from||''; drawActions();
    }).catch(function(){}); },300);
  }
  /* ── упаковка: хватит ли деталей всем, кто стоит в плане (владелец 11.12.2026: «поставили упаковать один — другой уже нельзя, план должен сказать») ──
     Считает сервер (crewpack): упаковка плана берёт детали по порядку — день, потом время. Спрашиваем там же, где счётчик «Недоделанное»: день открыт или изменён. */
  var packT=0;
  function packLoad(){
    var date=S.date; clearTimeout(packT);
    if(S.pack&&S.pack.date!==date) S.pack=null;
    if(!S.d||S.d.date<S.d.today) return;
    packT=setTimeout(function(){ var rev=S.rev; S.o.api({ vapi:'crewpack', date:date }).then(function(r){
      if(!r||!r.ok||date!==S.date) return; if(rev!==S.rev){ packLoad(); return; }
      var was=JSON.stringify(S.pack); S.pack=r; packApply(); if(JSON.stringify(r)===was) return;
      if(S.dlg&&S.dlg.kind==='add') dlgList(true); packDraw(); }).catch(function(){}); },300);
  }
  function packDraw(){ if(idle()) draw(); else if(S.d) packT=setTimeout(packDraw,1000); }
  // «можно» у упаковки товара — сколько комплектов осталось после всего, что уже стоит в плане
  function packApply(){ var R=S.pack&&S.pack.rest; if(!R||!S.refs) return; S.refs.forEach(function(r){ var x=r.level==='изделие'&&/^упаковка/i.test(r.op)?R[r.order+'|'+lc(r.eq)+'|'+lc(r.model)]:null; if(x){ r.avail=x.can; r.pend=0; r.pk=x; } }); }
  function packNeed(t,qty){ var q=qty==null?t.qty:qty; return Math.max(0,Math.max(q,t.done||0)-((t.done||0)-(t.chk||0))); }
  function packNames(a){ return a.map(function(x){ return '«'+x+'»'; }).join(', '); }
  function packHtml(t,pk,qty){
    var n=packNeed(t,qty), bad=n>pk.can+0.001, took=pk.by.length&&pk.alone>pk.can;
    // всё уже упаковано и принято — спрашивать «хватит ли» не о чем (раньше писало «Хватит · комплектов 0»)
    if(!(n>0)) return '';
    // «доделают» — детали, которые к концу этого дня закончат по плану доски (владелец 11.12.2026)
    var more=pk.now!=null?Math.max(0,pk.can-pk.now):0, src=more>0?'сейчас '+qtyS(pk.now)+', доделают '+qtyS(more):'';
    if(!bad) return '<div class="cb-enough ok"><div><b>Хватит</b> · всего '+qtyS(pk.can)+(src?' <span class="f">('+src+')</span>':'')+'</div></div>';
    if(!pk.hold) return '<div class="cb-enough over"><div><b>По заказу осталось '+qtyS(pk.can)+'</b> из '+qtyS(n)+'</div></div>';
    return '<div class="cb-enough warn"><div><b>Хватит на '+qtyS(pk.can)+'</b> из '+qtyS(n)+(src?' <span class="f">('+src+')</span>':'')+'</div><div class="f">не хватает: '+esc(pk.hold)+'</div>'
      +(took?'<div class="t">раньше в плане '+esc(packNames(pk.by))+', иначе было бы '+qtyS(pk.alone)+'</div>':'')+'</div>';
  }
  // доработка с именем (21.12.2026): работа «Доработка» по детали раскладывается по людям — за кем сколько числится — и «ничья» (остальное в месте)
  function rwSplit(rows){ var out=[]; rows.forEach(function(r){ if(r.fin==null||!r.pools||!r.pools.length){ out.push(r); return; }
      var named=0; r.pools.forEach(function(p){ var q=Math.min(p.qty,Math.max(0,r2(r.avail-named))); named=r2(named+q); var c={}, k; for(k in r) if(k!=='pools') c[k]=r[k];
        c.rw={ id:p.id, owner:p.owner, opId:p.opId, op:p.op, other:p.other, plan:p.plan||0 }; c.need=c.left=c.avail=q; out.push(c); });
      var rest=Math.max(0,r2(r.avail-named)), n={}, k2; for(k2 in r) if(k2!=='pools') n[k2]=r[k2]; n.need=n.left=n.avail=rest; n.rw0=true; if(rest>0) out.push(n); });
    return out; }
  // «за рабочим N шт» в подборе — без доработки этого хозяина, уже стоящей в плане и не сданной: сервер считает сегодня и дальше (plan),
  // экран — открытый день сразу после постановки блока (справочник перечитывается не каждую секунду); берётся большее из двух
  function rwFree(r){ var n=0; people().forEach(function(p){ p.tasks.forEach(function(t){ if(t.rw&&t.rw.id===r.rw.id&&lc(t.op)===lc(r.op)&&lc(t.detail)===lc(r.detail)) n+=Math.max(0,t.qty-(t.done||0)-(t.ret||0)); }); });
    return Math.max(0,r2(r.avail-Math.max(r.rw.plan||0,n))); }
  function rwOwn(r){ var d=S.dlg; return !!(r.rw&&d&&d.name===r.rw.owner); }
  function loadRefs(){
    return S.o.api({ vapi:'crewrefs' }).then(function(r){ if(r&&r.ok){ S.refs=rwSplit(r.rows||[]); S.refIx=null; S.freq=r.freq||{}; S.refsAt=Date.now(); packApply(); draw(); if(S.dlg&&S.dlg.kind==='add') dlgList(); } }).catch(function(){});
  }
  // ответ записи несёт строки затронутых людей — подменяем их на месте, без перезагрузки дня
  function merge(rows){
    (rows||[]).forEach(function(nr){ var p=person(nr.name); if(p){ p.tasks=nr.tasks; p.sent=nr.sent; p.status=nr.status; p.shift=nr.shift; } });
    draw();
    carryCount(); packLoad(); if(S.flow&&Date.now()-S.flowAt>300000) flowLoad(); if(S.rw&&Date.now()-S.rwAt>60000) rwLoad();
  }
  /* ── чужие правки: день перечитывается раз в 3 с и перерисовывается, только если на сервере он уже другой ── */
  var POLL_MS=3000;
  function dayKey(d){ return JSON.stringify([d.people,d.rest,d.cfg,d.today]); }
  // не трогаем экран, пока человек тянет блок, держит открытое окно, идёт запись или печать, а также когда доску не видно
  // блок поднят пальцем (S.lp / S.mv) или идёт жест двумя пальцами (S.pz) — тоже не перерисовываем: перерисовка подменяла поднятый блок, и доска «дёргалась» под пальцем
  function idle(){ return !!(S.d&&!S.busy&&!S.drag&&!S.lp&&!S.mv&&!S.pz&&!S.dlg&&!S.pr&&document.visibilityState!=='hidden'&&S.el.offsetWidth>0&&S.el.querySelector('.cb')); }
  function poll(){
    clearTimeout(S.pollT); S.pollT=setTimeout(poll,POLL_MS);
    if(S.polling||!idle()) return;
    var rev=S.rev, date=S.date; S.polling=1;
    S.o.api({ vapi:'crewboard', date:date }).then(function(r){
      S.polling=0;
      // пока шёл запрос, здесь что-то сделали сами — ответ мог быть снят до нашей записи; возьмём следующий
      if(!r||!r.ok||rev!==S.rev||date!==S.date||!idle()||dayKey(r)===dayKey(S.d)) return;
      S.undo=rebase(S.undo,S.date,people(),r.people||[]); S.d=r; S.gh=null; draw(); packLoad();
    }).catch(function(){ S.polling=0; });
  }
  // «↶» приводит день к снимку. Чужую правку вносим и в снимки, иначе отмена своего действия откатила бы работу второго человека.
  // ponytail: чужая правка, приехавшая в ответе на нашу же запись (та же строка, окно до 3 с), в снимки не попадает — нужны версии строк, если станет мешать
  var UF=['start','dur','qty','title','manual','op','detail','order','model','eq','rate','ov'];
  function taskKey(name,t){ return name+'|'+UF.map(function(f){ return t[f]; }).join('|')+'|'+colId(t)+(t.items?'|'+t.items.map(function(x){ return x.detail+'~'+x.order+'~'+x.qty+'~'+colId(x); }).join(','):''); }
  function rebase(undo,date,was,now){
    if(!undo.length) return undo;
    var o={}, nowIds={}, put={}, nm=function(p){ return p.name; }, names=now.map(nm), order=was.map(nm).join('|')!==names.join('|');
    was.forEach(function(p){ p.tasks.forEach(function(t){ o[t.id]=taskKey(p.name,t); }); });
    now.forEach(function(p){ p.tasks.forEach(function(t){ nowIds[t.id]=1; if(o[t.id]!==taskKey(p.name,t)) put[t.id]={ name:p.name, t:t }; }); });
    return undo.map(function(raw){
      var b=JSON.parse(raw), by={}; if(b.date!==date) return raw;
      // убираем из снимка то, что второй человек удалил или изменил; изменённое и добавленное кладём в нынешнем виде
      b.people.forEach(function(p){ by[p.name]=p; p.tasks=p.tasks.filter(function(t){ return !put[t.id]&&(nowIds[t.id]||!o[t.id]); }); });
      Object.keys(put).forEach(function(id){ var w=put[id], p=by[w.name]; if(!p){ p=by[w.name]={ name:w.name, tasks:[] }; b.people.push(p); } p.tasks.push(w.t); });
      if(order) b.people=names.map(function(n){ return by[n]||{ name:n, tasks:[] }; });
      return JSON.stringify(b);
    });
  }
  function say(t,err){ S.msg=t?('<span class="'+(err?'err':'ok')+'">'+t+'</span>'):''; clearTimeout(S.msgT); if(t&&!err) S.msgT=setTimeout(function(){ S.msg=''; drawMsg(); },7000); drawMsg(); }
  function send(p, ok, fail){
    S.busy++; S.rev++;
    return S.o.post(p).then(function(r){
      S.busy--;
      if(!r||!r.ok){ if(fail){ fail((r&&r.error)||'не сохранилось'); return null; } say(esc((r&&r.error)||'не сохранилось'),1); return load(true).then(function(){ return null; }); }
      if(ok) ok(r); if(S.rw&&p.vapi==='crewtask') rwLoad(); return r;
    }).catch(function(){ S.busy--; say('Связь оборвалась — изменение не сохранено',1); if(fail) fail('Связь оборвалась — проверьте запись и повторите'); return load(true).then(function(){ return null; }); });
  }

  /* ── шкала: настройка дня, «＋ час» с краёв (запоминается на дату в этом браузере) и всё, что уже стоит ── */
  function ext(){ var v=String(store('tw_cb_ext_'+S.date)||'0,0').split(','); return { l:Math.max(0,+v[0]||0), r:Math.max(0,+v[1]||0) }; }
  function scale(){
    var c=cfg(), e=ext(), a=c.from-e.l*60, b=c.to+e.r*60;
    people().forEach(function(p){ p.tasks.concat(p.extra||[]).forEach(function(t){ a=Math.min(a,Math.floor(t.start/60)*60); b=Math.max(b,Math.ceil((t.start+t.dur)/60)*60); }); });
    a=Math.max(0,a); return { from:a, to:b, span:b-a, hours:(b-a)/60 };
  }
  function addHour(side){ var e=ext(); if(side==='l') e.l++; else e.r++; store('tw_cb_ext_'+S.date,e.l+','+e.r); draw(); }

  /* ── подсказки по цепочке (без запретов) ── */
  function refOf(t){
    if(!t.op||!S.refs) return null;
    for(var i=0;i<S.refs.length;i++){ var r=S.refs[i];
      if(r.order!==t.order||lc(r.op)!==lc(t.op)) continue;
      if(r.level==='изделие'?(t.model&&lc(r.model)===lc(t.model)&&lc(r.eq)===lc(t.eq)):lc(r.detail)===lc(t.detail)) return r; }
    return null;
  }
  // Одна деталь идёт разными путями: одни стойки под лак, другие под белый. Пути не смешиваем: «до» операции — только то, что стоит перед ней
  // в её собственном пути (14.12.2026: наведение на «Грунтовку под цвет» показывало следующей «Перетирку Лака»).
  function preds(r){ return r.prevs||(r.prev?[r.prev]:[]); }
  function wayOf(r){
    if(!S.refIx){ S.refIx={}; S.refs.forEach(function(x){ if(x.fin!=null) return; var k=lc(refKey(x)); (S.refIx[k]=S.refIx[k]||{})[lc(x.op)]=x; }); }
    return S.refIx[lc(refKey(r))]||{};
  }
  function ancOf(r){
    if(r.anc) return r.anc; var f=wayOf(r), o={}, st=preds(r).slice();
    while(st.length){ var k=lc(st.pop()); if(o[k]) continue; o[k]=1; if(f[k]) st=st.concat(preds(f[k])); }
    delete o[lc(r.op)]; r.anc=o; return o;
  }
  // операция a делается раньше b на одном пути детали
  function isBefore(a,b){ return !!ancOf(b)[lc(a.op)]; }
  // связаны ли работы в этот день: детали дойдут от одной до другой, только если все оплачиваемые операции между ними тоже стоят в плане.
  // Разрыв — значит это разные детали: в грунтовку идут уже отшлифованные, а не те, у которых сегодня торцы (владелец 14.12.2026:
  // «приёмку тоже привязало к грунтовке цвета», «связало операции, которые с разрывом идут»)
  function linked(a,b){
    if(!isBefore(a,b)) return false;
    var f=wayOf(b), pv=preds(b), i;
    for(i=0;i<pv.length;i++){ if(lc(pv[i])===lc(a.op)) return true;
      var p=f[lc(pv[i])]; if(!p||!isBefore(a,p)||(p.rate>0&&!p.auto&&!inDay(p))) continue;
      if(linked(a,p)) return true; }
    return false;
  }
  function inDay(r){ return people().some(function(p){ return p.tasks.some(function(t){ return refOf(t)===r; }); }); }
  // после «Покраски в цвет» цветной блок считает только свой цвет (владелец 12.12.2026: «дойдёт 804 — но такого цвета столько не дойдёт»):
  // лежит — по цвету места (colLie), план — блоки того же цвета
  function colAfter(x,cid){ return !!(cid&&x&&x.colLie); }
  // лежит перед операцией: место целиком, для всех заказов (all, владелец 19.12.2026: «видеть, сколько можно сделать, а не только сколько осталось»);
  // avail — доля этого заказа по очереди, она не больше. ponytail: два заказа на одну деталь в один день видят одно и то же «лежит» — делить, когда станет мешать
  function lieB(x){ return Math.max((x&&x.avail)||0,(x&&x.all)||0); }
  function avOf(x,cid){ return colAfter(x,cid)?(x.colLie[cid]||0):lieB(x); }
  // что уже стоит на доске в этот день на эту работу: ord — у этого заказа, all — у всех заказов (блок skip не в счёт)
  function plannedFor(r,skip){ var o=0, a=0, key=lc(refKey(r)); people().forEach(function(p){ p.tasks.forEach(function(t){ if(!t.op||t.unplanned||t.id===skip||lc(t.op)!==lc(r.op)) return;
    (isM(t)?t.items:[t]).forEach(function(x){ var rest=Math.max(0,x.qty-(x.done||0)); if(lc(x.order+' · '+(t.model?t.eq+' · '+t.model:x.detail))===key) o+=rest; if(!t.model&&lc(x.detail)===lc(r.detail)) a+=rest; }); }); }); return { ord:o, all:a }; }
  // количество в одно нажатие (владелец 19.12.2026): «заказу N» — впритык, сколько можно сделать по заказу (зелёная цифра таблицы заказа, она же
  // количество по умолчанию); «лежит M» — всё, что есть перед операцией, если решили делать больше (синяя цифра). Уже стоящее на доске вычтено.
  // У цветных операций свой выбор (таблица цветов), у изделий — «можно упаковать»
  function qfOpts(r,skip){
    if(!r||r.fin!=null||r.level==='изделие'||r.cols||r.all==null) return [];
    var pl=plannedFor(r,skip), left=r.left>0?Math.max(0,r2(r.left-pl.ord)):0, av=r.avail>0?Math.max(0,r2(r.avail-pl.ord)):0, ord=r.avail>0?Math.min(av,left):left, lie=Math.max(0,r2(lieB(r)-pl.all)), o=[];
    if(ord>0) o.push({ k:'ord', q:ord, l:'заказу', t:(r.avail>0?'можно сделать сейчас по заказу ':'осталось сделать по заказу ')+r.order+(pl.ord>0?' (уже на доске '+qtyS(pl.ord)+' шт)':'') });
    if(lie>0&&Math.abs(lie-ord)>0.001) o.push({ k:'all', q:lie, l:'лежит', t:'лежит перед операцией всего — для всех заказов и сверх них'+(pl.all>0?' (уже на доске '+qtyS(pl.all)+' шт)':'') });
    // одна кнопка «заказу» ничего не решает: это и так количество по умолчанию
    return o.length>1||(o.length&&o[0].k==='all')?o:[];
  }
  function qfHtml(r,skip,cur,attr){ var o=qfOpts(r,skip); return !o.length?'':'<span class="cb-qf" role="group" aria-label="сколько поставить"'+(attr||'')+'>'+o.map(function(x){
    return '<button type="button" class="chip cb-qfb '+x.k+(Math.abs(num(cur)-x.q)<0.001?' on':'')+'" data-q="'+x.q+'" title="'+esc(x.t)+'">'+x.l+' <b>'+qtyS(x.q)+'</b></button>'; }).join('')+'</span>'; }
  // нажали — число встаёт в поле, дальше всё как при вводе руками (длина блока, «хватит ли»)
  function qfWire(box,inp){ if(!box||!inp) return; var bs=box.getElementsByTagName('button'), i;
    var sync=function(){ for(var j=0;j<bs.length;j++) bs[j].className=bs[j].className.replace(/ on\b/,'')+(Math.abs(num(inp.value)-(+bs[j].getAttribute('data-q')))<0.001?' on':''); };
    for(i=0;i<bs.length;i++) bs[i].addEventListener('click',function(e){ e.preventDefault(); inp.value=String(this.getAttribute('data-q')).replace('.',',');
      var ev=document.createEvent('Event'); ev.initEvent('input',true,true); inp.dispatchEvent(ev); });
    inp.addEventListener('input',sync); }
  function hintOf(t){
    var r=refOf(t); if(!r) return null;
    var pk=r.level==='изделие'&&S.pack&&S.pack.tasks[t.id];
    if(pk) return { ref:r, who:[], pk:pk, first:false, warn:!!pk.hold&&packNeed(t)>pk.can+0.001, over:t.qty>r.left+0.001 };
    var prevQty=0, who=[];
    var pv=preds(r).map(lc);
    if(r.prev) people().forEach(function(p){ p.tasks.forEach(function(x){
      if(x.id!==t.id&&x.order===t.order&&lc(x.detail)===lc(t.detail)&&pv.indexOf(lc(x.op))>=0&&(!colAfter(r,colId(t))||colId(x)===colId(t))){ prevQty+=x.qty; who.push(shortName(p.name)+' с '+hm(x.start)+(x.qty?' ('+qtyS(x.qty)+' шт)':'')); } }); });
    // у первой операции детали (упаковка фурнитуры, раскрой) перед ней ничего не «лежит»: ⚠ не ставим, сверх заказа — просто пометка
    return { ref:r, who:who, first:!r.prev, warn:!!r.prev&&t.qty>0&&t.qty>avOf(r,colId(t))+prevQty+0.001, over:t.qty>r.left+0.001 };
  }
  /* «Хватит ли?» (владелец 11.12.2026: «видим, сколько лежит и сколько стоит в планах — а этого хватит?»).
     Сверху — ответ одной строкой; ниже — путь детали, ближайшая операция сверху: что готово после неё и сколько она сделает сегодня по плану.
     «Дойдёт сегодня» считается снизу вверх: операция сделает не больше, чем перед ней лежит плюс дойдёт с предыдущей.
     Готово = лежит после операции (avail следующего шага), в т. ч. «+N не принято» — наряд подан, мастер ещё не принял. */
  function pathOf(t,h){
    if(!h||!h.ref||h.ref.level==='изделие'||h.ref.fin!=null) return null;
    var r=h.ref, fam=wayOf(r), anc=ancOf(r), steps=[], fk;
    for(fk in fam) if(anc[fk]) steps.push(fam[fk]);
    steps=steps.sort(function(a,b){ return a.rank-b.rank; }).slice(-6);
    if(!steps.length) return null;
    // план дня на операции этой детали: остаток блоков (план − уже сдано), кроме этого блока
    var cid=colId(t), planOf=function(x){ var op=x.op, mono=!!cid&&!!(x.colLie||x.byCol), q=0, who=[]; people().forEach(function(p){ p.tasks.forEach(function(y){
      if(y.id!==t.id&&y.order===r.order&&lc(y.detail)===lc(r.detail)&&lc(y.op)===lc(op)&&(!mono||colId(y)===cid)){ var rest=Math.max(0,(y.qty||0)-(y.done||0)); if(rest>0){ q+=rest; who.push(shortName(p.name)+' '+qtyS(rest)); } } }); }); return { q:q, who:who }; };
    // что дойдёт до операции — сумма по её предыдущим; что лежит после операции — перед следующими за ней на пути к этому блоку.
    // ponytail: на развилке (шлифовка → лак и белый) дошедшее считается доступным обоим путям; делить — когда станет мешать
    var thrs={}, comeTo=function(x){ return preds(x).reduce(function(a,o){ return a+(thrs[lc(o)]||0); },0); };
    var rows=steps.map(function(x){
      var pl=planOf(x), inp=!preds(x).length?Infinity:avOf(x,cid)+comeTo(x), thr=Math.min(pl.q,inp), cn=false, lies=0, pend=0;
      thrs[lc(x.op)]=thr;
      steps.concat([r]).forEach(function(nx){ if(preds(nx).map(lc).indexOf(lc(x.op))<0) return;
        if(colAfter(nx,cid)){ cn=true; lies+=avOf(nx,cid); } else { pend+=nx.pend||0; lies+=Math.max(0,lieB(nx)-(nx.pend||0)); } });
      return { op:x.op, pend:pend, ok:lies, plan:pl.q, who:pl.who, thr:thr, inp:inp };
    });
    return { r:r, rows:rows, come:comeTo(r), others:planOf(r), cid:cid };
  }
  function supplyHtml(t,h,qty,open){
    if(h&&h.pk) return packHtml(t,h.pk,qty);
    var P=pathOf(t,h); if(!P) return '';
    var r=P.r, mine0=Math.max(0,qty-(t.done||0));
    // сверх заказа (владелец 11.12.2026: «не понял, что значит "по заказу уже всё сделано"»): считаем «хватит ли» только на то, что заказу ещё нужно;
    // лишнее — отдельной строкой «впрок», без совета резать больше
    var forOrder=r.left>=0?Math.min(mine0,Math.max(0,r.left)):mine0, extra=Math.round((mine0-forOrder)*1000)/1000;
    // знаем, сколько лежит всего (19.12.2026), — проверяем блок целиком, вместе с тем, что сверх заказа: детали общие
    var cn=colAfter(r,P.cid), lie=avOf(r,P.cid), whole=r.all!=null&&!cn, mine=whole?mine0:forOrder, need=mine+P.others.q, have=lie+P.come, gap=Math.round((need-have)*1000)/1000;
    var line, cls;
    if(!(mine0>0)){ cls='ok'; line='<b>Всё сдано</b>'; }
    else if(!(forOrder>0)){ cls='over'; line='<b>Это работа впрок</b> — заказу '+esc(r.order)+' она не нужна: «'+esc(r.op)+'» у этой детали уже пройдена на все '+qtyS(r.need)+' шт заказа'; }
    else if(gap>0.0005){ cls='warn'; line='<b>Не хватит '+qtyS(gap)+' шт</b> — будет '+qtyS(have)+' из '+qtyS(need); }
    else { cls='ok'; line='<b>Хватит</b>'+(have-need>0.0005?' · запас '+qtyS(have-need)+' шт':''); }
    var f=!(forOrder>0)?(whole?['перед операцией лежит '+qtyS(lie)+(gap>0.0005?' — на весь блок не хватит '+qtyS(gap)+' шт':'')]:[]):['нужно '+qtyS(need)+(P.others.q?' (этот блок '+qtyS(mine)+' + '+esc(P.others.who.join(', '))+')':''),
      'лежит '+qtyS(lie)+(!cn&&r.pend>0?' (из них '+qtyS(r.pend)+' не принято)':''),
      'дойдёт сегодня '+qtyS(P.come)];
    var tip='';
    if(forOrder>0&&gap>0.0005){
      // где добавить: ближайшая операция, перед которой лежит лишнее; добавлять на ней и на всех после неё
      var chain=[];
      for(var k=P.rows.length-1;k>=0;k--){ var x=P.rows[k]; chain.unshift(x.op); if(x.inp-x.thr>=gap-0.0005){ tip='Чтобы хватило: поставьте ещё '+qtyS(gap)+' шт на '+chain.map(function(o){ return '«'+esc(o)+'»'; }).join(' → '); break; } }
      if(!tip) tip='Сегодня столько не дойдёт: детали ещё на более ранних операциях';
    }
    if(!(forOrder>0)&&mine0>0) tip='Если эти детали нужны на будущее — оставьте блок. Если нет — поставьте человека на другую работу.';
    else if(extra>0) tip+=(tip?'<br>':'')+'Заказу осталось '+qtyS(r.left)+' шт, ещё '+qtyS(extra)+' шт в этом блоке — впрок, сверх заказа';
    // хватает — операции, где ничего не лежит и никто не стоит, не показываем: сказать им нечего, а место занимают (12.12.2026)
    var rows=P.rows.slice().reverse().filter(function(x){ return cls==='warn'||x.ok>0||x.pend>0||x.plan>0; }).map(function(x){
      var v=(x.ok>0?'<b>'+qtyS(x.ok)+'</b>':'')+(x.pend>0?'<span class="pd" title="наряд подан, мастер ещё не принял">'+(x.ok>0?' +':'')+qtyS(x.pend)+' не принято</span>':'')+(!x.ok&&!x.pend?'<span class="z">—</span>':'');
      var d=x.plan>0?('<b>'+qtyS(x.thr)+'</b>'+(x.thr<x.plan-0.0005?'<span class="pd" title="перед операцией лежит меньше, чем в плане"> из '+qtyS(x.plan)+'</span>':'')+'<i>'+esc(x.who.join(', '))+'</i>'):'<span class="z">никого</span>';
      return '<tr><td>'+esc(x.op)+'</td><td class="n">'+v+'</td><td class="n">'+d+'</td></tr>'; }).join('');
    var why=(f.length?'<div class="f">'+f.join(' · ')+'</div>':''), tipH=tip?'<div class="t">'+tip+'</div>':'';
    // одна строка: хватит или нет и что сделать; по нажатию — откуда число и путь детали (13.12.2026 — и на компьютере, и когда не хватает)
    var fold=!!rows;
    return (fold?'<details class="cb-why"'+(open?' open':'')+'><summary class="cb-enough '+cls+'"><div>'+line+'</div>'+tipH+'</summary>'+(why?'<div class="cb-whyf">'+why+'</div>':'')
        :'<div class="cb-enough '+cls+'"><div>'+line+'</div>'+why+tipH+'</div>')
      +(!rows?'':'<div class="cb-path"><table><thead><tr><th>До «'+esc(r.op)+'» · '+esc(r.order)+'</th><th class="n" title="лежит после операции и ждёт следующую">Готово</th><th class="n" title="сколько операция сделает сегодня по плану доски: не больше, чем перед ней лежит и дойдёт">Дойдёт сегодня</th></tr></thead><tbody>'+rows+'</tbody></table></div>')+(fold?'</details>':'');
  }
  function hintText(t,h){
    if(!h) return '';
    var a=[];
    // pend — сдано нарядом на предыдущей операции, мастер ещё не принял: считаем, что лежит (владелец 10.12.2026)
    var pn=h.ref.pend>0?' (из них '+qtyS(h.ref.pend)+' сдано, ждёт проверки)':'';
    if(h.warn) a.push('⚠ перед операцией лежит '+qtyS(lieB(h.ref))+pn+' из '+qtyS(t.qty)+' шт');
    else if(!h.first&&t.qty>lieB(h.ref)+0.001) a.push('лежит '+qtyS(lieB(h.ref))+' шт'+pn+', остальное даст предыдущая операция');
    else if(h.ref.pend>0) a.push('лежит '+qtyS(lieB(h.ref))+' шт'+pn);
    if(h.ref.prev) a.push('предыдущая — '+preds(h.ref).map(function(o){ return '«'+o+'»'; }).join(' или ')+': '+(h.who.length?h.who.join(', '):'сегодня ни у кого не стоит'));
    if(h.over) a.push(h.ref.left>0?('по заказу осталось '+qtyS(h.ref.left)+' шт'+(h.first?' — остальное сверх заказа, впрок':'')):('по заказу уже сделано '+qtyS(h.ref.done)+' из '+qtyS(h.ref.need)+' — это сверх заказа'));
    return a.join(' · ');
  }
  // «откуда время»: сумма работы по расценке и темп, которым она делится
  // работа на n человек: доля первого и её длина — то же правило, что на сервере (crewsplit)
  function shareOf(t,n){
    var c=cfg(), free=!t.op, whole=Math.round(t.qty)===t.qty, q=free?0:(whole?Math.floor(t.qty/n)+(t.qty%n>0?1:0):Math.round(t.qty/n*1000)/1000);
    var dur=(t.manual||free)?Math.max(c.snap,Math.round(t.dur/n/c.snap)*c.snap):calcDur(q,t.rate);
    return { qty:q, dur:dur, bad:!free&&whole&&t.qty<n };
  }
  // работа текстом: сумма по часам (длина × ставка часа); поле суммы окна блока
  // сколько стоит блок: работа с операцией — шт × расценка, серая (текстом) — её сумма (по часам или поправленная)
  // коэффициент к оплате (владелец 30.11.2026) — тот же «Коэф.» строки наряда: сумма у имени считается с ним
  // раскрой «за лист» — план по листам (сервер, planRub)
  function tRub(t){ return t.op?(t.planRub!=null?t.planRub:t.qty*t.rate)*(t.koef!=null?t.koef:1):(t.sum||0); }
  function hourSum(min){ return Math.round(min/60*cfg().hourRate*100)/100; }
  function numS(v){ return String(v).replace('.',','); }
  function sumF(t,ph,off){ return '<label for="cbSum">Сумма, р.</label><input id="cbSum" inputmode="decimal" autocomplete="off" placeholder="'+ph+'" value="'+(t.sum?numS(t.sum):'')+'"'+(off?' disabled':'')+'>'; }
  function calcDur(qty,rate){ var c=cfg(); if(!(qty>0&&rate>0)) return 60; return Math.max(c.snap,Math.round(qty*rate/(c.hourRate*c.efficiency)*60/c.snap)*c.snap); }

  // короткое название операции для узких блоков (владелец 22.11.2026): слово длиннее семи букв — первые буквы до согласной и точка
  // («Шпатлевка торцов» → «Шпатл. торцов», «Упаковка фурнитуры» → «Упак. фурн.»). Полное название — в раскрытии при наведении.
  function shortOp(name){
    return String(name||'').split(/\s+/).map(function(w){
      if(w.length<=7||/\d/.test(w)) return w;
      var c=w.slice(0,5).replace(/[аеёиоуыэюяьй]+$/i,''); return (c.length<3?w.slice(0,4):c)+'.';
    }).join(' ');
  }
  /* ── отрисовка ── */
  // цвет участка — класс палитры темы по порядку участков: в справочнике операций у раскроя и механики цвет один, блоки сливались бы
  function colorOf(g){ var s=(S.d&&S.d.sites)||[]; for(var i=0;i<s.length;i++) if(s[i].name===g) return g==='Прочее'?'':' cb-c'+(i%7); return ''; }
  // переключатель «руками / на станке» (состояние — S.dlg.mach, рисует S.dlg.machDraw)
  // цвет работы (владелец 11.12.2026: «в планировании важно указать, сколько и в какой цвет красить»): один блок — один цвет.
  // Список цветов отдаёт справочник работ (r.cols) — только у операции «в цвет» и следующих за ней; кружок — как в «Выработке».
  function cdot(h){ return /^#[0-9a-fA-F]{6}$/.test(h||'')?'<span class="cb-cdot" style="background:'+h+'"></span>':''; }
  // на блоке и в строках — коротко, без кода краски: «ММ15 — фиолетовый» → «фиолетовый» (полное имя — на кнопках выбора и в подсказке)
  function colN(c){ return String(c.name).split(' — ').pop(); }
  function colT(c){ return c?'<span class="cb-col" title="'+esc(c.name)+'">'+cdot(c.hex)+esc(colN(c))+'</span>':''; }
  // цвет в строке блока; сдано, а цвет не назвали — «цвет?» (владелец 12.12.2026: «покрашено, но не вижу, в какой цвет»)
  function colS(t){ return t.colour?' · '+colT(t.colour):(t.cols&&t.done>0?' · <b class="cb-left" title="цвет не указан — откройте блок и выберите">цвет?</b>':''); }
  // цвет в окне наряда — полосой самой краски во всю ширину (владелец 12.12.2026: «при приёмке цвет не заметен, глазом ищу и не вижу»)
  // ed — по наряду уже сдано: полоса — кнопка, нажал и выбрал другой цвет (владелец 12.12.2026: «в цвете ошибся — нужно быстро поменять»)
  function colBar(c,ed){ if(!c) return ''; var h=/^#[0-9a-fA-F]{6}$/.test(c.hex||'')?c.hex:'', n=h?parseInt(h.slice(1),16):0;
    var lt=h&&((n>>16)*.299+((n>>8)&255)*.587+(n&255)*.114)>140;
    var a=' class="cb-colbar'+(h?(lt?' lt':' dk'):'')+'"'+(h?' style="background:'+h+'"':'')+'>'+esc(c.name);
    return ed?'<button type="button" id="cbColBar" title="сдано в другом цвете — выбрать верный"'+a+'<span>✎ сменить</span></button><div class="cb-colpick" id="cbColPick" hidden></div>':'<div'+a+'</div>'; }
  // что ещё этот человек сделал за день с той же деталью в том же цвете: покрасил и перетёр он одно и то же — цвет меняется вместе
  function colSibs(f,x,op){ var out=[]; f.p.tasks.forEach(function(k){ if(!k.op||lc(k.op)===lc(op)) return; (isM(k)?k.items:[k]).forEach(function(y){
    if(y.id!==x.id&&y.done>0&&lc(y.detail)===lc(x.detail)&&y.order===x.order&&colId(y)===colId(x)) out.push({ id:y.id, op:k.op, done:y.done }); }); }); return out; }
  // цвета работы: из своего заказа, а заказ уже закрыт — у той же детали и операции в любом
  function colList(op,x){ var r=refOf({ op:op, order:x.order, detail:x.detail }), i, rs=S.refs||[];
    if(!(r&&r.cols)) for(i=0;i<rs.length;i++) if(rs[i].cols&&lc(rs[i].op)===lc(op)&&lc(rs[i].detail)===lc(x.detail)){ r=rs[i]; break; }
    return (r&&r.cols)||[]; }
  // выбор верного цвета у сданного: нажали цвет — записано сразу; вторая операция того же человека отмечена, галочку можно снять
  function colPick(el,f,x,op){
    if(!el.hidden){ el.hidden=true; return; } el.hidden=false;
    var cs=colList(op,x), sb=colSibs(f,x,op);
    el.innerHTML=!S.refs?'<div class="muted">цвета загружаются — нажмите ещё раз через пару секунд</div>':!cs.length?'<div class="muted">у этой работы нет списка цветов</div>'
      :'<div class="cb-cols">'+colBtns(cs,colId(x))+'</div>'+(sb.length?'<label class="cb-ck"><input type="checkbox" checked><span>и '+sb.map(function(b){ return '«'+esc(b.op)+'» — '+qtyS(b.done)+' шт'; }).join(', ')+'</span></label>':'');
    var bs=el.getElementsByTagName('button'), i;
    for(i=0;i<bs.length;i++) bs[i].addEventListener('click',function(e){ e.preventDefault(); var v=this.getAttribute('data-col'), ck=el.querySelector('input'), d=S.dlg; if(!d||d.sending) return;
      if(v===colId(x)){ el.hidden=true; return; }
      var all=!!(ck&&ck.checked), c=cs.filter(function(y){ return y.id===v; })[0], id=d.id, keep=keepIn();
      dlgErr(''); remember(); doneBusy(true);
      send({ vapi:'crewtask', date:S.date, id:x.id, worker:f.p.name, patch:JSON.stringify({ colourId:v, also:all?sb.map(function(b){ return b.id; }):[] }) },function(r){
        merge(r.rows); say('✓ Цвет исправлен: '+esc(colN(x.colour))+' → <b>'+esc(colN(c))+'</b>'+(all?' · и '+sb.map(function(b){ return '«'+esc(b.op)+'»'; }).join(', '):'')+' · «↶» вернёт');
        reopen(id,keep); },function(err){ S.undo.pop(); drawActions(); doneBusy(false); dlgErr(err); });
    });
  }
  // окно перерисовывается после правки — вписанное руками (количество, минуты, «руками / на станке») не теряется
  function keepIn(){ var d=S.dlg, o={}, e=$('cbDone'), m=$('cbMin'); if(!d) return o;
    if(e&&e.value!==e.defaultValue) o.q=e.value; if(m&&m.value!==m.defaultValue) o.m=m.value;
    if(d.items&&d.fact){ o.v={}; d.items.forEach(function(x){ o.v[x.id]=x.v; }); } o.mach=d.mach; return o; }
  function reopen(id,k){
    if(!taskBy(id)) return closeDlg();
    openEdit(id); var d=S.dlg, e=$('cbDone'), m=$('cbMin');
    if(e&&k.q!=null) e.value=k.q; if(m&&k.m!=null) m.value=k.m;
    if(k.v&&d.items){ d.items.forEach(function(x){ if(k.v[x.id]!=null) x.v=k.v[x.id]; }); mRows(); }
    if(k.mach!==undefined&&d.machDraw){ d.mach=k.mach; d.machDraw(); }
    if(d.accUpd) d.accUpd();
  }
  function colId(t){ return t&&t.colour?t.colour.id:''; }
  // «Из чего» у торцовки (15.12.2026): обычный черенок — из карточки детали, другой выбирают здесь — записывается сразу, рабочему приходит уже выбранным
  function srcOpts(s,v){ return s.list.map(function(m){ var ps=[m.per], p; for(p=m.max;p>0;p--) if(p!==m.per) ps.push(p);
    return ps.map(function(n){ var k=m.id+'|'+n; return '<option value="'+k+'"'+(v===k?' selected':'')+'>'+esc(m.name)+(m.max>1?' — '+n+' шт из одного':'')+(m.stock!=null?' · лежит '+Math.round(m.stock):'')+'</option>'; }).join(''); }).join(''); }
  function srcBar(t){ var s=!t.unplanned&&!isM(t)&&(refOf(t)||{}).src; if(!s||(s.list.length<2&&s.list[0].max<2)) return '';
    return '<div class="cb-fl wide"><label for="cbSrc">Из чего</label><select id="cbSrc">'+srcOpts(s,t.src?t.src+'|'+t.srcPer:'')+'</select></div>'; }
  // кнопки цветов; повторное нажатие снимает выбор (цвет решат позже); k — какой строке окна принадлежат
  // шапка карточки (владелец 12.12.2026: «название и партия как будто менее важны, чем всё остальное»): первым читается,
  // ЧТО за работа — операция и деталь одним размером; партия — плашкой; кто, расценка, пометки — мелко
  function headT(op,name,order,meta){
    return '<span class="cb-ht"><b>'+esc(op)+'</b>'+(name?' · <span>'+esc(name)+'</span>':'')+'</span><span class="cb-hm">'+(order?'<b class="cb-ord">'+esc(order)+'</b>':'')+meta+'</span>'; }
  function rateT(r){ return r?String(r).replace('.',',')+' ₽/шт':''; }
  var ICO={ swap:'M4 7h12l-3-3M16 13H4l3 3', split:'M10 3v5M10 8L5 12v5M10 8l5 4v5', copy:'M8 8h8v8H8zM5 12H4V4h8v1', set:'M4 7h6M14 7h2M12 5v4M4 13h2M10 13h6M8 11v4', hand:'M7 10V5M10 9V3M13 10V5M7 10l-2-1M7 10v0c-1 4 1 7 4 7s4-3 4-6V8', undo:'M7 4L4 7l3 3M4 7h8a4 4 0 0 1 0 8H8' };
  function ico(k){ return '<svg class="cb-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="'+ICO[k]+'"/></svg>'; }
  function xBtn(){ return '<button type="button" class="gho sm cb-x" aria-label="закрыть" title="закрыть" onclick="twCrewBoard._close()">✕</button>'; }
  function colBtns(cols,sel,k){ return cols.map(function(c){ return '<button type="button" class="chip'+(c.id===sel?' on':'')+'" data-col="'+esc(c.id)+'" data-ck="'+(k||0)+'" aria-pressed="'+(c.id===sel)+'">'+cdot(c.hex)+esc(c.name)+'</button>'; }).join(''); }
  // сколько какого цвета (владелец 12.12.2026: «нужно покрыть, сколько уже покрыто и сколько осталось») — у покраски «в цвет», по заказу;
  // покрыто — с поданным и ещё не принятым. Выбранный цвет выделен
  function colBy(r,id){ var b=(r&&r.byCol)||[]; for(var i=0;i<b.length;i++) if(b[i].id===id) return b[i]; return null; }
  // сколько можно красить (владелец 12.12.2026: «а сколько можно красить»): загрунтованные перед покраской — на любой цвет,
  // минус эта же покраска, уже стоящая на доске в этот день (кроме самого блока), и другие строки выбора
  function colCan(r,skipId,bagX){ var n=r.avail||0, ps=(S.d&&S.d.people)||[];
    ps.forEach(function(p){ (p.tasks||[]).forEach(function(t){ if(t.id!==skipId&&t.op===r.op&&t.order===r.order&&lc(t.detail)===lc(r.detail)) n-=Math.max(0,t.qty-t.done); }); });
    if(bagX&&S.dlg&&S.dlg.bag) S.dlg.bag.forEach(function(y){ if(y!==bagX&&y.r===r) n-=num(y.q); });
    return Math.max(0,r2(n)); }
  function colTbl(r,sel,can){ var b=r&&r.byCol; if(!b||!b.length) return '';
    return '<div class="cb-colcan" title="загрунтовано и лежит перед покраской — можно красить в любой цвет; что уже стоит на доске в этот день, вычтено">можно красить <b>'+qtyS(can)+'</b></div><div class="cb-coltb"><span></span><span>нужно</span><span>покрыто</span><span>осталось</span>'+b.map(function(c){ var on=c.id===sel?' class="on"':'';
      return '<span'+on+'>'+cdot(c.hex)+esc(colN(c))+'</span><span'+on+'>'+qtyS(c.need)+'</span><span'+on+'>'+qtyS(c.done)+'</span><span'+on+'><b>'+qtyS(c.left)+'</b></span>'; }).join('')
      +(r.noCol>0?'<span class="cb-colw">покрыто без цвета '+qtyS(r.noCol)+'</span>':'')+'</div>'; }
  // окно блока: выбор цвета и таблица — одно и то же, строка таблицы и есть кнопка (владелец 12.12.2026: «должно вписаться по высоте полностью»)
  function colRows(r,cols,sel,can,k){
    return '<div class="cb-colp"><div class="cb-colr h"><span title="загрунтовано и лежит перед покраской — можно красить в любой цвет; что уже стоит на доске в этот день, вычтено">можно красить <b>'+qtyS(can)+'</b></span><span>нужно</span><span>покрыто</span><span>осталось</span></div>'
      +cols.map(function(c){ var x=colBy(r,c.id), on=c.id===sel;
        return '<button type="button" class="cb-colr'+(on?' on':'')+'" data-col="'+esc(c.id)+'" data-ck="'+(k||0)+'" aria-pressed="'+on+'"><span>'+cdot(c.hex)+esc(colN(c))+'</span><span>'+(x?qtyS(x.need):'—')+'</span><span>'+(x?qtyS(x.done):'—')+'</span><span><b>'+(x?qtyS(x.left):'—')+'</b></span></button>'; }).join('')
      +(r.noCol>0?'<div class="cb-colw">покрыто без цвета '+qtyS(r.noCol)+'</div>':'')+'</div>'; }
  // выбрали цвет — количество становится «осталось покрыть» в этом цвете, но не больше «можно красить», если его не меняли руками.
  // Красить нечего (всё загрунтованное уже стоит на доске) — количество не трогаем: «осталось 452» при 0 готовых давало план, который не из чего сделать (12.12.2026)
  function colQty(r,id,can){ var c=colBy(r,id); return c&&c.left>0&&can>0?Math.min(can,c.left):null; }
  function machSeg(id){ return '<span class="tabs seg cb-mseg" id="'+id+'"><button type="button" data-m="0">✋ руками</button><button type="button" data-m="1">⚙ на станке</button></span>'; }
  // блок станка (владелец 10.12.2026: «добавляешь, сколько каких деталей сделали, — и работнику считается общее время»):
  // один блок на отрезок времени, внутри детали (t.items) — у каждой план и сделано; оплата — минуты блока, один раз
  function isM(t){ return !!(t&&t.items&&t.items.length); }
  function mRate(){ var c=cfg(); return c.machRate||c.hourRate; }
  function mPay(min){ return Math.round(min/60*mRate()*100)/100; }
  function detN(n){ var a=n%10, b=n%100; return n+' '+(a===1&&b!==11?'деталь':(a>=2&&a<=4&&(b<12||b>14)?'детали':'деталей')); }
  // что в блоке — словами: у обычной работы деталь или изделие, у блока станка с несколькими деталями — «3 детали»
  // несколько разных деталей в блоке: общее «N шт» не пишем — штуки разных деталей не складываются, они перечислены по деталям
  function mMany(t){ return isM(t)&&t.items.length>1; }
  function dName(t){ return isM(t)&&t.items.length>1?detN(t.items.length):(t.model||t.detail||''); }
  // детали блока станка одной строкой: «Стойка 5/20 · Ламель 15» — сделано/план; пока не сдавали — только план
  function mList(t,plain){ var any=t.done>0||t.chk>0, e=plain?function(x){ return x; }:esc;
    return t.items.map(function(x){ var n=(any?qtyS(x.done)+'/':'')+qtyS(x.qty); return (t.items.length>1?e(x.detail)+' ':'')+(x.colour?(plain?colN(x.colour):colT(x.colour))+' ':'')+(plain?n:'<b class="cb-left">'+n+'</b>'); }).join(plain?', ':' · '); }
  function blkHtml(t,sc){
    var free=!t.op, h=hintOf(t), col=free?'':colorOf(t.group), mb=isM(t)&&!t.nack&&!t.unplanned;
    var l=(t.start-sc.from)/sc.span*100, w=t.dur/sc.span*100;
    // сделанная часть блока — спокойнее, остаток в цвете участка; состояние — знаком в начале строки (stateOf)
    var st=stateOf(t), pct=st.pct, left=st.left, over=st.over, g=glyph(st);
    var noted=!free&&!!t.title, so=free?'':shortOp(t.op), ord=(mb?'':colS(t))+(t.order?' · '+esc(t.order):'')+rwS(t);
    // вторая строка — главное первым (режется с конца): остаток у частичной работы, «+N» у перевыполненной, спор — словами рабочего
    // «вне плана» — заказ первым и жирным (владелец 30.11.2026: сразу видно, по какой партии сдали — сотрудник мог ошибиться)
    var s2=free?'':mb?((st.k==='chk'?'<b class="cb-left">ждёт приёмки</b> · ':'')+mList(t)+(t.items.length>1?'':' шт')+' · '+(t.mins>0?'на станке '+qtyS(t.mins):qtyS(t.dur))+' мин'+ord):t.unplanned&&!t.nack?((t.order?'<b class="cb-left">'+esc(t.order)+'</b>':'<b class="cb-left">без заказа</b>')+' · '+qtyS(t.done||t.qty)+' шт'+colS(t)+(t.koef!=null&&t.koef!==1?' · <b class="cb-left">×'+numS(t.koef)+'</b>':'')):(t.nack?('записано '+qtyS(t.done)+(t.nackNote?', он пишет: «'+esc(t.nackNote)+'»':' — рабочий не согласен')+ord)
      :(st.k==='chk'?(subS(t,st.chk)+ord)
      :(st.k==='part'?('<b class="cb-left">'+qtyS(r2(t.qty-left))+'</b> из '+qtyS(t.qty)+(t.ret>0?' · '+retS(t):'')+ord)
      :(qtyS(t.qty)+' шт'+(t.ret>0?' · <b class="cb-left">'+retS(t)+'</b>':'')+(over?' <b class="cb-left">+'+qtyS(over)+'</b>':'')+ord))))+(t.koef!=null&&t.koef!==1?' · <b class="cb-left">×'+numS(t.koef)+'</b>':'')+(t.planSheets?' · '+qtyS(t.planSheets)+' л.':'');
    return '<div class="cb-blk'+col+(free?' free':'')+(h&&h.warn?' warn':'')+(noted?' noted':'')+(st.k==='chk'?' chk':(pct>=100?' done':(pct?' part':'')))+(t.nack?' nack':'')+(t.ov?' ov':'')+(t.unplanned?' unp':'')+(S.mv&&S.mv.id===t.id?' lifted':'')+'" data-id="'+esc(t.id)+'" data-k=""'+esc(lc(t.order+'|'+t.detail))+'"'
      +' style="left:'+l.toFixed(3)+'%;width:'+w.toFixed(3)+'%">'
      // заливка — первым ребёнком: текст и знак лежат поверх неё и не бледнеют
      // сдано, не принято — штриховкой на всю сданную часть; принятая часть — зелёной поверх неё
      +(pct?'<i class="cb-fill'+(st.chk?' chk':'')+'" style="width:'+(pct>=100?'100%':'min('+pct+'%, calc(100% - 9px))')+'"></i>':'')
      +(st.chk&&st.okPct>0?'<i class="cb-fill" style="width:'+st.okPct+'%"></i>':'')
      +(free?('<span class="cb-t cb-t2">'+g+esc(t.title)+(t.rub>0||t.sum>0?' <i class="cb-rub">'+qtyS(t.rub>0?t.rub:t.sum)+' р.</i>':'')+'</span>')
        :('<span class="cb-t">'+(t.unplanned?'<i class="cb-xpi" title="сдано нарядом, в плане не было">вне плана</i>':'')+'<b>'+g+(S.pr&&S.prCh[t.id]?'<i class="cb-ch k'+S.prCh[t.id].k+'">'+S.prCh[t.id].tag+'</i>':'')+(so!==t.op?'<span class="cb-of">'+esc(t.op)+'</span><span class="cb-os">'+esc(so)+'</span>':esc(t.op))+(t.machine&&t.canMachine?' <i class="cb-mch" title="на станке: оплата по времени">⚙</i>':'')+'</b>'+(dName(t)?'<i class="cb-sep"> · </i><span class="cb-d">'+esc(dName(t))+'</span>':'')+'</span>'
          // значок примечания — сразу после партии (владелец 22.11.2026: в правом углу блока его плохо видно); строка сжимается, значок — нет
          +'<span class="cb-s"><span class="cb-sx">'+s2+'</span>'+(t.title?'<i class="cb-nb" title="есть примечание">✎</i>':'')+'</span>'
          +(t.title?'<span class="cb-note"><i>✎</i>'+esc(t.title)+'</span>':'')))
      +'<span class="cb-rv" title="потяните вниз или вверх — разделить работу с соседями"></span><span class="cb-rz"></span></div>';
  }
  // наряд за день (владелец 27.11.2026): '' — судить не о чем (день впереди, «не вышел», окладник, сервер ещё не отдаёт признак),
  // 'ok' — наряд сдан, 'no' — день прошёл, человек стоял в смене, наряда нет. За сегодня «нет» не пишем: наряд сдают вечером.
  function repOf(p){
    if(!S.d||!('rep' in p)||S.d.date>S.d.today||p.status==='не вышел'||p.sal) return '';
    return p.rep?'ok':(S.d.date<S.d.today?'no':'');
  }
  // Итог дня над доской (владелец 27.11.2026): план, сделано по плану, вне плана — в ₽ труда. Процент — от всего плана дня (владелец: 295 из 764 должно читаться как 39 %);
  // сколько плана у несдавших наряд, стоит рядом отдельным числом — про него неизвестно, сделан ли. Сегодня — «на сейчас» и только когда наряды уже есть; в будущих днях строки нет.
  // итог дня (владелец 30.11.2026: «сколько планировали и сколько сделано — чётко и без нагромождения»): та же пара, что у каждого
  // человека (monP) — сумма по людям, поэтому итог сходится со строками; «вне плана» — часть сделанного; «без наряда» — план тех, кто не сдал
  function sumHtml(ps){
    var d=S.d; if(S.pr||!ps.length||!('day' in ps[0])) return '';
    var r0=function(x){ return Math.round(x).toLocaleString('ru-RU'); }, m=teamMon(ps), E=0, U=0, Pu=0;
    ps.forEach(function(p){ var y=p.day; if(p.rep) E+=y.extra||0; else if(y.plan>0&&p.status!=='не вышел'){ U++; Pu+=y.plan; } });
    if(!m||!(m.P>0||m.F>0)) return '';
    var now=d.date===d.today, dl=m.F-m.P, n=narrow()||low(), k=function(l,v,t){ return '<span class="k" title="'+t+'">'+l+' <b>'+v+'</b></span>'; };
    // планируемый день (будущий или сегодня до первых нарядов) — только сумма плана (владелец 01.12.2026: «не вижу, на какую сумму запланировали»)
    if(!m.show){ var W=0; ps.forEach(function(p){ if(p.day.plan>0&&p.status!=='не вышел') W++; });
      return '<div class="cb-sum">'+(n?'':'<span class="k">План дня</span>')+k('план',r0(m.P)+' ₽'+(W?' <i>'+W+' чел</i>':''),'работа в плане на всех по расценкам (серая — по часам)')+'</div>'; }
    var tag=m.st==='over'?'+'+r0(dl):m.st==='under'?'−'+r0(-dl):m.st==='go'?'ещё '+r0(-dl):'✓';
    // без заголовка «Сегодня на сейчас»: дата стоит рядом, а место нужно деньгам (17.12.2026: «не вижу, сколько денег выработка»)
    return '<div class="cb-sum">'
      +k('план',r0(m.P)+' ₽','работа в плане на всех по расценкам (серая — по часам)')
      +'<span class="k cb-mon '+m.st+' '+m.lv+'" title="сданное нарядами '+(now?'на сейчас':'за день')+' на всех, с коэффициентом мастера; разница с планом — '+MON_T[m.st]+'">сделано <b>'+r0(m.F)+(n?'':' ₽')+'</b><em>'+tag+'</em></span>'
      +(E>0&&!n?k('из них вне плана',r0(E)+' ₽','сдано нарядами, чего в плане у человека не было, и сверх количества в плане (₽ труда)'):'')
      +(U?k(n?'<i class="cb-nr"></i>без наряда':'план без наряда',n?U:r0(Pu)+' ₽ <i>'+U+' чел</i>',(n?'план без наряда '+r0(Pu)+' ₽: ':'')+'у этих людей в плане работа, а наряда за день нет — сделано или нет, неизвестно'):'')+'</div>';
  }
  // рабочий ответил «не так» на запись с доски (владелец 27.11.2026: из сообщения и с доски было не понять, о какой работе речь) —
  // строка над доской: кто, какая работа, сколько записано и что он написал; нажатие открывает блок
  function nackHtml(ps){
    var h='';
    ps.forEach(function(p){ p.tasks.forEach(function(t){ if(!t.nack) return;
      h+='<button class="cb-nack" onclick="twCrewBoard._edit(\''+esc(t.id)+'\')" title="открыть блок: впишите верное количество в «Сделано всего» — запись исправится">⚠ <b>'+esc(p.name)+'</b> не согласен: '
        +esc(t.op?(t.op+((t.model||t.detail)?' · '+(t.model||t.detail):'')+' — записано '+qtyS(t.done)+' шт'):t.title)+(t.nackNote?', он пишет: «'+esc(t.nackNote)+'»':'')+'</button>'; }); });
    if(!S.pr) rwBack().forEach(function(x){ if(x.no) h+='<button class="cb-nack" onclick="twCrewBoard._rw(\'b\')">⚠ <b>'+esc(shortName(x.who))+'</b> о возврате «'+esc(x.d)+'»: '+esc(x.no.text)+'</button>'; });
    // упаковке не хватит деталей из-за другой упаковки, стоящей раньше
    ps.forEach(function(p){ p.tasks.forEach(function(t){ var k=S.pack&&S.pack.tasks[t.id], n=packNeed(t); if(S.pr||!k||!k.hold||!k.by.length||!(k.alone>k.can)||!(n>k.can+0.001)) return;
      h+='<button class="cb-nack" onclick="twCrewBoard._edit(\''+esc(t.id)+'\')">⚠ <b>'+esc(p.name)+'</b>: упаковать «'+esc(t.model)+'» получится '+(qtyS(k.can)||'0')+' из '+qtyS(n)+' — детали забирает упаковка '+esc(packNames(k.by))+' ('+esc(k.hold)+')</button>'; }); });
    return h?'<div class="cb-nacks">'+h+'</div>':'';
  }
  // сколько денег человеку планировали и сколько он сделал (владелец 30.11.2026: «чётко видно, не выполнено или перевыполнено, без нагромождения»).
  // План — работа в плане по расценкам (серая — по часам); сделано — всё сданное нарядами за день: ₽ труда × коэффициент мастера (p.day.pay, сервер).
  // Будущий день — только план; сегодня — когда наряды уже есть («ещё N» — день идёт); прошедший — «−N» красным / «+N» зелёным / «✓».
  function monOf(P,F,past,started){
    var show=!S.pr&&(past||started), st=!show?'plan':(F>P+0.5?'over':(F>=P-0.5?'ok':(past?'under':'go')));
    // цвет — по проценту выполнения (владелец 30.11.2026: от красного к зелёному, синий не нужен)
    var pc=P>0?F/P*100:(F>0?999:0), lv=pc>120?'lv120':pc>=99.5?'lv100':pc>=80?'lv80':pc>=60?'lv60':pc>=40?'lv40':'lv0';
    return { P:P, F:F, st:st, show:show, lv:show?lv:'', pc:pc };
  }
  function monP(p){ var d=p.day, dd=S.d; if(!d||(p.status==='не вышел'&&!(d.pay>0))) return null;
    var F=d.pay!=null?d.pay:(d.fact||0); return monOf(d.plan||0,F,dd.date<dd.today,dd.date===dd.today&&F>0); }
  function teamMon(ps){ if(S.pr||!ps.length||!ps[0].day) return null; var P=0,F=0,dd=S.d;
    ps.forEach(function(p){ var m=monP(p); if(m){ P+=m.P; F+=m.F; } }); return monOf(P,F,dd.date<dd.today,dd.date===dd.today&&F>0); }
  var MON_T={ plan:'план', over:'перевыполнено', ok:'план выполнен', under:'план не выполнен', go:'день идёт' };
  function monHtml(m,who){
    if(!m||(!(m.P>0)&&!(m.F>0))) return '';
    var r=function(x){ return Math.round(x).toLocaleString('ru-RU'); }, dl=m.F-m.P;
    var t=(who?who+': ':'')+'план '+money(m.P)+' ₽'+(m.show?' · сделано '+money(m.F)+' ₽ — '+MON_T[m.st]+(dl?(' ('+(dl>0?'+':'−')+money(Math.abs(dl))+' ₽)'):''):'')
      +'. План — работа в плане по расценкам; сделано — всё сданное нарядами за день с коэффициентом мастера, до налогов и премий';
    if(!m.show) return '<span class="cb-mon plan" title="'+esc(t)+'">'+r(m.P)+' ₽</span>';
    var tag=m.st==='over'?'+'+r(dl):m.st==='under'?'−'+r(-dl):m.st==='go'?'ещё '+r(-dl):'✓';
    return '<span class="cb-mon '+m.st+' '+m.lv+'" title="'+esc(t)+(m.P>0?' · '+Math.round(m.pc)+' % плана':'')+'"><b>'+r(m.F)+'</b><i>/'+r(m.P)+' ₽</i><em>'+tag+'</em></span>';
  }
  // полоска под именем — того же цвета: заполнено сделанным; перевыполнил — до конца, а риска показывает, где был план
  function barHtml(m){
    if(!m||!m.show||(!(m.P>0)&&!(m.F>0))) return '';
    var mx=Math.max(m.P,m.F)||1;
    return '<i class="cb-pg '+m.lv+'"><i style="width:'+Math.min(100,m.F/mx*100).toFixed(1)+'%"></i>'+(m.F>m.P&&m.P>0?'<b style="left:'+(m.P/mx*100).toFixed(1)+'%"></b>':'')+'</i>';
  }
  // работа «вне плана» (владелец 30.11.2026): сдано нарядом, а в плане человека её не было — пунктиром после его работы; не двигается
  function xpTip(e){ return 'вне плана: сдано нарядом, в плане у человека этой работы не было — '+e.op+(e.detail?' · '+e.detail:'')+', '+qtyS(e.qty)+' шт, '+money(e.rub)+' ₽'; }
  // нажали «вне плана» — окно: что сдано, из каких заказов, в каком статусе (владелец 30.11.2026: «нажимаешь и видишь, что внутри»)
  function openXp(name,i){
    var p=person(name), e=p&&p.extra&&p.extra[i]; if(!e) return;
    var ls=e.lines||[], rows=ls.map(function(l){ return '<tr><td>'+esc(l.order)+'</td><td class="num">'+qtyS(l.qty)+'</td><td class="num">'+money(l.rub)+'</td><td>'+esc(l.status)+'</td></tr>'; }).join('');
    openDlg('xp','<div class="cb-picked"><span class="cb-xpi">вне плана</span><span><b>'+esc(e.op)+'</b>'+(e.detail?' · '+esc(e.detail):'')+'<i>'+esc(shortName(name))+' · '+qtyS(e.qty)+' шт · '+money(e.rub)+' ₽</i></span></div>'
      +'<div class="cb-hint">Сдано нарядом за этот день, а в плане человека такой работы не было. Оплата — по наряду; на доске работа стоит после его плана и не двигается.</div>'
      +(rows?'<div class="tbl-wrap"><table class="tbl sm"><thead><tr><th>Заказ</th><th class="num">шт</th><th class="num">₽</th><th>Статус</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'')
      +'<div class="dlg-btns"><button class="sec" onclick="twCrewBoard._close()">Закрыть</button></div>');
  }
  function xpHtml(e,sc,i){
    var l=(e.start-sc.from)/sc.span*100, w=e.dur/sc.span*100;
    return '<div class="cb-xp" data-xp="'+i+'" style="left:'+l.toFixed(3)+'%;width:'+w.toFixed(3)+'%" title="'+esc(xpTip(e))+' — нажмите, чтобы посмотреть">'
      // сдано — значит сделано: тот же зелёный знак и заливка, что у сделанного блока; пунктир — «в плане не было»; ярлык «вне плана» — первым словом
      +'<span class="cb-t"><i class="cb-xpi">вне плана</i><b>'+glyph({k:'done'})+esc(shortOp(e.op))+'</b>'+(e.detail?'<i class="cb-sep"> · </i>'+esc(e.detail):'')+'</span>'
      +'<span class="cb-s"><span class="cb-sx">'+qtyS(e.qty)+' шт · <b>'+qtyS(e.rub)+' ₽</b></span></span></div>';
  }
  function rowHtml(p,sc){
    // параллельная работа (станок режет сам) часов человека не занимает: он в это время делает другое; деньги по расценке — считаются
    var c=cfg(), cap=(c.to-c.from)/60, busy=0, hasOv=false; p.tasks.forEach(function(t){ if(t.unplanned) return; if(t.ov) hasOv=true; else busy+=t.dur; }); busy=busy/60;
    // у имени — «сделано / план» в ₽ (monP); «занято часов» — только план
    var mon=S.pr?null:monP(p);
    var cls=busy>cap+0.01?' over':(busy>=cap*0.9?' full':'');
    // на листе линии часов — настоящие элементы: фоновая сетка (градиент) в PDF ложится размытыми полосами не на своих местах
    var rp=S.pr?'':repOf(p), nar=narrow();
    var repT=p.sal&&!p.rep?' · на окладе — наряд не обязателен':(rp==='ok'?' · наряд за день: '+p.rep.n+' стр. на '+money(p.rep.rub)+' ₽'+(p.day?' · план '+money(p.day.plan)+' ₽, по плану сделано '+money(p.day.hit)+' ₽, вне плана '+money(p.day.extra)+' ₽':''):(rp==='no'?' · 🔴 нет наряда за этот день (не работал — отметьте в табеле «не вышел»)':''));
    var hl='', i; if(S.pr) for(i=1;i<sc.hours;i++) hl+='<i class="cb-hl" style="left:'+(i/sc.hours*100).toFixed(3)+'%"></i>';
    return '<div class="cb-row'+(p.status==='не вышел'?' off':'')+(hasOv?' hasov':'')+'" data-w="'+esc(p.name)+'">'
      +'<div class="cb-name"><span class="cb-grip" title="перетащите, чтобы переставить человека">⋮⋮</span>'
      +'<span class="cb-nm" title="'+esc(p.name)+(p.home?' · участок: '+esc(p.home):'')+(p.sent?' · задание отправлено':'')+repT+'">'+(rp==='no'?'<i class="cb-nr"></i>':'')+shIco(p.shift)+esc(nar?(isDet()?shortName(p.name):String(p.name).trim().split(/\s+/)[0]):nm2(p.name))+(p.sent&&!nar?' <span class="cb-sent" title="задание отправлено">📨</span>':'')+rwMark(p)+'</span>'
      +monHtml(mon)
      +'<span class="cb-ld'+cls+(mon&&mon.show?' past':'')+(busy?'':' zero')+'" title="занято часов из '+n1(cap)+'">'+(busy?n1(busy):'—')+'<i>/'+n1(cap)+'</i></span>'
      // на телефоне «✓ отправлено» — у правого края второй строки (место задаёт тема): в строке имени оно съедало место у фамилии
      +(p.sent&&nar?'<span class="cb-sent" title="задание отправлено">📨</span>':'')+barHtml(mon)+'</div>'
      +'<div class="cb-lane" data-w="'+esc(p.name)+'">'+hl+p.tasks.map(function(t){ return blkHtml(t,sc); }).join('')+(S.pr?'':(p.extra||[]).map(function(e,i){ return xpHtml(e,sc,i); }).join('')+ghHtml(p,sc))+'</div></div>';
  }
  function draw(){
    if(!S.d) return;
    var sc=scale(), c=cfg(), ps=people(), cap=(c.to-c.from)/60, tot=0;
    ps.forEach(function(p){ p.tasks.forEach(function(t){ if(!t.unplanned&&!t.ov) tot+=t.dur; }); });
    var hours=''; for(var h=sc.from;h<sc.to;h+=60) hours+='<span class="cb-h" style="left:'+((h-sc.from)/sc.span*100).toFixed(3)+'%;width:'+(60/sc.span*100).toFixed(3)+'%">'+(Math.floor(h/60)%24)+'</span>';
    var nf=nowFrac(sc), now=nf<0?'':'<i class="cb-now" style="left:'+nowLeft(nf)+'"></i>';
    if(S.pr) printChains();
    var noRep=S.pr?[]:ps.filter(function(p){ return repOf(p)==='no'; }).map(function(p){ return p.name; });
    var legend=((S.d.sites)||[]).filter(function(s){ return s.name!=='Прочее'; }).map(function(s){ return '<span class="cb-lg'+colorOf(s.name)+'">'+esc(s.name)+'</span>'; }).join('');
    var sc0=$('cbWrap'), keep=sc0?{ x:sc0.scrollLeft, y:sc0.scrollTop }:null, py=window.pageYOffset;
    if(sc0) touched(sc0);
    // высоту держим на время перерисовки: пока строки не домерены, страница короче — Safari сразу поджимает прокрутку, и экран прыгал в начало (владелец 27.11.2026)
    S.el.style.minHeight=S.el.offsetHeight+'px';
    // телефон лёжа и компьютер: «план / сделано» уходит в строку даты (S.o.sum), своей строки над доской нет (владелец 01.12.2026, компьютер — 16.12.2026)
    S.low=low();
    var sumH=sumHtml(ps), sumX=!!(S.o.sum&&!S.pr&&(low()||!narrow())); if(S.o.sum) S.o.sum.innerHTML=sumX?sumH:'';
    var top='<div class="cb-msg" id="cbMsg">'+msgHtml()+'</div>'+nackHtml(ps)+(sumX?'':sumH)+flowHtml()
      +'<div class="note hint'+(S.help?' show':'')+'" data-hb="1">Щёлкните по пустому месту в строке — добавить работу: начните писать (деталь, операция, заказ) и выберите из списка, или просто впишите текст и нажмите Enter. '
      +'Блок тянется мышью — по времени и на другого человека; за правый край растягивается. К работе можно дописать примечание — оно видно на блоке (✎), в раскрытии при наведении и уходит рабочему вместе с заданием. Скопировать блок: наведите на него и нажмите Ctrl+C (или щёлкните по блоку → «⧉ Копировать»), затем щёлкните по месту, куда вставить, — у другого человека, на другое время или в другом дне; Esc — убрать из буфера. Назначили не ту деталь — щёлкните по блоку и нажмите «✎ заменить»: блок, время и человек останутся. Отдать часть работы другому: щёлкните по блоку → «✂ Разделить» → кому и сколько штук → «Разделить». Потяните нижний край блока на соседние строки — работа разделится между этими людьми поровну. Людей переставляют за ⋮⋮. Длина блока считается из количества и расценки; растянутый вручную блок помнит свою длину. ⚠ — перед операцией сейчас лежит меньше, чем задано (это подсказка, а не запрет). Наведите на блок — подсветится цепочка этой детали на день: номера шагов по техпорядку, синим — что делается до, серым — после, красным — шаг, стоящий по времени не на своём месте; внизу та же цепочка словами. Если текст в блок не помещается, наведите на него — блок раскроется и покажет текст целиком; кнопка «Компактно / Подробно» переносит текст задач в блоках целиком. Работа, которая идёт сама (станок режет, человек занят другим): натяните её блок мышью на другую работу человека (или откройте блок и отметьте «Параллельно с другой работой») — он встанет узкой полосой над остальными, не сдвинет их и не займёт часы человека; стянете на свободное время — снова встанет в общую очередь. Кружок в начале блока — состояние работы: пустой — день прошёл, а работа не начата; с сектором — сделана часть (в блоке написано, сколько осталось); с часами и штриховкой — рабочий сдал, работа ждёт приёмки: нажмите на блок, поправьте число, если посчитано неверно, и «Принять»; с галочкой, зелёный — принята; красный — рабочий не согласен с записью. Зелёная часть блока — то, что принято бригадиром; штриховка — сдано рабочим и ждёт приёмки. Число на кнопке «Недоделанное» — сколько работ с прошлого дня можно перенести на этот; по нажатию откроется список — отметьте, что нести. У имени — «сделано / план» в ₽: план — работа в плане по расценкам, сделано — всё сданное нарядами за день с коэффициентом мастера (до налогов и премий). Красным «−N» — не добрали, зелёным «+N» — перевыполнили, «✓» — ровно, «ещё N» — сегодня, день идёт; полоска под именем того же цвета, риска на ней — где был план. В будущих днях — только план. Переделки ставятся как обычная работа: найдите «переделка» — расценка та же, что при подаче наряда (доля от операции), рядом видно, сколько лежит на переделке. Серая работа (текстом, без расценки) оплачивается по часам: по длине блока — сумма видна на блоке; поправить её можно в окне блока. Если человек сдал нарядом работу из плана другого, она сама переходит в его план: у того, у кого стояла, остаётся несделанное (или блок убирается), у сделавшего встаёт блок на то же время, а если оно занято — сразу после его работы. Зелёный блок с пунктирной рамкой «вне плана» — сдано нарядом (штуки и ₽), а в плане ни у кого такой работы не было.</div>'
      +(ps.length?'':'<div class="empty">На '+dmy(S.d.date)+' в табеле никого нет — добавьте людей кнопкой «＋ Человек».</div>')
      +(S.pr?'<div class="cb-ph"><b>План на '+ruD(S.d.date)+'</b> ('+WD[new Date(S.d.date+'T00:00:00').getDay()]+') · '+ps.length+' чел · занято '+n1(tot/60)+' из '+n1(ps.length*cap)+' ч</div>':'')
    var wcls='cb-wrap'+(S.pr?' pr':(narrow()?' tbl-wrap':' tbl-wrap fill'));
    var inner='<div class="cb'+(S.pr||isDet()?' det':'')+(S.clip&&!S.pr?' paste':'')+'" style="--cb-hours:'+sc.hours+(S.nameW&&!narrow()?';--cb-name:'+S.nameW+'px':'')+'">'
      +'<div class="cb-head"><div class="cb-name cb-corner"><b>'+ps.length+' чел</b>'+(noRep.length?'<span class="cb-nrc" title="нет наряда за этот день: '+esc(noRep.join(', '))+'"><i class="cb-nr"></i>'+noRep.length+'</span>':'')+'<span class="cb-ld">'+n1(tot/60)+'<i>/'+n1(ps.length*cap)+' ч</i></span></div>'
      +'<div class="cb-lane cb-hours"><button class="cb-add l" title="добавить час раньше" data-add="l">＋</button>'+hours+'<button class="cb-add r" title="добавить час позже" data-add="r">＋</button></div></div>'
      +ps.map(function(p){ return rowHtml(p,sc); }).join('')+now+'</div>';
    // печать: блок станка на шкале узкий (10–30 минут) — его детали и штуки печатаем строкой под доской, чтобы на листе читались целиком
    var mpr=''; if(S.pr) ps.forEach(function(p){ p.tasks.forEach(function(t){ if(isM(t)&&t.timed&&!t.unplanned) mpr+='<div>⚙ <b>'+esc(p.name)+'</b> · '+hm(t.start)+'–'+hm(t.start+t.dur)+' · '+esc(t.op)+' на станке: '+esc((t.items.length>1?'':t.items[0].detail+' ')+mList(t,1))+' шт · '+(t.mins>0?'на станке '+t.mins:t.dur)+' мин</div>'; }); });
    var bot=zoomBtn()+'<div class="cb-foot">'+(mpr?'<div class="cb-mpr">'+mpr+'</div>':'')+'<span class="cb-legend" id="cbLegend">'+legend+'<span class="cb-lg free">текстом</span>'+(ps.some(function(p){ return (p.extra&&p.extra.length)||p.tasks.some(function(t){ return t.unplanned; }); })?'<span class="cb-lm"><i class="cb-xpi">вне плана</i>сдано нарядом, в плане не было — нажмите, чтобы открыть</span>':'')+(S.d.date<=S.d.today?['no','part','chk','done','nack'].map(function(k){ return (k==='no'&&S.d.date===S.d.today)?'':'<span class="cb-lm">'+glyph({ k:k, pct:40 })+GT[k]+'</span>'; }).join(''):'')+(noRep.length?'<span class="cb-nrc"><i class="cb-nr"></i>нет наряда</span>':'')+(S.pr&&S.prChN?'<span class="cb-chl"><i class="cb-ch k0">А</i><i class="cb-ch k0">А</i> — одинаковый кружок: одна деталь идёт по операциям</span>':'')+'</span><span class="cb-chain" id="cbChain" hidden></span></div>';
    // Окно прокрутки доски не пересоздаём (владелец 29.11.2026: после любой правки экран прыгал в начало): меняем только содержимое —
    // браузер сам держит прокрутку. Целиком собираем только в первый раз; сменился вид окна (печать, телефон) — его высота заново.
    var tp=$('cbTop'), bt=$('cbBot');
    if(sc0&&tp&&bt&&sc0.parentNode===S.el){ tp.innerHTML=top; if(sc0.className!==wcls){ sc0.className=wcls; sc0.style.maxHeight=''; } sc0.innerHTML=inner; bt.innerHTML=bot; }
    else S.el.innerHTML='<div id="cbTop">'+top+'</div><div class="'+wcls+'" id="cbWrap">'+inner+'</div><div id="cbBot">'+bot+'</div>';
    S.over=null; hideTip();
    if(S.pr) fitPrint(); else { fitNames(); fitShort(); fitRows(); applyZoom(); }
    drawActions(); fitBox();
    // высоту окна доски (.tbl-wrap.fill) ставит tw-theme.js через 30 мс после правки DOM; без неё окно не прокручивается,
    // и возврат прокрутки падал в 0 — при чужой правке (опрос раз в 3 с) экран прыгал в начало (владелец 29.11.2026). Ставим сразу.
    // и ещё раз возвращаем прокрутку чуть позже — если браузер (Safari, окно в фоне) поджал её, пока шла домерка, а человек сам за это время не крутил.
    var w=$('cbWrap');
    if(window.twFitTables) try{ twFitTables(); }catch(e){}
    if(keep){ w.scrollLeft=keep.x; w.scrollTop=keep.y; }
    S.el.style.minHeight=''; if(window.pageYOffset!==py) window.scrollTo(0,py);
    S.lastX=w.scrollLeft; S.lastY=w.scrollTop;
    // сбросило в начало — вернуть; не в начале — значит на месте или человек уже прокрутил сам
    if(keep&&(keep.y>0||py>0)) setTimeout(function(){ var x=$('cbWrap'); if(x!==w) return;
      if(keep.y>0&&x.scrollTop===0){ x.scrollTop=keep.y; x.scrollLeft=keep.x; S.lastX=x.scrollLeft; S.lastY=x.scrollTop; stick(); }
      if(py>0&&window.pageYOffset===0) window.scrollTo(0,py); },120);
    // день открыли заново — сразу к линии «сейчас»; при перерисовке — только если экран давно не трогали
    follow(!keep); stick();
    if(window.twFit) try{ twFit(); }catch(e){}
  }
  /* ── телефон (владелец 27.11.2026): доска занимает остаток экрана и прокручивается внутри — шкала часов и имена всегда на месте;
     линия «сейчас» двигается раз в полминуты, и доска идёт за ней, если экран не трогали полторы минуты (иначе того, кто смотрит план
     на вечер, отбрасывало бы назад). Линия стоит на трети видимой шкалы: немного прошедшего и больше предстоящего. ── */
  var FOLLOW_MS=90000;
  function nowFrac(sc){ if(!S.d||S.d.date!==S.d.today) return -1; var m=mskNow(); return (m>sc.from&&m<sc.to)?(m-sc.from)/sc.span:-1; }
  function nowLeft(f){ return 'calc(var(--cb-name) + (100% - var(--cb-name)) * '+f.toFixed(4)+')'; }
  function fitBox(){
    var w=$('cbWrap'); if(!w||S.pr||!narrow()) return;
    w.style.maxHeight='none';
    // что под доской (легенда, поля страницы) от её высоты не зависит
    var r=w.getBoundingClientRect(), below=Math.min(120,Math.max(8,Math.round(document.body.getBoundingClientRect().bottom-r.bottom)));
    w.style.maxHeight=Math.max(240,window.innerHeight-(r.top+window.pageYOffset)-below)+'px';
  }
  function follow(force){
    var w=$('cbWrap'), cb=w&&w.querySelector('.cb'), nm=cb&&cb.querySelector('.cb-name'); if(!nm||S.pr||!narrow()) return;
    touched(w);
    var sc=scale(), f=nowFrac(sc); if(f<0||(!force&&Date.now()-S.actAt<FOLLOW_MS)) return;
    // вечером, когда работа дня уже кончилась (владелец 30.11.2026: на телефоне пустой экран после смены), — к концу работы:
    // последние часы работы видны целиком, линия «сейчас» — за правым краем
    var end=cfg().to, at=0.33; people().forEach(function(p){ p.tasks.forEach(function(t){ end=Math.max(end,t.start+t.dur); }); });
    if(mskNow()>end){ f=(end-sc.from)/sc.span; at=0.9; }
    // размеры доски — без масштаба, прокрутка окна — с ним (CSS zoom)
    var name=nm.offsetWidth, z=S.z||1;
    w.scrollLeft=Math.max(0,Math.round(z*(cb.offsetWidth-name)*f-(w.clientWidth-z*name)*at)); S.lastX=w.scrollLeft; stick();
  }
  function nowTick(){
    if(!idle()) return;
    var f=nowFrac(scale()), ln=S.el.querySelector('.cb-now');
    // линия появилась (началась смена) или ушла за край шкалы — перерисовать; иначе просто сдвинуть
    if((f>=0)!==!!ln){ draw(); return; }
    if(ln) ln.style.left=nowLeft(f);
    follow();
  }
  // работа началась левее видимой шкалы — её текст едет за левым краем доски: иначе там, где доска стоит на «сейчас»,
  // от идущих работ видны одни цветные полосы без подписи. Сдвиг — transform: переносы текста и высоты строк не меняются.
  function stick(){
    var w=$('cbWrap'); S.stickT=0; if(!w||S.pr) return;
    var x=w.scrollLeft/(S.z||1), bl=w.querySelectorAll('.cb-row .cb-blk'), v=[], i;
    for(i=0;i<bl.length;i++){ var d=x-bl[i].offsetLeft; v.push(d>0?Math.min(d,Math.max(0,bl[i].offsetWidth-48)):0); }
    for(i=0;i<bl.length;i++) if((bl[i]._sx||0)!==v[i]){ bl[i]._sx=v[i]; bl[i].style.setProperty('--sx',v[i]+'px'); }
  }
  // своя прокрутка и касания — «экран трогали»; прокрутку, которую поставили сами (возврат после перерисовки, шаг за линией), не считаем
  function onScroll(e){
    hideTip(); var w=$('cbWrap'); if(!w||e.target!==w) return;
    // не rAF: в скрытом iframe оболочки он не срабатывает, и метка «уже запланировано» осталась бы навсегда
    if(!S.stickT) S.stickT=setTimeout(stick,16);
    touched(w);
  }
  // событие прокрутки приходит не всегда (страница в фоне не рисует кадры) — поэтому то же сравнение делаем перед перерисовкой и перед шагом за линией
  function touched(w){
    if(Math.abs(w.scrollLeft-S.lastX)>1||Math.abs(w.scrollTop-S.lastY)>1) S.actAt=Date.now();
    S.lastX=w.scrollLeft; S.lastY=w.scrollTop;
  }
  // колонка имён — по самому длинному имени: фамилии должны читаться целиком (на телефоне колонка узкая, имя — в подсказке)
  function fitNames(){
    var cb=S.el.querySelector('.cb'); if(!cb||window.innerWidth<=640) return;
    var nm=cb.querySelectorAll('.cb-row .cb-nm'), over=0, i;
    for(i=0;i<nm.length;i++) over=Math.max(over,nm[i].scrollWidth-nm[i].clientWidth);
    if(over<=0) return;
    S.nameW=Math.min(360,cb.querySelector('.cb-row .cb-name').offsetWidth+over+4); cb.style.setProperty('--cb-name',S.nameW+'px');
  }
  // узкий блок — короткое название операции: в компактном виде — если строка не помещается, в подробном — если блок уже ~1,5 часа,
  // чтобы длинное слово не рвалось по буквам
  function fitShort(){
    var cb=S.el.querySelector('.cb'); if(!cb) return;
    var det=cb.classList.contains('det'), bl=cb.querySelectorAll('.cb-row .cb-blk'), i;
    for(i=0;i<bl.length;i++){ var b=bl[i], t=b.querySelector('.cb-t');
      // на листе совсем узкий блок (четверть часа) текст не переносит — иначе он встаёт столбиком по букве и раздувает строку на пол-листа
      if(S.pr){ if(b.clientWidth<70) b.classList.add('nar'); else b.classList.remove('nar'); }
      // подробный вид на экране: блок уже 56 px текст не переносит — остаются знак, начало названия и количество (целиком — по нажатию или наведению)
      if(det&&!S.pr&&b.clientWidth<56) b.classList.add('tiny'); else b.classList.remove('tiny');
      if(!t||!b.querySelector('.cb-os')) continue;
      b.classList.remove('short');
      if(det?b.clientWidth<150:t.scrollWidth>t.clientWidth+1) b.classList.add('short'); }
  }
  // подробный вид: строка человека — по самому высокому блоку (текст перенесён), но не выше шести строк текста
  function fitRows(){
    var cb=S.el.querySelector('.cb.det'); if(!cb) return;
    var rows=cb.querySelectorAll('.cb-row'), i, j;
    // у строки с параллельной работой сверху полоса высотой --cb-ov: обычные блоки стоят под ней
    var ovH=parseFloat(getComputedStyle(cb).getPropertyValue('--cb-ov'))||20;
    for(i=0;i<rows.length;i++){ var bl=rows[i].querySelectorAll('.cb-blk:not(.ov)'), h=0, ov=rows[i].classList.contains('hasov')?ovH:0; rows[i].style.height='';
      for(j=0;j<bl.length;j++) h=Math.max(h,bl[j].scrollHeight+8+ov);
      if(h>rows[i].offsetHeight) rows[i].style.height=Math.min(h,(S.pr?S.prCap:140)+ov)+'px'; }
  }
  /* ── печать (владелец 23.11.2026): подробный вид на один альбомный лист A4, во всю ширину ──
     Экранная раскладка на лист не годится: высоты строк и колонка имён посчитаны под ширину окна. Перед печатью доска перерисовывается
     под лист: ширина в пикселях задана явно (на экране и на бумаге раскладка одна и та же), масштаб подбирается так, чтобы всё встало
     на одну страницу. Лист A4 поперёк с полями 8 мм (@page в planning.html) — 281 × 194 мм ≈ 1062 × 733 px; берём с запасом. */
  var PAGE_W=1050, PAGE_H=716, WD=['вс','пн','вт','ср','чт','пт','сб'];
  function fitPrint(){
    var wrap=$('cbWrap'), cb=wrap&&wrap.querySelector('.cb'); if(!cb) return;
    var ph=S.el.querySelector('.cb-ph'), ft=S.el.querySelector('.cb-foot'), i, j;
    // колонка имён — ровно по тексту: сжимаем, чтобы scrollWidth показал настоящую ширину имени, а не растянутую ячейку
    cb.style.setProperty('--cb-name','40px');
    var ns=cb.querySelectorAll('.cb-name'), need=0;
    for(i=0;i<ns.length;i++){ var w=0, ch=ns[i].children; for(j=0;j<ch.length;j++) w+=ch[j].scrollWidth; need=Math.max(need,w); }
    cb.style.setProperty('--cb-name',(Math.ceil(need*1.06)+34)+'px');   // +6 %: на бумаге значок смены и буквы чуть шире, чем на экране
    var avail=PAGE_H-(ph?ph.offsetHeight:0)-(ft?ft.offsetHeight:0)-12;
    // Высоты строк меряем на доске чуть уже листа (−3 %), а печатаем во всю ширину: на бумаге буквы ложатся не точь-в-точь как на экране,
    // и строка, вставшая впритык, переносилась — текст блока обрезался снизу. С запасом перенос на бумаге может только исчезнуть.
    // раскладка при масштабе z: доска шириной лист ÷ z, строки — по тексту, но не выше cap (девять строк текста: один блок с длинным
    // примечанием в получасе не должен мельчить весь лист); возвращает высоту на бумаге
    var lay=function(z,cap){ S.prCap=cap||CAP; cb.style.width=Math.floor(PAGE_W/z*0.97)+'px'; fitShort(); fitRows(); return cb.offsetHeight*z; };
    // 1) самый крупный масштаб, при котором весь текст на одном листе; мельче Z0 не уменьшаем — шрифт 11 px × 0,66 ≈ 5,5 пт, дальше не прочесть;
    // 2) не встало и при Z0 — подрезаем самые высокие строки (текст перегруженных блоков), а не мельчим всё;
    // 3) людей столько, что не встаёт и так, — дожимаем масштабом: лист всё равно один.
    var Z0=0.66, CAP=120, z=1, cap=CAP, lo, hi, m;
    if(lay(1)>avail){
      if(lay(Z0)<=avail){ lo=Z0; hi=1; for(i=0;i<7;i++){ m=(lo+hi)/2; if(lay(m)<=avail) lo=m; else hi=m; } z=lo; }
      else { z=Z0; lo=30; hi=CAP; for(i=0;i<8;i++){ m=Math.round((lo+hi)/2); if(lay(z,m)<=avail) lo=m; else hi=m; } cap=lo; }
    }
    var h=lay(z,cap);
    if(h>avail){ z=z*avail/h; h=lay(z,cap); }
    cb.style.width=Math.floor(PAGE_W/z)+'px';
    cb.style.transformOrigin='0 0'; cb.style.transform='scale('+z+')';
    wrap.style.width=PAGE_W+'px'; wrap.style.height=Math.ceil(h)+'px';
  }
  // цепочки на листе (владелец 23.11.2026): на экране цепочку детали показывает наведение, на бумаге его нет. Блоки одной детали одного заказа,
  // у которых в этот день стоят разные операции, получают один кружок — буква и цвет на деталь. Одиночные блоки — без метки.
  // Номер шага и «!» убраны по его же слову: порядок виден по времени, на листе нужна только связь.
  var CH='АБВГДЕЖИКЛМНПРСТУФХЦЧШЭЮЯ';
  function printChains(){
    var g={}, keys=[], n=0; S.prCh={}; S.prChN=0;
    people().forEach(function(p){ p.tasks.forEach(function(t){
      if(!t.op||!t.detail) return; var r=refOf(t); if(!r) return;
      var k=lc(t.order+'|'+t.detail); if(!g[k]){ g[k]=[]; keys.push(k); } g[k].push({ t:t, r:r }); }); });
    // один кружок — работы, связанные одним путём: стойки под лак и под белый без общей операции в этот день получают разные буквы
    var sets=[]; keys.forEach(function(k){ var left=g[k].slice();
      while(left.length){ var s=[left.shift()], i, j; for(i=0;i<s.length;i++) for(j=left.length-1;j>=0;j--) if(left[j].r===s[i].r||linked(left[j].r,s[i].r)||linked(s[i].r,left[j].r)) s.push(left.splice(j,1)[0]); sets.push(s); } });
    sets.forEach(function(l){
      if(!l.some(function(x){ return x.r!==l[0].r; })) return;
      var ltr=CH.charAt(n%CH.length), ci=n%10; n++;
      l.forEach(function(x){ S.prCh[x.t.id]={ tag:ltr, k:ci }; });
    });
    S.prChN=n;
  }
  function printOn(){
    if(S.pr||!S.d||!S.el||!S.el.querySelector('.cb')) return;
    closeDlg(); unrelate(); S.pr=1; document.documentElement.classList.add('cb-printing'); draw();
  }
  function printOff(){ if(!S.pr) return; S.pr=0; document.documentElement.classList.remove('cb-printing'); draw(); }
  // кнопка 🖨 и Ctrl+P ведут в одно место: раскладка под лист ставится до печати и снимается после
  function print(){ printOn(); window.print(); }

  // наведение (владелец 22.11.2026): текст помещается — ничего не происходит; не помещается — блок «раскрывается» на месте,
  // в своём цвете, и показывает текст целиком. Раскрытая копия мышь не перехватывает: блок под ней по-прежнему тянется и щёлкается.
  function clipped(blk){
    if(blk.classList.contains('short')) return true;   // название сокращено — при наведении показываем полное
    if(blk.scrollHeight>blk.clientHeight+6) return true;   // пара пикселей межстрочного запаса — не «не поместилось»
    var p=blk.querySelectorAll('.cb-t, .cb-sx');
    for(var i=0;i<p.length;i++) if(p[i].scrollWidth>p[i].clientWidth+1||p[i].scrollHeight>p[i].clientHeight+1) return true;   // обрезано по ширине или по числу строк
    return false;
  }
  function showTip(blk){
    hideTip(); if(!clipped(blk)) return;
    var r=blk.getBoundingClientRect(), el=S.tip=blk.cloneNode(true);
    el.removeAttribute('data-id'); el.className=blk.className.replace(/\b(rel|drag|saving|late|before|after|short|ov)\b/g,'')+' pop';
    el.style.cssText='left:0;top:0;min-width:'+Math.round(r.width)+'px;min-height:'+Math.round(r.height)+'px';
    document.body.appendChild(el);
    var w=el.offsetWidth, h=el.offsetHeight;
    el.style.left=Math.max(8,Math.min(r.left,window.innerWidth-w-8))+'px';
    // внизу доски раскрываемся вверх: под доской — строка с цепочкой детали, её нельзя закрывать
    var wb=$('cbWrap'), bottom=wb?wb.getBoundingClientRect().bottom:window.innerHeight, top=r.top+h>bottom?r.bottom-h:r.top;
    el.style.top=Math.max(8,Math.min(top,window.innerHeight-h-8))+'px';
  }
  function hideTip(){ if(S.tip&&S.tip.parentNode) S.tip.parentNode.removeChild(S.tip); S.tip=null; }
  function drawMsg(){ var m=$('cbMsg'); if(m) m.innerHTML=msgHtml(); }

  /* ── буфер: скопировать блок и вставить в другое место — другому человеку, на другое время или другой день (владелец 23.11.2026) ──
     Буфер живёт, пока его не убрали (Esc или «убрать»): одну работу можно вставить несколько раз. Копия — новый блок: та же работа, количество, длина, примечание. */
  function clipLabel(c){ return c.op?(c.op+(dName(c)?' · '+dName(c):'')+(mMany(c)?'':' · '+qtyS(c.qty)+' шт')+(c.colour?', '+colN(c.colour):'')):c.title; }
  function msgHtml(){
    if(!S.clip) return S.msg;
    return '<span class="cb-clip">📋 Скопировано: <b>'+esc(clipLabel(S.clip))+'</b> — '+(narrow()?'нажмите на место в строке, куда вставить':'щёлкните по месту в строке, куда вставить (или Ctrl+V под курсором)')
      +' · <a href="javascript:void(0)" onclick="twCrewBoard._clipOff()">убрать</a></span>'+(S.msg?' · '+S.msg:'');
  }
  function copyBlk(id){
    var f=taskBy(id); if(!f) return; var t=f.t;
    S.clip={ op:t.op, detail:t.detail, order:t.order, eq:t.eq, model:t.model, rate:t.rate, qty:t.qty, title:t.title, dur:t.dur, manual:t.manual, ov:!!t.ov, colour:t.colour, src:t.src, srcPer:t.srcPer, items:isM(t)?mItems(t):null };
    S.msg=''; draw();
  }
  // детали блока станка — как их ждёт сервер (crewtask, patch.items); withId — те же строки блока, без id — новый блок
  function mItems(t,withId){ return t.items.map(function(x){ var o={ detail:x.detail, order:x.order, eq:x.eq, qty:x.qty, rate:x.rate, colourId:colId(x) }; if(withId) o.id=x.id; return o; }); }
  function clipOff(){ if(!S.clip) return; S.clip=null; draw(); }
  function pasteAt(name,start){
    var c=S.clip; if(!c||!person(name)) return;
    var pt=c.op?{ op:c.op, detail:c.detail, order:c.order, eq:c.eq, model:c.model, rate:c.rate, qty:c.qty, title:c.title, colourId:colId(c), src:c.src, srcPer:c.srcPer }:{ title:c.title };
    if(c.items) pt={ op:c.op, items:c.items, title:c.title };
    pt.start=start; pt.dur=c.dur; pt.manual=c.manual; if(c.ov) pt.ov=true;
    remember(); send({ vapi:'crewtask', date:S.date, worker:name, patch:JSON.stringify(pt) },function(r){ merge(r.rows); });
  }
  // Ctrl+V — туда, где сейчас курсор
  function pasteAtPointer(){
    var e0=S.pt&&document.elementFromPoint(S.pt.x,S.pt.y), lane=e0&&closest(e0,'cb-lane');
    if(!lane||lane.classList.contains('cb-hours')||!S.el.contains(lane)){ say('Наведите курсор на строку человека, куда вставить, и нажмите Ctrl+V — или просто щёлкните по месту',1); return; }
    pasteAt(lane.getAttribute('data-w'),minAt(lane,S.pt.x,scale()));
  }
  function drawActions(){
    var a=S.o.actions; if(!a) return;
    // поиска человека нет (владелец 30.11.2026: список небольшой, все видны) — место отдано доске
    // на телефоне кнопки короткие и без печати — доска должна начинаться как можно выше
    // телефон лёжа — те же короткие кнопки: вся строка (меню, дата, «план / сделано», кнопки) должна уместиться в одну
    var n=narrow()||low(), det=isDet();
    // вид (владелец 29.11.2026: «▤» был непонятен и незаметен): две подписанные половинки, выбранная подсвечена; на телефоне — в углу рядом с лупой
    a.innerHTML=(n?'':viewSeg(det))
      +'<button class="sec sm" onclick="twCrewBoard.addPerson()" title="добавить человека на этот день">'+(n?'＋👤':'＋ Человек')+'</button>'
      +'<button class="sec sm" onclick="twCrewBoard.carry()" title="показать, что не доделали в прошлый раз, и выбрать, что перенести на этот день'+(S.carryN?': '+S.carryN+(S.carryFrom?' — с '+dmy(S.carryFrom):''):'')+'">'+(n?'↪':'↪ Недоделанное')+(S.carryN?'<b class="cb-cn">'+S.carryN+'</b>':'')+'</button>'
      +'<button class="sec sm" onclick="twCrewBoard.sendAll()" title="задания в Telegram: выбрать, кому отправить">'+(n?'📨':'📨 Разослать')+'</button>'
      +(S.d&&S.d.can&&S.d.can.approve?'<a class="btn sec sm" href="accept.html" title="всё поданное, что ждёт приёмки: по участку и детали">'+(n?'✅':'✅ Приёмка')+'</a>':'')
      +(n?'':'<button class="sec sm" onclick="twCrewBoard.print()" title="печать: подробный вид на один альбомный лист A4">🖨</button>')
      +'<button class="sec sm" onclick="twCrewBoard.undo()"'+(S.undo.length?'':' disabled')+' title="отменить последнее действие (Ctrl+Z)">↶</button>'
      +(n?'':'<button class="sec sm" onclick="twCrewBoard._help()" title="как пользоваться доской">?</button>');
  }

  /* ── отмена: снимок дня до действия; вернуть = привести день к снимку ── */
  function snapshot(){ return JSON.stringify({ date:S.date, people:people().map(function(p){ return { name:p.name, tasks:p.tasks }; }) }); }
  function remember(){ S.gh=null; S.undo.push(snapshot()); if(S.undo.length>30) S.undo.shift(); drawActions(); }
  function undo(){
    var raw=S.undo.pop(); S.gh=null; drawActions(); if(!raw) return;
    var b=JSON.parse(raw); if(b.date!==S.date) return;
    // пока идёт отмена, чужие правки не подтягиваем: промежуточное состояние дня приняли бы за чужую правку
    S.busy++; S.rev++;
    var was={}, wasItem={}, layout=[], jobs=[];
    b.people.forEach(function(p){ p.tasks.forEach(function(t){ was[t.id]={ name:p.name, t:t }; if(t.timed) layout.push({ id:t.id, start:t.start, dur:t.dur });
      if(isM(t)) t.items.forEach(function(x){ wasItem[x.id]=1; }); }); });
    var nowIds={};
    people().forEach(function(p){ p.tasks.forEach(function(t){
      nowIds[t.id]=1; var w=was[t.id];
      // деталь блока станка, разложенного «руками», — не новая работа: её вернёт в блок правка его первой строки (items с id)
      if(!w){ if(!wasItem[t.id]) jobs.push({ vapi:'crewtaskdel', date:S.date, id:t.id }); return; }
      var o=w.t;
      // работу блока могли заменить (другая деталь, операция, заказ) — возвращаем и её
      var swapped=o.op!==t.op||o.detail!==t.detail||o.order!==t.order||o.model!==t.model, recol=!isM(o)&&colId(o)!==colId(t);
      // блок станка: список деталей и их количества возвращаются целиком
      var mi=isM(o)&&JSON.stringify(mItems(o))!==JSON.stringify(isM(t)?mItems(t):[]);
      if(w.name!==p.name||o.start!==t.start||o.dur!==t.dur||o.qty!==t.qty||o.title!==t.title||o.manual!==t.manual||!!o.ov!==!!t.ov||swapped||mi||recol){
        var pt={ to:w.name, start:o.start, dur:o.dur, manual:o.manual, qty:o.qty, title:o.title, ov:!!o.ov };
        // у блока станка количество — по деталям (items), длина всегда своя: общие qty и manual не шлём
        if(isM(o)){ delete pt.qty; delete pt.manual; }
        if(mi) pt.items=mItems(o,1);
        else if(isM(t)&&!isM(o)) pt.machine=0;
        else if(swapped&&o.op){ pt.op=o.op; pt.detail=o.detail; pt.order=o.order; pt.eq=o.eq; pt.model=o.model; pt.rate=o.rate; }
        if(recol&&o.op) pt.colourId=colId(o);
        if((o.src||'')!==(t.src||'')||o.srcPer!==t.srcPer){ pt.src=o.src||''; pt.srcPer=o.srcPer; }
        jobs.push({ vapi:'crewtask', date:S.date, id:t.id, worker:w.name, patch:JSON.stringify(pt), layout:JSON.stringify(layout) });
      }
    }); });
    Object.keys(was).forEach(function(id){ if(nowIds[id]) return; var w=was[id], o=w.t;   // удалённый блок возвращается новым (id другой)
      jobs.push({ vapi:'crewtask', date:S.date, worker:w.name, patch:JSON.stringify(isM(o)?{ op:o.op, items:mItems(o), title:o.title, start:o.start, dur:o.dur }
        :{ op:o.op, detail:o.detail, order:o.order, eq:o.eq, model:o.model, rate:o.rate, qty:o.qty, title:o.title, start:o.start, dur:o.dur, manual:o.manual, ov:!!o.ov, colourId:o.op?colId(o):undefined, src:o.src, srcPer:o.srcPer }), layout:JSON.stringify(layout) }); });
    var names=b.people.map(function(p){ return p.name; }), cur=people().map(function(p){ return p.name; });
    if(names.join('|')!==cur.join('|')) jobs.push({ vapi:'crewsort', date:S.date, names:JSON.stringify(names) });
    (function next(){ var j=jobs.shift(); if(!j){ load(true).then(function(){ S.busy--; say('Отменено'); }); return; } S.o.post(j).then(next,next); })();
  }

  /* ── мышь: перетаскивание блока, растягивание, перестановка людей; щелчок — окно ── */
  function minAt(lane,x,sc){ var r=lane.getBoundingClientRect(), c=cfg(); return Math.round((sc.from+(x-r.left)/r.width*sc.span)/c.snap)*c.snap; }
  // натянули на другую работу человека — блок станет параллельным (владелец 29.11.2026).
  // ponytail: «натянули» — перекрытие больше шага сетки или от половины блока; на шаг внахлёст — это неточность руки, сосед просто сдвинется
  // владелец 01.12.2026: параллельным бывает только раскрой на ЧПУ (станок режет сам) — любой другой блок встаёт в общую очередь и сдвигает соседей
  function parAt(to,id,start,dur){ var tp=person(to), lap=0, c=cfg(), me=taskBy(id);
    if(!me||!me.t.cnc) return false;
    if(tp) tp.tasks.forEach(function(x){ if(x.id===id||x.ov||x.unplanned) return; lap=Math.max(lap,Math.min(start+dur,x.start+x.dur)-Math.max(start,x.start)); });
    return lap>c.snap||lap>=dur/2; }
  // куда блок встанет на самом деле — тот же расчёт, что у сервера (packRow): блоки строки не пересекаются, кто начался раньше, тот стоит,
  // при равном начале первым — перенесённый; параллельные — своя очередь. push — сколько работ человека сдвинется вправо
  function landing(to,id,start,dur,par){
    var p=person(to), ts=[], cur=[0,0,0], res={ start:start, push:0 }, me=taskBy(id), un=!!(me&&me.t.unplanned);
    if(p) p.tasks.forEach(function(x){ if(x.id!==id) ts.push({ s:x.start, d:x.dur, q:x.ov?1:(x.unplanned?2:0) }); });
    ts.push({ s:start, d:dur, q:un?2:(par?1:0), me:1 });
    ts.sort(function(a,b){ return a.s-b.s||(b.me?1:0)-(a.me?1:0); });
    ts.forEach(function(x){ var s=Math.max(x.s,cur[x.q]); cur[x.q]=s+x.d; if(x.me) res.start=s; else if(s!==x.s) res.push++; });
    return res;
  }
  // владелец 30.11.2026: «не словить, куда перетягивается» — пока блок тянут, видно, где он встанет: пунктирное место в строке,
  // линии начала и конца через всю доску, время начала на шкале часов и подпись у курсора (кому, с какого по какое время, что сдвинется)
  function tipAt(txt,x,y){
    var f=S.lpF||(S.lpF=document.createElement('div')); f.className='cb-lpf'; if(!f.parentNode) document.body.appendChild(f);
    f.textContent=txt; f.style.left=Math.max(8,Math.min(window.innerWidth-f.offsetWidth-8,x-60))+'px'; f.style.top=Math.max(8,y-64)+'px';
  }
  function dropShow(lane,id,start,dur,par,x,y,lbl){
    var sc=scale(), cb=S.el.querySelector('.cb'), hr=cb&&cb.querySelector('.cb-hours'), to=lane.getAttribute('data-w'), L=landing(to,id,start,dur,par);
    if(!cb||!hr) return;
    var sl=S.slot||(S.slot=document.createElement('div')); sl.className='cb-slot'+(par?' ov':'');
    sl.style.left=((L.start-sc.from)/sc.span*100).toFixed(3)+'%'; sl.style.width=(dur/sc.span*100).toFixed(3)+'%'; if(sl.parentNode!==lane) lane.appendChild(sl);
    if(!S.guides||S.guides[0].parentNode!==cb) S.guides=[0,1].map(function(){ var g=document.createElement('i'); g.className='cb-guide'; cb.appendChild(g); return g; });
    var f0=Math.max(0,(L.start-sc.from)/sc.span), f1=Math.min(1,(L.start+dur-sc.from)/sc.span);
    S.guides[0].style.left=nowLeft(f0); S.guides[1].style.left=nowLeft(f1);
    var gt=S.gt||(S.gt=document.createElement('span')); gt.className='cb-gt'; gt.textContent=hm(L.start); gt.style.left=(f0*100).toFixed(3)+'%'; if(gt.parentNode!==hr) hr.appendChild(gt);
    tipAt((lbl||shortName(to))+' · '+hm(L.start)+'–'+hm(L.start+dur)+(par?' · параллельно':'')+(L.start!==start?' · после соседней работы':'')+(L.push?' · сдвинет '+L.push:''),x,y);
  }
  function dropHide(){
    [S.slot,S.gt,S.lpF].concat(S.guides||[]).forEach(function(e){ if(e&&e.parentNode) e.parentNode.removeChild(e); });
    var rows=S.el?S.el.querySelectorAll('.cb-row.drop'):[]; for(var i=0;i<rows.length;i++) rows[i].classList.remove('drop');
  }
  function onDown(e){
    S.touch=(e.pointerType==='touch'); S.actAt=Date.now(); hideTip(); unrelate(); S.over=null;
    if(S.touch||e.button||S.dlg) return;
    var t=e.target, add=t.getAttribute&&t.getAttribute('data-add'); if(add||closest(t,'cb-xp')||closest(t,'cb-gh')) return;
    var grip=closest(t,'cb-grip'), blk=closest(t,'cb-blk'), lane=closest(t,'cb-lane'), sc=scale();
    if(grip){ var row=closest(grip,'cb-row'); S.drag={ mode:'row', el:row, y0:e.clientY, moved:false }; row.classList.add('drag'); }
    else if(blk){
      var f=taskBy(blk.getAttribute('data-id')); if(!f) return;
      S.drag={ mode:t.classList.contains('cb-rz')?'rz':(t.classList.contains('cb-rv')?'sv':'mv'), el:blk, id:f.t.id, task:f.t, names:[], x0:e.clientX, y0:e.clientY, moved:false, start:f.t.start, dur:f.t.dur, s0:f.t.start, d0:f.t.dur,
        from:f.p.name, to:f.p.name, w:lane.getBoundingClientRect().width, sc:sc };
    } else if(lane&&!lane.classList.contains('cb-hours')) S.drag={ mode:'new', lane:lane, x0:e.clientX, y0:e.clientY, moved:false, sc:sc };
    else return;
    e.preventDefault();
    window.addEventListener('pointermove',onMove); window.addEventListener('pointerup',onUp);
  }
  function onMove(e){
    var g=S.drag; if(!g) return;
    var dx=e.clientX-g.x0, dy=e.clientY-g.y0;
    if(!g.moved){ if(Math.abs(dx)<4&&Math.abs(dy)<4) return; g.moved=true; if(g.el) g.el.classList.add('drag'); }
    var c=cfg();
    if(g.mode==='row'){
      var rows=S.el.querySelectorAll('.cb-row'), i, put=null;
      for(i=0;i<rows.length;i++){ if(rows[i]===g.el) continue; var r=rows[i].getBoundingClientRect(); if(e.clientY<r.top+r.height/2){ put=rows[i]; break; } }
      var par=g.el.parentNode, nowLine=par.querySelector('.cb-now');
      if(put){ if(put.previousSibling!==g.el) par.insertBefore(g.el,put); } else par.insertBefore(g.el,nowLine);
      return;
    }
    if(g.mode==='new') return;
    if(g.mode==='sv'){
      // тянем нижний край по вертикали: работа делится между всеми строками от своей до той, где курсор
      var ls=S.el.querySelectorAll('.cb-row .cb-lane'), at=-1, own=-1, j;
      for(j=0;j<ls.length;j++){ var b=ls[j].getBoundingClientRect(); if(ls[j]===g.el.parentNode) own=j; if(e.clientY>=b.top&&e.clientY<b.bottom) at=j; }
      if(at<0) at=(e.clientY<ls[0].getBoundingClientRect().top)?0:ls.length-1;
      var old=S.el.querySelectorAll('.cb-blk.ghost'); for(j=0;j<old.length;j++) old[j].parentNode.removeChild(old[j]);
      g.names=[]; for(j=Math.min(own,at);j<=Math.max(own,at);j++) if(j!==own) g.names.push(ls[j].getAttribute('data-w'));
      var n=g.names.length+1, sh=shareOf(g.task,n), t0=g.task, lbl=g.el.querySelector('.cb-sx, .cb-t2');
      g.bad=sh.bad; g.el.style.width=((n>1?sh.dur:t0.dur)/g.sc.span*100)+'%';
      if(lbl){ if(g.txt==null) g.txt=lbl.textContent; lbl.textContent=n>1?(sh.bad?(qtyS(t0.qty)+' шт на '+n+' чел. не делится'):('на '+n+' чел.'+(t0.op?' · по '+qtyS(sh.qty)+' шт':'')+' · '+durS(sh.dur))):g.txt; }
      if(n>1&&!sh.bad) for(j=Math.min(own,at);j<=Math.max(own,at);j++){ if(j===own) continue;
        var gh=g.el.cloneNode(true); gh.classList.add('ghost'); gh.classList.remove('drag'); gh.removeAttribute('data-id'); ls[j].appendChild(gh); }
      return;
    }
    var dm=Math.round(dx/g.w*g.sc.span/c.snap)*c.snap;
    if(g.mode==='rz'){ g.dur=Math.max(c.snap,g.d0+dm); g.el.style.width=(g.dur/g.sc.span*100)+'%'; var s=g.el.querySelector('.cb-sx, .cb-t2'); if(s&&!g.lbl) g.lbl=s; if(g.lbl) g.lbl.textContent=hm(g.start)+'–'+hm(g.start+g.dur)+' · '+durS(g.dur);
      dropShow(g.el.parentNode,g.id,g.start,g.dur,!!g.task.ov,e.clientX,e.clientY,durS(g.dur)); return; }
    g.start=Math.max(g.sc.from,Math.min(g.sc.to-c.snap,g.s0+dm)); g.el.style.left=((g.start-g.sc.from)/g.sc.span*100)+'%';
    var lanes=S.el.querySelectorAll('.cb-row .cb-lane');
    for(var k=0;k<lanes.length;k++){ var q=lanes[k].getBoundingClientRect(); if(e.clientY>=q.top&&e.clientY<q.bottom){ if(g.el.parentNode!==lanes[k]){ lanes[k].appendChild(g.el); g.to=lanes[k].getAttribute('data-w'); } break; } }
    dropShow(g.el.parentNode,g.id,g.start,g.dur,!g.task.unplanned&&parAt(g.to,g.id,g.start,g.dur),e.clientX,e.clientY);
  }
  function onUp(e){
    window.removeEventListener('pointermove',onMove); window.removeEventListener('pointerup',onUp);
    var g=S.drag; S.drag=null; dropHide(); if(!g) return;
    if(g.el) g.el.classList.remove('drag');
    if(!g.moved){
      if(g.mode==='new'){ var w0=g.lane.getAttribute('data-w'), m0=minAt(g.lane,e.clientX,g.sc); if(S.clip) pasteAt(w0,m0); else openAdd(w0,m0); }
      else if(g.mode!=='row') openEdit(g.id);
      return;
    }
    if(g.mode==='row'){
      var names=[].map.call(S.el.querySelectorAll('.cb-row'),function(r){ return r.getAttribute('data-w'); });
      if(names.join('|')===people().map(function(p){ return p.name; }).join('|')) return;
      remember(); S.d.people.sort(function(a,b){ return names.indexOf(a.name)-names.indexOf(b.name); });
      send({ vapi:'crewsort', date:S.date, names:JSON.stringify(names) }); return;
    }
    if(g.mode==='sv'){
      var gs=S.el.querySelectorAll('.cb-blk.ghost'); for(var q=0;q<gs.length;q++) gs[q].parentNode.removeChild(gs[q]);
      if(!g.names.length||g.bad){ draw(); if(g.bad) say('Штук меньше, чем людей, — работу не разделить',1); return; }
      splitWith(g.id,g.names); return;
    }
    var patch={};
    if(g.mode==='rz'){ if(g.dur===g.d0){ draw(); return; } patch.dur=g.dur; }
    else { if(g.start===g.s0&&g.to===g.from){ draw(); return; } if(g.to!==g.from&&!rwMoveOk(g.task,g.to)){ draw(); return; } patch.start=g.start; if(g.to!==g.from) patch.to=g.to;
      // владелец 29.11.2026: натянули блок на другую работу человека — он становится параллельным (та же галочка, что в окне блока);
      // стянули на свободное время — снова обычным. Создание и растягивание по-прежнему ставят блоки друг за другом.
      var par=parAt(g.to,g.id,g.start,g.dur);
      if(!g.task.unplanned&&par!==!!g.task.ov) patch.ov=par;
    }
    remember(); g.el.classList.add('saving');
    send({ vapi:'crewtask', date:S.date, id:g.id, worker:g.from, patch:JSON.stringify(patch) },function(r){ merge(r.rows);
      if(patch.ov===true) say('Блок стал параллельным: идёт одновременно с другой работой и её не сдвигает. Вернуть — стяните его на свободное время или снимите галочку в окне блока');
      else if(patch.ov===false) say('Блок снова в общей очереди'); });
  }
  function splitWith(id,names){ remember(); send({ vapi:'crewsplit', date:S.date, id:id, to:JSON.stringify(names) },function(r){ merge(r.rows); say('Работа разделена на '+(names.length+1)+' чел. — количество и время поровну'); }); }
  // телефон: тап по блоку — окно, тап по пустому месту — добавить
  function onClick(e){
    if(S.lpEnd&&Date.now()-S.lpEnd<600) return;   // палец отпустили после «зажать» — это не нажатие
    var t=e.target, add=t.getAttribute&&t.getAttribute('data-add'); if(add){ addHour(add); return; }
    if(S.mv){ var mb=closest(t,'cb-blk'), ml=closest(t,'cb-lane'), mid=S.mv.id;
      if(mb&&mb.getAttribute('data-id')===mid){ mvOff(); return; }
      if(ml&&!ml.classList.contains('cb-hours')){ var mt=mb&&taskBy(mb.getAttribute('data-id')); dropAt(mid,ml.getAttribute('data-w'),mt?mt.t.start:minAt(ml,e.clientX,scale())); }
      mvOff(); return; }
    if(closest(t,'cb-gh')){ ghTake(); return; }
    var nm=closest(t,'cb-nm'); if(nm){ openPerson(closest(nm,'cb-row').getAttribute('data-w')); return; }
    var xp=closest(t,'cb-xp'); if(xp){ openXp(closest(xp,'cb-row').getAttribute('data-w'),+xp.getAttribute('data-xp')); return; }
    if(!S.touch) return;
    var blk=closest(t,'cb-blk'), lane=closest(t,'cb-lane');
    if(blk) openEdit(blk.getAttribute('data-id'));
    else if(lane&&!lane.classList.contains('cb-hours')){ var w1=lane.getAttribute('data-w'), m1=minAt(lane,e.clientX,scale()); if(S.clip) pasteAt(w1,m1); else openAdd(w1,m1); }
  }
  // наведение на блок — цепочка этой детали на сегодня (владелец 22.11.2026: «что должно быть сделано до» — понятнее):
  // блоки той же детали получают номер шага по техпорядку; шаги ДО наведённого — акцентом, ПОСЛЕ — серым, остальные блоки приглушаются;
  // внизу цепочка словами. Красным — шаг, который по времени стоит не на своём месте (предыдущий начинается позже следующего).
  function unrelate(){
    var cb=S.el.querySelector('.cb'); if(cb) cb.classList.remove('focus');
    var all=S.el.querySelectorAll('.cb-blk.rel, .cb-blk.cur'), i;
    for(i=0;i<all.length;i++){ all[i].classList.remove('rel','cur','before','after','late'); all[i].removeAttribute('data-step'); }
    var ch=$('cbChain'), lg=$('cbLegend'); if(ch){ ch.hidden=true; ch.innerHTML=''; } if(lg) lg.hidden=false;
  }
  function relate(blk){
    var f=taskBy(blk.getAttribute('data-id')); if(!f||!f.t.op||!f.t.detail) return;
    var cur=f.t, list=[], known=true;
    people().forEach(function(p){ p.tasks.forEach(function(x){
      if(!x.op||x.order!==cur.order||lc(x.detail)!==lc(cur.detail)) return;
      var r=refOf(x); if(!r) known=false; list.push({ t:x, p:p, r:r, rank:r?r.rank:0 }); }); });
    // работы другого пути той же детали (лак ↔ белый) к этому блоку не относятся
    var mr=refOf(cur); if(known) list=list.filter(function(x){ return x.r===mr||linked(x.r,mr)||linked(mr,x.r); });
    if(list.length<2) return;
    var cb=S.el.querySelector('.cb'), el0=function(id){ return S.el.querySelector('.cb-row .cb-blk[data-id="'+id+'"]'); };
    cb.classList.add('focus');
    if(!known){ list.forEach(function(x){ var e=el0(x.t.id); if(e) e.classList.add(x.t.id===cur.id?'cur':'rel'); }); return; }   // справочник работ ещё не загрузился — просто та же деталь
    list.sort(function(a,b){ return a.rank-b.rank || a.t.start-b.t.start; });
    var ranks=[]; list.forEach(function(x){ if(ranks.indexOf(x.rank)<0) ranks.push(x.rank); });
    var parts=[];
    list.forEach(function(x){
      var e=el0(x.t.id), step=ranks.indexOf(x.rank)+1, me=x.t.id===cur.id, side=isBefore(x.r,mr)?'before':(isBefore(mr,x.r)?'after':'');
      // не на своём месте по времени: шаг «до» начинается позже наведённого или шаг «после» — раньше
      var late=!me&&((side==='before'&&x.t.start>cur.start)||(side==='after'&&x.t.start<cur.start));
      if(e){ e.classList.add(me?'cur':'rel'); if(side) e.classList.add(side); if(late) e.classList.add('late'); e.setAttribute('data-step',step); }
      parts.push('<span class="cb-st'+(me?' cur':'')+(side?' '+side:'')+(late?' late':'')+'"><i>'+step+'</i>'+esc(x.t.op)+' — '+esc(shortName(x.p.name))+' '+hm(x.t.start)+(late?' ⚠ не по порядку':'')+'</span>');
    });
    var ch=$('cbChain'), lg=$('cbLegend');
    if(ch){ ch.innerHTML='<b>'+esc(cur.detail)+'</b> · '+esc(cur.order)+': '+parts.join('<span class="cb-arr">→</span>'); ch.hidden=false; if(lg) lg.hidden=true; }
  }
  function onOver(e){
    var blk=closest(e.target,'cb-blk');
    if(blk&&blk===S.over) return;
    S.over=blk; unrelate();
    if(!blk||S.drag||S.touch||blk.classList.contains('ghost')){ hideTip(); return; }
    relate(blk); showTip(blk);
  }
  function onKey(e){
    if(!S.el||!document.body.contains(S.el)||!S.el.querySelector('.cb')) return;
    if(e.key==='Escape'&&S.dlg){ closeDlg(); return; }
    if(e.key==='Escape'&&S.clip){ clipOff(); return; }
    var tag=(e.target&&e.target.tagName)||'';
    // Ctrl+C — блок под курсором, Ctrl+V — под курсор; по коду клавиши, чтобы работало и в русской раскладке. Выделенный текст и поля ввода не трогаем
    if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&!S.dlg&&tag!=='INPUT'&&tag!=='TEXTAREA'&&tag!=='SELECT'){
      var sel=''; try{ sel=String(window.getSelection()||''); }catch(x){}
      // code бывает пустым (экранные клавиатуры) — тогда по букве: латинская или та же клавиша в русской раскладке
      var k=String(e.key||'').toLowerCase(), isC=e.code?e.code==='KeyC':(k==='c'||k==='с'), isV=e.code?e.code==='KeyV':(k==='v'||k==='м');
      if(isC&&!sel&&S.over&&!S.over.classList.contains('ghost')){ e.preventDefault(); copyBlk(S.over.getAttribute('data-id')); return; }
      if(isV&&S.clip){ e.preventDefault(); pasteAtPointer(); return; }
    }
    if((e.ctrlKey||e.metaKey)&&(e.key==='z'||e.key==='я')&&!S.dlg&&tag!=='INPUT'&&tag!=='TEXTAREA'){ e.preventDefault(); undo(); }
  }

  /* ── окна ── */
  function openDlg(kind,html,st){
    closeDlg();
    var bg=document.createElement('div'); bg.className='dlg-bg cb-dlg'; bg.innerHTML='<div class="dlg sm'+(kind==='edit'?' cb-ed':kind==='split'?' cb-spl':kind==='person'?' cb-prs':kind==='addp'?' cb-adp':kind==='carry'?' cb-car':kind==='send'?' cb-snd':kind==='flow'||kind==='check'?' cb-hlp':'')+'">'+html+'</div>';
    bg.addEventListener('mousedown',function(e){ if(e.target===bg) closeDlg(); });
    document.body.appendChild(bg); S.dlg=st||{}; S.dlg.kind=kind; S.dlg.bg=bg;
  }
  function closeDlg(){ if(S.dlg&&S.dlg.bg&&S.dlg.bg.parentNode) S.dlg.bg.parentNode.removeChild(S.dlg.bg); S.dlg=null; }
  // длинный текст задания виден целиком: поле растёт по содержимому. Enter сохраняет, поэтому текст остаётся одной строкой
  function grow(el){ var f=function(){ el.style.height='auto'; el.style.height=(el.scrollHeight+2)+'px'; }; el.addEventListener('input',f); f(); }
  function line(v){ return String(v||'').replace(/\s+/g,' ').trim(); }
  function dlgErr(t){ var m=$('cbErr'); if(m) m.innerHTML=t?'<span class="err">'+esc(t)+'</span>':''; }

  // добавить работу: одно поле — поиск по работам всех открытых заказов или текст
  function matches(q,p){
    // поиск — общий twFind (tw-theme.js): слова в любом порядке, раскладка, латиница
    // «↺ …» в начале (переход из реестра доработки) — только работы доработки
    var rwOnly=String(q).charAt(0)==='↺'; if(rwOnly) q=String(q).slice(1);
    var rows=S.refs||[], fit=window.twFind(q), home=(p&&p.home)||'';
    if(rwOnly) rows=rows.filter(function(r){ return r.fin!=null; });
    var out=rows.filter(function(r){ return fit([r.order,r.name,r.eq,r.model,r.detail,r.op,r.group,r.fin||''].join(' ')); });
    if(fit.empty) out=out.filter(function(r){ return r.avail>0; });
    // доработка с именем, которая вся уже стоит в плане, в подбор не идёт — иначе одну и ту же ставят дважды
    out=out.filter(function(r){ return !r.rw||rwFree(r)>0; });
    if(rwOnly){ var live=out.filter(function(r){ return r.avail>0; }); if(live.length) out=live; }   // из реестра — только то, что лежит; пусто — видно «на переделке нет»
    // сделанное по заказу полностью — в конце: найти можно (работа сверх заказа), но вперёд не лезет
    out.sort(function(a,b){ return (a.left>0?0:1)-(b.left>0?0:1) || (a.group===home?0:1)-(b.group===home?0:1) || (b.avail>0?1:0)-(a.avail>0?1:0) || b.avail*b.rate-a.avail*a.rate; });
    return out.slice(0,14);
  }
  // start задан — место выбрано: щелчок по пустому месту строки, «＋» между работами в дне человека, «перед / после» в окне блока
  // (ctx — словами, куда: «между … и …»); соседей раздвигает сервер (packRow). Без start — «когда» кнопками (whenOpts, techOpt).
  function openAdd(name,start,ctx){
    var p=person(name); if(!p) return;
    var opts=start==null?whenOpts(p):[], o0=opts[0]||(start!=null?{ k:'at', at:start, ctx:ctx||'' }:null);
    openDlg('add','<div class="cb-dh"><span><b>'+esc(shortName(name))+'</b><span class="cb-hint" id="cbWhenTip"></span></span>'+xBtn()+'</div>'
      +(opts.length?'<div class="cb-when" id="cbWhen"></div>':'')+'<div id="cbCut"></div>'
      +'<input id="cbQ" type="search" autocomplete="off" placeholder="деталь, операция, партия, текст">'
      +'<div class="cb-list" id="cbList"></div><div id="cbPick"></div><div class="cb-hint" id="cbTip">'+addTip()+'</div><div id="cbErr"></div>',
      { name:name, start:start, sel:-1, list:[], pick:null, opts:opts, base:opts, opt:o0, fam:null, bag:[] });
    var q=$('cbQ'); if(!narrow()) q.focus();   // телефон: сначала квадратики операций, клавиатура закрыла бы их
    var wb=$('cbWhen'); if(wb) wb.addEventListener('click',function(e){ var b=closest(e.target,'chip'); if(!b) return; var d=S.dlg, k=b.getAttribute('data-k');
      d.opt=d.opts.filter(function(o){ return o.k===k; })[0]; d.optT=true; whenChips(); whenDraw(); });
    whenChips(); whenDraw();
    q.addEventListener('input',function(){ S.dlg.sel=-1; S.dlg.pick=null; dlgList(); });
    q.addEventListener('keydown',function(e){
      var d=S.dlg; if(!d) return;
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); if(!d.list.length) return; d.sel=Math.max(-1,Math.min(d.list.length-1,d.sel+(e.key==='ArrowDown'?1:-1))); dlgList(true); }
      else if(e.key==='Enter'){ e.preventDefault(); if(d.sel>=0) pick(d.sel); else if(d.bag.length) bagAdd(); else addText(); }
    });
    // пришли из реестра доработки («в план», ?find=…): работа уже найдена в первом открытом окне добавления
    if(S.find0===undefined){ var fm=/[?&]find=([^&]+)/.exec(location.search); S.find0=fm?decodeURIComponent(fm[1]):''; }
    if(S.find0){ q.value=S.find0; S.find0=''; }
    dlgList();
  }
  // «лежит N» в строке работы — когда перед операцией лежит больше, чем можно по заказу: видно, что есть что делать сверх заказа
  function lieS(r){ return r.all!=null&&r.fin==null&&r.all>(r.left>0?r.avail:0)+0.05?' · <b class="cb-all" title="лежит перед операцией всего — для всех заказов и сверх них">лежит '+qtyS(r.all)+'</b>':''; }
  function inBag(r){ var d=S.dlg; return !!(d&&d.bag&&d.bag.some(function(x){ return x.r===r; })); }
  function refRow(r,i,sel){
    return '<div class="cb-li'+(i===sel?' sel':'')+(inBag(r)?' on':'')+'" data-i="'+i+'"><span class="cb-ck2" aria-hidden="true">'+(inBag(r)?'✓':'')+'</span><span class="cb-dot'+colorOf(r.group)+'"></span>'
          +'<span class="cb-lt"><b>'+esc(r.op)+(r.fin?' · '+esc(r.fin):'')+'</b> · '+esc(r.level==='изделие'?(r.model||r.eq):r.detail)+'<i><b class="cb-o">'+esc(r.order)+'</b>'+(r.name&&r.name!==r.order?' · '+esc(r.name):'')+(r.rw&&r.rw.op?' · с «'+esc(r.rw.op)+'»':'')+'</i></span>'
          // переделка (30.11.2026): сколько лежит на переделке; расценка — та же доля, что при подаче наряда
          +'<span class="cb-ln">'+(r.rw?(esc(shortName(r.rw.owner))+' · '+qtyS(rwFree(r))+' шт<i>'+(rwOwn(r)?'возврат, без доплаты':'чужой возврат, '+String(r.rw.other).replace('.',',')+' ₽/шт')+'</i>')
            :r.fin!=null?((r.avail>0?'лежит '+qtyS(r.avail):'не лежит')+'<i>'+String(r.rate).replace('.',',')+' ₽/шт</i>'):!(r.left>0)?('сделано<i>'+qtyS(r.done)+' из '+qtyS(r.need)+lieS(r)+'</i>'):r.prev||r.pk?('можно '+qtyS(r.avail)+(r.pk&&r.pk.by.length&&r.pk.alone>r.pk.can?'<i>детали в плане: '+esc(r.pk.by.join(', '))+'</i>':'<i>осталось '+qtyS(r.left)+lieS(r)+'</i>')):('по заказу '+qtyS(r.left)+'<i>первая операция</i>'))+'</span></div>';
  }
  function dlgList(keep){
    var d=S.dlg; if(!d||d.kind!=='add'||d.pick) return;
    if(!$('cbQ').value.trim()&&S.refs){ tilesDraw(); return; }   // пустой поиск — частые операции квадратиками (владелец 29.11.2026)
    if(!keep) d.list=matches($('cbQ').value,person(d.name));
    $('cbList').innerHTML=!S.refs?'<div class="muted cb-li0">список работ загружается…</div>'
      :(d.list.length?d.list.map(function(r,i){
        return refRow(r,i,d.sel); }).join('')
        :'<div class="muted cb-li0">'+($('cbQ').value.trim()?'в открытых заказах такого нет — Enter запишет как текст':'сейчас нет работ, которые можно брать сразу, — начните писать')+'</div>');
    var li=$('cbList').querySelectorAll('.cb-li'); for(var i=0;i<li.length;i++) li[i].addEventListener('mousedown',function(e){ e.preventDefault(); pick(+this.getAttribute('data-i')); });
  }
  // выбор работ (владелец 30.11.2026: «Дом 2 325» — видны все операции, нажимаешь одну, вторую…, у каждой своё количество, «Поставить» —
  // встают человеку друг за другом по техпорядку). Нажатие на строку кладёт работу в «Выбрано» или убирает; список остаётся — можно искать дальше.
  function pick(i){
    var d=S.dlg, r=d&&d.list[i]; if(!r) return;
    if(inBag(r)) d.bag=d.bag.filter(function(x){ return x.r!==r; });
    else {
      // количество: у следующей операции той же детали — столько же, сколько у выбранной перед ней; иначе — что лежит перед операцией (или осталось по заказу)
      var prev=null; d.bag.forEach(function(x){ if(x.r.order===r.order&&lc(x.r.detail)===lc(r.detail)&&x.r.model===r.model&&isBefore(x.r,r)&&(!prev||x.r.rank>prev.r.rank)) prev=x; });
      // уже поставленное в этот день (кому угодно) вычитаем: 14.12.2026 остаток перекладин встал в план второй раз поверх перенесённого
      var pl=r.fin==null?planned(refKey(r),r.op):0, left=r.left>0?Math.max(0,r2(r.left-pl)):r.left, av=r.avail>0?Math.max(0,r2(r.avail-pl)):r.avail;
      var have=r.avail>0?(r.left>0?Math.min(av,left):av):left, q=prev&&prev.q>0?(r.left>0?Math.min(prev.q,left):prev.q):have;
      if(!(q>0)) q='';
      d.bag.push({ r:r, q:q, qa:q, col:r.cols&&r.cols.length===1?r.cols[0].id:'' });
    }
    dlgList(true); bagDraw();
  }
  function bagOrder(bag){ return bag.map(function(x,i){ return { x:x, i:i }; }).sort(function(a,b){ return (a.x.r.rank-b.x.r.rank)||(a.i-b.i); }).map(function(o){ return o.x; }); }
  // цвет у выбранной работы: 40 фиолетовых и 60 бирюзовых — две строки, каждая станет своим блоком («＋ ещё цвет»)
  function bagCols(x,n){
    var cs=x.r.cols||[]; if(!cs.length) return '';
    var same=S.dlg.bag.filter(function(y){ return y.r===x.r; }), last=same[same.length-1]===x, tb=!!(x.r.byCol&&x.r.byCol.length);
    // таблица «нужно · покрыто · осталось» и есть выбор цвета, как в окне блока; уже выбранные строки выше — одной плашкой (нажать — выбрать заново)
    return '<div class="cb-cols" role="group" aria-label="цвет">'+(tb&&(last||!x.col)?colRows(x.r,cs,x.col,colCan(x.r,null,x),n):colBtns(tb?cs.filter(function(c){ return c.id===x.col; }):cs,x.col,n))
      +(same.length<cs.length&&last?'<button type="button" class="gho sm" data-more="'+n+'">＋ ещё цвет</button>':'')+'</div>';
  }
  function bagDraw(){
    var d=S.dlg, el=$('cbPick'); if(!d||!el) return;
    techSync();
    if(!d.bag.length){ el.innerHTML=''; $('cbTip').innerHTML=addTip(); d.dur=0; whenDraw(); return; }
    var list=bagOrder(d.bag), tot=0;
    // станок (владелец 10.12.2026): детали одной операции станка ставятся одним блоком — штуки у каждой, время общее, оплата по времени.
    // «Руками / на станке» — по умолчанию как первую деталь делали в прошлый раз.
    var mOk=list.every(function(x){ return x.r.canMachine&&x.r.level!=='изделие'&&x.r.fin==null&&x.r.op===list[0].r.op; });
    var mOn=mOk&&(d.bagM!==undefined?!!d.bagM:!!list[0].r.mach);
    d.bagOk=mOk; d.bagOn=mOn; if(!d.bagMin) d.bagMin='30';
    el.innerHTML='<div class="cb-bag"><div class="cb-bagh"><b>Выбрано: '+list.length+'</b>'+(mOk?machSeg('cbBagM'):'')+'<span>'+(mOn?(list.length>1?'один блок на станке — время общее':'на станке — оплата по времени'):(list.length>1?'встанут подряд в таком порядке':''))+'</span></div>'
      +'<div class="cb-bagrows">'+list.map(function(x){ var r=x.r, n=d.bag.indexOf(x), dur=calcDur(num(x.q),r.rate); tot+=num(x.q)>0?dur:0;
        return '<div class="cb-bagr"><span class="cb-dot'+colorOf(r.group)+'"></span><span class="cb-bagl"><b>'+esc(r.op)+(r.fin?' · '+esc(r.fin):'')+'</b> · '+esc(r.level==='изделие'?(r.model||r.eq):r.detail)+'<i><b class="cb-o">'+esc(r.order)+'</b>'+(r.fin!=null?(r.avail>0?' · лежит '+qtyS(r.avail):''):r.left>0?'':' · сверх заказа')+'<span class="cb-bagd">'+(num(x.q)>0&&!mOn?' · ≈ '+durS(dur):'')+'</span></i></span>'
          +'<input class="cb-bagq" data-b="'+n+'" inputmode="decimal" autocomplete="off" aria-label="количество, шт" value="'+String(x.q).replace('.',',')+'"><span class="cb-bagu">шт</span>'
          +'<button class="gho sm" data-x="'+n+'" aria-label="убрать">✕</button></div>'+qfHtml(r,null,x.q,' data-qb="'+n+'"')+bagCols(x,n); }).join('')+'</div>'
      +(mOn?'<div class="cb-bagr cb-bagm"><span class="cb-dot" style="visibility:hidden"></span><span class="cb-bagl"><b>⚙ Время на станке</b><i>оплата по времени</i></span>'
          +'<input class="cb-bagq" id="cbBagMin" inputmode="numeric" autocomplete="off" aria-label="время на станке, минут" value="'+esc(d.bagMin)+'"><span class="cb-bagu">мин</span><span class="cb-bagd" id="cbBagPay"></span><button class="gho sm" style="visibility:hidden" tabindex="-1" aria-hidden="true">✕</button></div>':'')
      +(list.length===1||mOn?'<div class="cb-f"><label>Примечание</label><textarea id="cbNote" rows="1" placeholder="необязательно: что учесть"></textarea></div>':'')
      +'<div class="dlg-btns cb-bagf"><span class="cb-bagt" id="cbBagT"></span><button id="cbBagGo">Поставить'+(list.length>1&&!mOn?' '+list.length:'')+'</button></div></div>';
    $('cbTip').innerHTML='';
    bagTot();
    var ms=$('cbBagM'), mi=$('cbBagMin');
    if(ms){ var mb=ms.getElementsByTagName('button'); for(var k=0;k<mb.length;k++){ mb[k].className=((mb[k].getAttribute('data-m')==='1')===mOn)?'on':'';
      mb[k].addEventListener('click',function(e){ e.preventDefault(); dlgErr(''); d.bagM=this.getAttribute('data-m')==='1'; bagDraw(); }); } }
    if(mi){ mi.addEventListener('input',function(){ d.bagMin=this.value; bagTot(); }); mi.addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); bagAdd(); } }); }
    var qs=el.querySelectorAll('.cb-bagq[data-b]');
    for(var i=0;i<qs.length;i++){
      qs[i].addEventListener('input',function(){ var x=d.bag[+this.getAttribute('data-b')]; if(x) x.q=this.value; var row=this.parentNode, dd=row.querySelector('.cb-bagd'); if(dd) dd.textContent=num(this.value)>0&&!d.bagOn?' · ≈ '+durS(calcDur(num(this.value),x.r.rate)):''; bagTot(); });
      qs[i].addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); bagAdd(); } });
      qfWire(el.querySelector('.cb-qf[data-qb="'+qs[i].getAttribute('data-b')+'"]'),qs[i]);
    }
    var xs=el.querySelectorAll('[data-x]'); for(var j=0;j<xs.length;j++) xs[j].addEventListener('click',function(){ d.bag.splice(+this.getAttribute('data-x'),1); dlgList(true); bagDraw(); });
    var cb=el.querySelectorAll('[data-col]'), mr=el.querySelectorAll('[data-more]');
    for(var c1=0;c1<cb.length;c1++) cb[c1].addEventListener('click',function(){ var x=d.bag[+this.getAttribute('data-ck')], v=this.getAttribute('data-col'); if(!x) return; dlgErr(''); x.col=x.col===v?'':v;
      var cq=x.col&&colQty(x.r,x.col,colCan(x.r,null,x)); if(cq!=null&&(x.q===''||String(x.q)===String(x.qa))){ x.q=cq; x.qa=cq; } bagKeep(); });
    for(var c2=0;c2<mr.length;c2++) mr[c2].addEventListener('click',function(){ var k=+this.getAttribute('data-more'), x=d.bag[k]; if(!x) return; d.bag.splice(k+1,0,{ r:x.r, q:'', qa:'', col:'' }); bagKeep(); });
    $('cbBagGo').addEventListener('click',bagAdd);
    if($('cbNote')) grow($('cbNote'));
  }
  // перерисовать «Выбрано», не потеряв набранное примечание
  function bagKeep(){ var v=$('cbNote')?$('cbNote').value:''; bagDraw(); if(v&&$('cbNote')) $('cbNote').value=v; }
  // одна работа двумя строками — у каждой свой цвет: без цвета или одним цветом дважды не ставим
  function bagTwice(list){ return list.filter(function(x,i){ return list.some(function(y,j){ return j!==i&&y.r===x.r&&(!x.col||(j<i&&y.col===x.col)); }); })[0]; }
  function bagTot(){
    var d=S.dlg, e=$('cbBagT'); if(!d||!e) return; var tot=0;
    if(d.bagOn){ tot=/^\d{1,4}$/.test(String(d.bagMin).trim())?+d.bagMin:0; if($('cbBagPay')) $('cbBagPay').textContent=tot?'= '+money(mPay(tot))+' р.':''; }
    else d.bag.forEach(function(x){ if(num(x.q)>0) tot+=calcDur(num(x.q),x.r.rate); });
    e.textContent=tot?'всего ≈ '+durS(tot)+(d.start!=null?' · '+hm(d.start)+'–'+hm(d.start+tot):''):'';
    d.dur=tot; whenDraw();
  }
  function bagAdd(){
    var d=S.dlg; if(!d||!d.bag.length) return;
    var list=bagOrder(d.bag), bad=list.filter(function(x){ return !(num(x.q)>0); })[0];
    if(bad){ dlgErr('Укажите количество: '+bad.r.op+' · '+(bad.r.detail||bad.r.model)); return; }
    var tw=bagTwice(list); if(tw){ dlgErr((tw.col?'Один цвет выбран дважды: ':'Выберите цвет: ')+tw.r.op+' · '+tw.r.detail); return; }
    if(d.bagOn){ var mn=String(d.bagMin).trim(); if(!/^\d{1,4}$/.test(mn)||!(+mn>=1)||+mn>1440){ dlgErr('Время на станке — целое число минут, от 1'); return; }
      create(d.name,{ op:list[0].r.op, items:list.map(function(x){ return { detail:x.r.detail, order:x.r.order, eq:x.r.eq, qty:num(x.q), rate:x.r.rate, colourId:x.col||'' }; }), dur:+mn, start:d.start, title:$('cbNote')?line($('cbNote').value):'' }); return; }
    if(!rwAsk(d.name,list)) return;
    if(list.length===1){ d.pick=list[0].r; addPicked(num(list[0].q),list[0].col); return; }
    createMany(d.name,list);
  }
  // несколько работ подряд: первая — с места, куда нажали (или «когда» на телефоне), каждая следующая — сразу после предыдущей
  function createMany(name,list){
    var d=S.dlg, o=d&&d.opt, at=d?d.start:null, i=0, made=0, who=shortName(name);
    if(at==null&&o&&o.k==='tech') at=o.at;
    if(d&&d.busy) return; if(d) d.busy=true;
    closeDlg(); remember();
    (function next(){
      var x=list[i++]; if(!x){ say('＋ '+esc(who)+': поставлено работ — '+made+', друг за другом по техпорядку · «↶» уберёт их все'); return; }
      var r=x.r, patch={ op:r.op, detail:r.detail, order:r.order, eq:r.eq, model:r.model, rate:r.rate, qty:num(x.q), title:r.fin?'отделка: '+r.fin:'' };
      if(r.rw){ patch.rwOwner=r.rw.id; patch.rwOp=r.rw.opId; }
      if(x.col) patch.colourId=x.col;
      if(at!=null) patch.start=at; else if(o&&o.k!=='end') patch.at=o.k==='now'?'after':o.k;
      send({ vapi:'crewtask', date:S.date, worker:name, patch:JSON.stringify(patch) },function(res){ merge(res.rows); made++;
        var f=res.id&&taskBy(res.id); at=f?f.t.start+f.t.dur:null; if(at==null) o={ k:'end' }; next(); },
        function(e){ say('Поставлено '+made+' из '+list.length+': «'+esc(r.op)+'» — '+esc(e),1); load(true); });
    })();
  }
  function back(){ var d=S.dlg; if(!d) return; d.pick=null; d.bag=[]; d.dur=0; techSync(); whenDraw(); $('cbPick').innerHTML=''; $('cbTip').innerHTML=addTip(); dlgList(); $('cbQ').focus(); }
  function addPicked(qty,col){
    var d=S.dlg, r=d&&d.pick; if(!r) return;
    var q=qty!=null?qty:num($('cbQty').value); if(!(q>0)){ dlgErr('Укажите количество'); return; }
    var note=$('cbNote')?line($('cbNote').value):'';
    if(!note&&r.fin) note='отделка: '+r.fin;   // переделка: какую отделку переделывать — видно на блоке и уходит рабочему
    var np={ op:r.op, detail:r.detail, order:r.order, eq:r.eq, model:r.model, rate:r.rate, qty:q, start:d.start, title:note };
    // станок — отметка работы (владелец 10.12.2026): по умолчанию — как эту деталь делали в прошлый раз; меняется в карточке блока
    // (выбор «руками» в «Выбрано» — d.bagOk; на станке ставится блоком станка, см. bagAdd)
    if(r.canMachine) np.machine=(!d.bagOk&&r.mach)?1:0;
    if(r.rw){ np.rwOwner=r.rw.id; np.rwOp=r.rw.opId; }
    if(col) np.colourId=col;
    create(d.name,np);
  }
  function addText(){ var d=S.dlg, v=$('cbQ').value.trim(); if(!v){ dlgErr('Напишите, что делать, или выберите работу'); return; } create(d.name,{ title:v, start:d.start }); }
  // «когда» (без времени): after/now — сервер ставит по минскому времени; now прерывает текущую: сначала сделанное по ней — в наряд
  // (владелец 29.11.2026: бригадир принимает по количеству, рабочий сразу видит заработок), остаток встаёт после нового
  function create(name,patch){
    var d=S.dlg, o=d&&d.opt, cutN=null, cur=o&&o.k==='now'?o.cur:null, ins=null;
    if(patch.start==null){ delete patch.start; if(o&&o.k==='tech') patch.start=o.at; else if(o&&o.k!=='end') patch.at=o.k; }
    // вставили между работами — сказать, куда встало и сколько сдвинулось (тот же расчёт, что у сервера)
    if(patch.start!=null&&o&&(o.k==='tech'||o.k==='at')){ ins=landing(name,'',patch.start,patch.dur!=null?patch.dur:(patch.op?calcDur(patch.qty,patch.rate):60),false); if(!ins.push) ins=null; }
    if(cur){ patch.cut=cur.id; var ci=$('cbCutN'); if(ci&&String(ci.value).trim()!==''){ cutN=num(ci.value); if(!(cutN>=0)){ dlgErr('Сколько сделано — число'); return; } } }
    if(d&&d.busy) return; if(d) d.busy=true;
    closeDlg(); remember();
    var who=shortName(name), had=taskIds(name), go=function(){ send({ vapi:'crewtask', date:S.date, worker:name, patch:JSON.stringify(patch) },function(r){ merge(r.rows); ghNext(name,had);
      if(ins) say('＋ '+esc(who)+': встало в '+hm(ins.start)+(o.k==='tech'?' по техпорядку':'')+', работ сдвинулось: '+ins.push+' · «↶» вернёт');
      if(patch.at) say((cur?'⚡ '+esc(who)+': новое задание сейчас, «'+esc(tLabel(cur))+'» продолжится после него':'＋ '+esc(who)+': задание поставлено, несделанное сдвинулось')+(isToday()?' · рабочему придёт сообщение, если задание дня ему уже отправляли':'')); }); };
    if(cur&&cutN>0&&cutN!==cur.done) send({ vapi:'crewdone', date:S.date, id:cur.id, total:String(cutN) },function(r){ merge(r.rows); go(); },function(e){ say('Не записал сделанное по текущей: '+esc(e)+' — новое задание не поставлено',1); });
    else go();
  }

  // ─── помощь планировать (владелец 13.12.2026: «хочу, чтобы бригадир сам научился планировать») ───
  // Строка над доской: на сколько дней лежит работы перед каждым участком, узкое место — первым. Нажал участок — его работы, сверху то, что держит
  // ближайший комплект; нажал работу — кому дать. «Проверить план» — замечания к уже расставленному дню. Считает сервер (crewflow, crewcheck); решает человек.
  function flowLoad(){
    var date=S.date; if(S.flow&&S.flow.date!==date) S.flow=null;
    if(!S.d||S.d.date<S.d.today) return;
    S.flowAt=Date.now();
    S.o.api({ vapi:'crewflow', date:date }).then(function(r){ if(!r||!r.ok||date!==S.date) return; S.flow=r; flowDraw(); }).catch(function(){});
  }
  function flowDraw(){ var e=$('cbFlow'); if(e) e.outerHTML=flowHtml(); }
  function flowHtml(){
    if(S.pr||low()||!S.d||S.d.date<S.d.today||!people().length) return '';
    var f=S.flow;
    return '<div class="cb-flow" id="cbFlow"><span class="cb-flw">'+(narrow()?'':'<span class="cb-flk" title="на сколько дней лежит работы перед каждым участком">Запас, дней</span>')+(f?f.sites.map(function(s,i){
        return '<button class="cb-fst'+(s.neck?' neck':'')+(s.days<1?' lo':'')+'" onclick="twCrewBoard._flow('+i+')" title="'+(s.neck?'узкое место: ещё один человек здесь даст больше всего упакованного. ':'')+'На столько дней лежит работы перед участком. Нажмите — что там делать">'+esc(s.site)+' <b>'+n1(s.days)+'</b></button>'+(!i&&narrow()?rwChips():''); }).join(''):'<span class="cb-flk">считаю…</span>')
      +'</span>'+(narrow()?'':'<span class="cb-rws">'+rwChips()+'</span>')
      +'<button class="sec sm" onclick="twCrewBoard._check()">✓ Проверить</button></div>';
  }
  // сколько этой работы уже стоит на доске этого дня (несделанное)
  function planned(key,op){ var n=0; people().forEach(function(p){ p.tasks.forEach(function(t){ if(!t.op||t.unplanned||lc(t.op)!==lc(op)) return;
    (isM(t)?t.items:[t]).forEach(function(x){ if(lc(x.order+' · '+(t.model?t.eq+' · '+t.model:x.detail))===lc(key)) n+=Math.max(0,x.qty-(x.done||0)); }); }); }); return n; }
  function refKey(r){ return r.order+' · '+(r.level==='изделие'?r.eq+' · '+r.model:r.detail); }
  function refBy(key,op){ var rs=S.refs||[], i; for(i=0;i<rs.length;i++) if(rs[i].fin==null&&lc(rs[i].op)===lc(op)&&lc(refKey(rs[i]))===lc(key)) return rs[i]; return null; }
  function skillOf(op,name){ var s=S.flow&&S.flow.skills[lc(op)]; return (s&&s[name])||0; }
  function siteRows(s){ return s.rows.map(function(x){ var can=r2(x.can-planned(x.key,x.op)), r=can>0?refBy(x.key,x.op):null;
    // упаковка: одни и те же детали нужны разным товарам — «можно» после всего, что уже стоит в плане (crewpack)
    if(r&&r.pk) can=Math.min(can,r.avail);
    return { x:x, can:can, r:can>0?r:null }; }).filter(function(y){ return y.r; }); }
  function openFlow(i){
    var s=S.flow&&S.flow.sites[i]; if(!s) return;
    var rows=siteRows(s).slice(0,12);
    openDlg('flow','<div class="cb-dh"><span><b>'+esc(s.site)+'</b><span class="cb-hint">'+(s.neck?'узкое место · ':'')+'работы на '+n1(s.days)+' дн</span></span>'+xBtn()+'</div>'
      +'<div class="cb-list" id="cbFl">'+(!S.refs?'<div class="muted cb-li0">список работ загружается, откройте ещё раз</div>':rows.length?rows.map(function(y,n){
        return '<div class="cb-li" role="button" tabindex="0" data-i="'+n+'"><span class="cb-dot'+colorOf(y.r.group)+'"></span><span class="cb-lt"><b>'+esc(y.x.op)+'</b> · '+esc(y.x.item)+'<i><b class="cb-o">'+esc(y.x.order)+'</b>'+(y.x.holds?' · для «'+esc(y.x.holds)+'»':'')+'</i></span>'
          +'<span class="cb-ln">'+qtyS(y.can)+' шт<i>'+Math.round(y.can*y.r.rate)+' ₽</i></span></div>'; }).join(''):'<div class="muted cb-li0">всё, что здесь лежит, уже в плане</div>')+'</div>',{});
    onRow('cbFl',function(n){ openWho(rows[n],function(){ openFlow(i); }); });
  }
  function onRow(id,f){ var g=function(e){ var li=closest(e.target,'cb-li'), n=li&&li.getAttribute('data-i'); if(n!=null) f(+n); }, el=$(id);
    el.addEventListener('click',g); el.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); g(e); } }); }
  // ── «Доработка» и «Возвраты» (владелец 24.12.2026) ── Доработка — ничья, её ставят в план; возврат исправляет хозяин и плана не ждёт.
  // Приёмка по стопкам не включена — сервер отвечает off, кнопок нет. План сама программа не меняет.
  function rwLoad(){
    if(!S.d||S.d.date<S.d.today){ S.rw=null; return; }
    S.rwAt=Date.now();
    S.o.api({ vapi:'reworkboard' }).then(function(r){ var was=JSON.stringify(S.rw||null), v=r&&r.ok&&!r.off?r:null; S.rw=v; if(JSON.stringify(v)===was) return;
      if(S.dlg&&S.dlg.kind==='flow'&&S.dlg.rw) openRw(S.dlg.rw); rwDraw(); }).catch(function(){});
  }
  function rwDraw(){ if(idle()) draw(); else if(S.d) setTimeout(rwDraw,1000); }
  function rwBack(){ return (S.rw&&S.rw.back)||[]; }
  function rwSum(a){ var n=0; a.forEach(function(x){ n+=x.qty; }); return r2(n); }
  function rwPlan(x){ var n=0; x.plan.forEach(function(q){ n+=q.qty; }); return Math.min(x.qty,r2(n)); }
  function rwMark(p){ var n=0; if(!S.pr) rwBack().forEach(function(x){ if(x.who!==p.name) return; var g=0; x.plan.forEach(function(q){ if(q.who!==x.who) g+=q.qty; }); n+=Math.max(0,x.qty-g); }); n=r2(n); return n>0?' <span class="cb-rwm" title="вернули на исправление: '+qtyS(n)+' шт">↺ '+qtyS(n)+'</span>':''; }
  function rwChips(){ if(!S.rw) return ''; var b=rwSum(rwBack());
    return '<button class="cb-fst cb-rwc" onclick="twCrewBoard._rw(\'f\')">Доработка <b>'+qtyS(rwSum(S.rw.free))+'</b></button>'+(b>0?'<button class="cb-fst cb-rwc" onclick="twCrewBoard._rw(\'b\')">Возвраты <b>'+qtyS(b)+'</b></button>':'')
    // вернула финальная приёмка (25.12.2026): «Переделка» ждёт шлифовки, «Перекраска» — малярку; по покрытию и только когда есть что ставить в план
    +[['coat','Переделка'],['paint','Перекраска']].map(function(q){ var a=S.rw[q[0]]||[], n=rwSum(a); return n>0?'<button class="cb-fst cb-rwc" onclick="twCrewBoard._rw(\''+q[0]+'\')">'+q[1]+': '+(rwKinds(a)||'<b>'+qtyS(n)+'</b>')+'</button>':''; }).join(''); }
  function rwKinds(a){ var m={}; a.forEach(function(x){ var k=String(x.f||'').indexOf('c:')===0?'c':x.f||''; m[k]=r2((m[k]||0)+x.qty); });
    return [['oil','масло'],['lak','лак'],['c','краска']].filter(function(q){ return m[q[0]]>0; }).map(function(q){ return q[1]+' <b>'+qtyS(m[q[0]])+'</b>'; }).join(' · '); }
  var RWN={ f:'Доработка', b:'Возвраты', coat:'Переделка', paint:'Перекраска' }, RWH={ f:'После станка. Доделать руками может любой.', b:'Приёмка вернула человеку. Исправляет сам, можно отдать другому.', coat:'Вернула приёмка на сборку. Подшлифовать может любой, потом перекраска.', paint:'Подшлифовано и принято. Покрасить ещё раз тем же покрытием.' }, RW0={ f:'На доработке ничего не лежит', b:'Возвратов нет', coat:'На переделке ничего не лежит', paint:'На перекраске ничего не лежит' };
  // k — из какого списка: у одной детали бывают и доработка, и переделка, и перекраска; у переделки и перекраски работа своя на каждое покрытие
  function rwIs(r,k,x){ var op=r.op||'', pt=/^(Перекраска|Переделка (лака|масла|цвета))/.test(op), sd=op==='Переделка шлифовки'&&!!(S.rw&&S.rw.coat);
    return k==='paint'?pt&&lc(r.fin)===lc(x.fin):k==='coat'?sd&&lc(r.fin)===lc(x.fin):k==='b'||!(pt||sd); }
  function rwRef(x,owner,k){ return (S.refs||[]).filter(function(r){ return r.fin!=null&&rwIs(r,k,x)&&lc(r.detail)===lc(x.d)&&(owner?r.rw&&r.rw.id===owner&&(r.rw.opId||'')===x.op:!r.rw)&&r.avail>0; })[0]; }
  function rwWhere(x){ return x.plan.length?'<i class="cb-rwp">в плане: '+x.plan.map(function(q){ return esc(shortName(q.who))+' '+qtyS(q.qty)+', '+esc(q.date); }).join('; ')+'</i>':''; }
  function openRw(k){
    if(!S.rw) return; var f=k!=='b', a=k==='b'?rwBack():k==='f'?S.rw.free:S.rw[k]||[], who='';
    openDlg('flow','<div class="cb-dh"><span><b>'+RWN[k]+'</b><span class="cb-hint">'+(a.length?'лежит '+qtyS(rwSum(a)):'')+'</span></span>'+xBtn()+'</div>'+(a.length?'<div class="cb-rwt">'+RWH[k]+'</div>':'')
      +'<div class="cb-list" id="cbFl">'+(!a.length?'<div class="muted cb-li0">'+RW0[k]+'</div>':a.map(function(x,n){
        var h='', left=r2(x.qty-rwPlan(x));
        // возвраты — по людям: имя один раз, под ним его детали
        if(!f&&x.who!==who){ who=x.who; h='<div class="cb-rwh"><b>'+esc(nm2(who))+'</b>'+(function(m){ return m.length>1?'<span>'+qtyS(rwSum(m))+' шт</span>':''; })(a.filter(function(y){ return y.who===who; }))+'</div>'; }
        return h+'<div class="cb-rwr"><span class="cb-lt"><b>'+esc(x.d)+'</b>'+(f?(x.fin?'<i>'+(String(x.f||'').indexOf('c:')===0?'краска · ':'')+esc(x.fin)+'</i>':''):'<i>с '+esc(x.since)+'</i>')+rwWhere(x)+'</span><span class="cb-ln">'+qtyS(x.qty)+' шт</span>'
          +(S.rw.can&&left>0&&(f||x.place)?'<button class="sec sm" data-go="'+n+'">'+(f?'В план':'Другому')+'</button>':'')+'</div>'
          +(x.no?'<div class="cb-rwn">Ответ: «'+esc(x.no.text)+'».'+(x.no.by?' Приёмка: '+esc(nm2(x.no.by))+', '+esc(x.no.at)+'.':'')
            +(S.rw.can?'<div><button class="sec sm" data-keep="'+n+'">Возврат верный</button><button class="sec sm" data-undo="'+n+'">Отменить приёмку</button></div>':'')+'</div>':''); }).join(''))+'</div><div id="cbErr"></div>',{ rw:k });
    var el=$('cbFl'); el.addEventListener('click',function(e){ var t=e.target, v;
      if((v=t.getAttribute('data-go'))!=null) rwGive(a[+v],k); else if((v=t.getAttribute('data-keep'))!=null) rwNo(a[+v],k,''); else if((v=t.getAttribute('data-undo'))!=null) rwNo(a[+v],k,'1'); });
  }
  function rwGive(x,k){
    var r=rwRef(x,k==='b'?x.whoId:'',k), can=r2(x.qty-rwPlan(x)); if(!r){ dlgErr('Список работ ещё загружается, нажмите ещё раз'); loadRefs(); return; }
    openWho({ x:{ op:k==='coat'||k==='paint'?r.op:'Доработка', key:r.op, item:x.d }, r:r, can:can },function(){ openRw(k); },k==='b'?x.who:'');
  }
  function rwNo(x,k,undo){
    var d=S.dlg; if(!d||d.busy) return; if(undo&&!window.confirm('Отменить приёмку «'+x.d+'»? Деталь снова встанет в список приёмщика целиком, её примут заново.')) return;
    d.busy=true; dlgErr('');
    S.o.api({ vapi:'reworkno', act:x.no.act, undo:undo }).then(function(r){ d.busy=false; if(!r||!r.ok){ if(S.dlg===d) dlgErr((r&&r.error)||'не записалось'); return; }
      if(S.dlg===d) closeDlg(); say(undo?'Приёмка отменена, примут заново: '+esc(x.d):'Возврат оставлен: '+esc(x.d)); rwLoad(); loadRefs(); }).catch(function(){ d.busy=false; if(S.dlg===d) dlgErr('Связь оборвалась, попробуйте ещё раз'); });
  }
  // чужой возврат — только с вопросом: хозяин за эти детали ничего не получит
  function rwPay(){ return Math.round(((S.rw&&S.rw.koef)||0.3)*100)+' %'; }
  // блок с чужим возвратом тянут на другого человека — тот же вопрос
  function rwMoveOk(t,to){ if(!t.rw||!t.rw.owner||t.rw.owner===to) return true; return rwAsk(to,[{ q:Math.max(0,t.qty-(t.done||0)), r:{ detail:t.detail, rw:t.rw } }]); }
  function rwAsk(name,list){ var a=list.filter(function(x){ return x.r.rw&&x.r.rw.owner!==name; }); if(!a.length) return true;
    return window.confirm(a.map(function(x){ return x.r.detail+', '+qtyS(num(x.q))+' шт. Вернули: '+shortName(x.r.rw.owner)+', сделает: '+shortName(name)+'.\n'+shortName(name)+' получит '+rwPay()+' расценки, '+shortName(x.r.rw.owner)+' за эти детали не получит ничего.'; }).join('\n\n')); }
  // кому дать: сверху те, кто эту операцию делает чаще, при равном — у кого сегодня меньше работы
  function openWho(y,back,not){
    var ps=people().filter(function(p){ return p.status!=='не вышел'&&p.name!==not; }).map(function(p){ var b=0; p.tasks.forEach(function(t){ if(!t.unplanned&&!t.ov) b+=t.dur; }); return { p:p, n:skillOf(y.x.key||y.x.op,p.name), b:b }; });
    var g=function(n){ return n>=10?2:n>=2?1:0; };
    ps.sort(function(a,b){ return g(b.n)-g(a.n)||a.b-b.b||b.n-a.n; });
    openDlg('flow','<div class="cb-dh"><span><b>Кому</b><span class="cb-hint">'+esc(y.x.op)+' · '+esc(y.x.item)+' · '+qtyS(y.can)+' шт</span></span>'+xBtn()+'</div>'
      +'<div class="cb-list" id="cbFl">'+ps.map(function(q,n){ return '<div class="cb-li" role="button" tabindex="0" data-i="'+n+'"><span class="cb-lt"><b>'+esc(nm2(q.p.name))+'</b><i>'+['почти не делал','делал','делает часто'][g(q.n)]+'</i></span><span class="cb-ln">'+(q.b?'занят '+durS(q.b):'свободен')+'</span></div>'; }).join('')+'</div>'
      +'<div><button class="gho sm" id="cbFlB">← к списку работ</button></div>',{});
    $('cbFlB').addEventListener('click',back);
    onRow('cbFl',function(n){ openAdd(ps[n].p.name,null); var d=S.dlg; if(!d) return; d.list=[y.r]; pick(0); if(d.bag[0]){ d.bag[0].q=d.bag[0].qa=y.can; bagDraw(); } });
  }
  var ORDER=['Закрыть день: принять наряды, спросить о несданном, внести переучёт','Узкое место — первым: два человека, чтобы не встало в обед','Раскрою — работу на день: без него через два дня встанут все','Остальным — крупные партии, на весь день, сначала то, что держит ближайший комплект','Проверить план, исправить и разослать'];
  function openCheck(){
    openDlg('check','<div class="cb-dh"><span><b>Проверка плана</b><span class="cb-hint">на <b>'+dmy(S.date)+'</b></span></span>'+xBtn()+'</div><div id="cbCk"><div class="muted cb-li0">проверяю…</div></div>'
      +'<details class="cb-ordr"><summary>Порядок планирования</summary><ol>'+ORDER.map(function(x){ return '<li>'+x+'</li>'; }).join('')+'</ol></details>',{});
    var d=S.dlg, fail=function(t){ if(S.dlg===d) $('cbCk').innerHTML='<div class="err cb-li0">'+esc(t)+'</div>'; };
    S.o.api({ vapi:'crewcheck', date:S.date }).then(function(r){ if(S.dlg!==d) return; if(!r||!r.ok){ fail((r&&r.error)||'не проверилось'); return; } d.r=r; checkDraw(); }).catch(function(){ fail('Связь оборвалась, попробуйте ещё раз'); });
    d.bg.addEventListener('click',function(e){ var a=closest(e.target,'cb-ckr'), m=closest(e.target,'cb-ckm'); if(m){ var k=m.getAttribute('data-k'); if(k) d.open=(d.open||{}), d.open[k]=1; else d.all=1; checkDraw(); }
      else if(a){ var p=a.getAttribute('data-i').split('.'); checkGo(d.groups[+p[0]].rows[+p[1]]); } });
  }
  // не больше пяти видов замечаний и четырёх строк в каждом: остальное — по нажатию, с числом
  function checkDraw(){
    var d=S.dlg, g=d.r.groups, cap=function(t){ return t.charAt(0).toUpperCase()+t.slice(1); }, vis=d.all?g:g.slice(0,5); d.groups=g;
    $('cbCk').innerHTML=d.r.empty?'<div class="muted cb-li0">На этот день работ ещё не поставили.</div>':!g.length?'<div class="ok cb-li0">Замечаний нет — можно рассылать.</div>'
      :vis.map(function(x,i){ var op=d.open&&d.open[x.kind], rs=op||x.rows.length<=5?x.rows:x.rows.slice(0,4);
        return '<div class="cb-ckg'+(x.bad?' bad':'')+'"><b>'+esc(cap(x.title))+(x.rows.length>1?' <i>'+x.rows.length+'</i>':'')+'</b>'+rs.map(function(y,j){ return '<button class="cb-ckr" data-i="'+i+'.'+j+'">'+esc(y.what)+'</button>'; }).join('')
          +(rs.length<x.rows.length?'<button class="cb-ckm" data-k="'+x.kind+'">ещё '+(x.rows.length-rs.length)+'</button>':'')+'</div>'; }).join('')
        +(vis.length<g.length?'<button class="cb-ckm">ещё замечания: '+(g.length-vis.length)+'</button>':'');
  }
  // замечание ведёт к месту: участок — его работы, блок или человек — подсветить на доске
  function checkGo(y){
    if(y.site&&S.flow){ for(var i=0;i<S.flow.sites.length;i++) if(S.flow.sites[i].site===y.site){ openFlow(i); return; } }
    closeDlg(); var ids=y.ids||[], el=[], a=S.el.querySelectorAll(ids.length?'.cb-blk':'.cb-row'), k;
    for(k=0;k<a.length;k++) if(ids.length?ids.indexOf(a[k].getAttribute('data-id'))>=0:a[k].getAttribute('data-w')===y.who) el.push(a[k]);
    if(!el.length) return;
    try{ el[0].scrollIntoView({ block:'center', inline:'center' }); }catch(e){ el[0].scrollIntoView(); }
    el.forEach(function(x){ x.classList.add('hit'); }); S.actAt=Date.now(); setTimeout(function(){ el.forEach(function(x){ x.classList.remove('hit'); }); },4000);
  }
  // Серая подсказка «что дальше» (идея владельца 13.12.2026): поставил работу — следом у этого же человека серым одна следующая; нажал — встала, сделал
  // что-то другое — исчезла. Правило: следующая операция этой же детали, если человек её делает; иначе — узкое место, та же операция, ближайший комплект.
  function taskIds(name){ var p=person(name), o={}; if(p) p.tasks.forEach(function(t){ o[t.id]=1; }); return o; }
  function ghNext(name,had){
    var p=person(name), c=cfg(), last=null; S.gh=null; if(!p||!S.flow||!S.refs||S.d.date<S.d.today) return;
    p.tasks.forEach(function(t){ if(!had[t.id]&&!t.unplanned&&!t.ov) last=t; }); if(!last) return;
    var at=Math.max(busyTo(p),isToday()?Math.ceil(mskNow()/c.snap)*c.snap:0), free=c.to-at, g=null; if(free<30) return;
    var fit=function(r){ return Math.floor(free/60*c.hourRate*c.efficiency/r.rate); };
    // следующая операция той же детали; учётные шаги без расценки («Приёмка на сборку», «Приёмка шлифовки») проходим насквозь
    if(last.op&&!mMany(last)){ var r=refOf(last), n, i, key=r&&refKey(r); for(n=0;r&&n<5;n++){ var nx=null; for(i=0;i<S.refs.length;i++) if(S.refs[i].fin==null&&preds(S.refs[i]).map(lc).indexOf(lc(r.op))>=0&&refKey(S.refs[i])===key){ nx=S.refs[i]; break; } r=nx; if(r&&r.rate>0) break; }
      if(r&&r.rate>0&&skillOf(r.op,name)>=2){ var q=Math.floor(Math.min(last.qty,r.left-planned(key,r.op),fit(r))); if(q>0&&q>=Math.min(20,last.qty)) g={ r:r, q:q, why:'следующая операция этой детали', col:last.colour&&(r.cols||[]).some(function(x){ return x.id===last.colour.id; })?last.colour.id:'' }; } }
    if(!g){ var all=[]; S.flow.sites.forEach(function(s){ siteRows(s).forEach(function(y,i){ var same=last.op&&lc(y.x.op)===lc(last.op);
        all.push({ y:y, why:s.neck?'узкое место: '+s.site:(same?'та же операция':(y.x.holds?'для «'+y.x.holds+'»':s.site)), k:(s.neck?0:same?1000:y.x.holds?2000:3000)+i }); }); });
      all.sort(function(a,b){ return a.k-b.k; });
      for(var j=0;j<all.length&&!g;j++){ var z=all[j], zq=Math.floor(Math.min(z.y.can,fit(z.y.r))); if(skillOf(z.y.x.op,name)<3||zq*z.y.r.rate<8||(zq<20&&z.y.can>=40)) continue; g={ r:z.y.r, q:zq, why:z.why, col:'' }; } }
    if(!g) return; g.name=name; g.at=at; g.dur=Math.min(free,calcDur(g.q,g.r.rate)); S.gh=g; draw();
  }
  function ghHtml(p,sc){ var g=S.gh; if(!g||g.name!==p.name) return '';
    var what=g.r.op+' · '+(g.r.model||g.r.detail)+' · '+qtyS(g.q)+' шт';
    return '<button class="cb-gh" style="left:'+((g.at-sc.from)/sc.span*100).toFixed(3)+'%;width:'+(g.dur/sc.span*100).toFixed(3)+'%" title="'+esc(what+' — '+g.why)+'. Нажмите — поставить"><b>＋ '+esc(what)+'</b><i>'+esc(g.why)+'</i></button>'; }
  function ghTake(){ var g=S.gh, r=g&&g.r; if(!r||S.busy) return; S.gh=null;
    var np={ op:r.op, detail:r.detail, order:r.order, eq:r.eq, model:r.model, rate:r.rate, qty:g.q, title:'' }; if(r.canMachine) np.machine=r.mach?1:0; if(g.col) np.colourId=g.col;
    create(g.name,np); }

  // ─── телефон бригадира (владелец 29.11.2026): день человека списком, «＋ Новое задание», «когда», частые операции квадратиками ───
  function mskNow(){ var d=new Date(); return ((d.getUTCHours()+3)%24)*60+d.getUTCMinutes(); }   // Минск, не часы телефона
  function isToday(){ return !!(S.d&&S.d.date===S.d.today); }
  function mainTasks(p){ return p.tasks.filter(function(t){ return !t.ov; }).sort(function(a,b){ return a.start-b.start; }); }
  function running(p){ if(!isToday()) return null; var n=mskNow(); return mainTasks(p).filter(function(t){ return t.start<n&&t.start+t.dur>n; })[0]||null; }
  function busyTo(p){ var e=0; mainTasks(p).forEach(function(t){ e=Math.max(e,t.start+t.dur); }); return e; }
  function tLabel(t){ return t.op?(t.op+(dName(t)?' · '+dName(t):'')+(t.qty&&!mMany(t)?' · '+qtyS(t.qty)+' шт':'')+(t.colour?', '+colN(t.colour):'')):t.title; }
  function whenOpts(p){
    var c=cfg(), end=Math.max(c.from,busyTo(p)), out=[];
    if(isToday()){ var n=Math.ceil(mskNow()/c.snap)*c.snap, cur=running(p);
      if(n<c.to+240){ out.push({ k:'after', l:cur?'после текущей':(n<c.from?'первым':'сейчас'), at:cur?cur.start+cur.dur:Math.max(c.from,n) });
        if(cur) out.push({ k:'now', l:'⚡ срочно', at:Math.max(c.from,n), cur:cur }); } }
    if(!out.length||out[0].at<end) out.push({ k:'end', l:'в конец', at:end });
    return out;
  }
  function whenChips(){ var d=S.dlg, wb=$('cbWhen'); if(!d||!wb) return;
    wb.innerHTML=d.opts.map(function(o){ return '<button class="chip'+(o===d.opt?' on':'')+'" data-k="'+o.k+'">'+o.l+' · '+hm(o.at)+'</button>'; }).join(''); }
  // «по порядку» (владелец 01.12.2026: вклинить операцию между двумя другими без выбора места): у человека уже стоят другие операции
  // этой же детали — новая встаёт по техпорядку: сразу после предыдущей операции, а если её нет — перед следующей. По порядку работ,
  // не по часам: к вечеру план отстаёт от времени. Совпало с «в конец» или с «после текущей» — отдельной кнопки нет.
  // ponytail: место считается по первой из выбранных работ, остальные встают следом; каждой своё место — когда понадобится
  function sameItem(a,b){ return a.order===b.order&&a.level===b.level&&(a.level==='изделие'?lc(a.model)===lc(b.model)&&lc(a.eq)===lc(b.eq):lc(a.detail)===lc(b.detail)); }
  function techOpt(p,r,base){
    if(!p||!r||r.fin!=null) return null;
    // встаёт после ВСЕХ более ранних операций детали (pe — когда кончится последняя из них), в подписи — ближайшая по техпорядку (prev);
    // параллельный блок (раскрой на ЧПУ) — тоже шаг цепочки
    var prev=null, next=null, pr=-1, pe=0;
    p.tasks.forEach(function(t){ if(t.unplanned) return; var x=refOf(t); if(!x||!sameItem(x,r)) return;
      if(isBefore(x,r)){ pe=Math.max(pe,t.start+t.dur); if(x.rank>pr||(x.rank===pr&&t.start>prev.start)){ pr=x.rank; prev=t; } }
      else if(isBefore(r,x)){ if(!next||t.start<next.start) next=t; } });
    if(!prev&&!next) return null;
    var at=prev?pe:next.start;
    if(next&&next.start<at) next=null;   // следующая операция уже идёт или стоит раньше — «перед ней» не получится
    if(!prev&&!next) return null;
    if(base.some(function(o){ return o.at===at; })) return null;
    return { k:'tech', l:'по порядку', at:at, prev:prev, next:next };
  }
  function techSync(){
    var d=S.dlg; if(!d||d.kind!=='add'||d.start!=null||!d.base||!d.base.length) return;
    var t=d.bag.length?techOpt(person(d.name),bagOrder(d.bag)[0].r,d.base):null, had=!!(d.opt&&d.opt.k==='tech');
    d.opts=t?[t].concat(d.base):d.base;
    if(t&&(had||!d.optT)) d.opt=t; else if(had) d.opt=d.base[0];
    whenChips();
  }
  function whenDraw(){
    var d=S.dlg; if(!d||d.kind!=='add'||!d.opt) return; var o=d.opt, p=person(d.name), c=cfg(), box=$('cbCut'), tip=$('cbWhenTip'); if(!p||!tip) return;
    if(box&&box.getAttribute('data-k')!==o.k){ box.setAttribute('data-k',o.k); var cur=o.cur;
      box.innerHTML=o.k!=='now'||!cur?'':!cur.op?'<div class="cb-hint">«'+esc(cur.title)+'» прервётся сейчас и продолжится после нового задания</div>'
        :cur.cut||!(S.d&&S.d.can)?'<div class="cb-hint">«'+esc(tLabel(cur))+'» прервётся и продолжится после нового задания. Сделанное по раскрою отметьте в окне блока</div>'
        :'<div class="cb-donebox"><label for="cbCutN">Сделал по «'+esc(cur.op+(cur.model||cur.detail?' · '+(cur.model||cur.detail):''))+'» из '+qtyS(cur.qty)+'</label><span class="cb-step"><button class="sec" data-st="-1" aria-label="меньше">−</button>'
          +'<input id="cbCutN" inputmode="decimal" autocomplete="off" value="'+(cur.done?String(cur.done).replace('.',','):'')+'"><button class="sec" data-st="1" aria-label="больше">＋</button></span>'
          +'<div class="cb-hint wide">запишется ему в наряд — заработок он увидит сразу; остаток встанет после нового задания</div></div>';
      var st=box.querySelectorAll('.cb-step button'); for(var i=0;i<st.length;i++) st[i].addEventListener('click',function(){ var e=$('cbCutN'), v=num(e.value); e.value=String(Math.max(0,r2((v>0?v:0)+(+this.getAttribute('data-st'))))).replace('.',','); }); }
    if(o.k==='at'||o.k==='tech'){
      var L=landing(d.name,'',o.at,d.dur||c.snap,false), e2=L.push?busyTo(p)+(d.dur||0):Math.max(busyTo(p),L.start+(d.dur||0));
      var why=o.k==='tech'?' — по техпорядку: '+[o.prev?'после «'+esc(o.prev.op)+'»':'',o.next?'перед «'+esc(o.next.op)+'»':''].filter(Boolean).join(' и '):(o.ctx?' — '+esc(o.ctx):'');
      tip.innerHTML='с <b>'+hm(L.start)+'</b>'+why+(L.push?' · сдвинется работ: '+L.push:'')
        +(d.dur&&e2>c.to?' · <span class="err">день кончится в '+hm(e2)+' — на '+durS(e2-c.to)+' позже смены</span>':'');
      return;
    }
    var after=mainTasks(p).filter(function(t){ return t.start>=o.at&&stateOf(t).pct<100; }).length+(o.k==='now'?1:0), end=Math.max(busyTo(p),o.at)+(d.dur||0);
    tip.innerHTML='с <b>'+hm(o.at)+'</b>'+(o.k!=='end'&&after?' · сдвинется работ: '+after:'')+(d.dur&&end>c.to?' · <span class="err">день кончится в '+hm(end)+' — на '+durS(end-c.to)+' позже смены</span>':'');
  }
  // семейства операций: «Шлифовка финиш» и «Шлифовка торцов» — один квадратик; масло, лак и цвет — «Покрытие»
  var FAM={ 'машинная':'Станок', 'грунтовка':'Покрытие', 'покраска':'Покрытие', 'покрытие':'Покрытие', 'шпатлевка':'Шпатлёвка', 'шпатлёвка':'Шпатлёвка' };
  function famOf(op){ var w=lc(op).split(/\s+/)[0]||''; return FAM[w]||(w.charAt(0).toUpperCase()+w.slice(1)); }
  function fams(){
    var m={}, fq=S.freq||{};
    (S.refs||[]).forEach(function(r){ if(!(r.left>0)) return; var f=famOf(r.op), x=m[f]||(m[f]={ name:f, ops:[], n:0, avail:0, fq:0 });
      if(x.ops.indexOf(r.op)<0){ x.ops.push(r.op); x.fq+=fq[r.op]||0; } x.n++; if(r.avail>0) x.avail++; });
    return Object.keys(m).map(function(k){ return m[k]; }).sort(function(a,b){ return b.fq-a.fq||b.avail-a.avail; });
  }
  function tilesDraw(){
    var d=S.dlg, L=$('cbList'), fs=fams(), TOP=7; d.list=[]; d.sel=-1;
    if(d.fam&&d.fam.all){   // «Другие операции» — все операции списком
      var ops=[]; fs.forEach(function(f){ f.ops.forEach(function(op){ ops.push(op); }); }); ops.sort(function(a,b){ return a.localeCompare(b,'ru'); });
      L.innerHTML='<button class="gho sm cb-fb" data-b="1">← частые операции</button>'+ops.map(function(op){ var n=(S.refs||[]).filter(function(r){ return r.op===op&&r.avail>0; }).length;
        return '<div class="cb-li" data-op="'+esc(op)+'"><span class="cb-lt"><b>'+esc(op)+'</b></span><span class="cb-ln">'+(n?'можно сейчас: '+n:'')+'</span></div>'; }).join('');
    } else if(d.fam){   // операция выбрана — детали: сначала то, что лежит перед ней, потом участок человека
      var p=person(d.name), home=(p&&p.home)||'', sub=d.fam.sub||'';
      d.list=(S.refs||[]).filter(function(r){ return r.left>0&&(sub?r.op===sub:d.fam.ops.indexOf(r.op)>=0); })
        .sort(function(a,b){ return (b.avail>0?1:0)-(a.avail>0?1:0)||(a.group===home?0:1)-(b.group===home?0:1)||b.avail-a.avail||b.left-a.left; }).slice(0,40);
      L.innerHTML='<button class="gho sm cb-fb" data-b="1">← '+esc(d.fam.name)+'</button>'
        +(d.fam.ops.length>1?'<div class="cb-when cb-sub"><button class="chip'+(sub?'':' on')+'" data-s="">все</button>'+d.fam.ops.map(function(op){ return '<button class="chip'+(op===sub?' on':'')+'" data-s="'+esc(op)+'">'+esc(op)+'</button>'; }).join('')+'</div>':'')
        +(d.list.length?d.list.map(function(r,i){ return refRow(r,i,-1); }).join(''):'<div class="muted cb-li0">по открытым заказам этой работы нет — найдите поиском или напишите текстом</div>');
    } else L.innerHTML='<div class="cb-tiles">'+fs.slice(0,TOP).map(function(f){ return '<button class="cb-tile sec" data-f="'+esc(f.name)+'"><b>'+esc(f.name)+'</b><i>'+(f.avail?'можно сейчас: '+f.avail:'по заказам: '+f.n)+'</i></button>'; }).join('')
      +'<button class="cb-tile sec oth" data-f="*"><b>Другие операции</b><i>все '+fs.reduce(function(a,f){ return a+f.ops.length; },0)+' — списком</i></button></div>';
    var it=L.querySelectorAll('[data-f],[data-op],[data-s],[data-b],.cb-li[data-i]');
    for(var i=0;i<it.length;i++) it[i].addEventListener('click',function(){ var x=this, dd=S.dlg; if(!dd) return;
      if(x.hasAttribute('data-i')){ pick(+x.getAttribute('data-i')); return; }
      if(x.hasAttribute('data-b')) dd.fam=dd.fam&&!dd.fam.all&&dd.fam.from?dd.fam.from:null;
      else if(x.hasAttribute('data-s')) dd.fam.sub=x.getAttribute('data-s');
      else if(x.hasAttribute('data-op')) dd.fam={ name:x.getAttribute('data-op'), ops:[x.getAttribute('data-op')], from:dd.fam };
      else { var fn=x.getAttribute('data-f'); dd.fam=fn==='*'?{ all:true }:fs.filter(function(f){ return f.name===fn; })[0]; }
      tilesDraw(); });
  }
  function addTip(){ return narrow()?'нет нужного — впишите текстом и нажмите ввод на клавиатуре':'Enter — записать текстом · ↓ и Enter — выбрать работу из списка'; }
  function newTask(){ var d=S.dlg; if(!d) return; openAdd(d.name,null); }

  // ─── телефон: зажать блок — поднять; тянуть пальцем или нажать, куда положить (владелец 29.11.2026) ───
  function lpStart(e){
    if(S.dlg||!S.d||S.pr||e.touches.length!==1) return; var blk=closest(e.target,'cb-blk'); if(!blk||blk.classList.contains('ghost')) return;
    var t0=e.touches[0]; lpStop(); S.lp={ blk:blk, id:blk.getAttribute('data-id'), x:t0.clientX, y:t0.clientY, cx:t0.clientX, cy:t0.clientY, on:false, moved:false };
    S.lp.timer=setTimeout(lift,450);
  }
  function lift(){
    var g=S.lp; if(!g) return; g.on=true; S.mv={ id:g.id }; g.blk.classList.add('lifted'); mvBar();
    try{ if(navigator.vibrate) navigator.vibrate(20); }catch(e){}
    S.lpT=setInterval(function(){ var gg=S.lp, w=$('cbWrap'); if(!gg||!gg.moved||!w) return; var r=w.getBoundingClientRect(),
      dx=gg.cx<r.left+110?-14:gg.cx>r.right-36?14:0, dy=gg.cy<70?-14:gg.cy>window.innerHeight-70?14:0;
      if(dx) w.scrollLeft+=dx; if(dy){ w.scrollTop+=dy; window.scrollBy(0,dy); } if(dx||dy) lpOver(); },40);
  }
  function lpMove(e){
    var g=S.lp; if(!g) return; var t0=e.touches[0];
    if(!g.on){ if(Math.abs(t0.clientX-g.x)>10||Math.abs(t0.clientY-g.y)>10) lpStop(); return; }   // повёл сразу — это прокрутка
    e.preventDefault(); g.moved=true; g.cx=t0.clientX; g.cy=t0.clientY; lpOver();
  }
  function laneAt(x,y){ var el=document.elementFromPoint(x,y), ln=el&&closest(el,'cb-lane'); return ln&&!ln.classList.contains('cb-hours')?ln:null; }
  function lpOver(){
    var g=S.lp, ln=laneAt(g.cx,g.cy), f=taskBy(g.id); dropHide(); if(!f) return;
    if(!ln){ tipAt('отпустите на строке человека',g.cx,g.cy); return; }
    var rw=closest(ln,'cb-row'); if(rw) rw.classList.add('drop');
    dropShow(ln,g.id,minAt(ln,g.cx,scale()),f.t.dur,!!f.t.ov,g.cx,g.cy);
  }
  function lpEnd(){
    var g=S.lp; lpStop(); if(!g||!g.on) return;   // короткое нажатие — обычный click
    S.lpEnd=Date.now();
    if(!g.moved) return;   // зажали и отпустили — ждём нажатия, куда положить (S.mv остаётся)
    var ln=laneAt(g.cx,g.cy); if(ln) dropAt(g.id,ln.getAttribute('data-w'),minAt(ln,g.cx,scale())); else say('Отпустили мимо строки — блок остался на месте');
    mvOff();
  }
  function lpStop(){ var g=S.lp; if(g) clearTimeout(g.timer); S.lp=null; clearInterval(S.lpT); dropHide(); }
  function mvOff(){ if(!S.mv) return; S.mv=null; var b=S.el.querySelectorAll('.cb-blk.lifted'); for(var i=0;i<b.length;i++) b[i].classList.remove('lifted'); mvBar(); }
  // подсказка «поднят» — плашкой внизу экрана: строка над доской сдвинула бы доску под пальцем
  function mvBar(){ var b=S.mvB, f=S.mv&&taskBy(S.mv.id);
    if(!f){ if(b&&b.parentNode) b.parentNode.removeChild(b); return; }
    if(!b){ b=S.mvB=document.createElement('div'); b.className='cb-mvbar'; }
    b.innerHTML='<span>✋ <b>'+esc(tLabel(f.t))+'</b> — тяните пальцем или нажмите на строку и время, куда положить</span><button class="sec sm" onclick="twCrewBoard._mvOff()">Отмена</button>';
    if(!b.parentNode) document.body.appendChild(b); }
  // положить блок: время и человек; параллельность на телефоне не меняется (её ставят галочкой в окне блока)
  function dropAt(id,to,start){
    var f=taskBy(id); if(!f) return; var t=f.t, from=f.p.name; start=Math.max(0,start);
    if(start===t.start&&to===from) return;
    if(to!==from&&t.op&&t.qty>0&&t.done>=t.qty){ say('«'+esc(tLabel(t))+'» уже сделана — передавать нечего',1); return; }
    if(to!==from&&!rwMoveOk(t,to)) return;
    var patch={ start:start }; if(to!==from) patch.to=to;
    remember();
    send({ vapi:'crewtask', date:S.date, id:id, worker:from, patch:JSON.stringify(patch) },function(r){ merge(r.rows);
      say(to!==from?'↪ '+esc(shortName(to))+': '+esc(t.op||t.title)+(t.op&&t.done>0?' — остаток; сделанное ('+qtyS(t.done)+' шт) осталось у '+esc(shortName(from)):'')+' · «↶» вернёт':'Блок перенесён на '+hm(start)+' · «↶» вернёт'); });
  }

  // блок: количество, время, кому, удалить
  function openEdit(id){
    var f=taskBy(id); if(!f) return; var t=f.t, free=!t.op, h=hintOf(t);
    if(isM(t)) return openMach(id);
    var opts=people().map(function(p){ return '<option value="'+esc(p.name)+'"'+(p.name===f.p.name?' selected':'')+'>'+esc(nm2(p.name))+'</option>'; }).join('');
    // 26.11.2026: «Кому» — то же поле поиска, что в выработке и зарплате (tw-pick.js); имя лежит в скрытых cbWho / cbWith, сохранение не меняется.
    // Файл поиска не загрузился — остаются обычные списки.
    var pk=!!(window.pkHtml&&window.TWPICK), names=pickNames,
      whoTip=function(){ var w=$('cbWho'), e=$('cbWhoTip'); if(!w||!e) return; var to=w.value; e.className='cb-hint';
        e.textContent=!to||to===f.p.name?'':t.op&&t.qty>0&&t.done>=t.qty?'работа уже сделана — передавать нечего'
          :(t.op&&t.done>0?'у '+shortName(f.p.name)+' останется сделанное ('+qtyS(t.done)+' шт), '+shortName(to)+' уйдёт остаток '+qtyS(t.qty-t.done)+' шт':'')+(isToday()?(t.op&&t.done>0?' — ':'')+'встанет после его текущей работы':''); };
    if(pk){
      TWPICK.cbw={ val:'cbWho', must:true, rows:function(){ return names(); }, done:whoTip };
    }
    // «✓ Выполнено» (владелец 27.11.2026): отметка — строка наряда за рабочего; количество может отличаться от плана.
    // Работа текстом (владелец 29.11.2026): сумма сразу предложена — часы блока × ставка часа; поправили — блок её помнит
    // («Сохранить»), пусто — снова по часам; при «Выполнено» пусто — без оплаты. День впереди — поле среди остальных полей.
    // Поле — «сделано ВСЕГО по блоку» (владелец 27.11.2026: вписал число рабочего — оно прибавилось сверху): сервер сам дописывает разницу
    // или убирает лишнее, повтор с тем же числом ничего не меняет. Подставляем: число из ответа «не так», иначе план (или записанное, если оно больше).
    var nk=(t.nack&&/^\d+([.,]\d+)?$/.test(String(t.nackNote||'').replace(/\s/g,'')))?num(t.nackNote):0;
    // приёмка (владелец 10.12.2026): рабочий сдал, принимающий видит сданное число, правит его, если посчитано неверно, и принимает одной кнопкой
    var acc=!free&&t.chk>0&&!!(S.d&&S.d.can&&S.d.can.approve);
    // простая карточка (владелец 10.12.2026: «слишком много всего; бригадиру с телефона — открыл, принял, поправил»): когда работа ждёт приёмки,
    // а на телефоне — у любой работы текущего и прошлых дней, в окне только факт (число и одна кнопка); правка задания свёрнута за «Изменить задание»
    // 11.12.2026 (владелец: «не делать компактного вида, где нужно нажимать „Изменить задание“») — короткое окно только у приёмки сданного
    var simple=!free&&!!(S.d&&S.d.can)&&S.d.date<=S.d.today&&acc;
    var canDone=!!(S.d&&S.d.can)&&S.d.date<=S.d.today, tot=free?0:(nk||(acc?t.done:Math.max(r2((t.qty||0)-(t.ret||0)),t.done||0))), doneLbl=acc?'✓ Принять':((!free&&t.done>0)?'✓ Записать':'✓ Выполнено'), doneHtml='';
    // станок — отметка работы (владелец 10.12.2026): операция одна, «руками / на станке» видно и меняется при планировании, отметке и приёмке
    var canM=!free&&!!t.canMachine;
    // доп. поля отметки: как резали (раскрой), руками или на станке, возвраты приёмки на сборку — одни и те же в обычной отметке и в приёмке
    // цвет не назван — спрашиваем здесь же, до записи
    var askC=!free&&!t.colour&&!isM(t)&&((t.cols&&t.cols.length)||((refOf(t)||{}).cols||[]).length);
    var xF=(askC?'<div class="cb-cut wide"><label>Какой цвет</label><div class="cb-cols" id="cbDCols"></div></div>':'')
          +(t.cut?'<span id="cbShW" hidden><label for="cbSh">Листов</label><input id="cbSh" inputmode="decimal" autocomplete="off"></span>'
            +'<div class="cb-cut" id="cbCutBox"><select id="cbMat" aria-label="как резали" title="общие с другими деталями листы записывают только в одном блоке"></select></div>':'')
          // станок (08.12.2026): оплата по времени — минуты (по умолчанию длина блока; уже записанные не повторять); приёмка на сборку — возвраты
          +(canM?'<div class="cb-cut wide cb-mrow"><label>'+(t.done>0||t.chk>0?'Как делали':'Как делаем')+'</label>'+machSeg('cbMach')
            +'<span id="cbMinW" hidden><label for="cbMin">Минут на станке</label><input id="cbMin" inputmode="numeric" autocomplete="off" value="'+(t.machine&&t.done>0?'0':String(t.dur||''))+'"></span>'
            +'<div class="cb-hint" id="cbMachTip"></div></div>'
           :t.pay==='по времени'?'<div class="cb-cut wide"><label for="cbMin">Минут на станке</label><input id="cbMin" inputmode="numeric" autocomplete="off" value="'+(t.done>0?'0':String(t.dur||''))+'">'
            +'<div class="cb-hint">'+(t.done>0?'минуты уже записаны — впишите только добавленные':'оплата по времени')+'</div></div>':'')
          +(isSand(t)?'<div class="cb-cut wide" style="display:flex"><label for="cbRws">'+(t.ret>0?'Ещё на доработку':'На доработку')+'</label><input id="cbRws" style="width:76px;flex:none" inputmode="numeric" autocomplete="off" placeholder="0">'
              +(t.ret>0?'<span class="cb-hint">уже записано '+qtyS(t.ret)+'</span>':'')+'</div>'
           :isRet(t)?'<div class="cb-cut wide"><label for="cbRws">Вернул на шлифовку</label><input id="cbRws" inputmode="numeric" autocomplete="off" placeholder="0">'
            +'<label for="cbRwp">маляру</label><input id="cbRwp" inputmode="numeric" autocomplete="off" placeholder="0"></div>':'');
    var xT=t.cut?'<div class="cb-hint wide" id="cbCutTip"></div>':'';
    if(canDone){
      var undoB=t.board?'<button class="gho sm" onclick="twCrewBoard._undone()" title="убрать последнюю запись, сделанную с доски">снять отметку</button>':'';
      if(free) doneHtml=t.dn>0
        ?'<div class="cb-donebox"><span class="cb-hint ok">✓ Отмечено'+(t.rub>0?' · '+qtyS(t.rub)+' р.':' · без оплаты')+'</span><span class="cb-sp"></span>'+undoB+'</div>'
        :'<div class="cb-donebox">'+sumF(t,'без оплаты',!S.d.can.approve)
          +'<button class="green" id="cbDoneBtn" onclick="twCrewBoard._done()">✓ Выполнено</button><div class="cb-hint wide" id="cbSumTip"></div></div>';
      else if(acc){ var kf=t.koef!=null?t.koef:1, ov=h&&h.over?(h.ref.left>0?'по заказу осталось '+qtyS(h.ref.left)+' шт':'по заказу уже сделано '+qtyS(h.ref.done)+' из '+qtyS(h.ref.need)+' — это сверх заказа'):'';
        var xA=t.done>0?xF.replace('<div class="cb-cut wide"><label for="cbMin"','<div class="cb-cut wide cb-fold" id="cbMinBox"><label for="cbMin"'):xF;
        doneHtml='<div class="cb-donebox cb-accbox'+(xA&&xA.indexOf('cb-fold')<0&&!t.cut?' xf':'')+'">'
          +(t.nack?'<div class="cb-hint bad wide">рабочий не согласен'+(t.nackNote?': «'+esc(t.nackNote)+'»':'')+'</div>':'')
          +(ov?'<div class="cb-hint warn wide">⚠ '+esc(ov)+'</div>':'')
          // число одно — в поле; строка над ним говорит, что это за число, а изменили — «сдано 89 → станет 80» на том же месте
          +'<div class="cb-accl wide" id="cbAccTip"></div>'
          +(t.part?'<span class="cb-step" title="часть уже принята или отправлена на доработку — число подачи больше не правится: остаток принимается ниже, новая работа — новым блоком"><label>Подано всего</label><b class="cb-fixn">'+qtyS(r2(tot+(t.ret||0)))+'</b><input type="hidden" id="cbDone" value="'+(tot?String(tot).replace('.',','):'')+'"></span>'
            :'<span class="cb-step"><label for="cbDone">Подано всего</label><button class="sec" data-st="-1" aria-label="меньше">−</button>'
          +'<input id="cbDone" aria-label="сколько подано всего по блоку" inputmode="decimal" autocomplete="off" value="'+(tot?String(tot).replace('.',','):'')+'"><button class="sec" data-st="1" aria-label="больше">＋</button></span>')
          // стоимость крупно, коэффициент — рядом с ней (владелец 12.12.2026)
          +'<span class="cb-accpay"><b id="cbAccRub"></b><button class="gho sm cb-tg" data-open="cbKoefBox">коэф. '+numS(kf)+'</button></span>'
          +xA
          // приёмка части (21.12.2026): принять сейчас меньше, чем подано, — остальное ждёт дальше; на доработку — возвращается рабочему
          +(!isRet(t)&&!t.model?'<div class="cb-cut wide" id="cbPartBox" style="display:flex;flex-wrap:wrap;align-items:center;gap:var(--s-2)"><span style="display:inline-flex;align-items:center;gap:var(--s-2);white-space:nowrap"><label for="cbPart">Принять сейчас</label><input id="cbPart" style="width:76px;flex:none" inputmode="decimal" autocomplete="off" placeholder="всё"></span>'
            +'<span style="display:inline-flex;align-items:center;gap:var(--s-2);white-space:nowrap"><label for="cbRwA">'+(t.fix?'Не исправлено':'На доработку')+'</label><input id="cbRwA" style="width:76px;flex:none" inputmode="decimal" autocomplete="off" placeholder="0"></span><span class="cb-hint wide" id="cbPartTip">впишите часть — остальное останется ждать приёмки</span></div>':'')
          +'<button class="green" id="cbDoneBtn" data-l="✓ Принять" onclick="twCrewBoard._accept()">✓ Принять</button>'+xT
          +'<div class="cb-koef wide cb-fold" id="cbKoefBox"><label for="cbKoef">Коэф. к оплате</label><input id="cbKoef" inputmode="decimal" autocomplete="off" value="'+numS(kf)+'">'
            +'<button class="cb-koefgo" onclick="twCrewBoard._koef()">Применить коэф.</button><span class="cb-hint" id="cbKoefTip">1 — как по расценке; 0,8 — минус 20 %; 0 — не платить</span></div>'
          +'<div class="cb-accx wide">'+(t.pay==='по времени'&&t.done>0?'<button class="gho sm cb-tg" data-open="cbMinBox">＋ минуты станка</button>':'')+undoB+'</div></div>'; }
      else if(t.byHand!=null) doneHtml='<div class="cb-donebox"><span class="cb-hint wide'+(t.byHand>0?' ok':'')+'">'+(t.byHand>0?'✓ Сделано вместе с перетиркой: '+qtyS(t.byHand)+' шт':'Перетирка руками: торцы закроются вместе с ней')+'. Отдельно торцы сдают только после станка</span></div>';
      else doneHtml='<div class="cb-donebox">'
          // приёмка сданного рабочим (владелец 10.12.2026): принимает тот, кто проверяет наряды; до приёмки блок не зелёный
          +(t.chk>0?'<div class="cb-acc wide"><span class="cb-hint warn">рабочий сдал '+qtyS(t.chk)+' шт — ждёт приёмки · принимает бригадир</span></div>':'')
          +'<label for="cbDone" title="сколько сделано всего по этому блоку: впишите итог — запись исправится сама (больше — допишется разница, меньше — лишнее уберётся)">'+(isRet(t)?'Принято всего':'Сделано всего')+'</label><span class="cb-step"><button class="sec" data-st="-1" aria-label="меньше">−</button>'
          +'<input id="cbDone" inputmode="decimal" autocomplete="off" value="'+(tot?String(tot).replace('.',','):'')+'"><button class="sec" data-st="1" aria-label="больше">＋</button></span>'
          +xF
          // у того, кто принимает (21.12.2026): «Подать» — записать по количеству, деньги ждут приёмки; «Принять» — записать и принять сразу
          +(S.d.can&&S.d.can.approve?'<span class="cb-two wide"><button class="cb-subm" id="cbSubBtn" title="записать по количеству: детали посчитаны, деньги — после приёмки" onclick="twCrewBoard._submit()">Подать</button>'
              +'<button class="green" id="cbDoneBtn" data-l="✓ Принять" title="записать и принять сразу" onclick="twCrewBoard._done()">✓ Принять</button></span>'
            :'<button class="green" id="cbDoneBtn" data-l="'+doneLbl+'" onclick="twCrewBoard._done()">'+doneLbl+'</button>')+xT
          +(t.done>0||t.ret>0?'<div class="cb-hint ok wide">записано '+qtyS(t.done)+' из '+qtyS(t.qty)+' шт'+(t.ret>0?', '+retS(t):'')+(t.sheetsIn?' · листов '+qtyS(t.sheetsIn.n):'')+(t.rate?' · '+money(t.done*t.rate*(t.koef!=null?t.koef:1))+' ₽'+(t.koef!=null&&t.koef!==1?' (коэф. '+numS(t.koef)+')':''):'')+(t.wait==='ОТК'?' · ждёт: ОТК':'')+' '+undoB
            // телефон: коэффициент нужен редко — раскрывается по нажатию, окно короче (владелец 01.12.2026)
            +(S.d.can&&S.d.can.approve?'<button class="gho sm cb-tg" data-open="cbKoefBox">коэф. '+numS(t.koef!=null?t.koef:1)+'</button>':'')+'</div>':'')
          // коэффициент к оплате на сделанное (владелец 30.11.2026): ставится на строки наряда блока — сумма наряда и зарплата пересчитываются
          +(t.done>0&&S.d.can&&S.d.can.approve?'<div class="cb-koef wide cb-fold" id="cbKoefBox"><label for="cbKoef">Коэф. к оплате</label><input id="cbKoef" inputmode="decimal" autocomplete="off" value="'+numS(t.koef!=null?t.koef:1)+'">'
            +'<button class="cb-koefgo" onclick="twCrewBoard._koef()">Применить коэф.</button><span class="cb-hint" id="cbKoefTip">1 — как по расценке; 0,8 — минус 20 %; 0 — не платить</span></div>':'')
          +(t.nack?'<div class="cb-hint bad wide">рабочий не согласен'+(t.nackNote?': «'+esc(t.nackNote)+'»':'')+'. Впишите верное количество и нажмите «Записать» — лишнее уберётся само</div>':'')+'</div>';
    }
    // окно (владелец 29.11.2026: «всё растянуто»): шапка работы → «сделано» одной строкой → поля в две колонки, подпись над полем → кнопки в один ряд
    // все работы (13.12.2026, сначала упаковка): нехватка деталей — до кнопки, редкие кнопки одной строкой; упаковка: по варианту («Арка + горка») не видно, какой это товар — он в шапке;
    // у «BK Tower Foldable LAK» товар узнаётся из названия (общее слово) — не повторяем
    var isPk=/^упаковка/i.test(t.op||'');
    var metaT=esc([isPk&&t.model&&!String(t.eq||'').split(' ').some(function(w){ return w.length>3&&lc(t.model).indexOf(lc(w))>=0; })?t.eq:'',narrow()?shortName(f.p.name):nm2(f.p.name),rateT(t.rate)].filter(Boolean).join(' · '))+rwS(t)+(t.unplanned?' · <i class="cb-new">вне плана</i>':'');
    var head=free?'':('<div class="cb-picked cb-ttl"><span class="cb-dot'+colorOf(t.group)+'" id="cbHeadDot" title="'+esc(t.group||'')+'"></span><span id="cbHead">'+headT(t.op,t.model||t.detail,t.order||(t.unplanned?'без партии':''),metaT)+'</span>'
        +'<button class="gho sm" id="cbSwapBtn" title="назначили не ту деталь или операцию — выбрать другую, не удаляя блок: время, человек и количество останутся">'+ico('swap')+' заменить</button>'+(simple?xBtn():'')+'</div>'
        +'<div id="cbSwap" hidden><input id="cbQ2" autocomplete="off" placeholder="деталь, операция, заказ"><div class="cb-list" id="cbList2"></div></div>'+colBar(t.colour,t.done>0&&!!(S.d&&S.d.can&&S.d.can.approve))+srcBar(t));
    var fTime='<div class="cb-fl"><label for="cbFrom">Время</label><span class="cb-tm"><input type="time" id="cbFrom" step="900" value="'+hm2(t.start)+'"><span>—</span><input type="time" id="cbTo" step="900" value="'+hm2(t.start+t.dur)+'"></span></div>';
    var fWho='<div class="cb-fl who"><label for="cbwq">Кому</label>'+(pk?pkHtml('cbw','🔎 имя или фамилия',f.p.name):'<select id="cbWho">'+opts+'</select>')+'<span class="cb-hint" id="cbWhoTip"></span></div>';
    // параллельная работа (владелец 29.11.2026): станок режет сам — блок встаёт полосой над остальными, их не сдвигает и часы человека не занимает
    var fOv='<label class="cb-ck" title="станок работает сам, а человек в это время делает другое: блок встанет полосой над остальными работами, не сдвинет их и не займёт часы человека"><input type="checkbox" id="cbOv"'+(t.ov?' checked':'')+'><span>Параллельно с другой работой</span></label>';
    // «вне плана» — уже сданная работа: параллельность ей ни к чему; остальным работам она не положена — только раскрою на ЧПУ (владелец 01.12.2026)
    if(t.unplanned||!t.cnc) fOv='';
    // «вне плана» — заказ из наряда сразу под названием: по нему видно, не ошибся ли сотрудник
    var supH=!h?'':(h.pk||pathOf(t,h)?'<div id="cbSupply">'+supplyHtml(t,h,t.qty,false)+'</div>':'<div class="cb-hint'+(h.warn?' warn':'')+'">'+esc(hintText(t,h))+'</div>');
    var insL=(!t.unplanned&&!t.ov?'<span class="cb-insl">＋ работу <button class="gho sm" id="cbInsB">перед</button><button class="gho sm" id="cbInsA">после</button></span>':'');
    var supUp=/cb-enough (warn|over)|cb-hint warn/.test(supH);
    openDlg('edit',head+(supUp?supH:'')+doneHtml+(simple?'<div id="cbErr"></div>':supUp?'':supH)
      // действия первого уровня (владелец 10.12.2026: «Заменить, Разделить, Копировать — не прятать»): деталь мог перепутать и рабочий, и бригадир
      +(simple?'<div class="cb-acts" id="cbActs"><button class="sec" id="cbSwapBtn2" title="не та деталь или операция — выбрать другую; сданный наряд перепишется на неё">'+ico('swap')+'Заменить</button>'
          +(people().length>1?'<button class="sec" id="cbSplitBtn2" title="отдать часть работы другому человеку">'+ico('split')+'Разделить</button>':'')
          +'<button class="sec" onclick="twCrewBoard._copy()" title="скопировать блок, чтобы вставить его другому человеку или на другое время">'+ico('copy')+'Копировать</button>'
          +'<button class="sec" id="cbMoreBtn" title="изменить задание: количество, время, кому, примечание">'+ico('set')+'Задание</button></div>'
        +'<div class="cb-swapgo" id="cbSwapGo" hidden><div class="cb-hint warn" id="cbSwapTip"></div><div class="cb-morebar"><button id="cbSwapOk">✓ Заменить</button><button class="sec" id="cbSwapNo">Отмена</button></div></div>'
        +(supUp?'':supH):'')
      +'<div class="cb-more" id="cbMore"'+(simple?' hidden':'')+'><div class="cb-fs">'
      +(free?('<div class="cb-fl wide"><label for="cbTitle">Что делать</label><textarea id="cbTitle" rows="1">'+esc(t.title)+'</textarea></div>'+fTime
          +(!canDone&&!t.dn?'<div class="cb-fl">'+sumF(t,'по часам')+'<span class="cb-hint" id="cbSumTip"></span></div>':'')+fWho+(insL?'<div class="cb-calc">'+insL+'</div>':'')+fOv)
        :('<div class="cb-fl"><label for="cbQty">Количество, шт</label><input id="cbQty" inputmode="decimal" value="'+String(t.qty).replace('.',',')+'"></div>'+fTime+(t.done>0?'':qfHtml(refOf(t),t.id,t.qty,' id="cbQf"'))
          +'<div class="cb-fl wide" id="cbColBox" hidden><label>Цвет</label><div class="cb-cols" id="cbCols"></div></div>'
          // план раскроя листами (владелец 11.12.2026): лист и листов — детали посчитаются по карте раскроя
          +(t.cut&&t.cnc?'<div class="cb-fl wide cb-plsh'+(canDone&&!t.planSheets?' cb-fold':'')+'" id="cbPlBox"><label for="cbPMat">План листами <span id="cbPShTip"></span></label><span class="cb-tm"><select id="cbPMat"><option value="">— в деталях —</option></select><input id="cbPSh" inputmode="decimal" autocomplete="off" placeholder="листов" value="'+(t.planSheets?numS(t.planSheets):'')+'"></span></div>':'')
          +(canM&&!canDone?'<div class="cb-fl wide"><label>Как делать</label>'+machSeg('cbMachP')+'</div>':'')
          +'<div class="cb-calc"><span id="cbDur"></span><button class="gho sm" id="cbAuto" title="поставить длину по расчёту из количества и расценки">↺ поставить</button>'
          +(t.cut&&t.cnc&&canDone&&!t.planSheets?'<button class="gho sm cb-tg" data-open="cbPlBox">＋ план листами</button>':'')
          // цвет спрашивает отметка «сделано»; второй такой же ряд «в какой цвет красить» — по ссылке (13.12.2026)
          +(canDone&&askC?'<button class="gho sm" id="cbColTg" title="в какой цвет красить — для задания, без отметки «сделано»">＋ цвет</button>':'')
          +(t.title?'':'<button class="gho sm cb-tg" data-open="cbNoteBox">＋ примечание</button>')
            +insL+'</div>'
          +fWho
          +'<div class="cb-fl wide'+(t.title?'':' cb-fold')+'" id="cbNoteBox"><label for="cbNote">Примечание</label><textarea id="cbNote" rows="1" placeholder="необязательно: что учесть">'+esc(t.title||'')+'</textarea></div>'+fOv))
      +'</div>'
      +(t.unplanned?'<div class="cb-hint">Сдано нарядом, в плане этой работы не было. Не та партия или лишний блок — поправьте строку наряда в «Выработке». Поставите работу в план — блок сольётся с ней.</div>':'')
      +(t.done>0&&!canDone?'<div class="cb-hint ok">сдано нарядами: '+qtyS(t.done)+' из '+qtyS(t.qty)+' шт'+(t.rate?' · '+money(t.done*t.rate)+' ₽':'')+'</div>':'')
      // вставить работу рядом с этой (владелец 01.12.2026): блоки стоят вплотную — на шкале между ними не нажать
      +(simple?'<div id="cbErrSlot"></div>':'<div id="cbErr"></div>')+'<div class="dlg-btns cb-eb">'+(t.unplanned?'':'<button class="gho sm del" onclick="twCrewBoard._del()">Удалить</button>')+'<button class="gho sm" onclick="twCrewBoard._copy()" title="скопировать блок, чтобы вставить его в другом месте: у другого человека, на другое время или в другом дне">⧉<span class="cb-bx"> Копировать</span></button>'+(people().length>1?'<button class="gho sm" id="cbSplitBtn" title="отдать часть работы другому человеку: выберите, кому и сколько штук">✂<span class="cb-bx"> Разделить</span></button>':'')+'<span class="cb-sp"></span>'
      +'<button class="sec" onclick="twCrewBoard._close()">Отмена</button><button onclick="twCrewBoard._save()">Сохранить</button></div></div>',{ id:id, auto:false, ref:null, list:[], sel:-1, col:colId(t) });
    S.dlg.bg.firstChild.className+=' cb-pk';
    S.dlg.colHide=!!$('cbColTg');
    if(S.dlg.colHide) $('cbColTg').addEventListener('click',function(){ S.dlg.colHide=false; this.hidden=true; colDraw(t); });
    colDraw(t); colAsk(t);
    if($('cbColBar')) $('cbColBar').addEventListener('click',function(){ colPick($('cbColPick'),f,t,t.op); });
    if($('cbSrc')) $('cbSrc').addEventListener('change',function(){ var v=this.value.split('|'), e=this; remember();
      send({ vapi:'crewtask', date:S.date, id:t.id, worker:f.p.name, patch:JSON.stringify({ src:v[0], srcPer:+v[1] }) },function(r){ merge(r.rows); say('✓ Из чего: <b>'+esc(e.options[e.selectedIndex].text.split(' · ')[0])+'</b>'); }); });
    if(simple){ S.dlg.bg.firstChild.className+=' simple';
      $('cbMoreBtn').addEventListener('click',function(){ $('cbMore').hidden=false; $('cbActs').hidden=true; $('cbSwapGo').hidden=true; S.dlg.bg.firstChild.className+=' more';
        var er=$('cbErr'), sl=$('cbErrSlot'); if(er&&sl){ er.innerHTML=''; sl.parentNode.replaceChild(er,sl); } }); }
    if(canM){ S.dlg.mach=!!t.machine; S.dlg.mach0=!!t.machine;
      S.dlg.machDraw=function(){ var on=!!S.dlg.mach, ids=['cbMach','cbMachP'], i, j, bs;
        for(i=0;i<ids.length;i++){ if(!$(ids[i])) continue; bs=$(ids[i]).getElementsByTagName('button'); for(j=0;j<bs.length;j++) bs[j].className=((bs[j].getAttribute('data-m')==='1')===on)?'on':''; }
        if($('cbMinW')) $('cbMinW').hidden=!on;
        if($('cbMachTip')) $('cbMachTip').textContent=on?((t.machine&&t.done>0)?'минуты уже записаны — впишите только добавленные (0 — ничего не добавлять)':'оплата по времени; штуки двигают заказ')
          :(t.machine&&t.done>0?'сдельно: минуты станка по этой работе снимутся':'');
        if(S.dlg.accUpd) S.dlg.accUpd(); };
      var mClick=function(e){ var b=e.target; while(b&&b.tagName!=='BUTTON'&&b!==this) b=b.parentNode; if(!b||b.tagName!=='BUTTON') return; e.preventDefault(); dlgErr(''); S.dlg.mach=b.getAttribute('data-m')==='1'; S.dlg.machDraw(); };
      if($('cbMach')) $('cbMach').addEventListener('click',mClick); if($('cbMachP')) $('cbMachP').addEventListener('click',mClick);
      S.dlg.machDraw(); }
    // приёмка: вписали возврат — принятых на столько меньше, пока число не поправили сами
    if($('cbRws')){ var rb0=num($('cbDone').value)||0, rv=$('cbDone').value, rf=function(){ var e=$('cbDone'); if(e.value===rv){ e.value=String(Math.max(0,r2(rb0-retIn()))).replace('.',','); rv=e.value; } if(S.dlg.accUpd) S.dlg.accUpd(); };
      $('cbRws').addEventListener('input',rf); if($('cbRwp')) $('cbRwp').addEventListener('input',rf); }
    // приёмка: на кнопке — сколько примется; изменили число — видно «сдано → станет» и сумму
    if(acc&&$('cbAccTip')){ S.dlg.accUpd=function(){ var e=$('cbDone'), b=$('cbDoneBtn'), v=num(e.value), kk=t.koef!=null?t.koef:1, no=noWork(), pa=$('cbPart')?String($('cbPart').value).trim():'', pr=$('cbRwA')?num($('cbRwA').value)||0:0, part=pa!==''||pr>0, now=Math.max(0,r2(t.chk+((v||0)-t.done))), pv=pa===''?Math.max(0,r2(now-pr)):num(pa)||0,
            lbl=no?'✕ Не принимать':part?'✓ Принять '+qtyS(pv)+' шт'+(pr>0?' · на доработку '+qtyS(pr):''):'✓ Принять'+(v>0||retIn()>0?' '+qtyS(now)+' шт':''), paid=t.rate>0&&t.pay!=='по времени'&&!S.dlg.mach;
        b.className=no?'red':'green'; b.setAttribute('data-l',lbl); if(!S.dlg.sending) b.textContent=lbl;
        if($('cbPartTip')){ var rest=Math.max(0,r2(now-pv-pr)); $('cbPartTip').textContent=part?(rest>0?'ждать приёмки останется '+qtyS(rest)+' шт':'ждать приёмки ничего не останется'):'впишите часть — остальное останется ждать приёмки'; }
        $('cbAccTip').innerHTML=((v>0||retIn()>0)&&v!==t.done?'<b>Подано '+qtyS(r2(t.done+(t.ret||0)))+' → станет '+qtyS(r2(v+(t.ret||0)))+'</b>'+(t.unplanned?'':' · в плане '+qtyS(t.qty))
          :subS(t,t.chk));
        // деталь «за лист»: вместо суммы — сколько листов сдано, платится за них (владелец 12.12.2026)
        var rb=part?(pv>0&&paid?money(pv*t.rate*kk)+' ₽':''):now>0&&paid?money(now*t.rate*kk)+' ₽':'', si=t.sheetsIn; $('cbAccRub').textContent=rb||(si?'листов '+qtyS(si.n):'');
        if(rb&&si) $('cbAccTip').innerHTML+=' · листов '+qtyS(si.n); };
      $('cbDone').addEventListener('input',S.dlg.accUpd); if($('cbPart')){ $('cbPart').addEventListener('input',S.dlg.accUpd); $('cbRwA').addEventListener('input',S.dlg.accUpd); } S.dlg.accUpd(); }
    var qi=$('cbQty');
    if($('cbPMat')) planSheetsWire(t,qi);
    if(qi){
      // расценка — выбранной на замену работы, если её поменяли
      var rate=function(){ return S.dlg&&S.dlg.ref?S.dlg.ref.rate:t.rate; };
      var upd=function(){ var m=calcDur(num(qi.value),rate()); $('cbDur').innerHTML='по расчёту '+durS(m); if(S.dlg.auto||!t.manual) setEnd(m); if(S.dlg.durSame) S.dlg.durSame(); };
      qi.addEventListener('input',upd); qfWire($('cbQf'),qi);
      // ещё не сдавали и «Сделано всего» не трогали — оно идёт за планом: выбрали цвет, план стал 181, а в «Выполнено» оставалось прежнее 352
      var de=$('cbDone'), dv=de?de.value:''; if(de&&!(t.done>0)&&!nk) qi.addEventListener('input',function(){ if(de.value===dv&&num(qi.value)>0){ de.value=qi.value; dv=de.value; } });
      // «хватит ли» — пересчёт при правке количества
      if($('cbSupply')){ var h0=hintOf(t); qi.addEventListener('input',function(){ var v=num(qi.value); if(v>0){ var w=$('cbSupply').getElementsByTagName('details')[0]; $('cbSupply').innerHTML=supplyHtml(t,h0,v,!!w&&w.open); } }); } $('cbDur').innerHTML='по расчёту '+durS(t.calc);
      // раскрой «за лист»: в план идут листы, а не детали (владелец 30.11.2026)
      if(t.planRub!=null&&t.sheets!=null) $('cbDur').innerHTML+=' · '+(t.planSheets?'':'≈ '+numS(t.sheets)+' лист. · ')+money(t.planRub)+' ₽';
      $('cbAuto').addEventListener('click',function(){ S.dlg.auto=true; setEnd(calcDur(num(qi.value),rate())); });
      // «по расчёту … ↺ поставить» видно, только когда время другое; раскрой «за лист» показывает там же листы и сумму — их не прячем
      { var same=function(){ var a=tm($('cbFrom').value), b=tm($('cbTo').value); if(a==null||b==null) return; if(b<=a) b+=1440; $('cbAuto').hidden=b-a===(num(qi.value)===t.qty&&!S.dlg.ref&&t.calc>0?t.calc:calcDur(num(qi.value),rate())); $('cbDur').hidden=$('cbAuto').hidden&&t.planRub==null; };
        S.dlg.durSame=same; S.dlg.bg.addEventListener('input',same); $('cbAuto').addEventListener('click',same); same(); }
      // заменить работу: тот же поиск, что при добавлении; в поле сразу стоит операция — дописать деталь
      var q2=$('cbQ2'), swapList=function(keep){ var d=S.dlg; if(!keep){ d.list=matches(q2.value,f.p); d.sel=-1; }
        $('cbList2').innerHTML=!S.refs?'<div class="muted cb-li0">список работ загружается…</div>':(d.list.length?d.list.map(function(r,i){ return refRow(r,i,d.sel); }).join(''):'<div class="muted cb-li0">в открытых заказах такого нет</div>');
        var li=$('cbList2').querySelectorAll('.cb-li'); for(var i=0;i<li.length;i++) li[i].addEventListener('mousedown',function(e){ e.preventDefault(); swapPick(+this.getAttribute('data-i')); }); };
      var inSimple=function(){ return simple&&$('cbMore').hidden; };
      var swapPick=function(i){ var d=S.dlg, r=d.list[i]; if(!r) return; d.ref=r; $('cbSwap').hidden=true;
        if(inSimple()){ var db0=S.dlg.bg.querySelector('.cb-donebox'); if(db0) db0.hidden=true; $('cbActs').hidden=true; $('cbSwapGo').hidden=false;
          $('cbSwapTip').textContent=(t.done>0||t.chk>0)?'Сданный наряд ('+qtyS(t.done)+' шт) тоже перепишется на эту деталь — по её расценке':''; }
        $('cbHeadDot').className='cb-dot'+colorOf(r.group);
        $('cbHead').innerHTML=headT(r.op,r.level==='изделие'?(r.model||r.eq):r.detail,r.order,esc(rateT(r.rate)))+'<i class="cb-was">было: '+esc(t.op+(t.model||t.detail?' · '+(t.model||t.detail):''))+'</i>';
        colDraw(t); upd(); if(!inSimple()){ qi.focus(); qi.select(); } };
      var swapNow=function(){ var r=S.dlg&&S.dlg.ref; if(!r) return; var bid=t.id, was=t.op+(t.model||t.detail?' · '+(t.model||t.detail):''), now=r.op+' · '+(r.level==='изделие'?(r.model||r.eq):r.detail);
        var keep=keepIn(); closeDlg(); remember();
        send({ vapi:'crewtask', date:S.date, id:bid, worker:f.p.name, patch:JSON.stringify({ op:r.op, detail:r.detail, order:r.order, eq:r.eq, model:r.model, rate:r.rate }) },function(res){
          merge(res.rows); say('✓ Заменено: '+esc(was)+' → <b>'+esc(now)+'</b>'+(res.relined?' · наряд рабочего переписан на новую деталь':''));
          reopen(res.id||bid,keep); }); };
      if(simple){ $('cbSwapBtn2').addEventListener('click',function(){ $('cbSwapBtn').click(); });
        $('cbSwapOk').addEventListener('click',swapNow); $('cbSwapNo').addEventListener('click',function(){ openEdit(id); });
        if($('cbSplitBtn2')) $('cbSplitBtn2').addEventListener('click',function(){ openSplit(id); }); }
      $('cbSwapBtn').addEventListener('click',function(){ var box=$('cbSwap'); box.hidden=!box.hidden; if(!box.hidden){ q2.value=t.op+' '; swapList(); q2.focus(); } });
      q2.addEventListener('input',function(){ swapList(); });
      q2.addEventListener('keydown',function(e){ var d=S.dlg;
        if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); if(!d.list.length) return; d.sel=Math.max(0,Math.min(d.list.length-1,d.sel+(e.key==='ArrowDown'?1:-1))); swapList(true); }
        else if(e.key==='Enter'){ e.preventDefault(); e.stopPropagation(); swapPick(d.sel>=0?d.sel:0); } });
    }
    $('cbTo').addEventListener('input',function(){ S.dlg.auto=false; S.dlg.touched=true; });
    if($('cbSum')){ var sumUpd=function(){ var a=tm($('cbFrom').value), b=tm($('cbTo').value), e=$('cbSum'); if(a==null||b==null) return; if(b<=a) b+=1440;
        var au=hourSum(b-a); if(!S.dlg.sumT&&!t.sumSet) e.value=numS(au);
        $('cbSumTip').textContent=e.disabled?'сумму ставит тот, кто одобряет наряды':(String(e.value).trim()&&num(e.value)!==au?'по часам было бы '+numS(au)+' р. · сотрите — снова по часам':'по часам: '+durS(b-a)); };
      $('cbSum').addEventListener('input',function(){ S.dlg.sumT=true; sumUpd(); }); $('cbFrom').addEventListener('input',sumUpd); $('cbTo').addEventListener('input',sumUpd); sumUpd(); }
    if($('cbMat')) cutFill(t);
    if(!pk&&$('cbWho')) $('cbWho').addEventListener('change',whoTip);
    // «✂ Разделить» — своё окно со своей кнопкой (владелец 30.11.2026: «не понимаю, для чего две кнопки»)
    if($('cbSplitBtn')) $('cbSplitBtn').addEventListener('click',function(){ openSplit(id); });
    // свёрнутое на телефоне (коэффициент, примечание) раскрывается по нажатию; на компьютере оно открыто всегда
    var tg=S.dlg.bg.querySelectorAll('.cb-tg'); for(var gi=0;gi<tg.length;gi++) tg[gi].addEventListener('click',function(e){ e.preventDefault(); var bx=$(this.getAttribute('data-open')); if(!bx) return;
      bx.classList.add('open'); this.hidden=true; var fi=bx.querySelector('input,textarea'); if(fi){ fi.focus(); if(fi.select) fi.select(); } });
    if($('cbInsB')){ var nmT='«'+(t.op||t.title||'')+'»';
      $('cbInsB').addEventListener('click',function(){ openAdd(f.p.name,t.start,'перед '+nmT); });
      $('cbInsA').addEventListener('click',function(){ openAdd(f.p.name,t.start+t.dur,'после '+nmT); }); }
    // Enter в поле поиска выбирает человека из списка, а не сохраняет окно
    S.dlg.bg.addEventListener('keydown',function(e){ if(e.key==='Enter'&&e.target.tagName!=='BUTTON'&&!(e.target.closest&&e.target.closest('.pick'))){ e.preventDefault(); if(e.target.id==='cbDone'||e.target.id==='cbSum'||e.target.id==='cbSh'){ var db=$('cbDoneBtn'); if(db) db.click(); } else saveEdit(); } });
    if($('cbNote')) grow($('cbNote'));
    // кнопки «− / ＋» у количества: под палец, без клавиатуры
    var st=S.dlg.bg.querySelectorAll('.cb-step button');
    for(var si=0;si<st.length;si++) st[si].addEventListener('click',function(){ var e=$('cbDone'), v=num(e.value); e.value=String(Math.max(0,r2((v>0?v:0)+(+this.getAttribute('data-st'))))).replace('.',','); if(S.dlg&&S.dlg.accUpd) S.dlg.accUpd(); });
    // на телефоне поле не занимаем сразу: клавиатура закрыла бы «Выполнено»
    if(narrow()){ var ti0=$('cbTitle'); if(ti0) grow(ti0); }
    else if(simple){ } else if(qi) qi.focus(); else { var ti=$('cbTitle'); grow(ti); ti.focus(); ti.setSelectionRange(ti.value.length,ti.value.length); }
  }
  // цвет в окне блока: цвета работы блока (или той, на которую её меняют); список работ ещё не загрузился — показываем то, что стоит
  function colDraw(t){
    var d=S.dlg, b=$('cbColBox'), e=$('cbCols'); if(!d||!b||!e) return;
    var r=d.ref||refOf(t), cs=(r&&r.cols)||(d.ref||!t.colour?[]:[t.colour]);
    if(!cs.some(function(c){ return c.id===d.col; })) d.col='';
    b.hidden=!cs.length||!!($('cbColBar')&&!d.ref)||!!(d.colHide&&!d.ref); var tb=!!(r&&r.byCol&&r.byCol.length); b.className='cb-fl wide'+(tb?' tb':''); e.innerHTML=tb?colRows(r,cs,d.col,colCan(r,t.id)):colBtns(cs,d.col);
    var bs=e.getElementsByTagName('button'); for(var i=0;i<bs.length;i++) bs[i].addEventListener('click',function(){ var v=this.getAttribute('data-col'), qi=$('cbQty'); dlgErr(''); d.col=d.col===v?'':v;
      // блок без сданного: количество — сколько этого цвета осталось покрыть
      var cq=d.col&&!(t.done>0)&&colQty(r,d.col,colCan(r,t.id)); if(cq&&qi&&num(qi.value)!==cq){ qi.value=String(cq).replace('.',','); var ev=document.createEvent('Event'); ev.initEvent('input',true,true); qi.dispatchEvent(ev); }
      colDraw(t); });
  }
  // цвет сделанного в отметке «Выполнено» / «Принять»: кнопки цветов детали и «не знаю»
  function colAsk(t){
    var d=S.dlg, e=$('cbDCols'); if(!d||!e) return;
    var cs=(t.cols&&t.cols.length?t.cols:(refOf(t)||{}).cols||[]).concat([{id:'-',name:'не знаю',hex:''}]);
    e.innerHTML=colBtns(cs,d.dcol||'');
    var bs=e.getElementsByTagName('button'); for(var i=0;i<bs.length;i++) bs[i].addEventListener('click',function(){ dlgErr(''); d.dcol=this.getAttribute('data-col'); colAsk(t); });
  }
  // Окно блока станка (владелец 10.12.2026): детали списком — у каждой штуки, время одно на блок, оплата по времени.
  // Два вида, на экране всегда одно поле минут: «сделано» (сегодня и прошлые дни — штуки по деталям и время на станке, одна кнопка)
  // и «задание» (день впереди или «Изменить задание» — план штук, состав деталей, начало, минуты блока, кому).
  function openMach(id,plan){
    var f=taskBy(id); if(!f) return; var t=f.t, can=S.d&&S.d.can, canDone=!!can&&S.d.date<=S.d.today, fact=canDone&&!plan;
    var acc=t.chk>0&&!!(can&&can.approve), any=t.done>0||t.chk>0||t.mins>0, pk=!!(window.pkHtml&&window.TWPICK);
    var lbl=acc?'✓ Принять':(any?'✓ Записать':'✓ Выполнено');
    var hand='<button class="'+(fact?'sec':'gho sm')+'" id="cbHand" title="эти детали сделали не на станке, а руками: оплата станет сдельной, по расценке каждой детали">'+ico('hand')+'Руками</button>';
    // шапка: работа и деталь (несколько — «3 детали»); партия — если она у блока одна, разные видны у каждой детали
    var hd=function(its){ var o=its.every(function(x){ return x.order===its[0].order; })?its[0].order:'';
      return headT(t.op,its.length>1?detN(its.length):its[0].detail,o,esc(['на станке',narrow()?shortName(f.p.name):nm2(f.p.name),hm(t.start)+'–'+hm(t.start+t.dur)].join(' · '))+(t.unplanned?' · <i class="cb-new">вне плана</i>':'')); };
    var head='<div class="cb-picked cb-ttl"><span class="cb-dot'+colorOf(t.group)+'" title="'+esc(t.group||'')+'"></span><span id="cbHead">'+hd(t.items)+'</span>'+(fact?xBtn():'')+'</div>';
    var body;
    if(fact) body='<div class="cb-donebox cb-mbox">'
        +(t.nack?'<div class="cb-hint bad wide">рабочий не согласен'+(t.nackNote?': «'+esc(t.nackNote)+'»':'')+'. Впишите верные числа и нажмите «Записать»</div>':'')
        +'<div id="cbMI"></div>'
        +'<label for="cbMin" id="cbMinL"></label><input id="cbMin" inputmode="numeric" autocomplete="off" aria-label="время на станке, мин" value="'+(t.mins>0?t.mins:t.dur)+'"><span class="cb-bagu">мин</span><b class="cb-mp" id="cbMinTip"></b>'
        +'<button class="green" id="cbDoneBtn" data-l="'+lbl+'">'+lbl+'</button></div><div id="cbErr"></div>'
        +'<div class="cb-acts">'+hand+(t.board?'<button class="sec" onclick="twCrewBoard._undone()" title="убрать последнюю запись, сделанную с доски">'+ico('undo')+'Снять отметку</button>':'')
        +'<button class="sec" id="cbMoreBtn" title="изменить задание: детали, время, кому, примечание">'+ico('set')+'Задание</button></div>';
    else { if(pk) TWPICK.cbw={ val:'cbWho', must:true, rows:function(){ return pickNames(); } };
      body='<div class="cb-fs cb-mfs"><div id="cbMI"></div>'
        +'<div class="cb-fl"><label for="cbMin">'+(any?'По плану, мин':'На станке, мин')+' <span id="cbMinTip"></span></label><input id="cbMin" inputmode="numeric" autocomplete="off" value="'+t.dur+'"></div>'
        +'<div class="cb-fl"><label for="cbFrom">Начало</label><input type="time" id="cbFrom" step="60" value="'+hm2(t.start)+'"></div>'
        +'<div class="cb-fl cb-mw"><label for="cbwq">Кому</label>'+(pk?pkHtml('cbw','🔎 имя или фамилия',f.p.name):'<select id="cbWho">'+people().map(function(p){ return '<option value="'+esc(p.name)+'"'+(p.name===f.p.name?' selected':'')+'>'+esc(nm2(p.name))+'</option>'; }).join('')+'</select>')+'</div>'
        +'<div class="cb-fl wide" id="cbMNote"'+(t.title?'':' hidden')+'><label for="cbNote">Примечание</label><textarea id="cbNote" rows="1" placeholder="что учесть">'+esc(t.title||'')+'</textarea></div></div>'
        +'<div id="cbMAdd" hidden><input id="cbQ2" autocomplete="off" aria-label="добавить деталь" placeholder="деталь: название или заказ"><div class="cb-list" id="cbList2" hidden></div></div>'
        +(any?'<div class="cb-hint ok">записано: '+esc(mList(t,1))+(t.items.length>1?'':' шт')+(t.mins>0?' · на станке '+qtyS(t.mins)+' мин':'')+'</div>':'')
        +'<div class="cb-mtg"><button type="button" class="gho sm" data-mo="cbMAdd" data-mf="cbQ2" title="добавить в блок ещё одну деталь той же работы">＋ деталь</button>'+(t.title?'':'<button type="button" class="gho sm" data-mo="cbMNote" data-mf="cbNote">＋ примечание</button>')+(canDone?'':hand)+'</div>'
        +'<div id="cbErr"></div><div class="dlg-btns cb-eb">'+(t.unplanned?'':'<button class="gho sm del" onclick="twCrewBoard._del()">Удалить</button>')
        +'<button class="gho sm" onclick="twCrewBoard._copy()" title="скопировать блок, чтобы вставить его в другом месте: у другого человека, на другое время или в другом дне">⧉<span class="cb-bx"> Копировать</span></button>'
        +(t.items.length===1&&people().length>1?'<button class="gho sm" id="cbSplitBtn" title="отдать часть работы другому человеку: выберите, кому и сколько штук">✂<span class="cb-bx"> Разделить</span></button>':'')
        +'<span class="cb-sp"></span><button class="sec" onclick="twCrewBoard._close()">Отмена</button><button id="cbMSave">Сохранить</button></div>'; }
    // «сделано» подставляем: по блоку уже есть запись — её (иначе «Записать» молча дописало бы несделанное до плана); записи нет — план
    openDlg('edit',head+body,{ id:id, fact:fact, chk:t.chk>0, any:any, acc:acc, head:hd, list:[], sel:-1, items:t.items.map(function(x){
      return { id:x.id, detail:x.detail, order:x.order, eq:x.eq, rate:x.rate, qty:x.qty, done:x.done, colour:x.colour, v:String(fact&&any?x.done:x.qty).replace('.',',') }; }) });
    S.dlg.bg.firstChild.className+=' cb-mch'+(fact?' simple':'');
    var tip=function(){ var v=String($('cbMin').value).trim(), b=$('cbDoneBtn'); $('cbMinTip').textContent=/^\d{1,4}$/.test(v)&&+v>0?money(mPay(+v))+' ₽':'';
      // всё по нулям при приёмке — это отказ: кнопка так и называется
      if(fact&&acc&&!S.dlg.sending){ var no=!(+v>0)&&S.dlg.items.every(function(x){ return !(num(x.v)>0); }); b.className=no?'red':'green'; b.textContent=no?'✕ Не принимать':lbl; b.setAttribute('data-l',b.textContent); } };
    S.dlg.upd=tip;
    $('cbMin').addEventListener('input',tip); tip();
    mRows();
    $('cbHand')&&$('cbHand').addEventListener('click',machHand);
    if(fact){ $('cbDoneBtn').addEventListener('click',function(){ machSend(acc); }); $('cbMoreBtn').addEventListener('click',function(){ openMach(id,1); }); }
    else {
      $('cbMSave').addEventListener('click',machSave); grow($('cbNote'));
      var mo=S.dlg.bg.querySelectorAll('[data-mo]'); for(var mi=0;mi<mo.length;mi++) mo[mi].addEventListener('click',function(){ if(this.getAttribute('data-mo')==='cbMAdd') S.dlg.bg.firstChild.className+=' lng'; $(this.getAttribute('data-mo')).hidden=false; this.style.display='none'; $(this.getAttribute('data-mf')).focus(); });
      if($('cbSplitBtn')) $('cbSplitBtn').addEventListener('click',function(){ openSplit(id); });
      // «＋ деталь»: детали той же операции из открытых заказов, которых в блоке ещё нет
      var q2=$('cbQ2'), L=$('cbList2'), cand=function(){ var d=S.dlg, fit=window.twFind(q2.value);
        d.list=(S.refs||[]).filter(function(r){ if(r.op!==t.op||r.level==='изделие'||r.fin!=null) return false;
          if(d.items.filter(function(x){ return lc(x.detail)===lc(r.detail)&&x.order===r.order; }).length>=Math.max(1,(r.cols||[]).length)) return false;
          return fit([r.order,r.name,r.eq,r.detail].join(' ')); })
          .sort(function(a,b){ return (b.avail>0?1:0)-(a.avail>0?1:0)||b.avail-a.avail||b.left-a.left; }).slice(0,12);
        L.hidden=false; L.innerHTML=!S.refs?'<div class="muted cb-li0">список работ загружается…</div>':(d.list.length?d.list.map(function(r,i){ return refRow(r,i,-1); }).join(''):'<div class="muted cb-li0">в открытых заказах такой детали для этой операции нет</div>');
        var li=L.querySelectorAll('.cb-li'); for(var i=0;i<li.length;i++) li[i].addEventListener('mousedown',function(e){ e.preventDefault(); var r=S.dlg.list[+this.getAttribute('data-i')]; if(!r) return;
          var have=r2((r.avail>0?r.avail:r.left)-planned(refKey(r),r.op)); S.dlg.items.push({ id:'', detail:r.detail, order:r.order, eq:r.eq, rate:r.rate, qty:0, done:0, v:have>0?String(have).replace('.',','):'' });
          q2.value=''; L.hidden=true; dlgErr(''); mRows(); }); };
      q2.addEventListener('focus',cand); q2.addEventListener('input',cand);
    }
    S.dlg.bg.addEventListener('keydown',function(e){ if(e.key==='Enter'&&e.target.tagName==='INPUT'&&e.target.id!=='cbQ2'&&!(e.target.closest&&e.target.closest('.pick'))){ e.preventDefault(); if(S.dlg.fact) machSend(acc); else machSave(); } });
  }
  // строки деталей блока станка: в виде «сделано» — сколько сделано всего по каждой, в виде «задание» — сколько сделать (и «✕» убрать деталь)
  function mCols(x){ var f=S.dlg&&taskBy(S.dlg.id), r=f&&refOf({ op:f.t.op, order:x.order, detail:x.detail }); return (r&&r.cols)||(x.colour?[x.colour]:[]); }
  function mRows(){
    var d=S.dlg, el=$('cbMI'); if(!d||!el) return; var fact=d.fact;
    // одна деталь (так почти всегда): она названа в шапке, здесь — только число в одном ряду со временем; несколько — список
    var one=d.items.length===1, recol=function(x,i){ return fact&&x.done>0&&S.d.can&&S.d.can.approve?'<button type="button" class="chip cb-recol" data-rc="'+i+'" title="сдано в другом цвете — выбрать верный">'+cdot(x.colour.hex)+esc(colN(x.colour))+' ✎</button>':colT(x.colour); },
      inp=function(x,i){ return '<input class="cb-bagq"'+(one?' id="cbMQ"':'')+' data-b="'+i+'" inputmode="decimal" autocomplete="off" aria-label="'+(fact?'сделано, шт: ':'количество, шт: ')+esc(x.detail)+'" value="'+esc(x.v)+'">'; },
      cols=function(x,i){ return !fact&&mCols(x).length?'<div class="cb-cols wide" role="group" aria-label="цвет">'+colBtns(mCols(x),colId(x),i)+'</div>':''; },
      st=d.chk?'Сдано рабочим'+(d.acc?'':', принимает бригадир'):d.any?'Записано':'Сделано всего', x0=d.items[0];
    $('cbHead').innerHTML=d.head(d.items);
    if($('cbMinL')) $('cbMinL').textContent=one?'за':'На станке';
    el.className=one?'cb-m1':'cb-bag cb-mi wide'; el.parentNode.className=el.parentNode.className.replace(/ many\b/,'')+(one?'':' many');
    el.innerHTML=one?(fact?'<div class="cb-accl wide'+(d.chk?' chk':'')+'">'+st+' · в плане '+qtyS(x0.qty)+(x0.colour?(/^<button/.test(recol(x0,0))?' ':' · ')+recol(x0,0):'')+'</div>'+inp(x0,0)+'<span class="cb-bagu">шт</span><div class="cb-colpick wide" data-rp="0" hidden></div>'
        :'<div class="cb-fl"><label for="cbMQ">Количество, шт</label>'+inp(x0,0)+'</div>'+cols(x0,0))
      :(fact?'<div class="cb-accl'+(d.chk?' chk':'')+'">'+st+', шт</div>':'')+d.items.map(function(x,i){
        return '<div class="cb-bagr"><span class="cb-bagl">'+esc(x.detail)+'<i>'+[esc(x.order),fact?'в плане '+qtyS(x.qty):'',!fact&&x.done>0?'сделано '+qtyS(x.done):'',x.colour?recol(x,i):''].filter(Boolean).join(' · ')+'</i></span>'
          +inp(x,i)+(fact?'':x.done>0?'<button class="gho sm" style="visibility:hidden" tabindex="-1" aria-hidden="true">✕</button>':'<button class="gho sm" data-x="'+i+'" aria-label="убрать деталь из блока">✕</button>')+'</div>'+cols(x,i)+(fact?'<div class="cb-colpick" data-rp="'+i+'" hidden></div>':''); }).join('');
    var rc=el.querySelectorAll('[data-rc]'); for(i=0;i<rc.length;i++) rc[i].addEventListener('click',function(){ var n=+this.getAttribute('data-rc'), f=taskBy(d.id); if(f) colPick(el.querySelector('[data-rp="'+n+'"]'),f,d.items[n],f.t.op); });
    var qs=el.querySelectorAll('.cb-bagq'), xs=el.querySelectorAll('[data-x]'), i;
    for(i=0;i<qs.length;i++) qs[i].addEventListener('input',function(){ var x=d.items[+this.getAttribute('data-b')]; if(x) x.v=this.value; if(d.upd) d.upd(); });
    var cb=el.querySelectorAll('[data-col]');
    for(i=0;i<cb.length;i++) cb[i].addEventListener('click',function(){ var x=d.items[+this.getAttribute('data-ck')], v=this.getAttribute('data-col'); if(!x) return; dlgErr('');
      x.colour=colId(x)===v?null:mCols(x).filter(function(c){ return c.id===v; })[0]; mRows(); });
    for(i=0;i<xs.length;i++) xs[i].addEventListener('click',function(){ d.items.splice(+this.getAttribute('data-x'),1); mRows(); });
  }
  // отметка и приёмка блока станка: штуки по каждой детали — «всего», время — одно на блок, тоже «всего» (сервер сам дописывает или убирает разницу)
  function machSend(acc){
    var d=S.dlg, f=d&&taskBy(d.id); if(!f) return closeDlg(); if(d.sending) return;
    var t=f.t, mn=String($('cbMin').value).trim(), its=[], sum=0, bad=null;
    if(!/^\d{1,4}$/.test(mn)||+mn>1440){ dlgErr('Время на станке — целое число минут, не больше 1440 (0 — если время записал напарник)'); return; }
    d.items.forEach(function(x){ var raw=String(x.v).replace(/\s/g,''); if(raw!==''&&!/^\d+([.,]\d+)?$/.test(raw)) bad=bad||x; its.push({ id:x.id, total:num(raw) }); sum+=num(raw); });
    if(bad){ dlgErr('«'+bad.detail+'»: сколько сделано — число (не делали — 0)'); return; }
    if(acc&&!(sum>0)&&!(+mn>0)) return rejectSend(t,f);
    if(!(sum>0)&&!(+mn>0)){ dlgErr('Впишите, сколько сделано, хотя бы по одной детали'); return; }
    doneBusy(true);
    send({ vapi:acc?'crewaccept':'crewdone', date:S.date, id:t.id, items:JSON.stringify(its), minutes:mn },function(r){
      closeDlg(); merge(r.rows);
      var what=esc(nm2(f.p.name))+' · '+esc(t.op)+' на станке — '+qtyS(sum)+' шт за '+mn+' мин';
      say((r.same?what+' — уже записано, без изменений':'✓ '+(acc?'Принято: ':'')+what+(r.sum?' · '+money(r.sum)+' р.':'')+(r.status==='qc_wait'?' — ждёт приёмку ОТК':r.status==='pending'?' — на проверке у мастера':''))
        +((r.warnings||[]).length?'<br><span class="err">'+esc(r.warnings.join(' · '))+'</span>':''));
    },function(err){ doneBusy(false); dlgErr(err); });
  }
  // «руками»: блок станка становится обычными сдельными работами (по одной на деталь); сданное — тоже сдельно, минуты станка снимаются
  function machHand(){
    var d=S.dlg, f=d&&taskBy(d.id); if(!f||d.sending) return; var t=f.t, any=t.done>0||t.chk>0||t.mins>0, b=$('cbHand');
    if(!d.sure){ d.sure=1; b.textContent=any?'Точно руками? Оплата станет сдельной, минуты станка снимутся':'Точно руками? Оплата станет сдельной'; b.className='sec sm'; return; }
    var ok=function(r){ closeDlg(); merge(r.rows); say('✋ '+esc(nm2(f.p.name))+' · '+esc(t.op)+': руками, оплата сдельная'+(t.items.length>1?' — блок разложен на работы по деталям':'')+((r.warnings||[]).length?'<br><span class="err">'+esc(r.warnings.join(' · '))+'</span>':'')); };
    if(any){ doneBusy(true); send({ vapi:'crewdone', date:S.date, id:t.id, items:JSON.stringify(t.items.map(function(x){ return { id:x.id, total:x.done }; })), machine:'0' },ok,function(err){ doneBusy(false); dlgErr(err); }); }
    else { var id=t.id; closeDlg(); remember(); send({ vapi:'crewtask', date:S.date, id:id, worker:f.p.name, patch:JSON.stringify({ machine:0 }) },function(r){ merge(r.rows); }); }
  }
  // сохранить задание блока станка: детали и их количества, начало, минуты блока, кому, примечание
  function machSave(){
    var d=S.dlg, f=d&&taskBy(d.id); if(!f) return closeDlg(); var t=f.t, patch={}, a=tm($('cbFrom').value), mn=String($('cbMin').value).trim(), bad=null;
    if(a==null){ dlgErr('Укажите время начала'); return; }
    if(!/^\d{1,4}$/.test(mn)||!(+mn>=1)||+mn>1440){ dlgErr('Время на станке — целое число минут, от 1'); return; }
    var its=d.items.map(function(x){ var q=num(x.v), o={ detail:x.detail, order:x.order, eq:x.eq, qty:q, rate:x.rate, colourId:colId(x) }; if(!(q>0)) bad=bad||x; if(x.id) o.id=x.id; return o; });
    if(bad){ dlgErr('«'+bad.detail+'»: укажите количество'+(d.items.length>1?' (деталь не нужна — уберите её «✕»)':'')); return; }
    if(JSON.stringify(its)!==JSON.stringify(mItems(t,1))) patch.items=its;
    if(a!==t.start) patch.start=a;
    if(+mn!==t.dur) patch.dur=+mn;
    var nt=line($('cbNote').value); if(nt!==(t.title||'')) patch.title=nt;
    var to=$('cbWho').value; if(to&&to!==f.p.name){ patch.to=to; if(patch.start==null&&isToday()) patch.at='after'; }
    var id=t.id; closeDlg(); if(!Object.keys(patch).length) return;
    remember();
    send({ vapi:'crewtask', date:S.date, id:id, worker:f.p.name, patch:JSON.stringify(patch) },function(r){ merge(r.rows); });
  }
  // лист и листов спрашиваем, только когда есть что дописать: сданное рабочим уже записано вместе с его листами, сервер их при приёмке не меняет
  // (12.12.2026: окно требовало вписать листы, чтобы принять, а вписанное никуда не шло)
  function cutAdds(t){ var e=$('cbDone'); return !(t.done>0)||(!!e&&num(e.value)>t.done); }
  // раскрой в окне блока: список листов ЧПУ с ценой (один запрос на сеанс), выбранный лист помним по детали
  function cutFill(t){
    var sel=$('cbMat'), byLeaf=t.pay==='за лист', keep=t.planMat||store('tw_cb_mat|'+t.detail)||'';
    if(t.planSheets&&!(t.done>0)&&$('cbSh')&&!$('cbSh').value) $('cbSh').value=numS(t.planSheets);
    var fill=function(){
      if(!S.dlg||S.dlg.id!==t.id||!$('cbMat')) return;
      var sh=S.cutSheets, h='<option value="">'+(byLeaf?'— выберите лист ЧПУ —':'Форматка — оплата за детали')+'</option>'
        +(byLeaf?'<option value="-">ЧПУ: листы уже записаны в другом блоке</option>':'');
      if(!sh) h+='<option disabled>листы ЧПУ загружаются…</option>';
      else for(var i=0;i<sh.length;i++) h+='<option value="'+esc(sh[i].name)+'">ЧПУ · '+esc(sh[i].name)+' · '+qtyS(sh[i].rate)+' ₽/лист</option>';
      sel.innerHTML=h;
      if(sh&&keep) for(var j=0;j<sh.length;j++) if(sh[j].name===keep) sel.value=keep;
      tip();
    };
    var tip=function(){
      var m=sel.value, n=num($('cbSh').value), r=0, i, sh=S.cutSheets||[], tx='';
      for(i=0;i<sh.length;i++) if(sh[i].name===m) r=sh[i].rate;
      var add=cutAdds(t); $('cbCutBox').hidden=!add; $('cbShW').hidden=!add||!m||m==='-';
      var si=t.sheetsIn, mr=si?si.more:0;
      if(!add) tx=si?[si.mat,mr?'с этих листов ещё '+mr+' '+(mr%10===1&&mr%100!==11?'деталь':mr%10>1&&mr%10<5&&(mr%100<10||mr%100>20)?'детали':'деталей'):''].filter(Boolean).join(' · '):'';
      else if(m==='-') tx='без оплаты: листы оплачены в другом блоке';
      else if(!m) tx='';
      else if(t.pay==='за деталь') tx='деталь — за штуку, лист только для учёта';
      else tx=(n>0?qtyS(n*r)+' ₽ за листы':qtyS(r)+' ₽ за лист')+(t.pay==='за лист и деталь'?' + детали за штуку':'');
      if(add&&t.done>0) tx='лист и листов — на добавленные '+qtyS(r2(num($('cbDone').value)-t.done))+' шт'+(tx?' · '+tx:'');
      $('cbCutTip').textContent=tx;
    };
    sel.addEventListener('change',function(){ dlgErr(''); tip(); if(!$('cbShW').hidden&&!narrow()) $('cbSh').focus(); });
    $('cbSh').addEventListener('input',tip); if($('cbDone')) $('cbDone').addEventListener('input',tip);
    fill();
    if(!S.cutSheets&&!S.cutLoad){ S.cutLoad=true;
      S.o.api({ vapi:'crewcut' }).then(function(r){ S.cutLoad=false; if(r&&r.ok){ S.cutSheets=r.sheets||[]; fill(); } }).catch(function(){ S.cutLoad=false; }); }
  }
  // приёмка: вписали 0 — работы не было, сданное не принимается (вернуть — «Выработка → Проверка»); минуты станка при этом тоже 0 или их нет
  function retIn(){ var a=$('cbRws'), b=$('cbRwp'); return Math.max(0,(a&&num(a.value))||0)+Math.max(0,(b&&num(b.value))||0); }
  function noWork(){ var e=$('cbDone'), m=$('cbMin'), d=S.dlg; return !!e&&!(retIn()>0)&&/^0+([.,]0+)?$/.test(String(e.value).trim())&&!(m&&(!$('cbMach')||d.mach)&&num(m.value)>0); }
  function rejectSend(t,f){ doneBusy(true);
    send({ vapi:'crewaccept', date:S.date, id:t.id, reject:'1' },function(r){ closeDlg(); merge(r.rows);
      say('✕ Не принято: '+esc(nm2(f.p.name))+' · '+esc(t.op+(dName(t)?' · '+dName(t):''))+' — '+qtyS(t.chk)+' шт. Вернуть — «Выработка → Проверка»'); load(true); },function(err){ doneBusy(false); dlgErr(err); }); }
  // отметить сделанное: сервер создаёт строку наряда (тот, кто одобряет наряды, — сразу принятую; контрольная операция — в «ждёт ОТК»)
  function doneSend(acc,sub){
    var d=S.dlg, f=d&&taskBy(d.id); if(!f) return closeDlg(); if(d.sending) return;
    acc=acc===true; sub=sub===true;
    var t=f.t, p={ vapi:acc?'crewaccept':'crewdone', date:S.date, id:t.id }, what;
    var canM=!!$('cbMach'), mOn=canM?!!d.mach:true;
    var mn=($('cbMin')&&mOn)?String($('cbMin').value).trim():null;
    if(canM) p.machine=mOn?'1':'0';
    if(sub) p.submit='1';
    // приёмка части: вписано «принять сейчас» или «на доработку» — идёт актом приёмки, остальное ждёт
    var pa=$('cbPart')?String($('cbPart').value).trim():'', pr=$('cbRwA')?num($('cbRwA').value)||0:0;
    if(acc&&(pa!==''||pr>0)){ if(pr<0||(pa!==''&&!(num(pa)>=0))){ dlgErr('Принять и на доработку — числа от нуля'); return; } p.acc=pa===''?'':String(num(pa)); p.rwa=String(pr); }
    if(mn!==null&&!/^\d{1,4}$/.test(mn)){ dlgErr('Минуты на станке — целое число (0 — если время записал напарник)'); return; }
    if(mn!==null&&+mn>1440){ dlgErr('Минуты — не больше 1440'); return; }
    if(mn!==null) p.minutes=mn;
    if($('cbRws')){ var a1=num($('cbRws').value)||0, a2=$('cbRwp')?num($('cbRwp').value)||0:0; if(a1<0||a2<0){ dlgErr('Возврат не может быть меньше нуля'); return; } if(a1) p.rws=String(a1); if(a2) p.rwp=String(a2); }
    if(acc&&noWork()) return rejectSend(t,f);
    if($('cbDCols')){ if(!d.dcol){ dlgErr('Выберите цвет, в который сделано'); return; } p.colour=d.dcol; }
    if(t.op){ var q=num($('cbDone').value); if(!(q>0)&&!(((mn&&+mn>0)||retIn()>0)&&String($('cbDone').value).trim()==='0')){ dlgErr('Укажите, сколько сделано всего'+(t.board?' (убрать запись совсем — «снять отметку»)':'')); return; } p.total=String(q>0?q:0); what=qtyS(q>0?q:0)+' шт'+(retIn()>0?(isSand(t)?', на доработку ':', вернули ')+qtyS(retIn()):'')+(mn&&+mn>0?' · ⚙ '+mn+' мин':'');
      if($('cbMat')&&cutAdds(t)){ var m=$('cbMat').value;
        if(m==='-') p.nosheet='1';
        else if(m){ var ns=num($('cbSh').value); if(!(ns>0)){ dlgErr('Укажите, сколько листов раскроили'); return; } p.mat=m; p.sheets=String(ns); what+=' · листов '+qtyS(ns); }
        else if(t.pay==='за лист'){ dlgErr('Эта деталь оплачивается за лист — выберите лист ЧПУ'); return; }
        store('tw_cb_mat|'+t.detail,m==='-'?'':m); } }
    else { var sv=$('cbSum')&&!$('cbSum').disabled?String($('cbSum').value).trim():''; if(sv&&!/^\d+([.,]\d+)?$/.test(sv.replace(/\s/g,''))){ dlgErr('Сумма — число (пусто — без оплаты)'); return; } p.sum=sv?String(num(sv)):''; what=t.title; }
    doneBusy(true);
    send(p,function(r){
      closeDlg(); merge(r.rows);
      if(acc&&p.acc!=null){ say('✓ Принято '+qtyS(r.accepted||0)+' шт'+(r.rework>0?', на доработку '+qtyS(r.rework):'')+(r.left>0?', ждёт приёмки ещё '+qtyS(r.left):'')+': '+esc(nm2(f.p.name))+' · '+esc(t.op+((t.model||t.detail)?' · '+(t.model||t.detail):''))); return; }
      if(acc){ say('✓ Принято '+esc(what)+': '+esc(nm2(f.p.name))+' · '+esc(t.op+((t.model||t.detail)?' · '+(t.model||t.detail):''))+(r.was!=null?' — рабочий сдал '+qtyS(r.was)+', исправлено':'')
        +((r.warnings||[]).length?'<br><span class="err">'+esc(r.warnings.join(' · '))+'</span>':'')); return; }
      if(r.same){ say(esc(nm2(f.p.name))+': '+esc(t.op)+' — уже записано '+esc(what)+(p.colour&&p.colour!=='-'?'. Цвет записан':'')+(r.cleared?'. Пометка «не согласен» снята — рабочий подтвердит запись заново':(p.colour&&p.colour!=='-'?'':', без изменений'))); return; }
      say('✓ '+esc(nm2(f.p.name))+': '+esc(t.op?(t.op+' — '+(r.fixed?'исправлено: было '+qtyS(r.was)+' → стало ':(r.was>0?'было '+qtyS(r.was)+' → всего ':''))+what):what)+(r.sum?' · '+qtyS(r.sum)+' р.':'')
        +(r.dup?' — уже записано, повтор пропущен':r.status==='qc_wait'?' — ждёт приёмку ОТК':r.status==='pending'?' — подано, ждёт приёмки':'')
        +((r.warnings||[]).length?'<br><span class="err">'+esc(r.warnings.join(' · '))+'</span>':''));
    },function(err){ doneBusy(false); dlgErr(err); });
  }
  function koefSend(){
    var d=S.dlg, f=d&&taskBy(d.id); if(!f) return; var t=f.t, k=num($('cbKoef').value), raw=String($('cbKoef').value).trim();
    if(!raw||!(k>=0&&k<=5)){ dlgErr('Коэффициент — число от 0 до 5, например 0,8'); return; }
    if(k===(t.koef!=null?t.koef:1)){ dlgErr('Коэффициент уже такой'); return; }
    var id=t.id, keep=keepIn(), more=t.chk>0; remember(); if(more) doneBusy(true); else closeDlg();
    send({ vapi:'crewkoef', date:S.date, id:id, koef:String(k) },function(r){ merge(r.rows); if(more) reopen(id,keep);
      say('Коэф. '+numS(k)+' на «'+esc(tLabel(t))+'»: сумма в наряде и зарплате пересчитана'+(k===1?'':' · вернуть — коэф. 1')); },more?function(err){ doneBusy(false); dlgErr(err); }:null);
  }
  function doneUndo(){
    var d=S.dlg, f=d&&taskBy(d.id); if(!f) return closeDlg(); if(d.sending) return;
    doneBusy(true);
    send({ vapi:'crewundone', date:S.date, id:f.t.id },function(r){ closeDlg(); merge(r.rows); say('Отметка снята: '+esc(nm2(f.p.name))+' · '+esc(f.t.op||f.t.title)); },function(err){ doneBusy(false); dlgErr(err); });
  }
  // запись идёт пару секунд: второе нажатие не должно создать вторую строку наряда
  function doneBusy(on){ var d=S.dlg; if(!d) return; d.sending=on; var b=d.bg.querySelectorAll('button'); for(var i=0;i<b.length;i++) b[i].disabled=on; var x=$('cbDoneBtn'); if(x) x.textContent=on?'Записываю…':(x.getAttribute('data-l')||'✓ Выполнено'); }
  function tm(v){ var m=/^(\d{1,2}):(\d{2})/.exec(v||''); return m?(+m[1])*60+(+m[2]):null; }
  function setEnd(dur){ var a=tm($('cbFrom').value); if(a!=null) $('cbTo').value=hm2(a+dur); }
  /* план листами: лист ЧПУ и листов → деталей = листов × «шт с листа» (crewcut detail=: карта раскроя, иначе «штук из листа» из каталога).
     Количество, вписанное руками, листы не перебивают (владелец 14.12.2026): с листа идут и другие детали — их число знает бригадир */
  function planSheetsWire(t,qi){
    var sel=$('cbPMat'), sh=$('cbPSh'), per={}, sheets=[], hand=false, own=false;
    var put=function(v){ own=true; qi.value=String(v); try{ qi.dispatchEvent(new Event('input')); }catch(e){ var ev=document.createEvent('Event'); ev.initEvent('input',true,true); qi.dispatchEvent(ev); } own=false; };
    var tip=function(set){ var m=sel.value, n=num(sh.value)||0, k=per[m]||0, v=Math.round(n*k), tx='';
      if(m&&!(k>0)) tx='· сколько с листа — не записано, детали впишите сами';
      else if(m){
        if(set&&v>0&&qi&&!hand) put(v);
        tx='· '+qtyS(k)+' шт с листа'+(v>0?' → '+(qi&&num(qi.value)!==v?'<a href="#" id="cbPShPut">поставить '+qtyS(v)+' шт</a>':qtyS(v)+' шт'):''); }
      $('cbPShTip').innerHTML=tx;
      if($('cbPShPut')) $('cbPShPut').addEventListener('click',function(e){ e.preventDefault(); hand=false; tip(true); }); };
    if(qi) qi.addEventListener('input',function(){ if(!own){ hand=true; tip(false); } });
    sel.addEventListener('change',function(){ dlgErr(''); tip(true); if(sel.value&&!sh.value) sh.focus(); });
    sh.addEventListener('input',function(){ tip(true); });
    S.o.api({ vapi:'crewcut', detail:t.detail }).then(function(r){ if(!r||!r.ok||!S.dlg||!$('cbPMat')) return; per=r.per||{}; sheets=r.sheets||[];
      // лист, из которого деталь режут по каталогу, — первым в списке
      var fs=[], rs=[], k1; for(k1 in per) if(per.hasOwnProperty(k1)) for(var y=0;y<sheets.length;y++) if(sheets[y].name===k1) fs.push(sheets[y]);
      for(var z=0;z<sheets.length;z++) if(fs.indexOf(sheets[z])<0) rs.push(sheets[z]); sheets=fs.concat(rs);
      var h='<option value="">— в деталях —</option>';
      for(var i=0;i<sheets.length;i++) h+='<option value="'+esc(sheets[i].name)+'">'+esc(sheets[i].name)+(per[sheets[i].name]>0?' · '+qtyS(per[sheets[i].name])+' шт/лист':'')+'</option>';
      sel.innerHTML=h; if(t.planMat) sel.value=t.planMat; hand=hand||!!(t.planSheets&&per[t.planMat]>0&&t.qty!==Math.round(t.planSheets*per[t.planMat])); tip(false); }).catch(function(){});
  }
  function saveEdit(){
    var d=S.dlg, f=d&&taskBy(d.id); if(!f) return closeDlg(); var t=f.t, patch={}, a=tm($('cbFrom').value), b=tm($('cbTo').value);
    // лист ЧПУ и число листов — поля отметки «✓ Выполнено», «Сохранить» их не пишет (бригадир 11.12.2026: «ставлю 15 мм и листы, жму сохранить — не сохраняет»)
    // листы подставлены из плана — не мешают; вписаны руками в отметку — подсказываем, где план
    if($('cbSh')&&!$('cbShW').hidden&&num($('cbSh').value)>0&&num($('cbSh').value)!==(t.planSheets||0)){ if($('cbPlBox')) $('cbPlBox').className+=' open'; dlgErr('Число листов в зелёном блоке записывается кнопкой «✓ Выполнено» — когда раскрой сделан. План — в поле «План листами» ниже.'); return; }
    if(a==null||b==null){ dlgErr('Укажите время начала и конца'); return; }
    if(b<=a) b+=1440;   // конец после полуночи
    if($('cbTitle')){ var v=line($('cbTitle').value); if(!v){ dlgErr('Напишите, что делать'); return; } if(v!==t.title) patch.title=v; }
    if($('cbQty')){ var q=num($('cbQty').value); if(!(q>0)){ dlgErr('Укажите количество'); return; } if(q!==t.qty) patch.qty=q; }
    if($('cbPMat')){ var pm=$('cbPMat').value, ps=num($('cbPSh').value)||0;
      if(pm&&!(ps>0)){ dlgErr('Укажите, сколько листов в плане (или выберите «в деталях»)'); return; }
      if(pm!==(t.planMat||'')||(pm?ps:0)!==(t.planSheets||0)){ patch.planMat=pm; patch.planSheets=pm?String(ps):'0'; } }
    if($('cbNote')){ var nt=line($('cbNote').value); if(nt!==(t.title||'')) patch.title=nt; }
    if(d.col!==undefined&&d.col!==colId(t)) patch.colourId=d.col;
    if(a!==t.start) patch.start=a;
    // работу заменили: новая деталь, операция, заказ и расценка — блок, время и человек те же; длину пересчитает сервер, если её не задавали руками
    if(d.ref){ patch.op=d.ref.op; patch.detail=d.ref.detail; patch.order=d.ref.order; patch.eq=d.ref.eq; patch.model=d.ref.model; patch.rate=d.ref.rate; }
    if(d.auto) patch.auto=true; else if(b-a!==t.dur&&(d.touched||(patch.qty==null&&!d.ref)||t.manual)) patch.dur=b-a;
    var to=$('cbWho').value; if(to!==f.p.name){ patch.to=to; if(patch.start==null&&isToday()) patch.at='after'; }   // сегодня — после его текущей работы
    if($('cbOv')&&$('cbOv').checked!==!!t.ov) patch.ov=$('cbOv').checked;
    // отметка «на станке» — одна на окно: стоит в отметке сделанного, а у будущих дней — в правке задания
    if(d.mach!==undefined&&!!d.mach!==!!t.machine) patch.machine=d.mach?1:0;
    if(d.sumT&&$('cbSum')&&!$('cbSum').disabled){ var sv=String($('cbSum').value).replace(/\s/g,''); if(sv&&!/^\d+([.,]\d+)?$/.test(sv)){ dlgErr('Сумма — число (пусто — по часам)'); return; } patch.sum=sv?String(num(sv)):''; }
    var id=t.id; closeDlg(); if(!Object.keys(patch).length) return;
    remember();
    send({ vapi:'crewtask', date:S.date, id:id, worker:f.p.name, patch:JSON.stringify(patch) },function(r){ merge(r.rows); if(r.relined) say('✓ Работа заменена · наряд рабочего переписан на новую деталь'); });
  }
  // кто свободен раньше — выше (сегодня); участок и «свободен с» — второй строкой в списке поиска
  function pickNames(skip){ var now=mskNow(), td=isToday(), fr=function(p){ return Math.max(busyTo(p),td?now:0); };
    return people().filter(function(p){ return p.name!==skip; }).sort(function(a,b){ return td?fr(a)-fr(b):0; })
      .map(function(p){ return { name:p.name, label:nm2(p.name), n:[p.home||'',td?(busyTo(p)<=now?'свободен':'свободен с '+hm(busyTo(p))):''].filter(Boolean).join(' · ') }; }); }
  // ✂ Разделить (владелец 30.11.2026: назначили 100, сделал 40 — 60 другому; «для чего две кнопки?»): своё окно — кому и сколько штук,
  // одна кнопка «Разделить» сразу делит. Сколько отдать — по умолчанию несделанный остаток, а если ничего не сдано — половина.
  // Работа текстом делится поровну по времени.
  function openSplit(id){
    var f=taskBy(id); if(!f) return; var t=f.t, pk=!!(window.pkHtml&&window.TWPICK);
    var def=t.done>0&&t.done<t.qty?r2(t.qty-t.done):(Math.round(t.qty)===t.qty?Math.floor(t.qty/2):r2(t.qty/2));
    if(pk) TWPICK.cbs={ val:'cbSplitTo', must:true, rows:function(){ return pickNames(f.p.name); }, done:splitTip };
    // та же шапка, что у карточки работы: что делим и какая партия; поля — в один ряд, под ними сразу видно, у кого сколько станет (12.12.2026)
    openDlg('split','<div class="cb-picked cb-ttl"><span class="cb-dot'+colorOf(t.group)+'" title="'+esc(t.group||'')+'"></span><span id="cbHead">'
        +headT(t.op||t.title,t.op?dName(t):'',t.order||(isM(t)?t.items[0].order:''),'<span>у '+esc(shortName(f.p.name))+(t.op?' '+qtyS(t.qty)+' шт'+(t.done>0?', сдано '+qtyS(t.done):''):'')+'</span>'+(t.colour?colT(t.colour):''))+'</span>'+xBtn()+'</div>'
      +'<div class="cb-sprow"><div class="cb-fl who"><label for="cbsq">Кому</label>'+(pk?pkHtml('cbs','имя или фамилия',''):'<select id="cbSplitTo"><option value="">— выберите —</option>'+pickNames(f.p.name).map(function(x){ return '<option>'+esc(x.name)+'</option>'; }).join('')+'</select>')+'</div>'
      +(t.op?'<div class="cb-fl"><label for="cbSplitQ">Отдать, шт</label><span class="cb-step"><button class="sec" data-st="-1" aria-label="меньше">−</button><input id="cbSplitQ" inputmode="decimal" autocomplete="off" value="'+String(def).replace('.',',')+'"><button class="sec" data-st="1" aria-label="больше">＋</button></span></div>':'')+'</div>'
      +'<div class="cb-hint" id="cbSplitTip"></div><div id="cbErr"></div>'
      +'<div class="dlg-btns"><button class="sec" id="cbSplitBack">← Назад</button><button id="cbSplitGo">'+ico('split')+'Разделить</button></div>',{ id:id });
    var st=S.dlg.bg.querySelectorAll('.cb-step button'); for(var i=0;i<st.length;i++) st[i].addEventListener('click',function(){ var e=$('cbSplitQ'), v=num(e.value);
      e.value=String(Math.max(0,r2((v>0?v:0)+(+this.getAttribute('data-st'))))).replace('.',','); dlgErr(''); splitTip(); });
    $('cbSplitBack').addEventListener('click',function(){ openEdit(id); });
    $('cbSplitGo').addEventListener('click',doSplit);
    if($('cbSplitQ')) $('cbSplitQ').addEventListener('input',splitTip);
    if(!pk) $('cbSplitTo').addEventListener('change',splitTip);
    splitTip(); var q=$('cbsq')||$('cbSplitTo'); if(q&&!narrow()) q.focus();
  }
  function splitTip(){
    var d=S.dlg, f=d&&taskBy(d.id), e=$('cbSplitTip'); if(!f||!e) return; var t=f.t, to=$('cbSplitTo').value;
    if(!t.op){ e.className='cb-hint'; e.textContent='каждому '+durS(shareOf(t,2).dur)+' — время делится поровну'; return; }
    var g=num($('cbSplitQ').value), ok=g>0&&g<t.qty; e.className='cb-hint'+(ok?'':' bad');
    if(!ok) e.textContent='отдать можно от 1 до '+qtyS(t.qty-1)+' шт';
    else e.innerHTML=esc(to?shortName(to):'другому')+' <b>'+qtyS(g)+'</b> · '+esc(shortName(f.p.name))+' <b>'+qtyS(r2(t.qty-g))+'</b>';
  }
  function doSplit(){
    var d=S.dlg, f=d&&taskBy(d.id); if(!f) return closeDlg(); var t=f.t, to=$('cbSplitTo').value, q={ vapi:'crewsplit', date:S.date, id:t.id, to:JSON.stringify([to]) };
    if(!to||to===f.p.name){ dlgErr('Выберите, кому отдать часть работы'); return; }
    if(t.op){ var g=num($('cbSplitQ').value); if(!(g>0&&g<t.qty)){ dlgErr('Сколько штук отдать: от 1 до '+qtyS(t.qty-1)); return; } q.qty=String(g); }
    closeDlg(); remember();
    send(q,function(r){ merge(r.rows); say('✂ Разделено: '+esc(shortName(to))+(q.qty?' — '+qtyS(num(q.qty))+' шт, '+esc(shortName(f.p.name))+' — '+qtyS(r2(t.qty-num(q.qty)))+' шт':' и '+esc(shortName(f.p.name))+' — время поровну')+' · «↶» вернёт'); });
  }
  function delEdit(){ var d=S.dlg; if(!d) return; var id=d.id; closeDlg(); remember(); send({ vapi:'crewtaskdel', date:S.date, id:id },function(r){ merge(r.rows); say('Блок снят — «↶» вернёт'); }); }

  // человек: смена, отправить задание, убрать с доски
  function openPerson(name){
    // день человека списком (владелец 29.11.2026, телефон бригадира): по порядку, линия «сейчас» по Минску, нажал работу — её окно
    var p=person(name); if(!p) return; var c=cfg(), today=isToday(), now=mskNow(), cur=running(p), put=!today, rows='', end=busyTo(p);
    var nowL='<div class="cb-pnow">'+hm(now)+' — сейчас</div>';
    // «＋» между работами (владелец 01.12.2026: вклинить операцию между двумя другими): нажал — выбор работы, место уже задано, соседи раздвинутся.
    // «＋» стоит перед каждой работой, и сегодня тоже: к вечеру план отстаёт от часов, а вклинить нужно по ПОРЯДКУ работ, не по времени
    // (01.12.2026 в 18:40 у 16 человек из 17 не было видно ни одного «＋» — прятал места, время которых прошло; владелец: «не получается»)
    var last=null, nIns=0, q1=function(t){ var v=t.op||t.title||''; return '«'+(v.length>28?v.slice(0,27)+'…':v)+'»'; };
    p.tasks.slice().sort(function(a,b){ return a.start-b.start||(a.ov?1:0)-(b.ov?1:0); }).forEach(function(t){
      if(!put&&!t.ov&&t.start>=now){ rows+=nowL; put=true; }
      // перед уже сделанной работой место вставки не нужно — список короче (владелец 01.12.2026: «не хочется, чтобы был слишком длинный»)
      if(!t.ov&&!t.unplanned){ var at=last?last.start+last.dur:t.start;
        if(stateOf(t).pct<100){ nIns++; rows+='<div class="cb-pins" role="button" tabindex="0" data-at="'+at+'" data-ctx="'+esc(last?'между '+q1(last)+' и '+q1(t):'перед '+q1(t))+'" aria-label="вставить задание '+(last?'после '+esc(q1(last)):'перед '+esc(q1(t)))+'">＋ вставить</div>'; }
        last=t; }
      var st=stateOf(t), on=cur&&cur.id===t.id;
      // владелец 01.12.2026: «не вмещается всё описание» — время ушло из отдельной колонки в мелкую строку, названию — вся ширина
      rows+='<div class="cb-pt'+(on?' cur':'')+'" data-id="'+esc(t.id)+'"><span class="cb-ptg">'+(glyph(st)||(t.group?'<span class="cb-dot'+colorOf(t.group)+'"></span>':''))+'</span>'
        +'<span class="cb-ptl"><span class="cb-ptn">'+(t.op?'<b>'+(isM(t)?'⚙ ':'')+esc(t.op)+'</b>'+esc(dName(t)?' · '+dName(t):''):'<b>'+esc(t.title)+'</b>')+'</span>'
        +'<i>'+hm(t.start)+'–'+hm(t.start+t.dur)+(t.order?' · <span class="cb-o">'+esc(t.order)+'</span>':'')+(t.colour?' · '+colT(t.colour):'')+(isM(t)&&t.items.length>1?' · '+esc(mList(t,1)):'')+(t.ov?' · параллельно':'')
          +(st.k==='done'||st.k==='over'?(t.op&&!mMany(t)&&t.done!==t.qty?' · сделано '+qtyS(t.done):' · сделано'):st.k==='part'&&!mMany(t)?' · осталось '+qtyS(st.left):'')+(on?' · идёт сейчас':'')+'</i></span>'
        // число — справа от названия, мелкая строка идёт под ними во всю ширину (12.12.2026)
        +(t.op&&t.qty&&!mMany(t)?'<b class="cb-ptr">'+qtyS(t.qty)+' шт</b>':'')+'</div>';
    });
    if(!put&&now<c.to+240&&p.tasks.length) rows+=nowL;
    var sh=[['день','☀️ 1-я'],['2 смена','🌇 2-я'],['ночь','🌙 ночь']].map(function(x){ return '<button class="chip'+(p.shift===x[0]?' on':'')+'" onclick="twCrewBoard._shift(\''+x[0]+'\')">'+x[1]+'</button>'; }).join('');
    openDlg('person','<div class="cb-dh"><span><b>'+esc(nm2(name))+'</b><span class="cb-hm">'+(p.home?'<span>'+esc(p.home)+'</span>':'')
        +(p.tasks.length?'<span>занят до <b>'+hm(end)+'</b> · смена до '+hm(c.to)+'</span>'+(end>c.to?'<span class="err">не влезает '+durS(end-c.to)+'</span>':''):'<span>смена до '+hm(c.to)+'</span>')+'</span></span>'+xBtn()+'</div>'
      +'<div class="cb-when">'+sh+'</div>'
      +'<div class="cb-plist" id="cbPList">'+(rows||'<div class="muted cb-li0">заданий на этот день нет</div>')+'</div><div id="cbErr"></div>'
      +'<div class="dlg-btns"><button class="gho del" id="cbRm" onclick="twCrewBoard._remove()">Убрать с доски</button><button class="sec" onclick="twCrewBoard._sendOne()">'+(p.sent?'Отправить заново':'Отправить')+'</button><button id="cbPNew" onclick="twCrewBoard._new()">＋ Задание</button></div>',{ name:name, sure:false });
    // длинный день открывается на «сейчас», а не на утренних, уже сделанных работах
    var pl=$('cbPList'), nw=today&&(pl.querySelector('.cb-pt.cur')||pl.querySelector('.cb-pnow')); if(nw) pl.scrollTop=nw.getBoundingClientRect().top-pl.getBoundingClientRect().top-48;
    var li=S.dlg.bg.querySelectorAll('.cb-pt'); for(var i=0;i<li.length;i++) li[i].addEventListener('click',function(){ openEdit(this.getAttribute('data-id')); });
    var pi=S.dlg.bg.querySelectorAll('.cb-pins'), insGo=function(){ openAdd(name,+this.getAttribute('data-at'),this.getAttribute('data-ctx')); };
    for(var k=0;k<pi.length;k++){ pi[k].addEventListener('click',insGo); pi[k].addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); insGo.call(this); } }); }
  }
  function setShift(v){ var d=S.dlg; if(!d) return; var n=d.name; closeDlg(); send({ vapi:'planset', date:ruD(S.date), worker:n, patch:JSON.stringify({ shift:v }) },function(){ load(true); }); }
  function removePerson(){
    var d=S.dlg; if(!d) return; var p=person(d.name);
    if(!d.sure&&p&&p.tasks.length){ d.sure=true; $('cbRm').textContent='Точно? Удалятся смена и работы: '+p.tasks.length; return; }
    setShift('');
  }
  function sendOne(){ var d=S.dlg; if(!d) return; var n=d.name; closeDlg(); send({ vapi:'plantasks', date:ruD(S.date), worker:n },function(r){ say(r.sent?'Задание отправлено: '+esc(shortName(n)):'Не отправлено: у человека нет задания или не привязан Telegram',!r.sent); load(true); }); }
  // «Разослать» (владелец 12.12.2026): раньше нажатие сразу уходило всем, и повторно тем, у кого задание уже есть. Теперь — список: отмечены те,
  // кто задания ещё не получал или кому план после отправки меняли; остальным — если отметить. Прошедший день сам никого не отмечает
  function sendAll(){
    if(!S.d) return;   // доска ещё не загрузилась
    var past=S.d&&S.date<S.d.today, go=[], no={}, W=function(p){ return p.tasks.filter(function(t){ return !t.unplanned; }).length; };
    people().forEach(function(p){ var w=p.status==='не вышел'?'не вышел':!W(p)?'нет работ':p.tg===false?'нет Telegram, передайте сами':'';
      if(w) (no[w]=no[w]||[]).push(shortName(p.name)); else go.push(p); });
    var old=function(p){ return p.sent&&!p.stale; }, l=go.filter(function(p){ return !old(p); }).concat(go.filter(old));
    openDlg('send','<div class="cb-dh"><span><b>Разослать задания</b><span class="cb-hint">в Telegram на <b>'+dmy(S.date)+'</b>'+(past?' · день прошёл':'')+'</span></span>'+xBtn()+'</div>'
      +(l.length?'<div class="cb-sl">'+l.map(function(p){ var n=W(p);
        return '<label class="cb-si"><input type="checkbox"'+(past||old(p)?'':' checked')+' data-n="'+esc(p.name)+'"><span>'+(shIco(p.shift)?shIco(p.shift)+' ':'')+esc(narrow()?shortName(p.name):nm2(p.name))+'</span><i title="работ на этот день">'+n+'</i>'
          +(p.sent?'<small class="'+(p.stale?'ch">план меняли':'ok">✓ отправлено')+'</small>':'')+'</label>'; }).join('')+'</div>'
        :'<div class="cb-hint">Отправлять некому.</div>')
      +(Object.keys(no).length?'<div class="cb-hint cb-sno">'+Object.keys(no).map(function(w){ return '<div><b>'+esc(w.charAt(0).toUpperCase()+w.slice(1))+':</b> '+esc(no[w].join(', '))+'</div>'; }).join('')+'</div>':'')
      +'<div id="cbErr"></div>'+(l.length?'<div class="cb-adf"><span class="cb-hint"><button class="gho sm" id="cbSAll"></button></span><button id="cbSGo" onclick="twCrewBoard._sendGo()"></button></div>':''),{});
    if(!l.length) return;
    var bx=S.dlg.bg.querySelectorAll('.cb-si input'), upd=function(){ var n=S.dlg.bg.querySelectorAll('.cb-si input:checked').length, b=$('cbSGo');
      b.textContent=n?'Отправить '+n:'Выберите, кому'; b.disabled=!n; $('cbSAll').textContent=n===bx.length?'снять всех':'отметить всех'; };
    S.dlg.bg.addEventListener('change',upd);
    $('cbSAll').addEventListener('click',function(){ var on=S.dlg.bg.querySelectorAll('.cb-si input:checked').length<bx.length; for(var i=0;i<bx.length;i++) bx[i].checked=on; upd(); });
    upd();
  }
  function sendGo(){
    var bx=S.dlg&&S.dlg.kind==='send'?S.dlg.bg.querySelectorAll('.cb-si input:checked'):[], l=[], i; if(!bx.length||S.dlg.busy) return;
    for(i=0;i<bx.length;i++) l.push(bx[i].getAttribute('data-n'));
    S.dlg.busy=true; $('cbSGo').disabled=true; dlgErr('');   // второе нажатие не шлёт людям второе сообщение
    send({ vapi:'plantasks', date:ruD(S.date), workers:JSON.stringify(l) },function(r){ closeDlg();
      var k=l.length-(r.sent||0); say('Отправлено: '+(r.sent||0)+(k>0?' · не ушло: '+k+' (нет работ, смены или Telegram)':''),!r.sent); load(true); },
      function(e){
        // ответ не дошёл, а задания могли уйти: окно закрываем, чтобы не отправить людям второй раз
        if(/^Связь/.test(e)){ closeDlg(); say('Связь оборвалась. Откройте «Разослать» ещё раз: у кого задание ушло, там отмечено',1); return; }
        if(S.dlg&&S.dlg.kind==='send'){ S.dlg.busy=false; $('cbSGo').disabled=false; dlgErr(e); } else say(esc(e),1); });
  }
  function addPerson(){
    // окно не закрывается после каждого: утром на доску ставят сразу всех
    openDlg('addp','<div class="cb-dh"><span><b>Добавить на '+dmy(S.date)+'</b><span class="cb-hint">в 1-ю смену</span></span>'+xBtn()+'</div>'
      +'<input id="cbPQ" type="search" autocomplete="off" placeholder="фамилия или имя"><div class="cb-list" id="cbPL"></div>'
      +'<div id="cbErr"></div><div class="cb-adf"><span class="cb-hint" id="cbPAdd"></span><button onclick="twCrewBoard._close()">Готово</button></div>',{ added:{}, rest:((S.d&&S.d.rest)||[]).slice() });
    // на телефоне поле само не открываем: клавиатура закрыла бы список имён
    var q=$('cbPQ'), foc=function(){ if(!narrow()) q.focus(); }, note=function(t){ var m=$('cbErr'); if(m) m.innerHTML=t?'<span class="ok">'+t+'</span>':''; },
      put=function(n){ var d=S.dlg; if(d&&d.kind==='addp'){ d.added[n]=1; q.value=''; drawL(); foc(); }
        send({ vapi:'planset', date:ruD(S.date), worker:n, patch:JSON.stringify({ shift:'день' }) },function(){ load(true); },
          function(e){ var d=S.dlg; if(d&&d.kind==='addp'){ delete d.added[n]; drawL(); dlgErr(shortName(n)+': '+e); } else say(esc(e),1); }); },
      // кого нет в обычном списке: сотрудник не из цеха (директор, менеджер…) встаёт на доску на этот день; кого нет нигде (новенький, помощник
      // на день) — заводится рабочим без Telegram, как «Сотрудник без телефона» в «Доступах». Оба случая — маршрут crewperson (владелец 25.11.2026)
      mk=function(nm){ dlgErr(''); note(''); send({ vapi:'crewperson', date:S.date, name:nm },function(r){ var d=S.dlg; if(d&&d.kind==='addp'){ d.added[r.name]=1; q.value=''; drawL(); foc(); }
          note(r.existed?'«'+esc(r.name)+'»'+(r.role?' ('+esc(r.role)+')':'')+' поставлен на доску на '+dmy(S.date)+'.'
            :'«'+esc(r.name)+'» заведён рабочим без Telegram и поставлен на доску. '+(r.proxyName?'Наряды за него вносит '+esc(r.proxyName)+' — поменять можно в «Доступах».':'Кто вносит за него наряды — назначьте в «Доступах».')); load(true); },
        function(e){ dlgErr(/нет прав/.test(e)?'Нового человека заводит админ, директор или мастер — у вас такого права нет':e); }); },
      // имя ищем по словам в любом порядке: «Евгений Миронов» находит «Миронов Евгений»
      wkey=function(n){ return lc(n).split(/\s+/).filter(Boolean).sort().join(' '); },
      drawL=function(){ var d=S.dlg; if(!d||d.kind!=='addp') return;
        var nm=q.value.replace(/\s+/g,' ').trim(), k=wkey(nm), same=function(n){ return wkey(n)===k; },
          hit=window.twFind(nm),
          l=d.rest.filter(hit), o=nm.length>1?((S.d&&S.d.others)||[]).filter(function(p){ return !d.added[p.name]&&hit(p.name); }):[],
          on=people().some(function(p){ return same(p.name); })||Object.keys(d.added).some(same);
        $('cbPL').innerHTML=l.map(function(n){ return '<div class="cb-li'+(d.added[n]?' ok':'')+'" data-n="'+esc(n)+'"><span class="cb-lt">'+esc(n)+'</span></div>'; }).join('')
          +o.map(function(p){ return '<div class="cb-li wide" data-o="'+esc(p.name)+'"><span class="cb-lt">'+esc(p.name)+'<i>'+esc(p.role||'без роли в сервисе')+' · не из цеха, только на этот день</i></span></div>'; }).join('')
          +(nm&&!on&&!l.some(same)&&!o.some(function(p){ return same(p.name); })?'<div class="cb-li wide" data-new="1"><span class="cb-lt">Новый человек: <b>'+esc(nm)+'</b><i>нет в «Доступах» — заведём рабочим без Telegram</i></span></div>'
            :l.length||o.length?'':'<div class="muted cb-li0">'+(on?'уже на доске':'Все из цеха на доске. Другого сотрудника или нового человека — впишите фамилию и имя.')+'</div>');
        // поставленный остаётся на месте с галочкой: список не сдвигается, второе нажатие не ставит соседа
        var ad=Object.keys(d.added); $('cbPAdd').innerHTML=ad.length?'поставлено <b>'+ad.length+'</b>: '+esc(ad.map(shortName).join(', ')):'';
        var li=$('cbPL').querySelectorAll('.cb-li'); for(var i=0;i<li.length;i++) li[i].addEventListener('click',function(){
          if(this.getAttribute('data-new')) mk(nm); else if(this.getAttribute('data-o')) mk(this.getAttribute('data-o')); else if(!d.added[this.getAttribute('data-n')]){ note(''); dlgErr(''); put(this.getAttribute('data-n')); } }); };
    q.addEventListener('input',drawL);
    q.addEventListener('keydown',function(e){ if(e.key!=='Enter') return;
      // Enter не заводит однофамильца: «жук», когда Жук уже поставлен, — это тот же человек, а не новый
      var L=$('cbPL'), f=L.querySelector('.cb-li[data-n]:not(.ok),.cb-li[data-o]')||L.querySelector('.cb-li'); if(f) f.click(); });
    // окно держит первую высоту: список короче от поиска — поле не прыгает
    drawL(); $('cbPL').style.minHeight=$('cbPL').offsetHeight+'px'; foc();
  }
  // «Недоделанное» (владелец 29.11.2026): перед переносом — список с галочками, что нести на этот день. Раньше всё вставало разом,
  // а несделанное за последний день человека — это десятки блоков (на понедельник 30.11 выходил 51).
  function carry(){
    S.o.api({ vapi:'crewcarry', date:S.date, dry:'1' }).then(function(r){
      if(!r||!r.ok){ say(esc((r&&r.error)||'Не загрузилось'),1); return; }
      S.carryN=r.count||0; S.carryFrom=r.from||''; drawActions();
      if(!r.items||!r.items.length){ say(r.from?('С '+dmy(r.from)+' переносить нечего'+(r.noShift?' ('+r.noShift+' не перенесено — человек в этот день не в смене)':'')):'За прошлую неделю заданий не было'); return; }
      openCarry(r);
    }).catch(function(){ say('Связь оборвалась — список не загрузился',1); });
  }
  function openCarry(r){
    var by={}, names=[];
    r.items.forEach(function(it){ if(!by[it.name]){ by[it.name]=[]; names.push(it.name); } by[it.name].push(it); });
    var h=names.map(function(n){
      return '<div class="cb-cp" data-n="'+esc(n)+'" title="нажмите — отметить или снять все работы человека"><input type="checkbox" data-g="'+esc(n)+'" aria-label="все работы: '+esc(shortName(n))+'"><b>'+esc(nm2(n))+'</b><i></i></div>'
        // как в окне человека: название и число — в одну строку, под ними партия, цвет и сколько было (12.12.2026)
        +by[n].map(function(it){ var part=!!it.op&&it.qty<it.of, sm=[it.order?'<span class="cb-o">'+esc(it.order)+'</span>':'',it.colour?colT(it.colour):'',it.op&&!part?'не начато':'',it.from!==r.from?'с '+dmy(it.from):''].filter(Boolean).join(' · ');
          return '<label class="cb-ci"><input type="checkbox" checked data-id="'+esc(it.id)+'" data-n="'+esc(n)+'" data-p="'+(part?1:0)+'"><span class="cb-ptn"><b>'+esc(it.op||it.title)+'</b>'+(it.op&&it.detail?' · '+esc(it.detail):'')+'</span>'
            +(it.op?'<span class="cb-ptr">'+(part?'<b>'+qtyS(it.qty)+'</b> из '+qtyS(it.of):'<b>'+qtyS(it.qty)+'</b> шт')+'</span>':'')+(sm?'<small>'+sm+'</small>':'')+'</label>'; }).join('');
    }).join('');
    openDlg('carry','<div class="cb-dh"><span><b>Недоделанное</b><span class="cb-hint">с '+dmy(r.from)+' на <b>'+dmy(S.date)+'</b></span></span>'+xBtn()+'</div>'
      +'<div class="cb-cf"><button class="sec sm" data-set="all">Все</button><button class="sec sm" data-set="part">Только начатые</button><button class="sec sm" data-set="none">Ничего</button></div>'
      +'<div class="cb-cl">'+h+'</div><div id="cbErr"></div>'
      +'<div class="cb-adf"><span class="cb-hint">'+(r.noShift?'ещё '+r.noShift+' — у тех, кто в этот день не в смене':'')+'</span><button id="cbCGo" onclick="twCrewBoard._carryGo()"></button></div>',{});
    var bg=S.dlg.bg;
    // у человека — своя галочка: все работы, часть или ни одной; рядом «2 из 5»
    var upd=function(){ var n=bg.querySelectorAll('.cb-ci input:checked').length, b=$('cbCGo'), g=bg.querySelectorAll('.cb-cp input'), bx=bg.querySelectorAll('.cb-ci input'), i, j, k;
      b.textContent=n?'Перенести '+n:'Выберите работы'; b.disabled=!n;
      for(i=0;i<g.length;i++){ for(j=0,k=0;j<bx.length;j++) if(bx[j].checked&&bx[j].getAttribute('data-n')===g[i].getAttribute('data-g')) k++;
        n=by[g[i].getAttribute('data-g')].length; g[i].checked=k===n; g[i].indeterminate=k>0&&k<n; g[i].parentNode.lastChild.textContent=k&&k<n?k+' из '+n:n; } };
    bg.addEventListener('change',upd);
    bg.addEventListener('click',function(e){
      var set=e.target.getAttribute&&e.target.getAttribute('data-set'), p=closest(e.target,'cb-cp'), bx=bg.querySelectorAll('.cb-ci input'), i, n, mine=[], on=false;
      if(set){ for(i=0;i<bx.length;i++) bx[i].checked=set==='all'||(set==='part'&&bx[i].getAttribute('data-p')==='1'); upd(); return; }
      if(!p) return;
      n=p.getAttribute('data-n');
      for(i=0;i<bx.length;i++) if(bx[i].getAttribute('data-n')===n){ mine.push(bx[i]); if(!bx[i].checked) on=true; }
      for(i=0;i<mine.length;i++) mine[i].checked=on;
      upd();
    });
    upd();
  }
  function carryGo(){
    var bx=S.dlg&&S.dlg.kind==='carry'?S.dlg.bg.querySelectorAll('.cb-ci input:checked'):[], ids=[], i;
    if(!bx.length) return;
    for(i=0;i<bx.length;i++) ids.push(bx[i].getAttribute('data-id'));
    closeDlg(); remember();
    send({ vapi:'crewcarry', date:S.date, ids:JSON.stringify(ids) },function(r){
      if(r.added){ merge(r.rows); say('Перенесено работ: '+r.added); } else { S.undo.pop(); drawActions(); say('Переносить нечего'); }
      carryCount();
    });
  }

  var wired=false;
  window.twCrewBoard={
    mount:function(el,o){
      S.el=el; S.o=o; S.date=o.date; S.d=null; S.undo=[]; S.msg=''; S.actAt=0;
      el.innerHTML='<div class="center muted">Загрузка…</div>';
      if(!el._cb){ el._cb=1; el.addEventListener('pointerdown',onDown); el.addEventListener('click',onClick); el.addEventListener('mouseover',onOver); el.addEventListener('mousemove',function(e){ S.pt={ x:e.clientX, y:e.clientY }; });
        el.addEventListener('mouseleave',function(){ S.over=null; unrelate(); hideTip(); }); el.addEventListener('scroll',onScroll,true);
        el.addEventListener('touchstart',lpStart,{ passive:true }); el.addEventListener('touchmove',lpMove,{ passive:false }); el.addEventListener('touchend',lpEnd); el.addEventListener('touchcancel',function(){ lpStop(); pinchEnd(); });
        el.addEventListener('touchstart',pinchStart,{ passive:true }); el.addEventListener('touchmove',pinchMove,{ passive:false }); el.addEventListener('touchend',function(e){ if(e.touches.length<2) pinchEnd(); });
        el.addEventListener('contextmenu',function(e){ if(closest(e.target,'cb-blk')) e.preventDefault(); }); }
      if(!wired){ wired=true; document.addEventListener('keydown',onKey); document.addEventListener('visibilitychange',poll); window.addEventListener('focus',poll); window.addEventListener('beforeprint',printOn); window.addEventListener('afterprint',printOff);
        window.addEventListener('resize',function(){ if(!S.d) return; if(S.low!==low()&&!S.dlg&&!S.drag){ S.low=low(); draw(); } else if(narrow()) fitBox(); }); setInterval(nowTick,30000); document.addEventListener('visibilitychange',nowTick);
        // раздел в оболочке мог отрисоваться скрытым (высота окна 0) — когда его показали, высоту доски и место линии считаем заново
        window.addEventListener('message',function(e){ if(e&&e.data&&e.data.tw==='show'&&S.d) setTimeout(function(){ fitBox(); nowTick(); },30); }); }
      // шрифт темы догружается после первой отрисовки — имена перемерить ещё раз
      try{ if(document.fonts&&document.fonts.ready) document.fonts.ready.then(function(){ if(S.d){ fitNames(); fitShort(); fitRows(); } }); }catch(e){}
      clearTimeout(S.pollT); S.pollT=setTimeout(poll,POLL_MS);
      return load();
    },
    setDate:function(d){ S.date=d; S.undo=[]; return load(); },
    reload:function(){ return load(true); },
    // оболочка просит обновиться при возврате на вкладку: день подтягиваем на месте (прокрутка и «↶» остаются), а не собираем доску заново
    refresh:function(){ if(S.d&&S.el.querySelector('.cb')) poll(); else load(true); },
    undo:undo, addPerson:addPerson, carry:carry, _carryGo:carryGo, sendAll:sendAll, _sendGo:sendGo, print:print, _printOn:printOn, _printOff:printOff,
    _flow:openFlow, _rw:openRw, _check:openCheck, _help:function(){ S.help=!S.help; draw(); }, _det:function(){ setView(!isDet()); }, _back:back, _addPicked:addPicked, _save:saveEdit, _edit:openEdit, _done:function(){ doneSend(false); }, _submit:function(){ doneSend(false,true); }, _undone:doneUndo, _accept:function(){ doneSend(true); }, _koef:koefSend, _del:delEdit, _copy:function(){ var d=S.dlg; if(!d) return; var id=d.id; closeDlg(); copyBlk(id); }, _clipOff:clipOff, _rebase:rebase, _before:function(rows,a,b,day){ S.refs=rows; S.refIx=null; if(day) S.d={ people:[{ name:'', tasks:day }] }; return (day?linked:isBefore)(a,b); }, _close:closeDlg, _shift:setShift, _remove:removePerson, _sendOne:sendOne, _new:newTask, _mvOff:mvOff, _zoom:zoom, _view:setView
  };
})();
