/* Отчёт по НДС — «Финансы → НДС» (владелец 02.12.2026). Сервер: vapi finvat / finvatesf / finvatimp (prohub/src/finance/vat.ts).
   Покупки — входящие документы, продажи — наши накладные, акты и чеки. Период — месяц или квартал, по дате документа;
   считаются все документы периода, проведён документ или нет. Сводка, разбивка по ставкам и «что проверить» приходят с сервера
   готовыми — экран ничего не пересчитывает, только показывает и отбирает строки по пометкам flags.
   twVat.mount(el, { api, post, openDoc(fileId), openWb(docId) }); twVat.reload(). ES5. */
(function(){
  var S={ el:null, o:null, d:null, mode:'m', ym:'', view:'sum', grp:false, flt:'', q:'', msg:'', loading:0 };
  var MON=['','Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  var QN=['I','II','III','IV'];
  var FLAG={ notPosted:['не проведён','warn'], noOnec:['нет в 1С','mute'], mismatch:['НДС не сходится со ставкой','bad'], noRate:['ставка не указана','bad'], dup:['возможно дубль','bad'], noImpVat:['ввозной НДС не внесён','warn'],
    noEsfBuy:['покупки без ЭСЧФ','mute'], noEsfSell:['продажи без ЭСЧФ','mute'], noRows:['накладная без строк','warn'] };
  var FLAGS=['notPosted','noOnec','mismatch','noRate','dup','noImpVat','noRows','noEsfBuy','noEsfSell'];
  var esc=function(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  var r2=function(x){ return Math.round((Number(x)||0)*100)/100; };
  var money=function(x){ var v=r2(x); return (v<0?'−':'')+Math.abs(v).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2}); };
  var dmy=function(iso){ return iso?iso.slice(8,10)+'.'+iso.slice(5,7)+'.'+iso.slice(0,4):''; };
  var dm=function(iso){ return iso?iso.slice(8,10)+'.'+iso.slice(5,7):''; };
  var p2=function(n){ return (n<10?'0':'')+n; };
  var $=function(id){ return document.getElementById(id); };
  var has=function(r,f){ return (r.flags||[]).indexOf(f)>=0; };
  // вид документа: у покупки — её тип («ТТН», «Акт»), у нашей накладной — вид бланка
  var docName=function(r){ return (r.side==='in'||r.kind==='return'?r.type:r.kind)||''; };

  /* ── период ── */
  function period(){
    var y=+S.ym.slice(0,4), m=+S.ym.slice(5,7), a=m, b=m;
    if(S.mode==='q'){ a=Math.floor((m-1)/3)*3+1; b=a+2; }
    var last=new Date(Date.UTC(y,b,0)).getUTCDate();
    return { from:y+'-'+p2(a)+'-01', to:y+'-'+p2(b)+'-'+p2(last), label:S.mode==='q'?QN[(a-1)/3]+' квартал '+y:MON[m]+' '+y };
  }
  function shift(k){
    var y=+S.ym.slice(0,4), m=+S.ym.slice(5,7)+k*(S.mode==='q'?3:1);
    while(m<1){ m+=12; y--; } while(m>12){ m-=12; y++; }
    S.ym=y+'-'+p2(m); load();
  }
  // по умолчанию — прошлый месяц: его и сверяют (текущий ещё идёт)
  function ymDefault(){ var t=new Date(), y=t.getFullYear(), m=t.getMonth(); if(m<1){ m=12; y--; } return y+'-'+p2(m); }

  /* ── данные ── */
  function load(quiet){
    var p=period();
    if(!quiet){ S.loading=1; draw(); }
    return S.o.api({ vapi:'finvat', from:p.from, to:p.to }).then(function(r){
      S.loading=0;
      if(!r||!r.ok){ S.d=null; S.msg=(r&&r.error)||'Не загрузилось — нажмите «Обновить».'; draw(); return; }
      S.d=r; S.msg=''; draw();
    }, function(e){ S.loading=0; S.msg='Связь оборвалась: '+((e&&e.message)||e); draw(); });
  }
  function rowOf(side, id){ var a=S.d?S.d.buy.concat(S.d.sell):[]; for(var i=0;i<a.length;i++) if(a[i].id===id&&a[i].side===side) return a[i]; return null; }

  /* ── ЭСЧФ ── */
  function esfCell(r){
    if(!r.side) return '';
    if(r.esf) return '<button type="button" class="pill ok twv-esf" title="ЭСЧФ'+(r.esf.no?' № '+esc(r.esf.no):'')+' от '+dmy(r.esf.date)+' — изменить или снять" onclick="event.stopPropagation();twVat._esf(\''+r.side+'\',\''+r.id+'\')">✓ '+dm(r.esf.date)+'</button>';
    return '<button type="button" class="sec sm twv-esf" title="отметить: ЭСЧФ есть (дата — как у документа; номер можно вписать потом)" onclick="event.stopPropagation();twVat._mark(\''+r.side+'\',\''+r.id+'\')">＋</button>';
  }
  function save(q){ return Promise.resolve(S.o.post(q)).then(function(r){ if(r&&r.ok) load(true); return r; }); }
  function mark(side, id){ var r=rowOf(side,id); if(r) save({ vapi:'finvatesf', side:side, id:id, date:r.date, no:'' }); }
  function dlg(){
    var bg=$('twvDlg');
    if(!bg){ bg=document.createElement('div'); bg.id='twvDlg'; bg.className='dlg-bg'; bg.style.display='none'; bg.setAttribute('role','dialog'); bg.setAttribute('aria-modal','true');
      bg.innerHTML='<div class="dlg sm"></div>'; bg.addEventListener('click',function(e){ if(e.target===bg) close(); });
      document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&bg.style.display!=='none') close(); });
      document.body.appendChild(bg); }
    return bg;
  }
  function close(){ var bg=$('twvDlg'); if(bg) bg.style.display='none'; }
  function esfOpen(side, id){
    var r=rowOf(side,id); if(!r) return;
    var bg=dlg(), L='display:block;margin-top:var(--s-3)', SM='display:block;font:var(--t-small);color:var(--muted);margin-bottom:var(--s-1)';
    bg.firstChild.innerHTML='<span class="x" onclick="twVat._close()" title="Закрыть">×</span><h3>ЭСЧФ</h3>'
      +'<div class="muted">'+esc((docName(r)+' '+r.no).replace(/^\s+/,''))+' от '+dmy(r.date)+' · '+esc(r.party)+'</div>'
      +'<label style="'+L+'"><span style="'+SM+'">Номер ЭСЧФ (не обязательно)</span><input id="twvNo" value="'+esc(r.esf?r.esf.no:'')+'" placeholder="УНП-год-номер" autocomplete="off"></label>'
      +'<label style="'+L+'"><span style="'+SM+'">Дата ЭСЧФ</span><input type="date" id="twvDate" value="'+esc(r.esf?r.esf.date:r.date)+'"></label>'
      +'<div class="dlg-btns">'+(r.esf?'<button class="sec" onclick="twVat._off(\''+side+'\',\''+id+'\')">Снять отметку</button>':'')+'<button class="sec" onclick="twVat._close()">Отмена</button><button onclick="twVat._set(\''+side+'\',\''+id+'\')">Сохранить</button></div>';
    bg.style.display='flex';
  }
  function esfSet(side, id, off){
    var q={ vapi:'finvatesf', side:side, id:id };
    if(off) q.off='1'; else { q.no=$('twvNo').value; q.date=$('twvDate').value; }
    save(q).then(function(r){ if(r&&r.ok) close(); });
  }

  /* ── ввозной НДС: сумма в BYN и дата, по которой он идёт в вычет ── */
  function impOpen(id){
    var r=rowOf('in',id); if(!r) return;
    var bg=dlg(), L='display:block;margin-top:var(--s-3)', SM='display:block;font:var(--t-small);color:var(--muted);margin-bottom:var(--s-1)';
    // подсказка, не расчёт: сумма документа в рублях по курсу из его шапки × 20 %
    var est=r.byn?r2(r.byn*0.2):0;
    bg.firstChild.innerHTML='<span class="x" onclick="twVat._close()" title="Закрыть">×</span><h3>Ввозной НДС</h3>'
      +'<div class="muted">'+esc((docName(r)+' '+r.no).replace(/^\s+/,''))+' от '+dmy(r.date)+' · '+esc(r.party)+' · '+money(r.total)+' '+esc(r.cur)+'</div>'
      +'<label style="'+L+'"><span style="'+SM+'">Сумма ввозного НДС, BYN</span><input id="twvImpSum" inputmode="decimal" autocomplete="off" value="'+(r.imp?String(r.imp.vat).replace('.',','):'')+'" placeholder="как в декларации"></label>'
      +(est?'<div class="muted" style="margin-top:var(--s-1)">Для сверки: документ по своему курсу — '+money(r.byn)+' BYN, 20 % от этого — '+money(est)+'. <a href="#" onclick="twVat._impEst(\''+String(est).replace('.',',')+'\');return false">подставить</a></div>':'')
      +'<label style="'+L+'"><span style="'+SM+'">Дата вычета — в отчёт попадёт в месяц этой даты</span><input type="date" id="twvImpDate" value="'+esc(r.imp?r.imp.date:r.date)+'"></label>'
      +'<div class="dlg-btns">'+(r.imp?'<button class="sec" onclick="twVat._impOff(\''+id+'\')">Убрать</button>':'')+'<button class="sec" onclick="twVat._close()">Отмена</button><button onclick="twVat._impSet(\''+id+'\')">Сохранить</button></div>';
    bg.style.display='flex';
    var i=$('twvImpSum'); if(i&&!r.imp) i.focus();
  }
  function impSet(id, off){
    var q={ vapi:'finvatimp', id:id };
    if(off) q.off='1'; else { q.sum=$('twvImpSum').value; q.date=$('twvImpDate').value; }
    save(q).then(function(r){ if(r&&r.ok) close(); });
  }
  function impCell(r){
    var go=' onclick="event.stopPropagation();twVat._imp(\''+r.id+'\');return false"';
    if(!r.imp) return '<button type="button" class="sec sm"'+go+' title="внести ввозной НДС по этому документу">＋ ввозной</button>';
    return '<a href="#"'+go+' title="ввозной НДС — изменить или убрать">'+money(r.imp.vat)+'</a>'
      +'<span class="sub2">'+(r.imp.counted?'ввозной · вычет '+dm(r.imp.date):'ввозной · в вычет '+dmy(r.imp.date)+', не в этом периоде')+'</span>';
  }

  /* ── общие куски ── */
  function pills(r, skipEsf){ return (r.flags||[]).filter(function(f){ return !(skipEsf&&/^noEsf/.test(f)); }).map(function(f){
    var t=FLAG[f][0]; if(f==='mismatch') t='НДС не сходится со ставкой на '+money(r.diff); if(f==='noRows') t='нет строк — НДС неизвестен'; if(/^noEsf/.test(f)) t='нет ЭСЧФ';
    return ' <span class="pill '+FLAG[f][1]+'">'+esc(t)+'</span>'; }).join(''); }
  function rateText(r){ return (r.rates||[]).map(function(x){ return x.rate; }).join(' · '); }
  function cur(r){ return r.cur!=='BYN'?' <span class="muted">'+esc(r.cur)+'</span>':''; }
  function vatCell(r){ if(r.kind==='import') return impCell(r); return r.vat===null?'<span class="muted" title="в системе нет строк этой накладной — НДС неизвестен">—</span>':money(r.vat); }
  function match(r){ var q=S.q.toLowerCase(); return !q || (r.party+' '+r.no+' '+(r.unp||'')).toLowerCase().indexOf(q)>=0; }
  function docLink(r, isBuy){
    var label=esc((docName(r)+' '+r.no).replace(/^\s+|\s+$/g,''))||'без номера';
    if(isBuy&&r.kind!=='return'&&S.o.openDoc) return '<a href="#" onclick="twVat._doc(\''+esc(r.open)+'\');return false" title="открыть документ">'+label+'</a>';
    if((r.kind==='return'||/^ТТ?Н$/.test(r.kind))&&r.side&&S.o.openWb) return '<a href="#" onclick="twVat._wb(\''+r.id+'\');return false" title="открыть накладную">'+label+'</a>';
    return label;
  }
  function clsPill(r){ return r.cls==='export'?' <span class="pill info">экспорт 0 %</span>':r.cls==='tolling'?' <span class="pill mute" title="давальческая накладная: не продажа, в оборот не входит">давальческая</span>':''; }

  /* ── сводка ── */
  function rateRows(a){ return a.map(function(x){ return '<tr><td>'+esc(x.rate)+'</td><td class="num">'+x.n+'</td><td class="num">'+money(x.net)+'</td><td class="num"><b>'+money(x.vat)+'</b></td></tr>'; }).join(''); }
  function extra(label, n, sum, title){ return '<tr class="twv-x"'+(title?' title="'+esc(title)+'"':'')+'><td>'+label+'</td><td class="num">'+n+'</td><td class="num">'+sum+'</td><td class="num"></td></tr>'; }
  function box(title, view, rows){ return '<div class="box twv-box"><div class="twv-h"><b>'+title+'</b><a href="#" onclick="twVat._view(\''+view+'\');return false">все документы →</a></div>'
    +'<div class="tbl-wrap"><table class="tbl sm twv"><thead><tr><th>Ставка</th><th class="num">Док.</th><th class="num">Без НДС</th><th class="num">НДС</th></tr></thead><tbody>'+rows+'</tbody></table></div></div>'; }
  function summary(){
    var s=S.d.sum, c=s.checks, k=s.diff>=0, iv=s.buy.importVat||{ n:0, vat:0 };
    var kp='<div class="kpis"><span class="k">Начислено с продаж <b>'+money(s.accrued)+'</b> <i>'+s.sell.n+' док.</i></span>'
      +'<span class="k">К вычету по покупкам <b>'+money(s.deduct)+'</b> <i>'+s.buy.n+' док.'+(s.buy.returns.n?', возвраты '+money(s.buy.returns.vat):'')+(iv.n?', ввозной '+money(iv.vat):'')+'</i></span>'
      +'<span class="k" title="начислено − к вычету, по документам периода">'+(k?'Начислено больше вычетов':'Вычеты больше начисленного')+' <b class="'+(k?'twp-neg':'twp-plus')+'">'+money(Math.abs(s.diff))+'</b></span>'
      +(s.sell.unknown?'<span class="pill warn" title="в системе нет строк этих накладных">'+s.sell.unknown+' накл. без строк — НДС неизвестен</span>':'')+'</div>';
    var sell=rateRows(s.sell.rates)
      +s.sell.export.map(function(x){ return extra('0 % экспорт, '+esc(x.cur), x.n, money(x.total)+' '+esc(x.cur)); }).join('')
      +(s.sell.tolling.n?extra('не оборот: давальческое', s.sell.tolling.n, money(s.sell.tolling.total), 'накладные без продажи: материал или сырьё остаётся чужой собственностью'):'');
    var buy=rateRows(s.buy.rates)
      +(s.buy.returns.n?'<tr class="twv-x"><td>возврат поставщику</td><td class="num">'+s.buy.returns.n+'</td><td class="num">'+money(s.buy.returns.total-s.buy.returns.vat)+'</td><td class="num"><b>'+money(s.buy.returns.vat)+'</b></td></tr>':'')
      +(iv.n?'<tr class="twv-x" title="ввозной НДС документов в валюте, чья дата вычета попала в этот период"><td>ввозной НДС</td><td class="num">'+iv.n+'</td><td class="num"></td><td class="num"><b>'+money(iv.vat)+'</b></td></tr>':'')
      +s.buy.import.map(function(x){ return extra('в валюте, '+esc(x.cur), x.n, money(x.total)+' '+esc(x.cur), 'покупка за границей: ввозной НДС вносится в строке документа — вкладка «Покупки»'); }).join('');
    var none='<tr><td colspan="4" class="muted">документов нет</td></tr>';
    var chips=FLAGS.filter(function(f){ return c[f]; }).map(function(f){ return '<button type="button" class="chip" onclick="twVat._chk(\''+f+'\')">'+esc(FLAG[f][0])+' · '+c[f]+'</button>'; }).join('');
    return kp+'<div class="twv-grid">'+box('Продажи','sell',sell||none)+box('Покупки','buy',buy||none)+'</div>'
      +'<div class="sect">Что проверить</div>'+(chips?'<div class="chips">'+chips+'</div>':'<div class="empty">Замечаний нет.</div>')
      +'<div class="muted twv-foot">По документам в системе, по дате документа; ввозной НДС — по дате вычета, которую поставили при вводе. Вычеты, перенесённые из прошлых периодов, сюда не входят.</div>';
  }

  /* ── списки ── */
  // итог — только рубли и только оборот: валюта и давальческие накладные в сумму не входят (как в сводке)
  function tot(rows){ var t={ net:0, vat:0, total:0, n:0, other:0, toll:0, imp:0 }; rows.forEach(function(r){ if(r.cls==='tolling'){ t.toll++; return; } if(r.cur!=='BYN'){ t.other++; if(r.imp&&r.imp.counted) t.imp+=r.imp.vat; return; } t.n++; t.net+=r.net; t.vat+=r.vat||0; t.total+=r.total; }); return t; }
  function footRow(rows, cols){ var t=tot(rows); if(!rows.length) return '';
    return '<tr class="twv-tot"><td data-l="Итого" colspan="'+cols+'"><b>Итого, BYN</b><span class="sub2">'+t.n+' док.'+(t.other?' · в валюте '+t.other+' — отдельно':'')+(t.imp?' · ввозной НДС '+money(t.imp)+' — в вычете, сверх итога':'')+(t.toll?' · давальческих '+t.toll+' — не оборот':'')+'</span></td><td class="num" data-l="Без НДС">'+money(t.net)+'</td><td class="num" data-l="НДС">'+money(t.vat)+'</td><td class="num" data-l="Всего">'+money(t.total)+'</td><td></td></tr>'; }
  function line(r, isBuy, withWhy){
    var who=isBuy?'Поставщик':'Покупатель';
    return '<tr><td data-l="Дата">'+dmy(r.date)+'</td><td data-l="'+who+'"><span class="twv-name">'+esc(r.party||'—')+'</span>'+(r.unp?'<span class="sub2">УНП '+esc(r.unp)+'</span>':'')+'</td>'
      +'<td data-l="Документ">'+docLink(r,isBuy)+(isBuy?'':clsPill(r))+(r.prior?' <span class="pill mute" title="документ другого периода: здесь он из-за даты вычета ввозного НДС">ввозной НДС</span>':'')+(withWhy?'':pills(r,true))+'</td>'
      +(withWhy?'<td data-l="Что не так">'+pills(r,false)+'</td>':'')
      +'<td class="num" data-l="Без НДС">'+money(r.net)+cur(r)+'</td><td class="num" data-l="НДС">'+vatCell(r)+(r.kind!=='import'&&rateText(r)?'<span class="sub2">'+esc(rateText(r))+'</span>':'')+'</td>'
      +'<td class="num" data-l="Всего">'+money(r.total)+cur(r)+'</td><td data-l="ЭСЧФ">'+esfCell(r)+'</td></tr>';
  }
  function table(rows, isBuy, withWhy){
    if(!rows.length) return '<div class="empty">'+(S.q?'По запросу ничего нет.':'Документов за период нет.')+'</div>';
    var who=withWhy?'Контрагент':isBuy?'Поставщик':'Покупатель';
    return '<div class="tbl-wrap fill"><table class="tbl sm mob twv"><thead><tr><th>Дата</th><th>'+who+'</th><th>Документ</th>'+(withWhy?'<th>Что не так</th>':'')
      +'<th class="num">Без НДС</th><th class="num">НДС</th><th class="num">Всего</th><th title="электронный счёт-фактура: отметьте, когда он есть на портале">ЭСЧФ</th></tr></thead><tbody>'
      +rows.map(function(r){ return line(r, withWhy?r.side==='in'||r.kind==='return':isBuy, withWhy); }).join('')+footRow(rows, withWhy?4:3)+'</tbody></table></div>';
  }
  function groups(rows){
    var m={}, out=[];
    rows.forEach(function(r){ var k=(r.unp||r.party)+'|'+r.cur, g=m[k]; if(!g){ g=m[k]={ party:r.party, unp:r.unp, cur:r.cur, n:0, net:0, vat:0, total:0, noEsf:0, unknown:0 }; out.push(g); }
      g.n++; g.net+=r.net; g.vat+=(r.imp&&r.imp.counted?r.imp.vat:r.vat)||0; g.total+=r.total; if(r.vat===null) g.unknown++; if(has(r,'noEsfBuy')||has(r,'noEsfSell')) g.noEsf++; });
    return out.sort(function(a,b){ return Math.abs(b.vat)-Math.abs(a.vat) || b.total-a.total; });
  }
  function grouped(rows, isBuy){
    if(!rows.length) return '<div class="empty">Документов за период нет.</div>';
    var who=isBuy?'Поставщик':'Покупатель';
    return '<div class="tbl-wrap fill"><table class="tbl sm mob twv"><thead><tr><th>'+who+'</th><th class="num">Док.</th><th class="num">Без НДС</th><th class="num">НДС</th><th class="num">Всего</th><th class="num">Без ЭСЧФ</th></tr></thead><tbody>'
      +groups(rows).map(function(g){ return '<tr class="go" tabindex="0" onclick="twVat._pick(this)" data-q="'+esc(g.party)+'"><td data-l="'+who+'"><span class="twv-name">'+esc(g.party||'—')+'</span>'+(g.unp?'<span class="sub2">УНП '+esc(g.unp)+'</span>':'')+'</td>'
        +'<td class="num" data-l="Док.">'+g.n+'</td><td class="num" data-l="Без НДС">'+money(g.net)+cur(g)+'</td><td class="num" data-l="НДС">'+(g.unknown===g.n?'—':money(g.vat))+'</td><td class="num" data-l="Всего">'+money(g.total)+cur(g)+'</td><td class="num" data-l="Без ЭСЧФ">'+(g.noEsf||'')+'</td></tr>'; }).join('')
      +'</tbody></table></div>';
  }
  function current(){
    var d=S.d; if(!d) return [];
    if(S.view==='buy') return d.buy.filter(match);
    if(S.view==='sell') return d.sell.filter(match);
    if(S.view==='chk') return d.buy.concat(d.sell).filter(function(r){ return has(r,S.flt)&&match(r); }).sort(function(a,b){ return a.date<b.date?-1:a.date>b.date?1:0; });
    return [];
  }

  /* ── выгрузка в Excel: то, что сейчас на экране ── */
  function xls(){
    if(!window.XLSX||!S.d) return;
    var p=period(), rows=current(), name=S.view==='buy'?'покупки':S.view==='sell'?'продажи':'проверка';
    var aoa=[['Дата','Контрагент','УНП','Документ','Номер','Валюта','Без НДС','НДС','Всего','Ставка','ЭСЧФ №','ЭСЧФ дата','Ввозной НДС, BYN','Ввозной НДС: дата вычета','Замечания']];
    rows.forEach(function(r){ aoa.push([dmy(r.date), r.party, r.unp||'', docName(r), r.no, r.cur, r2(r.net), r.vat===null?'':r2(r.vat), r2(r.total), rateText(r), r.esf?r.esf.no:'', r.esf?dmy(r.esf.date):'', r.imp?r2(r.imp.vat):'', r.imp?dmy(r.imp.date):'',
      (r.flags||[]).map(function(f){ return FLAG[f][0]; }).join('; ')]); });
    var wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
    XLSX.writeFile(wb, 'НДС '+name+' '+p.from+' — '+p.to+'.xlsx');
  }

  /* ── экран ── */
  function draw(){
    if(!S.el) return;
    var p=period(), d=S.d, c=d?d.sum.checks:{}, nChk=0; FLAGS.forEach(function(f){ nChk+=c[f]||0; });
    var tab=function(v, t, n){ return '<button type="button" class="'+(S.view===v?'on':'')+'" onclick="twVat._view(\''+v+'\')">'+t+(n!=null?' '+n:'')+'</button>'; };
    var list=S.view==='buy'||S.view==='sell';
    var top='<div class="toolbar"><button class="sec ib" title="Раньше" aria-label="Раньше" onclick="twVat._shift(-1)">◀</button><b class="twv-per">'+esc(p.label)+'</b><button class="sec ib" title="Позже" aria-label="Позже" onclick="twVat._shift(1)">▶</button>'
      +'<div class="seg" role="group" aria-label="Период"><button type="button" class="'+(S.mode==='m'?'on':'')+'" onclick="twVat._mode(\'m\')">Месяц</button><button type="button" class="'+(S.mode==='q'?'on':'')+'" onclick="twVat._mode(\'q\')">Квартал</button></div>'
      +'<div class="seg twv-views" role="group" aria-label="Вид">'+tab('sum','Сводка')+tab('buy','Покупки',d?d.buy.length:null)+tab('sell','Продажи',d?d.sell.length:null)+tab('chk','Проверка')+'</div>'
      +(S.view!=='sum'?'<input type="search" class="search twv-q" placeholder="Контрагент или номер" value="'+esc(S.q)+'" oninput="twVat._q(this.value)" aria-label="Поиск">':'')
      +(list?'<label><input type="checkbox"'+(S.grp?' checked':'')+' onchange="twVat._grp(this.checked)"> по контрагентам</label>':'')
      +'<div class="end">'+(S.view!=='sum'&&window.XLSX&&!(list&&S.grp)?'<button class="sec" title="Сохранить в Excel то, что сейчас на экране" onclick="twVat._xls()">⬇ Excel</button>':'')
      +'<button class="sec ib" title="Обновить" aria-label="Обновить" onclick="twVat.reload()">↻</button></div></div>'
      +'<div class="note hint"><div><b>Покупки</b> — входящие документы (без счетов на оплату, актов сверки и не принятых). <b>Продажи</b> — наши накладные, акты и чеки; чек и инвойс считаются, только если на сделку нет накладной или акта. '
      +'Период — по дате документа, считаются <b>все</b> документы периода, проведён он или нет. НДС документа — сумма НДС его строк. Возврат поставщику уменьшает вычет. '
      +'Давальческая накладная — не оборот. Документы в валюте показаны отдельно, без пересчёта; <b>ввозной НДС</b> по ним вносится кнопкой «＋ ввозной» и идёт в вычет в месяце той даты, которую вы поставите. <b>ЭСЧФ</b>: «＋» — отметить, что счёт-фактура есть; зелёная отметка — изменить номер, дату или снять.</div></div>';
    var body;
    if(!d) body='<div class="empty">'+(S.loading?'Считаю…':esc(S.msg||''))+'</div>';
    else if(S.view==='sum') body=summary();
    else if(S.view==='chk'){
      var chips=FLAGS.filter(function(f){ return c[f]; }).map(function(f){ return '<button type="button" class="chip'+(S.flt===f?' on':'')+'" onclick="twVat._chk(\''+f+'\')">'+esc(FLAG[f][0])+' · '+c[f]+'</button>'; }).join('');
      body=nChk?'<div class="chips twv-chips">'+chips+'</div>'+table(current(), true, true):'<div class="empty">Замечаний за период нет.</div>';
    }
    else body=S.grp?grouped(current(), S.view==='buy'):table(current(), S.view==='buy', false);
    var keep=document.activeElement&&document.activeElement.type==='search'&&S.el.contains(document.activeElement);
    S.el.innerHTML=top+body;
    if(keep){ var i=S.el.querySelector('input[type=search]'); if(i){ i.focus(); try{ i.setSelectionRange(i.value.length,i.value.length); }catch(e){} } }
    if(window.twFitTables) try{ twFitTables(); }catch(e){}
  }
  function firstFlag(){ var c=S.d?S.d.sum.checks:{}; for(var i=0;i<FLAGS.length;i++) if(c[FLAGS[i]]) return FLAGS[i]; return ''; }

  window.twVat={
    mount:function(el, o){ S.el=el; S.o=o; if(!S.ym) S.ym=ymDefault(); if(S.d) draw(); else load(); },
    reload:function(){ return load(); },
    _shift:shift,
    _mode:function(m){ if(S.mode===m) return; S.mode=m; load(); },
    _view:function(v){ S.view=v; if(v==='chk'&&!(S.d&&S.d.sum.checks[S.flt])) S.flt=firstFlag(); if(v==='sum') S.q=''; draw(); },
    _chk:function(f){ S.flt=f; S.view='chk'; draw(); },
    _q:function(v){ S.q=v; draw(); },
    _grp:function(v){ S.grp=!!v; draw(); },
    _pick:function(tr){ S.q=tr.getAttribute('data-q')||''; S.grp=false; draw(); },
    _doc:function(id){ S.o.openDoc(id); },
    _wb:function(id){ S.o.openWb(id, function(){ load(true); }); },
    _mark:mark, _esf:esfOpen, _close:close,
    _set:function(side,id){ esfSet(side,id,false); }, _off:function(side,id){ esfSet(side,id,true); },
    _imp:impOpen, _impSet:function(id){ impSet(id,false); }, _impOff:function(id){ impSet(id,true); },
    _impEst:function(v){ var i=$('twvImpSum'); if(i){ i.value=v; i.focus(); } },
    _xls:xls
  };
})();
