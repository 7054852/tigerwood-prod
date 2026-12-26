/* ТИГЕРВУД — тема «день / ночь» для всех экранов сервиса.
   Подключать в <head> ПЕРВЫМ скриптом, до стилей экрана: <script src="tw-theme.js"></script>
   - сам подключает шрифт Onest и tw-theme.css (если его ещё нет на странице);
   - ставит <html data-theme="day|night"> до отрисовки — без вспышки светлой темы;
   - режим: ?theme= → window.__TWTHEME__ (GAS-панели) → localStorage.twTheme → «auto»;
   - «auto» = по восходу и закату в Минске, пересчёт раз в 5 минут;
   - слушает {tw:'theme', mode} от оболочки;
   - window.twTheme: get() / set(mode) / sun(date) / now() / icon(name).
   ⚠ ES5: страницы открываются в Telegram на старых Android. */
(function(root){
  var LAT=53.9, LNG=27.5667;   // Минск

  // ── восход/закат (алгоритм SunCalc, точность ±1–2 мин) ──
  var rad=Math.PI/180, dayMs=86400000, J1970=2440588, J2000=2451545, J0=0.0009, E=rad*23.4397;
  function toDays(d){ return d.valueOf()/dayMs - 0.5 + J1970 - J2000; }
  function fromJ(j){ return new Date((j + 0.5 - J1970)*dayMs); }
  function sun(date, lat, lng){
    lat=lat==null?LAT:lat; lng=lng==null?LNG:lng;
    var lw=rad*-lng, phi=rad*lat, d=toDays(date||new Date());
    var n=Math.round(d - J0 - lw/(2*Math.PI));
    var ds=J0 + lw/(2*Math.PI) + n;
    var M=rad*(357.5291 + 0.98560028*ds);
    var L=M + rad*(1.9148*Math.sin(M) + 0.02*Math.sin(2*M) + 0.0003*Math.sin(3*M)) + rad*102.9372 + Math.PI;
    var dec=Math.asin(Math.sin(E)*Math.sin(L));
    var Jnoon=J2000 + ds + 0.0053*Math.sin(M) - 0.0069*Math.sin(2*L);
    var w=Math.acos((Math.sin(-0.833*rad) - Math.sin(phi)*Math.sin(dec))/(Math.cos(phi)*Math.cos(dec)));
    var a=J0 + (w + lw)/(2*Math.PI) + n;
    var Jset=J2000 + a + 0.0053*Math.sin(M) - 0.0069*Math.sin(2*L);
    return { rise:fromJ(Jnoon - (Jset - Jnoon)), set:fromJ(Jset) };
  }
  function autoTheme(now){ now=now||new Date(); var s=sun(now); return (now>=s.rise && now<s.set)?'day':'night'; }
  // «до 19:12» / «с 06:41» — подпись для переключателя, по минскому времени
  function hm(d){
    try{ return d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Minsk'}); }
    catch(e){ var h=d.getHours(), m=d.getMinutes(); return (h<10?'0':'')+h+':'+(m<10?'0':'')+m; }
  }
  function nowText(){
    var now=new Date(), s=sun(now), t=autoTheme(now);
    if(t==='day') return 'сейчас день, ночь с '+hm(s.set);
    var next=now<s.rise ? s.rise : sun(new Date(now.valueOf()+dayMs)).rise;
    return 'сейчас ночь, день с '+hm(next);
  }

  // ── иконки меню: линейные, один штрих ──
  var P={
    deals:'<path d="M3 7h18v12H3z"/><path d="M8 7V5h8v2"/><path d="M3 12h18"/>',
    clients:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.4 3-5.2 6-5.2s5.4 1.8 6 5.2"/><path d="M16 5.2a3 3 0 0 1 0 5.6"/><path d="M18 14.6c1.6.6 2.7 2.4 3 5.4"/>',
    invoices:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    contracts:'<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/><path d="M9 13h6M9 17h4"/>',
    docs:'<path d="M4 4h10l6 6v10H4z"/><path d="M14 4v6h6"/>',
    price:'<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
    pricing:'<ellipse cx="9" cy="6" rx="5.5" ry="2.2"/><path d="M3.5 6v4.5c0 1.2 2.5 2.2 5.5 2.2s5.5-1 5.5-2.2V6"/><path d="M3.5 10.5V15c0 1.2 2.5 2.2 5.5 2.2"/><path d="M13 20l3-3.5 2.2 2L21.5 14"/>',
    newcalc:'<path d="M4 4h7v5H4zM15 4h5v9h-5zM4 13h4v7H4zM12 13v7h8v-3h-5v-4z"/>',
    chat:'<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
    finance:'<path d="M3.5 7.5h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-15z"/><path d="M3.5 7.5V6a2 2 0 0 1 2-2H16v3.5"/><path d="M15 12.5h5.5v4H15a2 2 0 0 1 0-4z"/><circle cx="15.8" cy="14.5" r=".6"/>',
    products:'<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
    catalog:'<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    ops:'<path d="M4 6h10M4 12h16M4 18h8"/><circle cx="17" cy="6" r="2"/><circle cx="15" cy="18" r="2"/>',
    boss:'<path d="M3 7h16a2 2 0 0 1 2 2v9H3z"/><path d="M3 7l12-3v3"/><circle cx="16.5" cy="13" r="1.2"/>',
    plan:'<path d="M3 21V10l5 3V10l5 3V10l8 4v7z"/><path d="M7 21v-3M12 21v-3M17 21v-3"/>',
    prodplan:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M7 14h4M7 17h7"/>',
    wipstore:'<path d="M3 9l9-5 9 5v11H3z"/><path d="M8 20v-6h8v6M8 17h8"/>',
    erip:'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
    matstock:'<path d="M12 3l8 4v10l-8 4-8-4V7z"/><path d="M4 7l8 4 8-4M12 11v10"/>',
    transfer:'<path d="M4 4h12l4 4v12H4z"/><path d="M8 10h8M8 14h8M8 18h5"/>',
    contractors:'<path d="M7 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/><path d="M17 13a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"/><path d="M2 20c0-3 2.5-5 5-5s5 2 5 5M14 20c0-2.2 1.6-4 3.5-4S21 17.8 21 20"/>',
    vyrab:'<path d="M14 4l6 6-3 3-6-6z"/><path d="M11 7L3 15l3 3 8-8"/>',
    vcheck:'<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.8"/>',
    otk:'<path d="M12 3l7 3v6c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
    accept:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12.5l2.7 2.7L16 9.8"/>',
    tabel:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    stats:'<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
    myteam:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c.6-3.4 3-5.2 6-5.2s5.4 1.8 6 5.2"/><path d="M16 5.2a3 3 0 0 1 0 5.6"/><path d="M18 14.6c1.6.6 2.7 2.4 3 5.4"/>',
    indocs:'<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>',
    materials:'<path d="M3 8l9-4 9 4-9 4z"/><path d="M3 12l9 4 9-4M3 16l9 4 9-4"/>',
    hr:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.5 16.5c.5-1.8 1.8-2.7 3.5-2.7s3 .9 3.5 2.7M15 10h3M15 13h3"/>',
    dash:'<path d="M3 13a9 9 0 0 1 18 0"/><path d="M12 13l4-4"/><path d="M5 19h14"/>',
    company:'<path d="M4 21V5l8-2v18M12 21V9l8 3v9M3 21h18"/><path d="M7 8h2M7 12h2M7 16h2M15 14h2M15 17h2"/>',
    access:'<circle cx="8" cy="14" r="4"/><path d="M11 11l9-9M16 6l3 3M14 8l2 2"/>',
    users:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.8 3.4-5.8 7-5.8s6.2 2 7 5.8"/>',
    contacts:'<path d="M6.5 3h3l1.5 4.5-2 1.5a11 11 0 0 0 6 6l1.5-2 4.5 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5a2 2 0 0 1 2-2z"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon:'<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    auto:'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" stroke="none"/>',
    menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
    ext:'<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
    dot:'<circle cx="12" cy="12" r="2.5"/>'
  };
  function icon(name, cls){ return '<svg class="twi'+(cls?' '+cls:'')+'" viewBox="0 0 24 24" aria-hidden="true">'+(P[name]||P.dot)+'</svg>'; }

  // проверка расчёта солнца без браузера: node tw-theme.js
  function demo(){
    function near(d, hh, mm, label){   // ожидание — минское время (UTC+3)
      var got=(d.getUTCHours()+3)*60 + d.getUTCMinutes(), want=hh*60+mm;
      if(Math.abs(got-want)>12) throw new Error(label+': '+Math.floor(got/60)+':'+(got%60)+' вместо '+hh+':'+mm);
    }
    var jun=sun(new Date(Date.UTC(2026,5,21,9))), dec=sun(new Date(Date.UTC(2026,11,21,9))), sep=sun(new Date(Date.UTC(2026,8,13,9)));
    near(jun.rise,4,39,'восход 21.06'); near(jun.set,21,46,'закат 21.06');
    // Минск на 17° западнее центра пояса UTC+3: солнечный полдень около 13:08, зимой светает поздно
    near(dec.rise,9,28,'восход 21.12'); near(dec.set,16,49,'закат 21.12');
    near(sep.set,19,33,'закат 13.09');
    if(autoTheme(new Date(Date.UTC(2026,8,13,9)))!=='day') throw new Error('полдень 13.09 должен быть днём');
    if(autoTheme(new Date(Date.UTC(2026,8,13,20)))!=='night') throw new Error('23:00 13.09 должна быть ночью');
    console.log('tw-theme: солнце посчитано верно');
    // поиск twFind: [запрос, текст, должно найтись]
    var F=[['стойка пиклер','Пиклер S · Стойка большая',1],['стойки','Стойка малая',1],['ёлка','Елка',1],['елка','Ёлка',1],
      ['rjycnhernjh','Конструктор',1],['rjycnhernjh','Constructor',1],['tdthubv','BK EVERGYM',1],['mdf','Swing Java',0],['сщтыекгсещк','Constructor',1],['конструктор','Constructor',1],['Constructor','Конструктор',1],
      ['стойка','stoyka',1],['stoyka','Стойка',1],['Пиклер','Pikler triangle',1],['монтессори','Montessori',1],['детский','detskiy',1],
      ['1525х1525','Фанера 1525x1525 18 мм',1],['1525*1525','Фанера 1525×1525',1],['1525 x 1525','Фанера 1525х1525',1],
      ['Дом 2','Дом 1',0],['Дом 2','Дом 12',0],['Дом 2','Дом 2',1],['ljv 2','Дом 2',1],['фанера 18','Фанера 1525х1525 18 мм',1],
      ['фанера 3','Фанера 4 мм',0],['ши','Шина',1],['ш','что угодно',1],['','что угодно',1],['кит','Конструктор',0],['шит','Щит',0],
      ['мат','Матрас',1],['мат','Material',1],['ук','Luk',0],['луно','Хоккей',0],['лак','Lakk',1],['стол','Stul',0],[',fkrf','Балка',1],['18,5','Брус 18,5',1]];
    for(var i=0;i<F.length;i++){ var r=root.twFind(F[i][0])(F[i][1]); if(r!==!!F[i][2]) throw new Error('twFind «'+F[i][0]+'» в «'+F[i][1]+'»: '+(r?'нашёл лишнее':'не нашёл')); }
    console.log('tw-theme: поиск — '+F.length+' проверок прошли');
  }

  // ── поиск — один на все экраны (15.12.2026, образец — окно «Добавить работу» доски) ──
  // twFind(q) → проверка text → true/false. Слова в любом порядке, найтись должны все.
  // Регистр, ё/е, «х × *» между цифрами не важны; слово длиннее 4 букв находится по началу без двух последних букв;
  // неверная раскладка (rjycnhernjh = конструктор); латиница ↔ кириллица через общий «скелет» (Constructor = конструктор).
  // twFind.norm(s) — та же нормализация строки (для своих сравнений и ключей)
  var EN='qwertyuiop[]asdfghjkl;\'zxcvbnm,.`', RU='йцукенгшщзхъфывапролджэячсмитьбюё';
  function fnorm(s){
    return String(s==null?'':s).toLowerCase().replace(/ё/g,'е')
      .replace(/(\d)\s*[хx×*]\s*(?=\d)/g,'$1x').replace(/\s+/g,' ').replace(/^ | $/g,'');
  }
  // раскладка: каждую букву на соседнюю клавишу другой раскладки
  function fswap(w){
    var o='', i, c, k;
    for(i=0;i<w.length;i++){ c=w.charAt(i); k=EN.indexOf(c); if(k>=0) o+=RU.charAt(k); else { k=RU.indexOf(c); o+=k>=0?EN.charAt(k):c; } }
    return o;
  }
  // «скелет» слова латиницей: кириллица → латиница по звуку, у латиницы спорные буквы к одной (c→k, w→v, y→i), двойные → одна
  var CY={'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ж':'zh','з':'z','и':'i','й':'i','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r',
    'с':'s','т':'t','у':'u','ф':'f','х':'h','ц':'ts','ч':'ch','ш':'sh','щ':'sh','ъ':'','ы':'i','ь':'','э':'e','ю':'iu','я':'ia'};
  function fskel(s){
    s=s.replace(/[а-я]/g,function(c){ return CY[c]; });
    s=s.replace(/shch|sch/g,'sh').replace(/tch/g,'ch').replace(/kh/g,'h').replace(/tz/g,'ts').replace(/ph/g,'f').replace(/ck/g,'k')
      .replace(/x/g,'ks').replace(/q/g,'k').replace(/w/g,'v').replace(/c(?!h)/g,'k').replace(/[yj]/g,'i');
    return s.replace(/([a-z])\1+/g,'$1');
  }
  // слово из одной буквы — шум, а цифра — нет: «Дом 2» и «Дом 1» разные детали
  function fkeep(w){ return w.length>1||/\d/.test(w); }
  root.twFind=function(q){
    var raw=fnorm(q).split(' '), toks=[], i;
    for(i=0;i<raw.length;i++){
      // точка и запятая делят слова, кроме дробей и размеров: «18,5», «0.5»
      var ws=raw[i].replace(/[.,;](?!\d)|(^|[^\d])[.,;]/g,'$1 ').split(' '), w=[], j;
      for(j=0;j<ws.length;j++) if(ws[j]&&fkeep(ws[j])) w.push(ws[j]);
      var sw=/[a-zа-я]/.test(raw[i])?fnorm(fswap(raw[i])):'';
      if(w.length||(sw&&fkeep(sw))) toks.push({ w:w, sw:fkeep(sw)?sw:'' });
    }
    var f=function(text){
      if(!toks.length) return true;
      var t=fnorm(text), tok=null, sl=null, sc=null;
      // скелеты считаем, только если понадобились; ищем через письменность: кириллицу — в латинских словах текста, и наоборот
      function skelIn(lat){
        if(lat){ if(sl==null) sl=fskel(t.replace(/[^a-z]+/g,' ')); return sl; }
        if(sc==null) sc=fskel(t.replace(/[^а-я]+/g,' ')); return sc;
      }
      // noSk — без скелета: латинская «каша» из русского слова в чужой раскладке («луно» → keyj → «kei» нашёл бы «хоккей»)
      function has(w,noSk){
        if(t.indexOf(w)>=0) return true;
        if(noSk||w.length<3||!/^([a-z]+|[а-я]+)$/.test(w)) return false;
        var k=fskel(w); return k.length>2&&skelIn(/^[а-я]/.test(w)).indexOf(k)>=0;
      }
      function hit(w,noSk){
        if(w.length===1){ if(tok==null) tok=' '+t.replace(/[^a-zа-я0-9]+/g,' ')+' '; return tok.indexOf(' '+w+' ')>=0; }
        return has(w,noSk)||(w.length>4&&has(w.slice(0,Math.max(4,w.length-2)),noSk));
      }
      for(var a=0;a<toks.length;a++){
        var k=toks[a], ok=k.w.length>0, b;
        for(b=0;b<k.w.length&&ok;b++) ok=hit(k.w[b]);
        if(!ok&&!(k.sw&&hit(k.sw,!/[а-я]/.test(k.sw)))) return false;
      }
      return true;
    };
    f.empty=!toks.length;
    return f;
  };
  root.twFind.norm=fnorm;

  if(typeof document==='undefined'){ demo(); return; }

  var d=document, de=d.documentElement, MODE='auto', TMR=0;
  function qp(n){ var m=new RegExp('[?&]'+n+'=([^&]+)').exec(location.search); return m?decodeURIComponent(m[1]):''; }
  function norm(m){ return (m==='day'||m==='night')?m:'auto'; }

  // шрифт и стили — один раз на страницу
  (function(){
    var ss=d.getElementsByTagName('script'), src='';
    for(var i=ss.length-1;i>=0;i--){ if(/tw-theme\.js/.test(ss[i].src||'')){ src=ss[i].src; break; } }
    var base=src.replace(/[^\/?#]*(\?.*)?$/,''), v=qp('v')||'', has=false, ls=d.getElementsByTagName('link');
    for(var j=0;j<ls.length;j++){ if(/tw-theme\.css/.test(ls[j].href||'')) has=true; }
    var html='<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
      +'<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700&display=swap">';
    if(!has) html+='<link rel="stylesheet" href="'+base+'tw-theme.css'+(v?('?v='+encodeURIComponent(v)+(qp('r')?'-'+qp('r'):'')):'')+'">';
    try{ d.write(html); }catch(e){}
  })();
  if(/[?&]embed=1/.test(location.search)) de.className+=(de.className?' ':'')+'emb';

  function read(){
    // GAS-панель: адрес внутри песочницы пуст, режим кладёт сервер в __TWTHEME__ — он главнее хранилища
    var m=qp('theme')||root.__TWTHEME__||'';
    if(!m){ try{ m=localStorage.getItem('twTheme')||''; }catch(e){} }
    return norm(m);
  }
  function current(){ return MODE==='auto'?autoTheme():MODE; }
  function paintTelegram(){
    try{
      var tg=root.Telegram&&root.Telegram.WebApp; if(!tg||!tg.setHeaderColor) return;
      var c=current()==='night'?'#0F1115':'#F6F7F9';
      tg.setHeaderColor(c); if(tg.setBackgroundColor) tg.setBackgroundColor(c);
    }catch(e){}
  }
  function apply(){
    var t=current();
    if(de.getAttribute('data-theme')!==t){ de.setAttribute('data-theme',t); try{ root.dispatchEvent(new CustomEvent('twtheme',{detail:{theme:t,mode:MODE}})); }catch(e){} }
    paintTelegram();
    if(TMR) clearInterval(TMR); TMR=0;
    if(MODE==='auto') TMR=setInterval(apply, 300000);
  }
  // печать — всегда в дневной палитре: цветные плашки ночной темы (--green-bg, --blue-bg…) на бумаге выходили тёмными пятнами
  root.addEventListener('beforeprint', function(){ if(de.getAttribute('data-theme')==='night') de.setAttribute('data-theme','day'); });
  root.addEventListener('afterprint', function(){ apply(); });
  function broadcast(){
    var fr=d.getElementsByTagName('iframe');
    for(var i=0;i<fr.length;i++){ try{ fr[i].contentWindow.postMessage({tw:'theme',mode:MODE},'*'); }catch(e){} }
  }
  function set(m, persist){
    MODE=norm(m);
    if(persist!==false){ try{ localStorage.setItem('twTheme',MODE); }catch(e){} }
    apply(); broadcast();
  }
  MODE=read(); apply();
  root.addEventListener('message',function(e){ var x=e&&e.data; if(x&&x.tw==='theme') set(x.mode, false); });
  // вернулись во вкладку после долгого перерыва — сразу сверить с солнцем
  d.addEventListener('visibilitychange',function(){ if(!d.hidden && MODE==='auto') apply(); });
  if(d.readyState==='loading') d.addEventListener('DOMContentLoaded', paintTelegram); else paintTelegram();

  // реестр table.adapt не помещается по ширине → карточки (.cards в tw-theme.css); уже 640px работают карточки .mob
  var FIT=0;
  function fitTables(){
    FIT=0; var ts=d.querySelectorAll('table.adapt'), narrow=(root.innerWidth||0)<=640;
    for(var i=0;i<ts.length;i++){ var t=ts[i], p=t.parentElement;
      t.classList.remove('cards');
      if(!narrow && p && t.offsetParent && t.offsetWidth>p.clientWidth+1) t.classList.add('cards'); }
    // главный реестр экрана (.tbl-wrap.fill) — на всю оставшуюся высоту окна; на телефоне прокручивается страница
    var fs=d.querySelectorAll('.tbl-wrap.fill, .tbwrap.fill');
    for(var j=0;j<fs.length;j++){ var f=fs[j]; if(!f.offsetParent) continue;
      var top=f.getBoundingClientRect().top+(root.pageYOffset||0);
      var below=Math.min(120, Math.max(16, Math.round(d.body.getBoundingClientRect().bottom-f.getBoundingClientRect().bottom)));   // что под реестром: поля карточки и страницы (от окна не зависит)
      var mh=narrow?'none':(Math.max(260, (root.innerHeight||0)-top-below)+'px');
      if(f.style.maxHeight!==mh) f.style.maxHeight=mh; }   // то же значение не переписываем — иначе наблюдатель за DOM зациклит пересчёт
    hintButtons();
  }
  // подсказка .note.hint прячется за кнопкой «?» в панели перед ней (нет панели — остаётся видимой)
  function hintButtons(){
    var hs=d.querySelectorAll('.note.hint:not([data-hb])');
    for(var i=0;i<hs.length;i++){ (function(h){
      var tb=h.previousElementSibling; while(tb && !(tb.classList&&tb.classList.contains('toolbar'))) tb=tb.previousElementSibling;
      h.setAttribute('data-hb','1'); if(!tb){ h.classList.add('show'); return; }
      var b=d.createElement('button'); b.type='button'; b.className='sec ib'; b.textContent='?'; b.title='Как пользоваться этим экраном';
      b.onclick=function(){ h.classList.toggle('show'); fitSoon(); };
      var end=tb.querySelector('.end'); if(end) end.insertBefore(b, end.firstChild); else tb.appendChild(b);
    })(hs[i]); }
  }
  function fitSoon(){ if(!FIT) FIT=setTimeout(fitTables, 30); }   // не rAF: в скрытом iframe оболочки он не срабатывает
  root.addEventListener('resize', fitSoon);
  root.addEventListener('message', function(e){ if(e && e.data && e.data.tw==='show') fitSoon(); });
  if(root.MutationObserver) d.addEventListener('DOMContentLoaded', function(){
    new MutationObserver(function(ms){ for(var i=0;i<ms.length;i++){ var m=ms[i]; if(!(m.type==='attributes' && m.target.tagName==='TABLE')) return fitSoon(); } })
      .observe(d.body, { childList:true, subtree:true, attributes:true, attributeFilter:['class','style','hidden'] });
    fitSoon();
  });
  root.twFitTables=fitTables;

  // документ / файл карточкой (07.10.2026, стиль .fcard в tw-theme.css). o: {href, tab (новая вкладка), tag (PDF / ДОГ / СЧ…), title, meta,
  // pills (готовый html), acts (готовый html справа), del (код onclick крестика), delTitle, off (аннулирован — приглушить)}
  function fe(x){ return String(x==null?'':x).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  root.twFileCard=function(o){
    var inner='<span class="fic">'+fe(String(o.tag||'ФАЙЛ').slice(0,4).toUpperCase())+'</span><span class="ftx"><b>'+fe(o.title)+'</b>'
      +(o.meta?'<span class="sm">'+fe(o.meta)+'</span>':'')+(o.pills?'<span>'+o.pills+'</span>':'')+'</span>';
    var main=o.href?'<a class="fmain" href="'+fe(o.href)+'"'+(o.tab?' target="_blank" rel="noopener"':'')+' title="'+(o.tab?'Открыть файл':'Открыть')+'">'+inner+'</a>':'<span class="fmain">'+inner+'</span>';
    return '<div class="fcard'+(o.off?' off':'')+'">'+main+(o.acts?'<span class="facts">'+o.acts+'</span>':'')
      +(o.del?'<button class="fdel" title="'+fe(o.delTitle||'Удалить')+'" aria-label="'+fe(o.delTitle||'Удалить')+'" onclick="'+fe(o.del)+'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>':'')+'</div>';
  };
  // короткий значок по виду документа или расширению файла
  root.twDocTag=function(type, name){
    var m=/\.([a-z0-9]{2,4})$/i.exec(String(name||'')); if(m) return m[1];
    var t=String(type||'');
    return /инвойс|commercial/i.test(t)?'CI':/проформ/i.test(t)?'PI':/ттн/i.test(t)?'ТТН':/(^|\s)тн(\s|$)/i.test(t)?'ТН':/чек/i.test(t)?'ЧЕК':/счёт|счет/i.test(t)?'СЧ':/догов|контракт/i.test(t)?'ДОГ':/акт/i.test(t)?'АКТ':'ДОК';   // «Контракт» содержит «акт» — договоры раньше акта (19.10.2026)
  };

  // суммы — один вид на всех экранах (14.11.2026): «1 234,56», тысячи — неразрывным пробелом, копейки через запятую
  root.twMoney=function(n){ n=Number(n)||0; var p=Math.abs(n).toFixed(2).split('.'); return (n<0?'-':'')+p[0].replace(/\B(?=(\d{3})+(?!\d))/g,'\u00a0')+','+p[1]; };

  // клик мимо окна — закрыть окно (владелец 15.11.2026): нажатие и отпускание на подложке (не выделение текста, начатое в окне);
  // закрываем тем же путём, что кнопка окна — ✕, «Закрыть», «Отмена», «Понятно»; окно без такой кнопки (ждёт решения) не трогаем
  if(root.document && !root.__twBgClose){ root.__twBgClose=true;
    var down=null, isBg=function(t){ return !!(t&&t.classList&&(t.classList.contains('scrim')||t.classList.contains('dlg-bg')||t.classList.contains('modal-bg'))); };
    root.document.addEventListener('mousedown', function(e){ down=e.target; }, true);
    root.document.addEventListener('touchstart', function(e){ down=e.target; }, { capture:true, passive:true });
    root.document.addEventListener('click', function(e){
      var t=e.target; if(!isBg(t)||t!==down) return;
      if(t.getAttribute('onclick')||t.onclick) return;   // страница закрывает по подложке сама
      var x=t.querySelector('.x, [data-close], button.close');
      if(!x){ var bs=t.querySelectorAll('button, a.btn'); for(var i=bs.length-1;i>=0;i--){ if(/^(✕|×|Закрыть|Отмена|Понятно)$/.test((bs[i].textContent||'').trim())){ x=bs[i]; break; } } }
      if(x) x.click();
    });
  }

  // подсказки <input list="…"> (материалы, комплектующие, поставщики) — тем же поиском twFind, а не браузерным (15.12.2026):
  // при первом касании поле отдаёт свой datalist нам (list → data-twlist), список рисуем сами под полем
  if(root.document && !root.__twDl){ root.__twDl=true;
    var DL={ inp:null, box:null, items:[], sel:-1, quiet:false };
    var dlEsc=function(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); };
    var dlOf=function(t){
      if(!t||t.tagName!=='INPUT') return null;
      if(t.getAttribute('list')){ t.setAttribute('data-twlist', t.getAttribute('list')); t.removeAttribute('list'); t.setAttribute('autocomplete','off'); }
      return t.getAttribute('data-twlist') ? t : null;
    };
    var dlHide=function(){ if(DL.box) DL.box.style.display='none'; DL.inp=null; DL.items=[]; DL.sel=-1; };
    var dlDraw=function(inp){
      var dl=root.document.getElementById(inp.getAttribute('data-twlist')); if(!dl){ dlHide(); return; }
      // ищем по самому значению: в подписи цена и единица («лист · 180 ₽») — «18» цеплялось бы за цену
      var fit=root.twFind(inp.value), os=dl.getElementsByTagName('option'), it=[], i;
      for(i=0;i<os.length&&it.length<60;i++){ var v=os[i].value, l=os[i].label!==v?os[i].label:''; if(v&&v!==inp.value&&fit(v)) it.push({ v:v, l:l }); }
      if(!DL.box){
        DL.box=root.document.createElement('div'); DL.box.className='tw-dl'; DL.box.style.position='fixed'; DL.box.style.zIndex='10000'; DL.box.style.overflow='auto';
        DL.box.addEventListener('mousedown', function(e){ e.preventDefault(); var t=e.target; while(t&&t!==DL.box&&!t.getAttribute('data-i')) t=t.parentNode; if(t&&t!==DL.box) dlPick(+t.getAttribute('data-i')); });
        root.document.body.appendChild(DL.box);
      }
      DL.inp=inp; DL.items=it; DL.sel=-1;
      if(!it.length){ DL.box.style.display='none'; return; }
      DL.box.innerHTML=it.map(function(x,k){ return '<div class="cb-li" data-i="'+k+'"><span class="cb-lt">'+dlEsc(x.v)+(x.l?'<i>'+dlEsc(x.l)+'</i>':'')+'</span></div>'; }).join('');
      // под полем, а если внизу тесно (клавиатура телефона) — над ним
      var r=inp.getBoundingClientRect(), H=root.innerHeight||600, below=H-r.bottom, up=below<180&&r.top>below, s=DL.box.style;
      s.display='block'; s.left=Math.max(4,r.left)+'px'; s.width=Math.max(r.width,220)+'px';
      s.maxHeight=Math.max(120,Math.min(320,(up?r.top:below)-12))+'px';
      s.top=up?'':(r.bottom+2)+'px'; s.bottom=up?(H-r.top+2)+'px':'';
    };
    var dlMark=function(){ var c=DL.box.childNodes; for(var i=0;i<c.length;i++) c[i].className='cb-li'+(i===DL.sel?' sel':''); if(c[DL.sel]&&c[DL.sel].scrollIntoView) c[DL.sel].scrollIntoView({ block:'nearest' }); };
    var dlPick=function(k){
      var x=DL.items[k], inp=DL.inp; if(!x||!inp) return; dlHide(); inp.value=x.v;
      // как при выборе из браузерного списка: input и change — страница сохраняет и пересчитывает
      DL.quiet=true; ['input','change'].forEach(function(n){ var ev=root.document.createEvent('Event'); ev.initEvent(n,true,true); inp.dispatchEvent(ev); }); DL.quiet=false;
    };
    root.document.addEventListener('focusin', function(e){ var t=dlOf(e.target); if(t) dlDraw(t); });
    root.document.addEventListener('input', function(e){ if(DL.quiet) return; var t=dlOf(e.target); if(t) dlDraw(t); });
    root.document.addEventListener('focusout', function(e){ if(e.target===DL.inp) dlHide(); });
    root.document.addEventListener('scroll', function(e){ if(DL.inp&&e.target!==DL.box) dlHide(); }, true);
    root.document.addEventListener('keydown', function(e){
      if(!DL.inp||e.target!==DL.inp||!DL.items.length) return;
      var k=e.key;
      if(k==='ArrowDown'||k==='ArrowUp'){ e.preventDefault(); e.stopPropagation(); DL.sel=Math.max(-1,Math.min(DL.items.length-1,DL.sel+(k==='ArrowDown'?1:-1))); dlMark(); }
      else if(k==='Enter'&&DL.sel>=0){ e.preventDefault(); e.stopPropagation(); dlPick(DL.sel); }
      else if(k==='Escape'){ e.stopPropagation(); dlHide(); }
    }, true);
  }

  root.twTheme={ get:function(){ return MODE; }, set:set, now:current, sun:sun, text:nowText, icon:icon };
})(typeof window!=='undefined'?window:this);
