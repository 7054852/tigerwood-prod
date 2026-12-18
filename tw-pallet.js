// Палета: считает сервер (prohub src/newcalc/pallet.ts), здесь только рисуем.
// Два варианта рядом в одном масштабе — видно, насколько груз шире поддона.
// Общий файл для «Расчёта нового изделия» и карточки товара.
(function(){
  var st=document.createElement('style');
  st.textContent='.pals{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:var(--s-3)}'
    +'.palc{background:var(--card);border:1px solid var(--line);border-radius:var(--r-card);padding:var(--s-3);min-width:0}'
    +'.palc .pn{font:var(--t-heading);margin:2px 0}.palc .ps{font:var(--t-small);color:var(--muted)}.palc svg{width:100%;height:auto;display:block;margin-top:var(--s-2);max-height:320px}'
    +'.palw{fill:#D8CDBB;stroke:#9A8A6E}.pbx{fill:#E9CFA6;stroke:#8A6A3B}.pst{fill:#C79A5B;stroke:#6F5330}.pout{fill:none;stroke:var(--accent);stroke-dasharray:26 16}'
    +'.palc text{font-size:54px;fill:var(--muted)}.palc text.pl{fill:var(--accent-text)}.palc line{stroke:var(--muted)}';
  document.head.appendChild(st);
  function rows(n){ return n%10===1&&n%100!==11?'ряд':n%10>1&&n%10<5&&(n%100<10||n%100>20)?'ряда':'рядов'; }
  function svg(v){ var x0=1e9,y0=1e9,x1=-1e9,y1=-1e9, h='', i, r;
    for(i=0;i<5;i++) h+='<rect class="palw" stroke-width="4" x="0" y="'+(i*170)+'" width="1200" height="120"/>';
    for(i=0;i<v.rects.length;i++){ r=v.rects[i]; x0=Math.min(x0,r[0]); y0=Math.min(y0,r[1]); x1=Math.max(x1,r[0]+r[2]); y1=Math.max(y1,r[1]+r[3]); h+='<rect class="'+(r[4]?'pst':'pbx')+'" stroke-width="5" x="'+r[0]+'" y="'+r[1]+'" width="'+r[2]+'" height="'+r[3]+'"/>'; }
    h+='<rect class="pout" stroke-width="9" x="0" y="0" width="1200" height="800"/><text class="pl" x="0" y="-125">поддон 1200 × 800</text>';
    if(v.rects.length){ var by=Math.max(800,y1)+70, bx=Math.max(1200,x1)+70;
      h+='<line stroke-width="4" x1="'+x0+'" x2="'+x1+'" y1="'+by+'" y2="'+by+'"/><line stroke-width="4" x1="'+x0+'" x2="'+x0+'" y1="'+(by-22)+'" y2="'+(by+22)+'"/><line stroke-width="4" x1="'+x1+'" x2="'+x1+'" y1="'+(by-22)+'" y2="'+(by+22)+'"/><text text-anchor="middle" x="'+((x0+x1)/2)+'" y="'+(by+66)+'">'+v.L+' мм</text>'
        +'<line stroke-width="4" x1="'+bx+'" x2="'+bx+'" y1="'+y0+'" y2="'+y1+'"/><line stroke-width="4" x1="'+(bx-22)+'" x2="'+(bx+22)+'" y1="'+y0+'" y2="'+y0+'"/><line stroke-width="4" x1="'+(bx-22)+'" x2="'+(bx+22)+'" y1="'+y1+'" y2="'+y1+'"/><text text-anchor="middle" transform="translate('+(bx+62)+','+((y0+y1)/2)+') rotate(90)">'+v.W+' мм</text>'; }
    return '<svg viewBox="-130 -200 1640 1280" role="img" aria-label="Раскладка коробок на поддоне, вид сверху">'+h+'</svg>'; }
  // P — ответ сервера { out, gross, vars }: две карточки «Без свеса» и «Со свесом до 10 см»
  window.twPalletCards=function(P){ return '<div class="pals">'+P.vars.map(function(v){
    return '<div class="palc"><b>'+(v.over?'Со свесом до 10 см':'Без свеса')+'</b>'+(v.n?'<div class="pn">'+v.n+' шт'+(v.kg?' · '+v.kg+' кг':'')+'</div><div class="ps">'+(v.stand?v.flat+' плашмя + '+v.stand+' стоя':v.per+' в ряду × '+v.rows+' '+rows(v.rows))+' · высота '+(v.high/1000).toFixed(2).replace('.',',')+' м'+(v.cut?' · меньше, чтобы уложиться в 1 т':'')+(v.kg?'':' · вес коробки не задан')+'</div>':'<div class="pn">не помещается</div>')+svg(v)+'</div>'; }).join('')+'</div>'; };
})();
