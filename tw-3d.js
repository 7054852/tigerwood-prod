/* Окно «3D» в «Расчёте нового изделия» (владелец 17.12.2026). Детали — слоями из тех же контуров, что идут на раскладку: пазы настоящей глубины.
   Расстановку (data.asm) присылает сервер (vapi newcalc3d); её нет — детали лежат рядом. three.js подгружается только при открытии. ES5. */
(function(){
var LIB=[['https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js','sha384-CI3ELBVUz9XQO+97x6nwMDPosPR5XvsxW2ua7N1Xeygeh1IxtgqtCkGfQY9WWdHu'],['https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js','sha384-wagZhIFgY4hD+7awjQjR4e2E294y6J2HSnd8eTNc15ZubTeQeVRZwhQJ+W6hnBsf']];
function libs(ok,no,i){ i=i||0; if(i===LIB.length||(window.THREE&&THREE.OrbitControls)) return ok(); var s=document.createElement('script'); s.src=LIB[i][0]; s.integrity=LIB[i][1]; s.crossOrigin='anonymous'; s.onload=function(){ libs(ok,no,i+1); }; s.onerror=no; document.head.appendChild(s); }
// цвет краски по её номеру (у BusyKids после номера стоит название), иначе по слову; на экране он примерный
var HEX={'331C':'#A7E6D7','563C':'#6BBBAE','7457C':'#B8DDE1','7458C':'#71B2C9','7402C':'#ECD898','TW1023':'#F0CA00','338C':'#6ECEB2','3028':'#CC2C24','1365C':'#FFB549','5513C':'#CEDDDF','510C':'#EBBECB','CG3C':'#C8C9C7','CG1C':'#D9D9D6','CG4C':'#BBBCBC','5503C':'#94B7BB','508C':'#E1A2B3','CG7C':'#97999B','5155C':'#C9B1C9','5165C':'#D9C8D8','9004':'#2B2B2C',
 'BRIGHT-1':'#CB2C3A','BRIGHT-2':'#E99900','BRIGHT-3':'#EDD535','BRIGHT-4':'#75C6A9','BRIGHT-5':'#6796AE','BRIGHT-6':'#00539C','BRIGHT-8':'#DCD484','MINT-1':'#ABB5B7','MINT-3':'#81ACB4','MINT-5':'#8BD8CA','MINT-6':'#B0D8C6','MINT-7':'#88ACB3','PASTEL-1':'#E7BCCD','PASTEL-3':'#BBAFC0','PASTEL-4':'#9C8599'},
 WORD=[['бел','#F5F5F1'],['бирюз','#A7E6D7'],['голуб','#8FC3DB'],['желт','#F0CA4A'],['зелен','#5DAF74'],['красн','#CC2C24'],['оранж','#FFA64A'],['розов','#E1A2B3'],['сер','#B9BBBD'],['син','#2B62A8'],['фиолет','#8D6FA8'],['черн','#2B2B2C']];
function hex(n){ var s=String(n||''), k, i, l=s.toLowerCase().replace(/ё/g,'е'); for(k in HEX) if(new RegExp('(^|[ ])'+k+'([ ]|$)','i').test(s)) return HEX[k]; for(i=0;i<WORD.length;i++) if(l.indexOf(WORD[i][0])>=0) return WORD[i][1]; return '#d8d8d4'; }
// МДФ: торец, фаска и дно паза — бурая плита; пласть у ламинированного — цвет плёнки из названия листа, у обычного та же плита. Не МДФ — пусто, лист рисуется фанерой
var RAW='#9a8268'; function mdf(m){ return !/мдф/i.test(m||'')?null:{raw:RAW,face:/ламин/i.test(m)?hex(m):RAW}; }
function mk(tag,css,txt){ var e=document.createElement(tag); if(css) e.style.cssText=css; if(txt!=null) e.textContent=txt; return e; }

window.tw3d=function(r){ var wait=mk('div','position:fixed;inset:0;z-index:60;background:var(--bg);display:flex;align-items:center;justify-content:center;color:var(--muted)','Открываю модель…'); document.body.appendChild(wait);
  function shut(){ if(wait.parentNode) wait.parentNode.removeChild(wait); }
  libs(function(){ shut(); try{ show(r); }catch(e){ if(window.console) console.error(e); say('3D не открылось: этот браузер не умеет показывать объёмные модели','bad'); } },function(){ shut(); say('3D не открылось: не загрузилась библиотека. Проверьте интернет и нажмите ещё раз','bad'); }); };

/** Укладка в коробку (data.pack) → тот же вид, что у сборки: вкладыши и пакет становятся обычными плоскими деталями. */
function packed(r){ var ps=r.parts.slice(), inst=r.pack.inst.slice(); r.pack.fill.forEach(function(x,i){ var a=[1e9,1e9,-1e9,-1e9]; x.r[0].forEach(function(q){ a=[Math.min(a[0],q[0]),Math.min(a[1],q[1]),Math.max(a[2],q[0]),Math.max(a[3],q[1])]; });
    ps.push({id:'fill'+i,name:x.name,qty:1,kind:x.kind,T:x.h,L:a[2]-a[0],B:a[3]-a[1],lay:[{a:0,b:x.h,g:[x.r]}]}); inst.push({id:'fill'+i,f:x.f,ex:x.ex}); });
  return {name:r.name,parts:ps,asm:{inst:inst},stale:r.packStale,box:r.pack.box}; }
function show(src,pk,lk){ var r=pk?packed(src):src, T=THREE, rn=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true}), by={}, i; r.parts.forEach(function(p){ by[p.id]=p; });
  var asm=r.asm||flat(r.parts), N=1; asm.inst.forEach(function(x){ N=Math.max(N,x.f.length); });
  // ─── окно ───
  var box=mk('div','position:fixed;inset:0;z-index:60;background:var(--bg);overflow:hidden'), was=document.body.style.overflow; box.setAttribute('role','dialog'); box.setAttribute('aria-label','3D: '+r.name); document.body.style.overflow='hidden'; document.body.appendChild(box);
  rn.domElement.style.cssText='display:block;touch-action:none;outline:none'; box.appendChild(rn.domElement);
  var card='background:var(--card);border:1px solid var(--line);border-radius:var(--r-card);', head=mk('div',card+'position:absolute;left:12px;top:12px;max-width:min(420px,calc(100% - 92px));padding:var(--s-2) var(--s-3)'), ttl=mk('div','font:var(--t-strong);overflow-wrap:anywhere',r.name), inf=mk('div','font:var(--t-small);color:var(--muted);min-height:36px'); head.appendChild(ttl);
  if(src.pack){ var sw=mk('div','display:flex;gap:var(--s-2);margin:var(--s-2) 0'); head.appendChild(sw); [['Изделие',false],['В коробке',true]].forEach(function(v){ var b=mk('button','margin:0',v[0]); b.className=v[1]===!!pk?'sm':'sec sm'; b.setAttribute('aria-pressed',String(v[1]===!!pk)); b.onclick=function(){ if(v[1]!==!!pk){ close(); show(src,v[1],cur); } }; sw.appendChild(b); }); }
  head.appendChild(inf); box.appendChild(head);
  var x=mk('button','position:absolute;right:12px;top:12px;margin:0;width:44px;min-height:44px;padding:0','×'); x.className='sec'; x.title='Закрыть'; x.setAttribute('aria-label','Закрыть 3D'); x.onclick=close; box.appendChild(x);
  var dock=mk('div',card+'position:absolute;left:50%;bottom:12px;transform:translateX(-50%);width:min(640px,calc(100% - 24px));box-sizing:border-box;padding:var(--s-3);display:flex;flex-wrap:wrap;gap:var(--s-2) var(--s-3);align-items:center'); box.appendChild(dock);
  function slider(t,fn){ var l=mk('label','flex:1 1 210px;display:flex;align-items:center;gap:var(--s-2);font:var(--t-small);color:var(--muted);margin:0',t), s=mk('input','flex:1;min-width:0;margin:0;padding:0;border:0;background:none;min-height:32px;accent-color:var(--accent)'); s.type='range'; s.min=0; s.max=1000; s.value=0; s.oninput=function(){ fn(s.value/1000); }; l.appendChild(s); dock.appendChild(l); return s; }
  function btn(t,fn,to){ var b=mk('button','margin:0',t); b.className='sec sm'; b.onclick=fn; (to||dock).appendChild(b); return b; }
  var play=null, mv=null, names=asm.move||['Сложить','Разложить']; if(N>1){ play=btn(names[0],function(){ run={to:fold>0.5?0:1}; }); mv=slider('Движение',function(v){ run=null; fold=v; pose(); }); }
  if(r.asm) slider(pk?'Растянуть':'Разобрать',function(v){ exp=v; pose(); });
  var vs=mk('div','display:flex;gap:var(--s-2)'); dock.appendChild(vs);
  (pk?[['Объём',[-0.3,0.8,0.62]],['Сверху',[0,1,0.01]],['Сбоку',[0,0.04,1]]]:[['Объём',[0.74,0.42,-0.66]],['Сбоку',[0,0.04,-1]],['Спереди',[1,0.06,0]]]).forEach(function(v){ btn(v[0],function(){ look(v[1]); },vs); });

  // ─── сцена ───
  rn.setPixelRatio(Math.min(2,window.devicePixelRatio||1)); rn.outputEncoding=T.sRGBEncoding; rn.shadowMap.enabled=true; rn.shadowMap.type=T.PCFSoftShadowMap;
  var sc=new T.Scene(), cam=new T.PerspectiveCamera(32,1,10,40000), oc=new T.OrbitControls(cam,rn.domElement); oc.enableDamping=true; oc.dampingFactor=0.12; oc.maxPolarAngle=Math.PI*0.52;
  // колесо и щипок двигают камеру сразу, внутри самого обработчика: без этой строки кадр после них не рисовался и приближение «зависало» до следующего движения мыши
  oc.addEventListener('change',function(){ dirty=1; });
  sc.add(new T.HemisphereLight(0xffffff,0xb9aa98,0.72)); var sun=new T.DirectionalLight(0xfff4e4,0.78), fill=new T.DirectionalLight(0xdfe8ff,0.28); sun.castShadow=true; sun.shadow.mapSize.set(2048,2048); sun.shadow.bias=-0.0006; sun.shadow.normalBias=1.2; fill.position.set(-900,600,1200); sc.add(sun); sc.add(sun.target); sc.add(fill);
  var seed=7; function rnd(){ seed=(seed*16807)%2147483647; return seed/2147483647; }
  function tex(w,h,draw){ var c=document.createElement('canvas'); c.width=w; c.height=h; draw(c.getContext('2d')); var t=new T.CanvasTexture(c); t.wrapS=t.wrapT=T.RepeatWrapping; t.encoding=T.sRGBEncoding; t.anisotropy=8; return t; }
  var face=tex(1024,512,function(g){ g.fillStyle='#e6cda4'; g.fillRect(0,0,1024,512); for(var i=0;i<230;i++){ var y=rnd()*512, a=rnd()*7, q=rnd()*6.28, k; g.strokeStyle='rgba('+(rnd()<0.5?'176,134,84':'244,226,194')+','+(0.06+rnd()*0.15)+')'; g.lineWidth=0.6+rnd()*2.2; g.beginPath(); for(k=0;k<=1024;k+=32) g[k?'lineTo':'moveTo'](k,y+Math.sin(k/1024*6.2832+q)*a); g.stroke(); } });
  var faceY=face.clone(); faceY.needsUpdate=true; faceY.rotation=Math.PI/2;
  var ply=tex(64,256,function(g){ for(var i=0;i<13;i++){ g.fillStyle=i%2?'#b98f5c':'#e8d0a8'; g.fillRect(0,i*256/13,64,256/13+1); } });
  var rod=tex(256,64,function(g){ g.fillStyle='#ecd8b6'; g.fillRect(0,0,256,64); for(var i=0;i<70;i++){ g.strokeStyle='rgba(176,134,84,'+(0.05+rnd()*0.16)+')'; g.beginPath(); var y=rnd()*256; g.moveTo(y,0); g.lineTo(y,64); g.stroke(); } });
  // v — деталь под лаком или маслом: дерево чуть темнее и с блеском, так покрытое отличается от шлифованного
  function mat(map,c,v){ var m=new T.MeshStandardMaterial(c?{color:new T.Color(c).convertSRGBToLinear(),roughness:0.55}:{map:map,roughness:v?0.4:0.62}); if(v&&!c) m.color=new T.Color('#f9ebd2').convertSRGBToLinear(); return m; }
  var cache={};
  function geos(p){ if(cache[p.id]) return cache[p.id]; var out=[], g;
    if(p.kind==='stick'){ if(p.D>0&&p.L>0){ g=new T.CylinderGeometry(p.D/2,p.D/2,p.L,32); g.rotateZ(-Math.PI/2); g.translate(p.L/2,0,0); out.push(g); } }
    else (p.lay||[]).forEach(function(l){ l.g.forEach(function(rs){ var v=function(q){ return new T.Vector2(q[0],q[1]); }, sh=new T.Shape(rs[0].map(v)); rs.slice(1).forEach(function(h){ sh.holes.push(new T.Path(h.map(v))); });
      // скруглённые кромки (p.edge, мм) — только у детали без пазов: один слой на всю толщину; контур остаётся в размере, сужаются пласти
      var er=p.edge>0&&p.lay.length===1&&l.g.length===1?Math.min(p.edge,(l.b-l.a)/2-0.5):0;
      var e=new T.ExtrudeGeometry(sh,er>0?{depth:l.b-l.a-2*er,bevelEnabled:true,bevelThickness:er,bevelSize:er,bevelOffset:-er,bevelSegments:6,curveSegments:1}:{depth:l.b-l.a,bevelEnabled:false,curveSegments:1}), P=e.attributes.position, n=e.attributes.normal, u=e.attributes.uv, i; e.translate(0,0,l.a+er);
      // у скруглённой кромки нормаль смотрит и вверх — пласть отличаем по номеру вершины: крышки идут первыми
      var caps=er>0?e.groups[0].count:0;
      for(i=0;i<P.count;i++) if(er>0?i<caps:Math.abs(n.getZ(i))>0.5) u.setXY(i,P.getX(i)/420,P.getY(i)/210); else u.setXY(i,(P.getX(i)+P.getY(i))/60,P.getZ(i)/(p.T||18)); out.push(e); }); });
    // крышки слоя: у наружных пластей материал 0, у дна паза свой — 2 (первая половина крышек нижняя, вторая верхняя)
    if(p.kind==='sheet') (p.lay||[]).reduce(function(i,l){ l.g.forEach(function(){ var e=out[i++], n=e.groups[0].count, all=e.attributes.position.count; e.clearGroups(); e.addGroup(0,n/2,l.a<0.01?0:2); e.addGroup(n/2,n/2,l.b>p.T-0.01?0:2); e.addGroup(n,all-n,1); }); return i; },0);
    return cache[p.id]=out; }
  // ─── крепёж: форма и размер из названия («Конфирмат 7x50», «Шкант 8x30»). Ось — z: наружный торец в нуле, вкручен в сторону +z ───
  var steel=mat(null,'#c3c8cd'), hole=mat(null,'#33373c'), thr=tex(8,64,function(g){ g.fillStyle='#b4babf'; g.fillRect(0,0,8,64); g.fillStyle='#6f767d'; g.fillRect(0,36,8,28); }); steel.metalness=0.45; steel.roughness=0.35;
  function hwParts(name){ var m=/(\d+(?:[.,]\d+)?)\s*[xх×*]\s*(\d+)(?:\s*[xх×*]\s*(\d+))?/i.exec(name), a=m?parseFloat(m[1].replace(',','.')):6, L=m?+(m[3]||m[2]):12, out=[];
    function cyl(r1,r2,z0,z1,w,seg){ var g=new T.CylinderGeometry(r2,r1,z1-z0,seg||28); g.rotateX(Math.PI/2); g.translate(0,0,(z0+z1)/2); out.push([g,w||'s']); }
    function screw(r,z0,z1){ var g=new T.CylinderGeometry(r,r,z1-z0,28), u=g.attributes.uv, i; for(i=0;i<u.count;i++) u.setY(i,u.getY(i)*(z1-z0)/1.6); g.rotateX(Math.PI/2); g.translate(0,0,(z0+z1)/2); out.push([g,'t']); }
    function hex(z,r){ cyl(r,r,z-0.15,z+0.3,'h',6); }
    if(/шкант/i.test(name)){ cyl(a/2-1,a/2,0,1.5,'w'); cyl(a/2,a/2,1.5,L-1.5,'w'); cyl(a/2,a/2-1,L-1.5,L,'w'); }
    else if(/конфирмат/i.test(name)){ cyl(5,5,-0.6,0.8); cyl(5,3.4,0.8,4); cyl(3.1,3.1,4,12); screw(a/2-0.4,12,L-5); cyl(a/2-0.4,1.2,L-5,L); hex(-0.6,2.3); }
    else if(/rampa|рампа/i.test(name)){ var R=m?+m[2]/2:5, s=new T.Shape(), p=new T.Path(); s.absarc(0,0,R,0,Math.PI*2); p.absarc(0,0,a/2-0.4,0,Math.PI*2); s.holes.push(p); var e=new T.ExtrudeGeometry(s,{depth:L,bevelEnabled:false,curveSegments:24}), u=e.attributes.uv, P=e.attributes.position, i; e.translate(0,0,-0.3); for(i=0;i<P.count;i++) u.setXY(i,0,P.getZ(i)/1.8); out.push([e,'s','t']); }
    else if(/ericson|эриксон/i.test(name)){ cyl(7,8,-1.4,0); cyl(3.9,3.9,0,12); hex(-1.4,2.3); }
    else if(/установочн/i.test(name)){ screw(a/2,0,L); hex(0,1.7); }
    else if(/гайк/i.test(name)) cyl(a*0.9,a*0.9,0,a*0.8,'s',6);
    else { cyl(a*0.8,a*0.88,-a*0.55,0); screw(a/2,0,L); hex(-a*0.55,a*0.38); }
    return out; }
  // готовая модель крепежа с сервера (newcalc/hwShape.ts): тела cyl и box; та же ось z, что у hwParts
  function hwPrims(ps){ var out=[]; ps.forEach(function(q){ var g, k=q.k||'s', u, i;
    if(q.t==='box'){ g=new T.BoxGeometry(q.s[0],q.s[1],q.s[2]); g.translate(q.p[0],q.p[1],q.p[2]); out.push([g,k]); return; }
    var h=q.h, seg=q.seg||28, r2=q.r2==null?q.r:q.r2;
    if(q['in']){ var s=new T.Shape(), p=new T.Path(), j; if(seg<=12){ for(j=0;j<seg;j++) s[j?'lineTo':'moveTo'](q.r*Math.cos(j*2*Math.PI/seg),q.r*Math.sin(j*2*Math.PI/seg)); s.closePath(); } else s.absarc(0,0,q.r,0,Math.PI*2);
      p.absarc(0,0,q['in'],0,Math.PI*2); s.holes.push(p); g=new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:false,curveSegments:24}); if(k==='t'){ u=g.attributes.uv; var P=g.attributes.position; for(i=0;i<P.count;i++) u.setXY(i,0,P.getZ(i)/1.8); } }
    else { g=new T.CylinderGeometry(r2,q.r,h,seg); if(k==='t'){ u=g.attributes.uv; for(i=0;i<u.count;i++) u.setY(i,u.getY(i)*h/1.6); } g.rotateX(Math.PI/2); g.translate(0,0,h/2); }
    if(q.d) g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(q.d[0],q.d[1],q.d[2]).normalize())));
    if(q.p) g.translate(q.p[0],q.p[1],q.p[2]); out.push([g,k]); }); return out; }
  // краска по цветам: штуки идут в том порядке, в каком цвета записаны в детали
  // расцветки (looks): первая — покрытие самих деталей, дальше варианты; у детали из варианта своё покрытие и цвета
  var LK=src.looks&&src.looks.length?[{name:src.look||'Основной',parts:{}}].concat(src.looks):[], cur=Math.min(lk||0,Math.max(0,LK.length-1));
  function coated(p,i){ return LK.length&&LK[i].parts[p.id]||p; }
  function named(){ ttl.textContent=r.name+(LK.length?' · '+LK[cur].name:''); } named();
  var used={}; function paint(p0){ var p=coated(p0,cur), k=used[p0.id]=(used[p0.id]||0)+1, j, c=p.colours||[]; if(p.coat!=='paint'&&p.coat!=='paint1') return ''; for(j=0;j<c.length;j++){ k-=c[j].qty; if(k<=0) return hex(c[j].name); } return c.length?'#d8d8d4':''; }
  function skin(p){ var c=paint(p), w=c?null:mdf(p.mat), pl=p.B>p.L?faceY:face, o=coated(p,cur), v=o.coat==='lak'||o.coat==='oil';
    return p.kind==='card'||p.kind==='bag'?mat(null,p.kind==='bag'?'#e59a4c':'#8fa9d6'):p.kind==='stick'?mat(rod,c,v):w?[mat(null,w.face),mat(null,w.raw),mat(null,w.raw)]:[mat(pl,c,v),mat(ply,c,v),mat(pl,c,v)]; }
  var grp=[]; asm.inst.forEach(function(s){ var p=by[s.id]; if(!p) return; var g=new T.Group(), m=skin(p); geos(p).forEach(function(q){ var k=new T.Mesh(q,m); k.castShadow=k.receiveShadow=!pk; g.add(k); }); g.userData={p:p,f:s.f,ex:s.ex}; sc.add(g); grp.push(g); s.g=g; });
  var hws=[], hn={}, hp={}; (asm.hw||[]).forEach(function(h){ hn[h.name]=(hn[h.name]||0)+1; });
  (asm.hw||[]).forEach(function(h){ var o=asm.inst[h.of], g=new T.Group(); if(!o||!o.g) return; var d=new T.Vector3(h.d[0],h.d[1],h.d[2]).normalize(), m={s:steel.clone(),t:new T.MeshStandardMaterial({map:thr,metalness:0.45,roughness:0.4}),h:hole.clone(),w:mat(rod),y:mat(null,'#d8c47e'),b:mat(null,'#2b2c2e'),p:mat(null,'#a3a8ad')}, hm=r.hwModels||{}; m.y.metalness=0.4; m.y.roughness=0.4;
    (hp[h.name]=hp[h.name]||(hm[h.name]?hwPrims(hm[h.name]):hwParts(h.name))).forEach(function(q){ var k=new T.Mesh(q[0],q[2]?[m[q[1]],m[q[2]]]:m[q[1]]); k.castShadow=k.receiveShadow=true; g.add(k); });
    g.userData={p:{name:h.name,kind:'hw',qty:hn[h.name]},of:o.g,at:new T.Vector3(h.p[0],h.p[1],h.p[2]),out:d.clone().multiplyScalar(-(h.ex==null?60:h.ex)),q:new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),d)}; sc.add(g); hws.push(g); });

  // стенки коробки полупрозрачные: видно, что лежит внутри
  if(pk) (function(){ var b=r.box, t=4, m=new T.MeshStandardMaterial({color:new T.Color('#b98a52').convertSRGBToLinear(),roughness:0.9,transparent:true,opacity:0.32,depthWrite:false}), dno=m.clone(); dno.opacity=0.9;
    [[b.L+2*t,t,b.W+2*t,b.L/2,-t/2,-b.W/2],[b.L+2*t,b.H,t,b.L/2,b.H/2,t/2],[b.L+2*t,b.H,t,b.L/2,b.H/2,-b.W-t/2],[t,b.H,b.W,-t/2,b.H/2,-b.W/2],[t,b.H,b.W,b.L+t/2,b.H/2,-b.W/2]].forEach(function(q,i){ var k=new T.Mesh(new T.BoxGeometry(q[0],q[1],q[2]),i?m:dno); k.position.set(q[3],q[4],q[5]); k.receiveShadow=!i; sc.add(k); }); })();

  // квадратик расцветки: полоски её красок; красок нет — тон дерева (под лаком темнее)
  var sws=[]; if(LK.length){ var sw2=mk('div','display:flex;gap:var(--s-2);align-items:center;flex-wrap:wrap'); sw2.setAttribute('role','group'); sw2.setAttribute('aria-label','Расцветка'); dock.appendChild(sw2);
    LK.forEach(function(l,i){ var cs=[], seen={}, wood='';
      src.parts.forEach(function(p){ var o=coated(p,i), w=mdf(p.mat); if(o.coat==='paint'||o.coat==='paint1') (o.colours||[]).forEach(function(x){ var c=hex(x.name); if(x.name&&!seen[c]){ seen[c]=1; cs.push(c); } }); else if(!wood) wood=w?w.face:o.coat==='lak'||o.coat==='oil'?'#d9b77f':'#ecd8b6'; });
      if(!cs.length) cs=[wood||'#ecd8b6']; cs=cs.slice(0,8);
      var b=mk('button','margin:0;padding:0;width:40px;min-width:40px;min-height:40px;border:1px solid var(--line);border-radius:10px;background:linear-gradient(90deg,'+cs.map(function(c,j){ return c+' '+(j*100/cs.length)+'% '+((j+1)*100/cs.length)+'%'; }).join(',')+')');
      b.title=l.name; b.setAttribute('aria-label','Расцветка: '+l.name); b.onclick=function(){ dress(i); }; sw2.appendChild(b); sws.push(b); }); }
  function marks(){ sws.forEach(function(b,j){ b.setAttribute('aria-pressed',String(j===cur)); b.style.outline=j===cur?'2px solid var(--accent)':'none'; b.style.outlineOffset='2px'; }); } marks();
  // сменить расцветку: материалы деталей ставятся заново, штуки одного вида получают цвета в прежнем порядке
  function dress(i){ cur=i; used={}; grp.forEach(function(g){ var old=g.children[0]&&g.children[0].material, m=skin(g.userData.p); g.children.forEach(function(k){ k.material=m; }); [].concat(old||[]).forEach(function(x){ x.dispose(); }); }); named(); marks(); choose(sel); }

  // ─── положение ───
  var fold=0, exp=0, run=null, dirty=1, A=new T.Quaternion(), B=new T.Quaternion();
  function pose(){ grp.forEach(function(g){ var f=g.userData.f, t=fold*(f.length-1), a=Math.min(f.length-1,Math.floor(t)), b=Math.min(f.length-1,a+1), k=t-a, u=f[a], w=f[b], e=g.userData.ex||[0,0,0];
      g.position.set(u[0]+(w[0]-u[0])*k+e[0]*exp,u[1]+(w[1]-u[1])*k+e[1]*exp,u[2]+(w[2]-u[2])*k+e[2]*exp); A.set(u[3],u[4],u[5],u[6]).normalize(); B.set(w[3],w[4],w[5],w[6]).normalize(); g.quaternion.copy(A).slerp(B,k); });
    hws.forEach(function(g){ var u=g.userData; g.position.copy(u.out).multiplyScalar(exp).add(u.at).applyQuaternion(u.of.quaternion).add(u.of.position); g.quaternion.copy(u.of.quaternion).multiply(u.q); });
    if(play){ play.textContent=names[fold>0.5?1:0]; } dirty=1; }
  function size(list){ var b=new T.Box3(), v=new T.Vector3(); (list||grp).forEach(function(g){ g.updateMatrixWorld(true); g.children.forEach(function(k){ var P=k.geometry.attributes.position, i; for(i=0;i<P.count;i++) b.expandByPoint(v.fromBufferAttribute(P,i).applyMatrix4(k.matrixWorld)); }); }); return b; }
  function dims(b){ var s=b.getSize(new T.Vector3()); return Math.round(s.x)+' × '+Math.round(s.z)+' × '+Math.round(s.y)+' мм'; }
  // разборка не задана (у всех деталей ex нулевой) — разводим детали от центра изделия; деталь в самом центре уходит вверх
  if(!asm.inst.some(function(x){ return x.ex&&(x.ex[0]||x.ex[1]||x.ex[2]); })){ pose(); var bA=size(), cA=bA.getCenter(new T.Vector3()), rA=bA.getSize(new T.Vector3()).length()/2||500;
    grp.forEach(function(g){ var d=size([g]).getCenter(new T.Vector3()).sub(cA); g.userData.ex=d.length()<rA*0.15?[0,rA*0.5,0]:[d.x*0.9,d.y*0.9,d.z*0.9]; }); }
  var last='', b1=null; if(N>1){ fold=1; pose(); b1=size(); last=dims(b1); } fold=0; if(pk){ exp=1; pose(); b1=size(); exp=0; } pose(); var bb=size(); if(pk) bb.expandByPoint(new T.Vector3(-4,-4,4)).expandByPoint(new T.Vector3(r.box.L+4,r.box.H,-r.box.W-4)); var all=b1?b1.union(bb):bb, c0=(pk?all:bb).getCenter(new T.Vector3()), R=bb.getSize(new T.Vector3()).length()/2||500, floor=bb.min.y;
  grp.forEach(function(g){ if(!g.userData.ex||!(g.userData.ex[0]||g.userData.ex[1]||g.userData.ex[2])){ var d=size([g]).getCenter(new T.Vector3()).sub(c0).multiplyScalar(0.5); g.userData.ex=[d.x,d.y,d.z]; } });
  var base=pk?(r.stale?'Детали меняли после укладки — схема может отставать. ':'')+'Коробка внутри '+r.box.L+' × '+r.box.W+' × '+r.box.H+' мм. Нажмите на деталь — покажу, что это.':r.asm?(r.stale?'Детали меняли после сборки — модель может отставать. ':'')+'Длина × ширина × высота: '+dims(bb)+(last&&last!==dims(bb)&&(!asm.move||asm.move[0]==='Сложить')?'; сложено '+last:''):'Сборка ещё не расставлена — детали лежат рядом. Нажмите на деталь, покажу размер.';
  var fl=new T.Mesh(new T.PlaneGeometry(R*14,R*14),new T.ShadowMaterial({opacity:0.2})); fl.rotation.x=-Math.PI/2; fl.position.y=floor-0.5; fl.receiveShadow=true; sc.add(fl);
  sun.position.set(c0.x+R*1.3,c0.y+R*2.4,c0.z-R*1.6); sun.target.position.copy(c0); var sh=sun.shadow.camera; sh.left=sh.bottom=-R*2; sh.right=sh.top=R*2; sh.near=R*0.2; sh.far=R*7;
  oc.minDistance=R*0.6; oc.maxDistance=R*12;

  // ─── камера ───
  var W=1, H=1, fly=null, dir=pk?[-0.3,0.8,0.62]:r.asm?[0.74,0.42,-0.66]:[0.1,0.95,-0.3];
  // отъезжаем ровно настолько, чтобы изделие (и сложенное тоже) встало между шапкой и полосой управления
  function far(v){ var d=R*4, t=new T.PerspectiveCamera(32,W/H,10,90000), free=1-(dock.offsetHeight+24+(W<700?head.offsetHeight+12:0))/H, i, k, m, p=new T.Vector3(); for(i=0;i<6;i++){ t.position.copy(v).multiplyScalar(d).add(c0); t.lookAt(c0); t.updateMatrixWorld(true); t.updateProjectionMatrix(); for(k=0,m=0;k<8;k++){ p.set(k&1?all.max.x:all.min.x,k&2?all.max.y:all.min.y,k&4?all.max.z:all.min.z).project(t); m=Math.max(m,Math.abs(p.x)/0.86,Math.abs(p.y)/(free*0.9)); } d*=m; } return Math.max(d,R*1.5); }
  function look(v,now){ dir=v; var n=new T.Vector3(v[0],v[1],v[2]).normalize(), q=n.clone().multiplyScalar(far(n)).add(c0); if(now){ cam.position.copy(q); oc.target.copy(c0); fly=null; } else fly={a:cam.position.clone(),b:q,c:oc.target.clone(),t:0}; dirty=1; }
  function fit(){ W=box.clientWidth; H=box.clientHeight; rn.setSize(W,H); cam.aspect=W/H; cam.setViewOffset(W,H,0,(dock.offsetHeight+12-(W<700?head.offsetHeight+12:0))/2,W,H); cam.updateProjectionMatrix(); look(dir,1); }
  window.addEventListener('resize',fit);
  function key(e){ if(e.key==='Escape'){ e.stopPropagation(); close(); } } document.addEventListener('keydown',key,true);
  var on=true; function close(){ on=false; window.removeEventListener('resize',fit); document.removeEventListener('keydown',key,true); document.body.style.overflow=was; box.parentNode.removeChild(box); oc.dispose(); rn.dispose(); if(rn.forceContextLoss) rn.forceContextLoss(); }

  // ─── выбор детали ───
  var sel=null; function choose(g){ sel=g; grp.concat(hws).forEach(function(q){ q.children.forEach(function(k){ [].concat(k.material).forEach(function(m){ m.emissive.setHex(q===g?0x1b3f94:0); }); }); }); inf.textContent='';
    if(!g) inf.textContent=base; else { var p=g.userData.p, d=function(v){ return String(Math.round(v*10)/10).replace('.',','); }; inf.appendChild(mk('b','color:var(--fg)',p.name)); inf.appendChild(document.createTextNode(p.kind==='hw'?' — крепёж, '+p.qty+' шт':' — '+(p.kind==='stick'?'⌀'+d(p.D)+' × '+d(p.L):d(Math.max(p.L,p.B))+' × '+d(Math.min(p.L,p.B))+' × '+d(p.T))+' мм, '+p.qty+' шт')); } dirty=1; }
  var dn=null, ray=new T.Raycaster(); rn.domElement.addEventListener('pointerdown',function(e){ dn=[e.clientX,e.clientY]; fly=null; });
  rn.domElement.addEventListener('pointerup',function(e){ if(!dn||Math.abs(e.clientX-dn[0])+Math.abs(e.clientY-dn[1])>9) return; ray.setFromCamera({x:e.clientX/W*2-1,y:1-e.clientY/H*2},cam); var h=ray.intersectObjects(grp.concat(hws),true)[0], g=h&&h.object.parent; choose(g&&g!==sel?g:null); });

  var t0=0; function tick(n){ if(!on) return; requestAnimationFrame(tick); var dt=Math.min(0.05,(n-t0)/1000), d, v, k; t0=n;
    if(run){ d=run.to-fold; v=dt/3.6; if(Math.abs(d)<=v){ fold=run.to; run=null; } else fold+=d>0?v:-v; mv.value=fold*1000; pose(); }
    if(fly){ fly.t=Math.min(1,fly.t+dt/0.6); k=1-Math.pow(1-fly.t,3); cam.position.lerpVectors(fly.a,fly.b,k); oc.target.lerpVectors(fly.c,c0,k); if(fly.t===1) fly=null; dirty=1; }
    if(oc.update()) dirty=1; if(dirty){ dirty=0; rn.render(sc,cam); } }
  choose(null); fit(); x.focus(); requestAnimationFrame(tick); }

/** Сборки нет: каждая деталь один раз, плашмя, рядами. */
function flat(ps){ var S=0, X=0, Z=0, row=0, W, out=[]; ps.forEach(function(p){ S+=p.L*(p.kind==='stick'?p.D:p.B); }); W=Math.max(Math.sqrt(S)*1.6,ps.reduce(function(a,p){ return Math.max(a,p.L); },0));
  ps.forEach(function(p){ var b=p.kind==='stick'?p.D:p.B; if(X&&X+p.L>W){ X=0; Z+=row+40; row=0; } var o=p.kind!=='stick'&&p.lay&&p.lay[0]&&p.lay[0].g[0]?p.lay[0].g[0][0]:[[0,0]], mx=1e9, my=1e9; o.forEach(function(q){ mx=Math.min(mx,q[0]); my=Math.min(my,q[1]); });
    out.push({id:p.id,f:[p.kind==='stick'?[X,p.D/2,-Z-p.D/2,0,0,0,1]:[X-mx,0,-Z+my,-0.70711,0,0,0.70711]]}); X+=p.L+40; row=Math.max(row,b); }); return {inst:out}; }
})();
