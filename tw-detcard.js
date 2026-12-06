// tw-detcard.js — карточка детали (06.12.2026): одно окно для «Реестра деталей» (ops.html) и «Состава» товара (products.html).
// Владелец: «зайти в реестр, посмотреть деталь, поменять расценку или размер — или из товара то же самое; картинка — одна на оба места».
// Чтение: detcard (деталь, её операции с расценками, товары с покрытием) и detimg (картинка).
// Правки — те же маршруты, что у страниц: detsrcsave (материал, размеры), setratefast (расценка), detimgsave / detimgdel (картинка).
// Вызов: twDetCard.open(имя, { api, post, onChange(имя), addOp(имя) }). Нужен tw-shape.js — по картинке считается площадь.
(function(){
  var O=null, NAME='', D=null, IMG=null, NEW=null, BG=null, CHANGED=false, SEQ=0, DELASK=false;
  // порядок операций: на сервер уходит полный список, запросы строго по одному (ORDP — что ещё не отправлено)
  var ORDP=null, ORDBUSY=false;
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
  function say(t,bad){ var m=q('dc_msg'); if(m){ m.className='msg'+(bad?' err':t?' ok':''); m.textContent=t||''; } }
  // подпись поля по единице материала: лист — «штук из листа», остальное (черенок, брусок) — «деталей из 1 шт»
  function psLabel(unit){ unit=String(unit||'').trim(); return (!unit||/лист/i.test(unit))?'Штук из листа':'Деталей из 1 '+esc(unit); }

  function open(name, opts){
    close(true); O=opts||{}; NAME=name; D=null; IMG=null; NEW=null; CHANGED=false; DELASK=false; ORDP=null; ADD=!!O.startAdd; ASKC=null; DELOP=''; DELTXT=''; DELCOMPS=false; BUSY=false;
    BG=document.createElement('div'); BG.className='dlg-bg dc-bg';
    BG.innerHTML='<div class="dlg lg dc"><div class="empty">⏳ открываю деталь…</div></div>';
    BG.addEventListener('mousedown',function(e){ if(e.target===BG) close(); });
    document.body.appendChild(BG);
    document.addEventListener('keydown',onKey); document.addEventListener('paste',onPaste,true);
    load(true);
  }
  function close(silent){
    if(!BG) return;
    document.removeEventListener('keydown',onKey); document.removeEventListener('paste',onPaste,true);
    if(BG.parentNode) BG.parentNode.removeChild(BG); BG=null;
    if(silent!==true&&CHANGED&&O.onChange) O.onChange(NAME);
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
      if(!first&&D&&(ORDBUSY||ORDP)){ var pos={}; D.ops.forEach(function(o,i){ pos[o.op]=i; });
        r.ops.sort(function(a,b){ return (pos[a.op]==null?999:pos[a.op])-(pos[b.op]==null?999:pos[b.op]); }); }
      D=r; if(first) draw(); else { refresh(); if(ops) opsDraw(); }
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
      +'<div id="dc_cost">'+costHtml()+'</div>';
  }
  function opsHtml(){
    var n=D.products.length;
    if(!D.ops.length) return '<div class="muted">Операций у детали нет.</div>';
    return '<div class="tbl-wrap"><table class="tbl sm mob"><thead><tr><th>Операция</th><th class="num">Шт/час</th><th class="num" title="Расценка = ставка часа ÷ шт/час × коэффициент. Обычно 1.">Коэф.</th><th class="num">Расценка, ₽</th><th class="num">В товарах</th>'
      +'<th title="В каком порядке деталь проходит операции. Тот же порядок встанет во всех товарах с этой деталью.">Порядок</th></tr></thead><tbody>'
      +D.ops.map(function(o,i){ var s=[];
        if(o.site) s.push(esc(o.site)); if(o.coat) s.push('покрытие: '+COAT[o.coat]); if(ST[o.status]) s.push(ST[o.status]);
        return '<tr><td class="dc-h"'+(o.note?' title="'+esc(o.note)+'"':'')+'>'+esc(o.op)+(s.length?'<div class="sub2">'+s.join(' · ')+'</div>':'')+'</td>'
          +'<td class="num" data-l="Шт/час"><input class="dc-n" id="dc_ph_'+i+'" inputmode="decimal" value="'+v(o.perHour)+'" onchange="twDetCard.rate('+i+',\'ph\',this)"></td>'
          +'<td class="num" data-l="Коэф."><input class="dc-n dc-k" id="dc_kf_'+i+'" inputmode="decimal" value="'+v(o.koef||1)+'" onchange="twDetCard.rate('+i+',\'koef\',this)"></td>'
          +'<td class="num" data-l="Расценка, ₽"><input class="dc-n" id="dc_rt_'+i+'" inputmode="decimal" value="'+v(o.rate)+'" onchange="twDetCard.rate('+i+',\'rate\',this)"></td>'
          +'<td class="num" data-l="В товарах">'+(n?o.products+' из '+n:'—')+'</td>'
          +'<td class="dc-ord" data-l="Порядок"><button class="ic" id="dc_up_'+i+'" title="выше"'+(i?'':' disabled')+' onclick="twDetCard.move('+i+',-1)">↑</button>'
            +'<button class="ic" id="dc_dn_'+i+'" title="ниже"'+(i<D.ops.length-1?'':' disabled')+' onclick="twDetCard.move('+i+',1)">↓</button>'
            +'<button class="ic" title="убрать операцию у детали" onclick="twDetCard.del('+i+')">✕</button></td></tr>'+(DELOP===o.op?delRow(o):''); }).join('')+'</tbody></table></div>';
  }
  // товары, в составе которых деталь проходит эту операцию
  function inProds(op){ return D.products.filter(function(p){ return p.ops.indexOf(op)>=0; }); }
  function skuList(ps){ var a=ps.slice(0,6).map(function(p){ return p.sku; }).join(', '); return a+(ps.length>6?' и ещё '+(ps.length-6):''); }
  function delRow(o){
    var ps=inProds(o.op), t=DELTXT||('Убрать операцию «'+o.op+'» у детали?'+(ps.length?' Она стоит в составе '+ps.length+' '+plur(ps.length,'товара','товаров','товаров')+' ('+skuList(ps)
      +') — уйдёт и оттуда, и из плана неотгруженных заказов этих товаров.':''));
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
    return '<div class="dc-ask col"><span>«'+esc(ASKC.op)+'» добавлена детали. В товары она сама не встаёт — отметьте, куда поставить:</span>'
      +askProds().map(function(p){ return '<label class="dc-chk"><input type="checkbox" checked value="'+esc(p.sku)+'"><b>'+esc(p.sku)+'</b> <span class="muted">'+esc(p.name)+'</span></label>'; }).join('')
      +'<span class="dlg-btns dc-btns"><button class="btn sm pri" onclick="twDetCard.askGo()">Поставить в товары</button><button class="btn sm" onclick="twDetCard.askSkip()">Не ставить</button></span></div>';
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
      +'<div class="dc-top"><div><div class="dc-sec">Из чего <span class="pill mute" title="Материал и размеры — у детали свои и общие для всех товаров, где она стоит.">?</span></div>'+srcHtml()+'</div>'
      +(canImg()?'<div><div class="dc-sec">Картинка</div><div id="dc_img"></div></div>':'')+'</div>'
      +'<div class="msg" id="dc_msg"></div>'
      +'<div><div class="dc-sec">Операции и расценки <span class="pill mute" title="Расценка у детали на операцию одна — меняется сразу во всех товарах. Уже поданные наряды не пересчитываются. Какие операции идут в товаре и чем деталь покрывают — задаётся в составе товара.">?</span>'
        +'<button class="btn sm" onclick="twDetCard.addOp()">＋ операция</button></div><div id="dc_ops">'+opsHtml()+'</div><div id="dc_add">'+addHtml()+'</div></div>'
      +'<div><div class="dc-sec">В товарах</div><div class="msg" id="dc_pmsg"></div><div id="dc_prods">'+prodsHtml()+'</div></div>';
    drawImg();
  }
  // после сохранения поля окно не перерисовываем (курсор и прокрутка на месте): меняем только посчитанное
  function refresh(){
    var c=q('dc_cost'), s=q('dc_sub'), l=q('dc_psl'), p=q('dc_prods');
    if(c) c.innerHTML=costHtml(); if(s) s.innerHTML=subHtml(); if(l) l.innerHTML=psLabel(D.detail.unit); if(p) p.innerHTML=prodsHtml();
  }
  function field(name,inp){
    if(FIELDS.indexOf(name)<0) return; var data={}; data[name]=inp.value; say('сохраняю…');
    O.post({vapi:'detsrcsave',detail:NAME,data:JSON.stringify(data)}).then(function(r){
      if(!r||!r.ok){ say((r&&r.error)||'не сохранилось',1); return; }
      CHANGED=true; say('✓ сохранено — действует во всех товарах с этой деталью'); load(false);
    }).catch(function(){ say('не сохранилось — нет связи',1); });
  }
  function rate(i,what,inp){
    var o=D.ops[i]; if(!o) return; var x=num(inp.value), p={vapi:'setratefast',detail:NAME,op:o.op};
    var back=function(){ inp.value=v(what==='rate'?o.rate:what==='koef'?(o.koef||1):o.perHour); };
    if(!(x>0)){ back(); say('«'+o.op+'»: нужно число больше нуля',1); return; }
    if(what==='rate') p.rate=x;
    // коэффициент: норма шт/час та же — пересчитывается расценка; нормы нет — расценка остаётся прежней
    else if(what==='koef'){ p.koef=x; if(o.perHour>0) p.perhour=o.perHour; else p.rate=o.rate||0; }
    else { p.perhour=x; p.koef=o.koef||1; }
    say('сохраняю…');
    O.post(p).then(function(r){
      if(!r||!r.ok){ back(); say((r&&r.error)||'не сохранилось',1); return; }
      // строку могли передвинуть, а карточку перечитать, пока шёл запрос — ищем операцию заново по названию
      var k=-1; D.ops.forEach(function(x,j){ if(x.op===o.op){ k=j; o=x; } });
      o.rate=r.rate; o.perHour=r.perHour; o.koef=r.koef||o.koef;
      var a=q('dc_rt_'+k), b=q('dc_ph_'+k), c=q('dc_kf_'+k);
      if(a) a.value=v(Math.round((r.rate||0)*1e4)/1e4); if(b) b.value=v(r.perHour); if(c) c.value=v(o.koef||1);
      CHANGED=true; say('✓ «'+o.op+'»: '+v(Math.round((r.rate||0)*1e4)/1e4)+' ₽ за штуку'+(o.products?' — в '+o.products+' '+plur(o.products,'товаре','товарах','товарах'):''));
    }).catch(function(){ back(); say('не сохранилось — нет связи',1); });
  }
  function opsDraw(){ var b=q('dc_ops'); if(b) b.innerHTML=opsHtml(); }
  // запрос идёт несколько секунд (составы товаров пересохраняются) — на месте кнопок пишем, что происходит
  function busyAt(sel,text){ var e=BG&&BG.querySelector(sel); if(e) e.innerHTML='<span class="muted">⏳ '+text+'</span>'; }
  function addLock(on){ if(BG) Array.prototype.forEach.call(BG.querySelectorAll('.dc-add button'),function(b){ b.disabled=on; }); }
  function addOp(){ ADD=true; ASKC=null; addDraw(); var s=q('dc_aop'); if(s){ try{ s.focus(); }catch(e){} if(s.scrollIntoView) s.scrollIntoView({block:'nearest'}); } }
  function addCancel(){ ADD=false; addDraw(); }
  function addSave(){
    var s=q('dc_aop'), e=q('dc_aph'), op=s?s.value:'', ph=num(e?e.value:''), p, site='';
    if(BUSY) return; if(!op){ say('Выберите операцию из списка',1); return; }
    p={vapi:'saverate',name:NAME,op:op,koef:1}; if(ph>0) p.perhour=ph;
    BUSY=true; say('добавляю…'); addLock(true);
    O.post(p).then(function(r){
      BUSY=false; if(!BG) return;
      if(!r||!r.ok){ addLock(false); say((r&&r.error)||'не добавилось',1); return; }
      (D.opsCatalog||[]).forEach(function(x){ if(x.name===op) site=x.site; });
      D.ops.push({ op:op, site:site, rate:r.rate||0, perHour:r.perHour||0, koef:r.koef||1, note:'', status:'calculated', coat:'', products:0 });
      CHANGED=true; ADD=false; ASKC={ op:op }; if(!askProds().length) ASKC=null;
      opsDraw(); addDraw(); say('✓ «'+op+'» добавлена детали'+(ph>0?'':' — впишите шт/час или расценку')); load(false);
    }).catch(function(){ BUSY=false; addLock(false); say('не добавилось — нет связи',1); });
  }
  function askGo(){
    var b=q('dc_add'), add={}, n=0, op=ASKC&&ASKC.op; if(!b||!op||BUSY) return;
    Array.prototype.forEach.call(b.querySelectorAll('input:checked'),function(c){ add[c.value]=[op]; n++; });
    if(!n){ say('Отметьте хотя бы один товар или нажмите «Не ставить»',1); return; }
    BUSY=true; say('ставлю в товары…'); busyAt('#dc_add .dc-btns','ставлю в товары…');
    O.post({vapi:'detailcompsync',detail:NAME,add:JSON.stringify(add)}).then(function(r){
      BUSY=false; if(!BG) return;
      if(!r||!r.ok){ addDraw(); say((r&&r.error)||'составы не сохранились',1); if(r&&r.saved) load(false,true); return; }
      CHANGED=true; ASKC=null; addDraw();
      say('✓ «'+op+'» стоит в '+r.saved+' '+plur(r.saved,'товаре','товарах','товарах')+' — неотгруженные заказы этих товаров пересобраны'); load(false,true);
    }).catch(function(){ BUSY=false; addDraw(); say('составы не сохранились — нет связи',1); });
  }
  function askSkip(){ ASKC=null; addDraw(); }
  function del(i){ var o=D.ops[i]; DELOP=(o&&DELOP!==o.op)?o.op:''; DELTXT=''; DELCOMPS=false; opsDraw(); }
  function delGo(){
    var op=DELOP, n=inProds(op).length, p={vapi:'delrate',name:NAME,op:op}; if(!op||BUSY) return;
    if(n||DELCOMPS) p.comps='1';
    BUSY=true; say('убираю…'); busyAt('.dc-askrow .dc-btns','убираю…');
    O.post(p).then(function(r){
      BUSY=false; if(!BG) return;
      // сервер нашёл операцию в составах, о которых карточка не знала — показываем его вопрос и спрашиваем ещё раз
      if(r&&!r.ok&&r.inComps&&!p.comps){ DELTXT=r.error; DELCOMPS=true; say(''); opsDraw(); return; }
      if(!r||!r.ok){ DELOP=''; DELTXT=''; DELCOMPS=false; opsDraw(); say((r&&r.error)||'не убралось',1); load(false,true); return; }
      D.ops=D.ops.filter(function(x){ return x.op!==op; });
      CHANGED=true; DELOP=''; DELTXT=''; DELCOMPS=false; if(ASKC&&ASKC.op===op){ ASKC=null; addDraw(); }
      opsDraw(); say('✓ «'+op+'» убрана у детали'+(n?' и из составов '+n+' '+plur(n,'товара','товаров','товаров'):'')); load(false);
    }).catch(function(){ BUSY=false; opsDraw(); say('не убралось — нет связи',1); });
  }
  // порядок: строка встаёт на место сразу, окно не прыгает; сервер ставит тот же порядок во все товары с деталью
  function move(i,dir){
    var j=i+dir, t, b; if(!D||j<0||j>=D.ops.length) return;
    t=D.ops[i]; D.ops[i]=D.ops[j]; D.ops[j]=t; opsDraw();
    b=q((dir<0?'dc_up_':'dc_dn_')+j); if(b&&b.disabled) b=q((dir<0?'dc_dn_':'dc_up_')+j);
    if(b){ try{ b.focus({preventScroll:true}); }catch(e){} }
    CHANGED=true; ORDP=D.ops.map(function(o){ return o.op; }); ordSave();
  }
  function ordSave(){
    if(ORDBUSY||!ORDP) return; var names=ORDP, nm=NAME; ORDP=null; ORDBUSY=true; say('сохраняю порядок…');
    O.post({vapi:'reorderops',detail:nm,ops:JSON.stringify(names)}).then(function(r){
      ORDBUSY=false;
      // карточку закрыли или открыли другую деталь — её очередь, если есть, идёт дальше
      if(nm!==NAME||!BG){ if(BG&&ORDP) ordSave(); return; }
      if(!r||!r.ok){ ORDP=null; say(((r&&r.error)||'Порядок не сохранился.')+' Показан порядок с сервера.',1); load(false,true); return; }
      if(ORDP){ ordSave(); return; }
      var f=r.compsFailed||[];
      if(f.length) say('Порядок у детали сохранён, но не встал в товарах: '+f.map(function(x){ return x.sku+' — '+x.error; }).join('; '),1);
      else say('✓ порядок сохранён'+(r.comps?' — обновлён в '+r.comps+' '+plur(r.comps,'товаре','товарах','товарах'):''));
    }).catch(function(){
      ORDBUSY=false; if(nm!==NAME||!BG){ if(BG&&ORDP) ordSave(); return; }
      ORDP=null; say('Порядок не сохранился — нет связи. Показан порядок с сервера.',1); load(false,true);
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
    var nw=NEW; if(!nw) return; say('сохраняю картинку…');
    O.post({vapi:'detimgsave',detail:NAME,data:nw.data,fill:nw.fill||'',edge:nw.edge||'',parts:nw.parts||'',marks:''}).then(function(r){
      if(!r||!r.ok){ say((r&&r.error)||'картинка не сохранилась',1); return; }
      IMG={data:nw.data,fill:nw.fill||0,edge:nw.edge||0,parts:nw.parts||0,marks:[]}; NEW=null; CHANGED=true; say('✓ картинка сохранена — видна и в товарах с этой деталью'); drawImg(); load(false);
    }).catch(function(){ say('картинка не сохранилась — нет связи',1); });
  }
  function imgDel(yes){
    if(yes===undefined){ DELASK=true; drawImg(); return; }
    DELASK=false; if(!yes){ drawImg(); return; }
    O.post({vapi:'detimgdel',detail:NAME}).then(function(r){
      if(!r||!r.ok){ say((r&&r.error)||'не убралось',1); drawImg(); return; }
      IMG={none:true}; CHANGED=true; say('✓ картинка убрана — площадь считается по прямоугольнику габаритов'); drawImg(); load(false);
    }).catch(function(){ say('не убралось — нет связи',1); drawImg(); });
  }
  function zoom(src){
    var z=document.createElement('div'); z.className='dlg-bg dc-zoom'; z.innerHTML='<img class="dc-full" alt="">'; z.firstChild.src=src;
    z.onclick=function(){ if(z.parentNode) z.parentNode.removeChild(z); }; document.body.appendChild(z);
  }
  window.twDetCard={ open:open, close:close, field:field, rate:rate, move:move, addOp:addOp, addCancel:addCancel, addSave:addSave, askGo:askGo, askSkip:askSkip, del:del, delGo:delGo, zoom:zoom, imgSave:imgSave, imgDel:imgDel,
    imgCancel:function(){ NEW=null; drawImg(); }, pick:function(inp){ var f=inp.files&&inp.files[0]; if(f) file(f); },
    // переход в товар: страница сама открывает его на «Составе» с этой деталью; вернула строку — уйти нельзя, показываем почему
    go:function(i){ var p=D&&D.products[i], m=q('dc_pmsg'), why; if(!p||!O.openProduct) return;
      why=O.openProduct(p.sku, NAME);
      if(typeof why==='string'&&why){ if(m){ m.className='msg err'; m.textContent=why; } return; }
      close(); } };
})();
