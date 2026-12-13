// tw-detcard.js — карточка детали (06.12.2026): одно окно для «Реестра деталей» (ops.html) и «Состава» товара (products.html).
// Владелец: «зайти в реестр, посмотреть деталь, поменять расценку или размер — или из товара то же самое; картинка — одна на оба места».
// Чтение: detcard (деталь, её операции с расценками, товары с покрытием) и detimg (картинка).
// Правки — те же маршруты, что у страниц: detsrcsave (материал, размеры), setratefast (шт/час, коэффициент, расценка), reorderops (порядок),
// saverate / delrate / detailcompsync (добавить и убрать операцию, поставить её в товары), detimgsave / detimgdel (картинка).
// Вызов: twDetCard.open(имя, { api, post, onChange(имя), openProduct(артикул, имя), startAdd, startOm }). Нужен tw-shape.js — по картинке считается площадь.
(function(){
  var O=null, NAME='', D=null, IMG=null, NEW=null, BG=null, CHANGED=false, SEQ=0, DELASK=false;
  // порядок операций: на сервер уходит полный список, запросы строго по одному
  // ORDQ — что ещё не отправлено: {деталь: {nm, names, post, n}}; живёт и после закрытия окна, пока не уйдёт на сервер.
  // ORDT — пауза перед отправкой (несколько нажатий — один запрос)
  var ORDQ={}, ORDBUSY=false, ORDT=null;
  // PEND — сколько записей ещё в пути; LATE — «обновить страницу», отложенное до их конца; TOKEN — номер открытия окна (ответ прошлого окна новое не трогает)
  var PEND=0, LATE=[], TOKEN=0;
  // добавление и удаление операции: ADD — открыта форма; ASKC — {op}: спросить, в какие товары поставить новую; DELOP — у какой операции спрашиваем «убрать?»
  var ADD=false, ASKC=null, DELOP='', DELTXT='', DELCOMPS=false, BUSY=false;
  var COAT={lak:'лак',oil:'масло',primer:'в цвет',paint:'в цвет'}, ST={master:'подтверждена мастером',chief:'утверждена начальником'};
  var FIELDS=['material','perSheet','buyPrice','L','B','h','D'];
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function v(x){ return x?String(x).replace('.',','):''; }
  function num(s){ return Number(String(s==null?'':s).replace(/\s/g,'').replace(',','.'))||0; }
  function n2(x,d){ d=d==null?2:d; return (Number(x)||0).toLocaleString('ru-RU',{minimumFractionDigits:d,maximumFractionDigits:d}); }
  function q(id){ return BG?BG.querySelector('#'+id):null; }
  function coatText(a){ var o=[]; (a||[]).forEach(function(k){ if(o.indexOf(COAT[k])<0) o.push(COAT[k]); }); return o.join(' + '); }
  function plur(n,a,b,c){ var m=n%100, k=n%10; return (m>10&&m<20)?c:k===1?a:(k>1&&k<5)?b:c; }
  // сообщение лежит поверх низа окна: «✓ сохранено» гаснет само, ошибка и «идёт запись…» остаются; нажатие убирает любое
  var SAYT=null;
  // операция, у которой раскрыт замер (подтверждение расценки и примечание)
  var MEAS='';
  function say(t,bad){ var m=q('dc_msg'); if(SAYT){ clearTimeout(SAYT); SAYT=null; } if(!m) return;
    m.className='msg dc-say'+(bad?' err':t?' ok':''); m.textContent=t||'';
    if(t&&!bad&&/^✓/.test(t)) SAYT=setTimeout(function(){ SAYT=null; var x=q('dc_msg'); if(x&&x.textContent===t) x.textContent=''; },6000); }
  // любая запись идёт через send: окно знает, что запросы ещё в пути, и страницу обновляет только после них
  function send(p,post){
    PEND++;
    var fin=function(){ PEND--; setTimeout(function(){ if(PEND) return; var a=LATE; LATE=[]; a.forEach(function(f){ try{ f(); }catch(e){} }); },0); };
    return (post||O.post)(p).then(function(r){ fin(); return r; },function(e){ fin(); throw e; });
  }
  // подпись поля по единице материала: лист — «штук из листа», остальное (черенок, брусок) — «деталей из 1 шт»
  function psLabel(unit){ unit=String(unit||'').trim(); return (!unit||/лист/i.test(unit))?'Штук из листа':'Деталей из 1 '+esc(unit); }

  function open(name, opts){
    close(); TOKEN++; O=opts||{}; NAME=name; D=null; IMG=null; NEW=null; CHANGED=false; DELASK=false; ADD=!!O.startAdd; MEAS=O.focusOp||''; NESTOPEN=false; ASKC=null; DELOP=''; DELTXT=''; DELCOMPS=false; BUSY=false;
    BG=document.createElement('div'); BG.className='dlg-bg dc-bg';
    BG.innerHTML='<div class="dlg lg dc"><div class="empty">⏳ открываю деталь…</div></div>';
    BG.addEventListener('mousedown',function(e){ if(e.target===BG) close(); });
    document.body.appendChild(BG);
    document.addEventListener('keydown',onKey); document.addEventListener('paste',onPaste,true);
    load(true);
  }
  function close(){
    if(!BG) return;
    var a=document.activeElement, o=O, n=NAME, fire=function(){ if(o.onChange) o.onChange(n); };
    // правка в поле, из которого ещё не вышли, сохраняется (клик мимо окна её терял); несохранённый порядок уходит сразу
    if(a&&BG.contains(a)&&a.blur){ try{ a.blur(); }catch(e){} }
    if(ORDT){ clearTimeout(ORDT); ORDT=null; ordSave(); }
    document.removeEventListener('keydown',onKey); document.removeEventListener('paste',onPaste,true);
    if(BG.parentNode) BG.parentNode.removeChild(BG); BG=null; TOKEN++;
    // записи ещё в пути — страница перечитает данные, когда они закончатся (иначе увидит старое)
    if(PEND) LATE.push(fire); else if(CHANGED) fire();
  }
  function onKey(e){ if(e.key==='Escape'&&!/^(INPUT|TEXTAREA)$/.test((e.target&&e.target.tagName)||'')) close(); }
  // картинка из буфера — в эту деталь; текст в поле вставляется как обычно
  function onPaste(e){
    var cd=e.clipboardData, its=(cd&&cd.items)||[], f=null, i, t=e.target, inField=t&&/^(INPUT|TEXTAREA)$/.test(t.tagName||'')&&t.type!=='file';
    for(i=0;i<its.length;i++) if(its[i].kind==='file'&&/^image\//.test(its[i].type)){ f=its[i].getAsFile(); break; }
    if(!f||!D||!canImg()) return;
    if(inField&&cd.getData('text/plain')) return;
    e.preventDefault(); e.stopPropagation(); file(f);
  }
  function load(first, ops){
    var s=++SEQ, nm=NAME;
    O.api({vapi:'detcard',detail:nm}).then(function(r){
      if(s!==SEQ||!BG) return;
      if(!r||!r.ok){ if(first) BG.firstChild.innerHTML='<span class="x" onclick="twDetCard.close()">✕</span><h3>'+esc(nm)+'</h3><div class="msg err">'+esc((r&&r.error)||'деталь не загрузилась')+'</div>'; return; }
      if(!first&&D&&(ORDBUSY||ORDQ[NAME]||ORDT)){ var pos={}; D.ops.forEach(function(o,i){ pos[o.op]=i; });
        r.ops.sort(function(a,b){ return (pos[a.op]==null?999:pos[a.op])-(pos[b.op]==null?999:pos[b.op]); }); }
      // строки таблицы привязаны к номеру операции: если состав или порядок на сервере другой, чем на экране, — перерисовываем
      var was=D?D.ops.map(function(o){ return o.op; }).join('|'):'', now=r.ops.map(function(o){ return o.op; }).join('|');
      D=r; if(first){ OMADD=!!O.startOm&&D.ops.length>0; OMKIT=[]; draw(); if(OMADD){ var om=q('dc_omm'); if(om) om.focus(); } if(ADD) addOp(); else if(MEAS) measShow(); } else { refresh(); if(ops||was!==now) opsDraw(); }
    }).catch(function(){ if(first&&BG) BG.firstChild.innerHTML='<span class="x" onclick="twDetCard.close()">✕</span><h3>'+esc(nm)+'</h3><div class="msg err">нет связи — закройте и откройте ещё раз</div>'; });
    if(first) O.api({vapi:'detimg',detail:nm}).then(function(r){ if(nm!==NAME||!BG) return; IMG=(r&&r.ok&&r.data)?r:{none:true}; drawImg(); }).catch(function(){ IMG={none:true}; drawImg(); });
  }
  // деталь из листа или покупная — у неё есть «из чего» и картинка; упаковка, фурнитура, комплектующее и «товар целиком» собираются в своих местах
  function plain(){ var d=D.detail; return !d.pack&&!d.prod&&d.kind!=='component'; }
  function canImg(){ return plain(); }
  function subHtml(){
    var d=D.detail, a=[];
    if(d.arch) a.push('🗄 архив'); if(d.equip) a.push(esc(d.equip)); if(d.pair) a.push('🔗 пара: '+esc(d.pair));
    if(d.orders&&d.orders.length) a.push('в заказах: '+esc(d.orders.join(', ')));
    a.push(D.products.length?('стоит в '+D.products.length+' '+plur(D.products.length,'товаре','товарах','товарах')):'не стоит ни в одном товаре');
    return a.join(' · ');
  }
  function costHtml(){
    var d=D.detail, a=[];
    a.push(d.cost==null?'<span class="warn">'+esc(d.gap||'материал не посчитан')+'</span>':'Материал на штуку: <b>'+n2(d.cost)+' ₽</b>');
    if(d.dimGap) a.push('<span class="warn">'+esc(d.dimGap)+'</span>');
    else if(d.areaCalc) a.push('площадь под покрытие '+n2(d.areaCalc,3)+' м²'+(d.fill>0&&d.fill<1?' по картинке':''));
    return a.join(' · ');
  }
  function fld(label,field,val,cls,ph,id){ return '<div'+(cls?' class="'+cls+'"':'')+'><label'+(id?' id="'+id+'"':'')+'>'+label+'</label><input '+(field==='material'?'list="dc_mats"':'inputmode="decimal"')
    +' value="'+esc(val)+'" placeholder="'+(ph||'')+'" onchange="twDetCard.field(\''+field+'\',this)"></div>'; }
  function srcHtml(){
    var d=D.detail;
    if(!plain()) return '<div class="muted">'+(d.prod?'Товар целиком, не деталь: его сборка и упаковка. Материалы товара — в карточке товара, вкладка «Состав».'
      :(d.packKind==='box'?'Упаковка':d.packKind==='furn'?'Фурнитура':'Комплектующее')+': что внутри — на вкладке «'+(d.packKind==='box'?'Упаковка':d.packKind==='furn'?'Фурнитура':'Комплектующие')+'» раздела «Операции».')
      +'</div><div id="dc_cost">'+costHtml()+'</div>';
    return '<div class="dc-grid">'
      +fld('Материал','material',d.material,'w2','из списка материалов')
      +fld(psLabel(d.unit),'perSheet',v(d.perSheet),'','шт','dc_psl')
      +fld('Цена покупки, ₽','buyPrice',v(d.buyPrice),'','за шт')
      +fld('Длина, мм','L',v(d.L))+fld('Ширина, мм','B',v(d.B))+fld('Толщина, мм','h',v(d.h))+fld('⌀, мм','D',v(d.D))
      +'</div><datalist id="dc_mats">'+(D.materials||[]).map(function(m){ return '<option value="'+esc(m.name)+'">'+esc((m.unit||'')+(m.price?' · '+v(m.price)+' ₽':' · без цены'))+'</option>'; }).join('')+'</datalist>'
      +'<div id="dc_nest">'+nestHtml()+'</div><div id="dc_om">'+omHtml()+'</div><div id="dc_cost">'+costHtml()+'</div>';
  }
  // что ставят в деталь на работе (втулка, винт): материал × штук и операция, на которой он уходит со склада
  // OMKIT — то же лежит ещё и в записи фурнитуры: сервер прислал, предлагаем убрать оттуда
  var OMADD=false, OMKIT=[];
  function omHtml(){
    var a=D.detail.opMats; if(!a) return '';
    return '<div class="dc-om">'+a.map(function(x,i){ return '<div>На работе ставим: <b>'+esc(x.name)+'</b> — '+v(x.qty)+' '+esc(x.unit||'шт')+', «'+esc(x.op)+'» <a class="dc-put" title="убрать" onclick="twDetCard.omDel('+i+')">✕</a></div>'; }).join('')
      +OMKIT.map(function(k,i){ return '<div class="dc-ask"><span>«'+esc(k.mat)+'» лежит и в «'+esc(k.name)+'»: '+v(k.qty)+' шт. На работе ставим '+v(k.put)+' на товар.</span><span class="dlg-btns dc-btns">'
        +'<button class="btn sm pri" onclick="twDetCard.omKit('+i+',1)">'+(k.left>0?'Оставить там '+v(k.left):'Убрать оттуда')+'</button><button class="btn sm" onclick="twDetCard.omKit('+i+')">Не менять</button></span></div>'; }).join('')
      +(OMADD?'<div class="dc-omf"><input id="dc_omm" list="dc_mats" placeholder="что ставим: втулка, винт…"><input id="dc_omq" inputmode="decimal" placeholder="шт" value="1"><select id="dc_omo">'+D.ops.map(function(o){ return '<option>'+esc(o.op)+'</option>'; }).join('')+'</select>'
        +'<button class="btn sm" onclick="twDetCard.omSave()">Записать</button> <a class="dc-put" onclick="twDetCard.omAdd()">отмена</a></div>'
        :(D.ops.length?'<a class="dc-put" onclick="twDetCard.omAdd()">＋ что ставим на работе</a>':''))+'</div>';
  }
  function omDraw(){ var e=q('dc_om'); if(e) e.innerHTML=omHtml(); }
  function omAdd(){ OMADD=!OMADD; omDraw(); var e=q('dc_omm'); if(e) e.focus(); }
  function omPut(op,mat,qty){ var tk=TOKEN; say('сохраняю…');
    send({vapi:'detopmat',detail:NAME,op:op,material:mat,qty:qty}).then(function(r){ if(tk!==TOKEN) return;
      if(!r||!r.ok){ say((r&&r.error)||'не сохранилось',1); return; } OMADD=false; CHANGED=true; OMKIT=(r.kits||[]).map(function(k){ k.mat=r.material; return k; }); say('✓ сохранено — действует во всех товарах с этой деталью'); load(false);
    }).catch(function(){ if(tk===TOKEN) say('не сохранилось — нет связи',1); }); }
  function omKit(i,yes){ var k=OMKIT[i], tk=TOKEN; if(!k) return; OMKIT=OMKIT.filter(function(x){ return x!==k; });
    if(!yes){ omDraw(); return; } say('сохраняю…');
    send({vapi:'compsave',name:k.name,data:JSON.stringify({parts:k.parts})}).then(function(r){ if(tk!==TOKEN) return;
      if(!r||!r.ok){ OMKIT.push(k); omDraw(); say((r&&r.error)||'не сохранилось',1); return; } CHANGED=true; omDraw(); say('✓ «'+k.name+'» исправлена'); load(false);
    }).catch(function(){ if(tk===TOKEN){ OMKIT.push(k); omDraw(); say('не сохранилось — нет связи',1); } }); }
  function omSave(){ var m=q('dc_omm').value.trim(), n=num(q('dc_omq').value); if(!m){ say('выберите материал',1); return; } if(!(n>0)){ say('сколько штук на одну деталь?',1); return; } omPut(q('dc_omo').value,m,n); }
  function omDel(i){ var x=D.detail.opMats[i]; if(x) omPut(x.op,x.name,0); }
  // раскладка на лист: сколько штук входит по габаритам (считает сервер, nest.ts), картинка и «поставить» в «штук из листа»
  var NESTOPEN=false;
  function nestHtml(){
    var n=D&&D.nest, d=D.detail, ps=Number(d.perSheet)||0, t, i, s;
    if(!n) return '';
    // записанное «штук из листа» не пересчитываем и не оспариваем: фигурные детали ложатся плотнее габаритов (владелец 07.12.2026)
    if(ps>0&&ps!==n.count) return '';
    var sheet='лист '+v(n.sheetW)+' × '+v(n.sheetL)+(n.std?(d.material?' (у материала не записан размер листа)':' (материал не выбран)'):'');
    if(n.tooBig) return '<div class="dc-nest"><span class="warn">Деталь '+v(d.L)+' × '+v(d.B)+' мм не помещается на '+sheet+'</span></div>';
    t=ps>0?'<span class="ok">✓</span> совпадает с раскладкой на '+sheet
      :'По раскладке на '+sheet+' входит <b>'+n.count+' шт</b>'+(n.straight<n.count?' <span class="muted">(все в одну сторону — '+n.straight+')</span>':'');
    s='<div class="dc-nest"><span>'+t+'</span>'
      +(n.rects&&n.rects.length?' <a class="dc-put" onclick="twDetCard.nest()">'+(NESTOPEN?'скрыть':'показать')+'</a>':'')
      // предлагаем записать, когда материал выбран и размер его листа записан
      +(!ps&&d.material&&!n.std?' <a class="dc-put" onclick="twDetCard.nestSet()">поставить '+n.count+'</a>':'')
      +qm('Считается по габаритам детали: между деталями '+n.gap+' мм, от края листа '+(n.edge||0)+' мм, деталь можно класть вдоль и поперёк. Фигурные детали, которые заходят друг в друга, ложатся плотнее — им число ставьте своё, пересчитывать его не будем.')+'</div>';
    if(NESTOPEN&&n.rects&&n.rects.length){
      s+='<svg class="dc-nestpic" viewBox="-4 -4 '+(n.sheetW+8)+' '+(n.sheetL+8)+'" preserveAspectRatio="xMidYMid meet"><rect class="sh" x="0" y="0" width="'+n.sheetW+'" height="'+n.sheetL+'"/>';
      for(i=0;i<n.rects.length;i++) s+='<rect class="pc" x="'+n.rects[i].x+'" y="'+n.rects[i].y+'" width="'+n.rects[i].w+'" height="'+n.rects[i].h+'"/>';
      s+='</svg>';
    }
    return s;
  }
  function nest(){ NESTOPEN=!NESTOPEN; var e=q('dc_nest'); if(e) e.innerHTML=nestHtml(); }
  function nestSet(){ var n=D&&D.nest, inp=BG&&BG.querySelector('input[onchange*="\'perSheet\'"]'); if(!n||!inp) return; inp.value=v(n.count); field('perSheet',inp); }
  function opsHtml(){
    var n=D.products.length;
    if(!D.ops.length) return '<div class="muted">Операций у детали нет.</div>';
    return '<div class="tbl-wrap"><table class="tbl sm mob"><thead><tr><th>Операция</th><th class="num">Шт/час</th><th class="num" title="Надбавка за сложную или опасную работу: расценка = ставка часа ÷ шт/час × надбавка. 1 — без надбавки.">Надбавка</th><th class="num">Расценка, ₽</th><th class="num">В товарах</th>'
      +'<th title="В каком порядке деталь проходит операции. Тот же порядок встанет во всех товарах с этой деталью.">Порядок</th></tr></thead><tbody>'
      +D.ops.map(function(o,i){ var miss=n&&D.products.some(function(p){ return p.ops.length&&p.ops.indexOf(o.op)<0; });
        return '<tr><td class="dc-h"'+(o.note?' title="'+esc(o.note)+'"':'')+'><a class="dc-opn" title="замер · подтверждение · примечание" onclick="twDetCard.meas('+i+')">'+esc(o.op)+'</a>'+((o.pay==='без оплаты')?' <span class="pill mute" title="на окладе — наряд для учёта">оклад</span>':'')+'<div class="sub2" id="dc_os_'+i+'">'+opSub(o)+'</div></td>'
          +'<td class="num" data-l="Шт/час"><input class="dc-n" id="dc_ph_'+i+'" inputmode="decimal" value="'+v(o.perHour)+'" onchange="twDetCard.rate('+i+',\'ph\',this)"></td>'
          +'<td class="num" data-l="Надбавка"><input class="dc-n dc-k" id="dc_kf_'+i+'" inputmode="decimal" value="'+v(o.koef||1)+'" onchange="twDetCard.rate('+i+',\'koef\',this)"></td>'
          +'<td class="num" data-l="Расценка, ₽"><input class="dc-n" id="dc_rt_'+i+'" inputmode="decimal" value="'+v(o.rate)+'" onchange="twDetCard.rate('+i+',\'rate\',this)"></td>'
          +'<td class="num" data-l="В товарах">'+(!n?'—':miss?'<a class="dc-put" title="поставить операцию в остальные товары" onclick="twDetCard.ask('+i+')">'+o.products+' из '+n+'</a>':o.products+' из '+n)+'</td>'
          +'<td class="dc-ord" data-l="Порядок"><button class="ic" id="dc_up_'+i+'" title="выше"'+(i?'':' disabled')+' onclick="twDetCard.move('+i+',-1)">↑</button>'
            +'<button class="ic" id="dc_dn_'+i+'" title="ниже"'+(i<D.ops.length-1?'':' disabled')+' onclick="twDetCard.move('+i+',1)">↓</button>'
            +'<button class="ic" title="убрать операцию у детали" onclick="twDetCard.del('+i+')">✕</button></td></tr>'+(DELOP===o.op?delRow(o):'')+(MEAS===o.op?measRow(o):''); }).join('')+'</tbody></table></div>';
  }
  function opSub(o){
    var s=[], w=o.was; if(o.site) s.push(esc(o.site)); if(o.coat) s.push('покрытие: '+COAT[o.coat]); if(ST[o.status]) s.push(ST[o.status]+(o.checked?' '+esc(o.checked.slice(0,5)):''));
    if(o.proposedRate>0) s.push('<span class="warn">↺ предлагают '+v(Math.round(o.proposedRate*1e4)/1e4)+' ₽ — ждёт начальника</span>');
    // последняя смена расценки: что было, когда и кто менял — и вернуть одним нажатием
    if(w&&w.rate>0) s.push('было '+v(Math.round(w.rate*1e4)/1e4)+' ₽'+(w.at?' · '+esc(/^\d\d\.\d\d\./.test(w.at)?String(w.at).slice(0,5):w.at):'')+(w.by?' · '+esc(w.by):'')
      +' · <a class="dc-put" onclick="twDetCard.undo(\''+esc(o.op).replace(/'/g,"\\'")+'\')">вернуть</a>');
    return s.join(' · ');
  }
  // замер и подтверждение расценки, примечание — раскрываются под операцией (раньше жили отдельным редактором на экране «Расценки»)
  function opBy(name){ var o=null; if(D) D.ops.forEach(function(x){ if(x.op===name) o=x; }); return o; }
  function measRow(o){
    var ch=o.status==='chief', r4=function(z){ return v(Math.round(z*1e4)/1e4); }, h='<tr class="dc-askrow" id="dc_meas"><td colspan="6"><div class="dc-ask col">';
    if(o.proposedRate>0) h+='<div class="dc-meas"><span class="warn">↺ '+esc(o.recalcBy||'Мастер')+' предлагает '+r4(o.proposedRate)+' ₽ ('+v(o.propPH)+' шт/час) вместо '+r4(o.rate)+' ₽'
      +(o.recalcReq?' · '+esc(o.recalcReq.slice(0,5)):'')+'</span><span class="dlg-btns dc-btns"><button class="btn sm pri" onclick="twDetCard.confirm(\'начальник\',1)">Утвердить</button>'
      +'<button class="btn sm" onclick="twDetCard.reject()">Отклонить</button></span></div>';
    h+='<div class="dc-meas"><span>Замер: сделали</span><input class="dc-n" id="dc_mn" inputmode="decimal" placeholder="шт"><span>за</span><input class="dc-n" id="dc_mm" inputmode="decimal" placeholder="мин"><span>минут</span>'
      +'<span class="dlg-btns dc-btns"><button class="btn sm" onclick="twDetCard.confirm(\'мастер\')">'+(ch?'Мастер: предложить пересчёт':'Мастер подтвердил')+'</button>'
      +'<button class="btn sm" onclick="twDetCard.confirm(\'начальник\')">'+(ch?'Начальник: замерил и утвердил':'Начальник утвердил')+'</button></span>'
      +qm(ch?'Расценка утверждена начальником. Замер мастера её не меняет — уходит начальнику как предложение. Начальник своим замером меняет сразу.'
            :'С замером кнопка пересчитает шт/час и расценку по факту. Без замера — просто отметит нынешнюю расценку как подтверждённую.')+'</div>';
    h+='<div class="dc-meas"><span>Примечание</span><input class="dc-note" id="dc_nt" value="'+esc(o.note||'')+'" placeholder="длина, площадь, «осторожно»…" onchange="twDetCard.note(this)">'
      +'<button class="btn sm" onclick="twDetCard.meas(-1)">Закрыть</button></div>';
    return h+'</div></td></tr>';
  }
  function measShow(){ var e=q('dc_meas'); if(e&&e.scrollIntoView) e.scrollIntoView({block:'center'}); }
  function meas(i){ var o=i<0?null:D.ops[i]; if(BUSY) return; MEAS=(o&&MEAS!==o.op)?o.op:''; DELOP=''; opsDraw(); if(MEAS) measShow(); }
  // подтвердить расценку (asIs — без замера: принять предложение мастера). Кто вправе — проверяет сервер
  function confirm(role,asIs){
    var o=opBy(MEAS); if(!o||BUSY) return;
    var n=asIs?0:num((q('dc_mn')||{}).value), m=asIs?0:num((q('dc_mm')||{}).value), tk=TOKEN, r4=function(z){ return v(Math.round(z*1e4)/1e4); };
    if((n>0)!==(m>0)){ say('Замер: впишите и штуки, и минуты — или оставьте оба поля пустыми',1); return; }
    BUSY=true; say('сохраняю…');
    send({vapi:'confirmrate',name:NAME,op:o.op,role:role,n:n,min:m}).then(function(r){
      BUSY=false; if(tk!==TOKEN) return;
      if(!r||!r.ok){ say((r&&r.error)||'не сохранилось',1); return; }
      CHANGED=true; load(false,true);
      say('✓ «'+o.op+'»: '+(r.requested?'предложено '+r4(r.proposedRate)+' ₽ — ждёт начальника'
        :(role==='начальник'?'утверждена начальником':'подтверждена мастером')+(r.measured?' по замеру: '+v(r.perHour)+' шт/час, '+r4(r.rate)+' ₽':' — '+r4(r.rate)+' ₽')));
    }).catch(function(){ BUSY=false; if(tk===TOKEN) say('не сохранилось — нет связи',1); });
  }
  function reject(){
    var o=opBy(MEAS), tk=TOKEN; if(!o||BUSY) return;
    BUSY=true; say('сохраняю…');
    send({vapi:'rejectrecalc',name:NAME,op:o.op}).then(function(r){
      BUSY=false; if(tk!==TOKEN) return;
      if(!r||!r.ok){ say((r&&r.error)||'не сохранилось',1); return; }
      CHANGED=true; load(false,true); say('✓ «'+o.op+'»: предложение отклонено — расценка прежняя');
    }).catch(function(){ BUSY=false; if(tk===TOKEN) say('не сохранилось — нет связи',1); });
  }
  function note(inp){
    var o=opBy(MEAS), tk=TOKEN; if(!o) return;
    send({vapi:'ratenote',detail:NAME,op:o.op,note:inp.value}).then(function(r){
      if(tk!==TOKEN) return;
      if(!r||!r.ok){ inp.value=o.note||''; say((r&&r.error)||'примечание не сохранилось',1); return; }
      o.note=r.note||''; CHANGED=true; say('✓ примечание сохранено');
    }).catch(function(){ if(tk!==TOKEN) return; inp.value=o.note||''; say('не сохранилось — нет связи',1); });
  }
  // товары, в составе которых деталь проходит эту операцию
  function inProds(op){ return D.products.filter(function(p){ return p.ops.indexOf(op)>=0; }); }
  function skuList(ps){ var a=ps.slice(0,6).map(function(p){ return p.sku; }).join(', '); return a+(ps.length>6?' и ещё '+(ps.length-6):''); }
  function delRow(o){
    var ps=inProds(o.op), t=DELTXT||('Убрать операцию «'+o.op+'» у детали?'+(ps.length?' Она стоит в составе '+ps.length+' '+plur(ps.length,'товара','товаров','товаров')+' ('+skuList(ps)
      +') — уйдёт и оттуда, и из плана неотгруженных заказов этих товаров.':''));
    // единственная операция детали в товаре: вместе с ней деталь уйдёт из его состава целиком
    var last=ps.filter(function(p){ return p.ops.length===1; });
    if(!DELTXT&&last.length) t+=' В '+skuList(last)+' это единственная операция детали — деталь уйдёт из состава целиком.';
    return '<tr class="dc-askrow"><td colspan="6"><div class="dc-ask"><span>'+esc(t)+'</span><span class="dlg-btns dc-btns"><button class="btn sm danger" onclick="twDetCard.delGo()">'
      +(ps.length||DELCOMPS?'Убрать и из составов':'Убрать')+'</button><button class="btn sm" onclick="twDetCard.del(-1)">Отмена</button></span></div></td></tr>';
  }
  // форма «＋ операция»: только из реестра операций (новую заводят там — с участком и местом в техпорядке)
  function addHtml(){
    if(ASKC) return askHtml();
    if(!ADD) return '';
    var have={}, g={}, order=[];
    if(!D.opsCatalog) return '<div class="dc-ask"><span>Список операций не загрузился — обновите страницу.</span></div>';
    D.ops.forEach(function(o){ have[o.op.toLowerCase()]=1; });
    D.opsCatalog.forEach(function(o){ if(have[o.name.toLowerCase()]) return; var s=o.site||'Прочее'; if(!g[s]){ g[s]=[]; order.push(s); } g[s].push(o.name); });
    if(!order.length) return '<div class="dc-ask"><span>Все операции реестра у детали уже есть. Новую операцию заводят в «Реестре операций».</span>'
      +'<span class="dlg-btns dc-btns"><button class="btn sm" onclick="twDetCard.addCancel()">Закрыть</button></span></div>';
    return '<div class="dc-add"><label>Операция<select id="dc_aop"><option value="">— выберите —</option>'
      +order.map(function(s){ return '<optgroup label="'+esc(s)+'">'+g[s].map(function(n){ return '<option>'+esc(n)+'</option>'; }).join('')+'</optgroup>'; }).join('')+'</select></label>'
      +'<label>Шт/час<input class="dc-n" id="dc_aph" inputmode="decimal" placeholder="можно позже"></label>'
      +'<button class="btn sm pri" onclick="twDetCard.addSave()">Добавить</button><button class="btn sm" onclick="twDetCard.addCancel()">Отмена</button></div>';
  }
  // новая операция в составы товаров сама не встаёт (у детали бывают варианты: лак, цвет, масло) — спрашиваем, куда поставить
  function askProds(){ return D.products.filter(function(p){ return p.ops.length&&p.ops.indexOf(ASKC.op)<0; }); }
  function askHtml(){
    return '<div class="dc-ask col"><span>'+(ASKC.late?'В какие товары поставить «'+esc(ASKC.op)+'»?':'«'+esc(ASKC.op)+'» добавлена детали. В товары она сама не встаёт — отметьте, куда поставить:')+'</span>'
      +askProds().map(function(p){ return '<label class="dc-chk"><input type="checkbox"'+(ASKC.late?'':' checked')+' value="'+esc(p.sku)+'"><b>'+esc(p.sku)+'</b> <span class="muted">'+esc(p.name)+'</span></label>'; }).join('')
      +'<span class="dlg-btns dc-btns"><button class="btn sm pri" onclick="twDetCard.askGo()">Поставить в товары</button><button class="btn sm" onclick="twDetCard.askSkip()">'+(ASKC.late?'Отмена':'Не ставить')+'</button></span></div>';
  }
  function addDraw(){ var b=q('dc_add'); if(b) b.innerHTML=addHtml(); }
  function prodsHtml(){
    if(!D.products.length) return '<div class="muted">Деталь не стоит ни в одном товаре.</div>';
    return '<div class="tbl-wrap"><table class="tbl sm mob"><thead><tr><th>Товар</th><th class="num">Шт</th><th>Что делают с деталью</th></tr></thead><tbody>'
      +D.products.map(function(p,i){ var c=coatText(p.coat);
        return '<tr><td class="dc-h">'+(O.openProduct?'<a class="dc-go" title="открыть товар на вкладке «Состав» с этой деталью" onclick="twDetCard.go('+i+')"><b>'+esc(p.sku)+'</b> →<div class="sub2">'+esc(p.name)+'</div></a>'
          :'<b>'+esc(p.sku)+'</b><div class="sub2">'+esc(p.name)+'</div>')+'</td><td class="num" data-l="Шт">'+v(p.qty)+'</td>'
          +'<td data-l="Что делают">'+(c||'без покрытия')+'<div class="sub2" title="'+esc(p.ops.join(', '))+'">'+(p.ops.length?'операций: '+p.ops.length:'операций нет — кладётся как есть')+'</div></td></tr>'; }).join('')+'</tbody></table></div>';
  }
  function draw(){
    var d=D.detail;
    BG.firstChild.innerHTML='<div><span class="x" onclick="twDetCard.close()" title="закрыть">✕</span><h3>'+esc(d.name)+' <span class="muted">'+esc(d.code||'')+'</span></h3><div class="sub2" id="dc_sub">'+subHtml()+'</div></div>'
      +'<div class="dc-top"><div><div class="dc-sec">Из чего '+qm('Материал и размеры — у детали свои и общие для всех товаров, где она стоит.')+'</div>'+srcHtml()+'</div>'
      +(canImg()?'<div><div class="dc-sec">Картинка</div><div id="dc_img"></div></div>':'')+'</div>'
      +'<div><div class="dc-sec">Операции и расценки '+qm('Расценка у детали на операцию одна — меняется сразу во всех товарах; уже поданные наряды не пересчитываются. Расценка = ставка часа ÷ шт/час × надбавка. Надбавка — за сложную или опасную работу: 1 — без надбавки, 1,5 — в полтора раза дороже при той же норме. Порядок и удаление операции уходят во все товары с деталью. Новая операция в товары сама не встаёт — карточка спросит, куда её поставить. Число «в товарах» — в скольких товарах с этой деталью операция стоит в составе; нажмите на него, чтобы поставить в остальные.')
        +'<button class="btn sm" onclick="twDetCard.addOp()">＋ операция</button></div><div id="dc_ops">'+opsHtml()+'</div><div id="dc_add">'+addHtml()+'</div></div>'
      +'<div><div class="dc-sec">В товарах</div><div id="dc_prods">'+prodsHtml()+'</div></div>'
      // сообщение — последним и прилипает к низу окна: видно, где бы ни стояла прокрутка
      +'<div class="msg dc-say" id="dc_msg" title="нажмите, чтобы убрать" onclick="this.textContent=\'\'"></div>';
    drawImg();
  }
  // «?» — подсказка открывается нажатием (на телефоне всплывающих подписей нет)
  function qm(t){ return '<span class="pill mute dc-q" title="'+esc(t)+'" data-h="'+esc(t)+'" onclick="twDetCard.hint(this)">?</span>'; }
  function hint(el){
    var s=el.parentNode, h=s.nextSibling;
    if(h&&h.className&&/dc-hint/.test(h.className)){ h.parentNode.removeChild(h); return; }
    h=document.createElement('div'); h.className='note hint show dc-hint'; h.textContent=el.getAttribute('data-h'); s.parentNode.insertBefore(h,s.nextSibling);
  }
  // после сохранения поля окно не перерисовываем (курсор и прокрутка на месте): меняем только посчитанное
  function refresh(){
    var c=q('dc_cost'), s=q('dc_sub'), l=q('dc_psl'), p=q('dc_prods'), ne=q('dc_nest');
    if(ne) ne.innerHTML=nestHtml(); omDraw(); if(c) c.innerHTML=costHtml(); if(s) s.innerHTML=subHtml(); if(l) l.innerHTML=psLabel(D.detail.unit); if(p) p.innerHTML=prodsHtml();
  }
  function field(name,inp){
    if(FIELDS.indexOf(name)<0) return; var data={}, tk=TOKEN, old=D.detail[name], back=function(){ inp.value=name==='material'?(old||''):v(old); };
    data[name]=inp.value; say('сохраняю…');
    send({vapi:'detsrcsave',detail:NAME,data:JSON.stringify(data)}).then(function(r){
      if(tk!==TOKEN) return;
      if(!r||!r.ok){ back(); say((r&&r.error)||'не сохранилось',1); return; }
      CHANGED=true; say('✓ сохранено — действует во всех товарах с этой деталью'); load(false);
    }).catch(function(){ if(tk!==TOKEN) return; back(); say('не сохранилось — нет связи',1); });
  }
  function rate(i,what,inp){
    var o=D.ops[i]; if(!o) return; var x=num(inp.value), p={vapi:'setratefast',detail:NAME,op:o.op};
    var back=function(){ inp.value=v(what==='rate'?o.rate:what==='koef'?(o.koef||1):o.perHour); };
    if(!(x>0)){ back(); say('«'+o.op+'»: нужно число больше нуля',1); return; }
    if(what==='rate') p.rate=x;
    // коэффициент: норма шт/час та же — пересчитывается расценка; нормы нет — расценка остаётся прежней
    else if(what==='koef'){ p.koef=x; if(o.perHour>0) p.perhour=o.perHour; else p.rate=o.rate||0; }
    else { p.perhour=x; p.koef=o.koef||1; }
    put(o,p,back);
  }
  // вернуть прежнюю расценку: с той же нормой и надбавкой, что были до последней смены (нет их в истории — просто ценой)
  function undo(op){
    var o=null; if(!D) return; D.ops.forEach(function(x){ if(x.op===op) o=x; });
    if(!o||!o.was||!(o.was.rate>0)) return;
    var w=o.was, p={vapi:'setratefast',detail:NAME,op:o.op};
    if(w.perHour>0&&w.koef>0){ p.perhour=w.perHour; p.koef=w.koef; } else p.rate=w.rate;
    put(o,p,function(){},true);
  }
  // запись расценки. Правила (надбавка 0,2…5, утверждённую меняет только утверждающий, скачок в разы — предупреждение) держит сервер —
  // одни для всех экранов; здесь только показываем его ответ
  function put(o,p,back,undone){
    var tk=TOKEN, was=o.rate, wasPh=o.perHour, wasK=o.koef||1;
    say('сохраняю…');
    send(p).then(function(r){
      if(tk!==TOKEN) return;
      if(!r||!r.ok){ back(); say((r&&r.error)||'не сохранилось',1); return; }
      // строку могли передвинуть, а карточку перечитать, пока шёл запрос — ищем операцию заново по названию
      var k=-1; D.ops.forEach(function(x,j){ if(x.op===o.op){ k=j; o=x; } });
      o.rate=r.rate; o.perHour=r.perHour; o.koef=r.koef||o.koef; if(r.status) o.status=r.status;
      if(Math.abs((r.rate||0)-(was||0))>1e-6&&was>0) o.was={ rate:was, perHour:wasPh, koef:wasK, at:'сейчас', by:'' };
      var a=q('dc_rt_'+k), b=q('dc_ph_'+k), c=q('dc_kf_'+k), e=q('dc_os_'+k);
      if(a) a.value=v(Math.round((r.rate||0)*1e4)/1e4); if(b) b.value=v(r.perHour); if(c) c.value=v(o.koef||1); if(e) e.innerHTML=opSub(o);
      // возврат прежней цены — действие осознанное, про «скачок» не предупреждаем
      var wn=undone?'':(r.warn||'');
      CHANGED=true; say((wn?'⚠ ':'✓ ')+'«'+o.op+'»: '+(undone?'возвращено ':'')+v(Math.round((r.rate||0)*1e4)/1e4)+' ₽ за штуку'+(o.products?' — в '+o.products+' '+plur(o.products,'товаре','товарах','товарах'):'')
        +(wn?'. '+wn:''),!!wn);
    }).catch(function(){ if(tk!==TOKEN) return; back(); say('не сохранилось — нет связи',1); });
  }
  function opsDraw(){ var b=q('dc_ops'); if(b) b.innerHTML=opsHtml(); }
  // запрос идёт несколько секунд (составы товаров пересохраняются) — на месте кнопок пишем, что происходит
  function busyAt(sel,text){ var e=BG&&BG.querySelector(sel); if(e) e.innerHTML='<span class="muted">⏳ '+text+'</span>'; }
  function addLock(on){ if(BG) Array.prototype.forEach.call(BG.querySelectorAll('.dc-add button'),function(b){ b.disabled=on; }); }
  function addOp(){ if(BUSY||!D) return; ADD=true; ASKC=null; addDraw(); var s=q('dc_aop'); if(s){ try{ s.focus({preventScroll:true}); }catch(e){} if(s.scrollIntoView) s.scrollIntoView({block:'center'}); } }
  function addCancel(){ if(BUSY) return; ADD=false; addDraw(); }
  // поставить уже имеющуюся операцию в товары, где её нет (нажатие на «1 из 2»)
  function ask(i){ var o=D.ops[i], b; if(!o||BUSY) return; ADD=false; ASKC={ op:o.op, late:true }; if(!askProds().length) ASKC=null; addDraw(); b=q('dc_add'); if(ASKC&&b&&b.scrollIntoView) b.scrollIntoView({block:'center'}); }
  function addSave(){
    var s=q('dc_aop'), e=q('dc_aph'), op=s?s.value:'', ph=num(e?e.value:''), p, site='', tk=TOKEN;
    if(BUSY) return; if(!op){ say('Выберите операцию из списка',1); return; }
    p={vapi:'saverate',name:NAME,op:op,koef:1}; if(ph>0) p.perhour=ph;
    BUSY=true; say('добавляю…'); addLock(true);
    send(p).then(function(r){
      if(tk!==TOKEN) return; BUSY=false;
      if(!r||!r.ok){ addLock(false); say((r&&r.error)||'не добавилось',1); return; }
      (D.opsCatalog||[]).forEach(function(x){ if(x.name===op) site=x.site; });
      D.ops.push({ op:op, site:site, rate:r.rate||0, perHour:r.perHour||0, koef:r.koef||1, note:'', status:'calculated', coat:'', products:0 });
      CHANGED=true; ADD=false; ASKC={ op:op }; if(!askProds().length) ASKC=null;
      opsDraw(); addDraw(); say('✓ «'+op+'» добавлена детали'+(ph>0?'':' — впишите шт/час или расценку')); load(false);
    }).catch(function(){ if(tk!==TOKEN) return; BUSY=false; addLock(false); say('не добавилось — нет связи',1); });
  }
  function askGo(){
    var b=q('dc_add'), add={}, n=0, op=ASKC&&ASKC.op, tk=TOKEN; if(!b||!op||BUSY) return;
    Array.prototype.forEach.call(b.querySelectorAll('input:checked'),function(c){ add[c.value]=[op]; n++; });
    if(!n){ say(ASKC.late?'Отметьте хотя бы один товар':'Отметьте хотя бы один товар или нажмите «Не ставить»',1); return; }
    BUSY=true; say('ставлю в товары…'); busyAt('#dc_add .dc-btns','ставлю в товары…');
    send({vapi:'detailcompsync',detail:NAME,add:JSON.stringify(add)}).then(function(r){
      if(tk!==TOKEN) return; BUSY=false;
      if(!r||!r.ok){ addDraw(); say((r&&r.error)||'составы не сохранились',1); if(r&&r.saved) load(false,true); return; }
      CHANGED=true; ASKC=null; addDraw();
      say('✓ «'+op+'» стоит в '+r.saved+' '+plur(r.saved,'товаре','товарах','товарах')+' — неотгруженные заказы этих товаров пересобраны'); load(false,true);
    }).catch(function(){ if(tk!==TOKEN) return; BUSY=false; addDraw(); say('составы не сохранились — нет связи',1); });
  }
  function askSkip(){ if(BUSY) return; ASKC=null; addDraw(); }
  function del(i){ if(BUSY) return; var o=D.ops[i]; MEAS=''; DELOP=(o&&DELOP!==o.op)?o.op:''; DELTXT=''; DELCOMPS=false; opsDraw(); }
  function delGo(){
    var op=DELOP, n=inProds(op).length, p={vapi:'delrate',name:NAME,op:op}, tk=TOKEN; if(!op||BUSY) return;
    if(n||DELCOMPS) p.comps='1';
    BUSY=true; say('убираю…'); busyAt('.dc-askrow .dc-btns','убираю…');
    send(p).then(function(r){
      if(tk!==TOKEN) return; BUSY=false;
      // сервер нашёл операцию в составах, о которых карточка не знала — показываем его вопрос и спрашиваем ещё раз
      if(r&&!r.ok&&r.inComps&&!p.comps){ DELTXT=r.error; DELCOMPS=true; say(''); opsDraw(); return; }
      if(!r||!r.ok){ DELOP=''; DELTXT=''; DELCOMPS=false; opsDraw(); say((r&&r.error)||'не убралось',1); load(false,true); return; }
      D.ops=D.ops.filter(function(x){ return x.op!==op; });
      CHANGED=true; DELOP=''; DELTXT=''; DELCOMPS=false; if(ASKC&&ASKC.op===op){ ASKC=null; addDraw(); }
      opsDraw(); say('✓ «'+op+'» убрана у детали'+(n?' и из составов '+n+' '+plur(n,'товара','товаров','товаров'):'')); load(false);
    }).catch(function(){ if(tk!==TOKEN) return; BUSY=false; opsDraw(); say('не убралось — нет связи',1); });
  }
  // порядок: строка встаёт на место сразу, окно не прыгает; сервер ставит тот же порядок во все товары с деталью
  function move(i,dir){
    var j=i+dir, t, b; if(!D||j<0||j>=D.ops.length) return;
    t=D.ops[i]; D.ops[i]=D.ops[j]; D.ops[j]=t; opsDraw();
    b=q((dir<0?'dc_up_':'dc_dn_')+j); if(b&&b.disabled) b=q((dir<0?'dc_dn_':'dc_up_')+j);
    if(b){ try{ b.focus({preventScroll:true}); }catch(e){} }
    CHANGED=true; ORDQ[NAME]={ nm:NAME, names:D.ops.map(function(o){ return o.op; }), post:O.post, n:D.products.length };
    // сервер пересохраняет составы всех товаров с деталью — это долго; несколько нажатий подряд уходят одним запросом
    say('порядок изменён — сохраню через секунду…'); if(ORDT) clearTimeout(ORDT); ORDT=setTimeout(function(){ ORDT=null; ordSave(); },1200);
  }
  function ordNext(){ for(var k in ORDQ) return k; return ''; }
  function ordSave(){
    var k=ordNext(); if(ORDBUSY||!k) return; var w=ORDQ[k], tk=TOKEN, mine=function(){ return tk===TOKEN&&w.nm===NAME; }; delete ORDQ[k]; ORDBUSY=true;
    if(mine()) say('⏳ сохраняю порядок'+(w.n?' в '+w.n+' '+plur(w.n,'товаре','товарах','товарах')+(w.n>2?' — это может занять до минуты':''):'')+'…');
    send({vapi:'reorderops',detail:w.nm,ops:JSON.stringify(w.names)},w.post).then(function(r){
      ORDBUSY=false;
      // пока шёл запрос, порядок поменяли ещё раз (или окно закрыли, а новый порядок не ушёл) — отправляем последний
      var again=!!ORDQ[w.nm]; if(ordNext()&&!ORDT) ordSave();
      if(!mine()||again) return;
      if(!r||!r.ok){ say(((r&&r.error)||'Порядок не сохранился.')+' Показан порядок с сервера.',1); load(false,true); return; }
      var f=r.compsFailed||[];
      if(f.length) say('Порядок у детали сохранён, но не встал в товарах: '+f.map(function(x){ return x.sku+' — '+x.error; }).join('; '),1);
      else say('✓ порядок сохранён'+(r.comps?' — обновлён в '+r.comps+' '+plur(r.comps,'товаре','товарах','товарах'):''));
    }).catch(function(){
      ORDBUSY=false; var again=!!ORDQ[w.nm]; if(ordNext()&&!ORDT) ordSave();
      if(!mine()||again) return;
      say('Порядок не сохранился — нет связи. Показан порядок с сервера.',1); load(false,true);
    });
  }

  // ── картинка: одна на деталь; та же видна в составе товара ──
  function scale(img,max){
    var s=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)), c=document.createElement('canvas'), x;
    c.width=Math.max(1,Math.round(img.naturalWidth*s)); c.height=Math.max(1,Math.round(img.naturalHeight*s));
    // прозрачное заливаем белым, иначе фон после сжатия в JPEG станет чёрным
    x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height); x.drawImage(img,0,0,c.width,c.height);
    return c;
  }
  function file(f){
    var url=URL.createObjectURL(f), img=new Image();
    img.onload=function(){ URL.revokeObjectURL(url); use(img); };
    img.onerror=function(){ URL.revokeObjectURL(url); say('Этот файл не открылся как картинка — нужен JPG или PNG.',1); };
    img.src=url;
  }
  // по картинке и габаритам считаем, какую долю прямоугольника деталь занимает на самом деле (как в составе товара)
  function use(img){
    var d=D.detail, nw={ data:scale(img,1000).toDataURL('image/jpeg',0.8) };
    if(d.D>0) nw.why='Деталь круглая — площадь считается по диаметру, картинка только для вида.';
    else if(!(d.L>0&&d.B>0)) nw.why='Впишите длину и ширину — тогда по картинке посчитается площадь.';
    else if(window.twShape){
      var c=scale(img,1600), x=c.getContext('2d'), id=x.getImageData(0,0,c.width,c.height), p=id.data, r=twShape.analyze(p,c.width,c.height,d.L/d.B), i;
      if(r.ok){
        for(i=0;i<r.mask.length;i++) if(r.mask[i]){ p[i*4]=Math.round(p[i*4]*0.5+30); p[i*4+1]=Math.round(p[i*4+1]*0.5+55); p[i*4+2]=Math.round(p[i*4+2]*0.5+110); }
        x.putImageData(id,0,0); nw.view=c.toDataURL('image/jpeg',0.8); nw.fill=r.fill; nw.edge=r.edge; nw.parts=r.count;
      } else nw.why='Фигура с пропорциями детали на картинке не нашлась — картинка сохранится для вида, площадь останется по прямоугольнику.';
    }
    NEW=nw; DELASK=false; drawImg();
  }
  function drawImg(){
    var e=q('dc_img'); if(!e) return; var h='', pick='<input type="file" accept="image/*" id="dc_file" hidden onchange="twDetCard.pick(this)">';
    if(NEW){
      h='<img class="dc-pic" src="'+(NEW.view||NEW.data)+'" alt="" onclick="twDetCard.zoom(this.src)">'
        +'<div class="sub2">'+(NEW.fill?'Деталь занимает <b>'+n2(NEW.fill*100,0)+' %</b> прямоугольника — на картинке она закрашена синим.':esc(NEW.why||''))+'</div>'
        +'<div class="dlg-btns dc-btns"><button class="btn sm pri" onclick="twDetCard.imgSave()">Сохранить картинку</button><button class="btn sm" onclick="twDetCard.imgCancel()">Отмена</button></div>';
    } else if(!IMG) h='<div class="muted">загружаю…</div>';
    else if(IMG.data){
      h='<img class="dc-pic" src="'+IMG.data+'" alt="" title="нажмите — крупнее" onclick="twDetCard.zoom(this.src)">'
        +(IMG.fill?'<div class="sub2">По картинке деталь занимает '+n2(IMG.fill*100,0)+' % прямоугольника габаритов'+(IMG.marks&&IMG.marks.length?' (закраска поправлена вручную)':'')+'.</div>':'')
        +'<div class="dlg-btns dc-btns">'+(DELASK?'<span class="muted">Убрать картинку?</span><button class="btn sm danger" onclick="twDetCard.imgDel(1)">Да, убрать</button><button class="btn sm" onclick="twDetCard.imgDel(0)">Нет</button>'
          :'<button class="btn sm" onclick="document.getElementById(\'dc_file\').click()">Заменить</button><button class="btn sm" onclick="twDetCard.imgDel()">Убрать</button>')+'</div>';
    } else h='<div class="muted">Картинки нет.</div><div class="dlg-btns dc-btns"><button class="btn sm" onclick="document.getElementById(\'dc_file\').click()">Загрузить</button><span class="muted">или вставьте из буфера</span></div>';
    e.innerHTML=h+pick;
  }
  function imgSave(){
    var nw=NEW, tk=TOKEN; if(!nw) return; say('сохраняю картинку…');
    send({vapi:'detimgsave',detail:NAME,data:nw.data,fill:nw.fill||'',edge:nw.edge||'',parts:nw.parts||'',marks:''}).then(function(r){
      if(tk!==TOKEN) return;
      if(!r||!r.ok){ say((r&&r.error)||'картинка не сохранилась',1); return; }
      IMG={data:nw.data,fill:nw.fill||0,edge:nw.edge||0,parts:nw.parts||0,marks:[]}; NEW=null; CHANGED=true; say('✓ картинка сохранена — видна и в товарах с этой деталью'); drawImg(); load(false);
    }).catch(function(){ if(tk!==TOKEN) return; say('картинка не сохранилась — нет связи',1); });
  }
  function imgDel(yes){
    if(yes===undefined){ DELASK=true; drawImg(); return; }
    DELASK=false; if(!yes){ drawImg(); return; } var tk=TOKEN;
    send({vapi:'detimgdel',detail:NAME}).then(function(r){
      if(tk!==TOKEN) return;
      if(!r||!r.ok){ say((r&&r.error)||'не убралось',1); drawImg(); return; }
      IMG={none:true}; CHANGED=true; say('✓ картинка убрана — площадь считается по прямоугольнику габаритов'); drawImg(); load(false);
    }).catch(function(){ if(tk!==TOKEN) return; say('не убралось — нет связи',1); drawImg(); });
  }
  function zoom(src){
    var z=document.createElement('div'); z.className='dlg-bg dc-zoom'; z.innerHTML='<img class="dc-full" alt="">'; z.firstChild.src=src;
    z.onclick=function(){ if(z.parentNode) z.parentNode.removeChild(z); }; document.body.appendChild(z);
  }
  window.twDetCard={ omKit:omKit, omAdd:omAdd, omSave:omSave, omDel:omDel, open:open, close:close, field:field, rate:rate, undo:undo, nest:nest, nestSet:nestSet, meas:meas, confirm:confirm, reject:reject, note:note, move:move, addOp:addOp, addCancel:addCancel, addSave:addSave, ask:ask, hint:hint, askGo:askGo, askSkip:askSkip, del:del, delGo:delGo, zoom:zoom, imgSave:imgSave, imgDel:imgDel,
    imgCancel:function(){ NEW=null; drawImg(); }, pick:function(inp){ var f=inp.files&&inp.files[0]; if(f) file(f); },
    // переход в товар: страница сама открывает его на «Составе» с этой деталью; вернула строку — уйти нельзя, показываем почему
    go:function(i){ var p=D&&D.products[i], why; if(!p||!O.openProduct) return;
      why=O.openProduct(p.sku, NAME);
      if(typeof why==='string'&&why){ say(why,1); return; }
      close(); } };
})();
