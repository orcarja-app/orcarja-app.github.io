"use strict";
/* Orçamento automático: quem pede "trocar" ganha a peça já com o preço.
   Ordem do preço: o que já foi usado na oficina; depois a tabela precos.json. */
let TAB=load('oj_tabela',{pesquisa:'',carros:[]});
const pecaBase=p=>p.replace(/^farol (esquerdo|direito)$/,'farol').replace(/^para-lama dianteiro .*/,'para-lama dianteiro');
const anoDe=x=>+((String(x.modelo||'').match(/\b(19|20)\d\d\b/)||[0])[0]);
function ofertas(p){
  const ano=anoDe(q), nome=norm(q.carro+' '+(q.modelo||''));
  const c=TAB.carros.find(c=>hasWord(nome,c.carro)&&ano>=c.de&&ano<=c.ate);
  return (c&&c.pecas[pecaBase(p)])||[];
}
function precoAuto(p){
  const salvo=lidos()[chave(p)];
  if(salvo)return{v:salvo,fonte:'preço que você já usou'};
  const o=ofertas(p), quer=cfg.tipoPeca||'paralela', a=o.find(x=>x[0]===quer)||o[0];
  return a?{v:a[1],fonte:a[0]+', '+a[2]+', visto em '+TAB.pesquisa}:{v:0,fonte:''};
}
/* a folha "Comprar esta peça" usa a mesma tabela */
refs=p=>ofertas(p).map(([t,v,l])=>[t==='original'?'Original':'Paralela',v,l]);

function automatizar(){
  if(!q)return;
  if(!q.modelo){const a=String(q.said||'').match(/\b(19[89]\d|20[0-3]\d)\b/);if(a)q.modelo=a[0]}
  q.pecasVistas=q.pecasVistas||[];
  for(const s of q.items.filter(i=>i.ref==='troca')){
    const p=(s.name.split(' - ')[1]||'').trim();
    if(!p||p==='peça'||q.pecasVistas.includes(p))continue;
    q.pecasVistas.push(p);
    if(!q.items.some(i=>i.name==='Peça: '+p))
      q.items.push({id:uid(),name:'Peça: '+p,detail:'',type:'PECA',qty:s.qty,price:0,auto:true});
  }
  for(const i of q.items.filter(i=>i.auto)){
    const r=precoAuto(i.name.replace(/^Peça: /,''));
    i.price=r.v;
    i.detail=r.v?r.fonte:(anoDe(q)?'sem preço na tabela, confira':'informe o ano do carro para achar o preço');
  }
  save('oj_draft',q);
}
/* Mão de obra sugerida: um valor por peça, sempre editável.
   800 quando há mais de uma peça ou o serviço é complexo (troca, desamassar); senão 600.
   Se a tabela de Preços já tiver valor para o serviço, vale a tabela. */
function sugerirMao(){
  const pecas={};
  for(const i of q.items){
    const p=i.type==='MAO'&&i.name.split(' - ')[1];
    if(p&&['pint','desa','troca'].includes(i.ref))(pecas[p]=pecas[p]||[]).push(i);
  }
  const varias=Object.keys(pecas).length>1;
  for(const itens of Object.values(pecas)){
    if(itens.some(i=>i.manual||(i.price>0&&!i.sug)))continue;
    const valor=varias||itens.some(i=>i.ref!=='pint')?800:600;
    /* o valor da peça é dividido entre os serviços dela; a sobra vai no primeiro */
    const cada=Math.floor(valor/itens.length);
    itens.forEach((i,n)=>{
      const c=cat.find(c=>c.id===i.ref);
      i.sug=true;i.incluso=false;i.price=n?cada:valor-cada*(itens.length-1);
      i.detail=c?c.detail:'mão de obra';
    });
  }
}
const autoBase=render;
render=function(){if(tab==='orc'&&q){automatizar();sugerirMao();save('oj_draft',q)}autoBase()};

/* valor de mão de obra mexido à mão não volta para a sugestão nem vira preço de tabela */
document.addEventListener('change',e=>{
  const t=e.target;
  if(!q||t.dataset.k!=='price')return;
  const i=q.items.find(i=>i.id===t.dataset.i);
  if(!i||!(i.sug||i.incluso||i.manual))return;
  e.stopPropagation();
  i.manual=true;i.sug=false;i.incluso=false;save('oj_draft',q);
},true);
/* serviço incluso fica em zero sem travar o PDF */
check=function(){
  if(!q.items.length){toast('Adicione pelo menos um item.');return false}
  if(q.items.some(i=>!(i.price>0)&&!i.incluso)){toast('Tem item sem preço (em laranja).');return false}
  hist=[JSON.parse(JSON.stringify(q)),...hist.filter(h=>h.id!==q.id)].slice(0,200);save('oj_hist',hist);return true;
};

/* preço digitado à mão deixa de ser automático e fica guardado para a próxima vez */
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.dataset.c==='tipoPeca'){cfg.tipoPeca=t.value;save('oj_cfg',cfg);return}
  if(!q||t.dataset.k!=='price')return;
  const i=q.items.find(i=>i.id===t.dataset.i);
  if(!i||i.type!=='PECA')return;
  i.auto=false;i.detail='valor digitado por você';
  if(i.price&&i.name.startsWith('Peça: '))guardar(i.name.slice(6),i.price);
  save('oj_draft',q);
});

/* no PDF do cliente não vai a loja onde a peça foi pesquisada */
const pdfAuto=makePDF;
makePDF=x=>pdfAuto({...x,items:x.items.map(i=>i.type!=='PECA'?i:{...i,detail:/^original/.test(i.detail)?'peça original':/^paralela/.test(i.detail)?'peça paralela':'peça nova'})});

const lojaAuto=views.loja;
views.loja=()=>lojaAuto().replace('<label>Logo</label>',`<label>Preço de peça que entra sozinho</label><select data-c="tipoPeca"><option value="paralela">Paralela</option><option value="original" ${cfg.tipoPeca==='original'?'selected':''}>Original</option></select><label>Logo</label>`);

/* Cole aqui o endereço /exec do Apps Script. Vazio = usa o precos.json.
   Se o script não responder, vale a última tabela guardada no celular. */
const PLANILHA='https://script.google.com/macros/s/AKfycbxnxiTiwz7fSGIcVi9Iw-mH_MKcUF__RqFmp01NQaGx6_1322owVwtvEGis-hLFyhh-/exec';
fetch(PLANILHA||'precos.json',{cache:'no-cache'}).then(r=>r.ok?r.json():Promise.reject()).then(t=>{if(Array.isArray(t.carros)&&t.carros.length){TAB=t;save('oj_tabela',t);if(tab==='orc')render()}}).catch(()=>{});
render();

/* Guarda cada orçamento salvo ou enviado na planilha. Sem internet, fica na fila. */
let enviando=false;
async function despachar(){
  if(!PLANILHA||enviando)return;
  enviando=true;
  try{
    let fila;
    while((fila=load('oj_fila',[])).length){
      await fetch(PLANILHA,{method:'POST',mode:'no-cors',body:JSON.stringify(fila[0])});
      save('oj_fila',load('oj_fila',[]).filter(o=>JSON.stringify(o)!==JSON.stringify(fila[0])));
    }
  }catch(e){}
  enviando=false;
}
function registrar(x){
  const o={id:x.id,n:x.n,data:new Date(x.date).toLocaleDateString('pt-BR'),cliente:x.cliente,fone:x.fone,carro:x.carro,modelo:x.modelo||'',cor:x.cor,placa:x.placa,desconto:+x.desconto||0,total:total(x),
    itens:x.items.map(i=>({tipo:i.type,nome:i.name,qtd:i.qty,valor:i.price}))};
  save('oj_fila',[...load('oj_fila',[]).filter(a=>a.id!==o.id),o]);
  despachar();
}
const checkBase=check;
check=function(){const ok=checkBase();if(ok)registrar(q);return ok};
const keepBase=keepQuote;
keepQuote=function(){keepBase();registrar(q)};
addEventListener('online',despachar);
despachar();

/* Microfone: mostra o que está sendo ouvido e, ao parar, já monta o orçamento. */
const AVISOS={'not-allowed':'O microfone está bloqueado. Toque no cadeado ao lado do endereço e permita o microfone.','service-not-allowed':'Este navegador não deixa usar a voz. Abra o site no Chrome.','audio-capture':'Não encontrei um microfone neste aparelho.','network':'A voz precisa de internet. Confira a conexão.','no-speech':'Não ouvi nada. Toque e fale de novo.'};
mic=function(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  const caixa=()=>{const t=$('#txt');if(t&&t.closest('details'))t.closest('details').open=true;return t};
  const aviso=m=>{if($('#st'))$('#st').textContent=m};
  if(rec){rec.stop();return}
  if(!SR){caixa()?.focus();return aviso('Este navegador não reconhece voz. Use o microfone do teclado no campo abaixo.')}
  const base=(caixa()?.value||'').trim();
  let ouviu=false,erro='';
  rec=new SR();rec.lang='pt-BR';rec.continuous=true;rec.interimResults=true;
  rec.onresult=e=>{ouviu=true;said=(base+' '+[...e.results].map(r=>r[0].transcript).join(' ')).trim();const t=caixa();if(t)t.value=said};
  rec.onerror=e=>{erro=e.error;caixa()?.focus();aviso(AVISOS[e.error]||'O microfone falhou ('+e.error+'). Digite no campo abaixo.')};
  rec.onend=()=>{rec=null;$('#mic')?.classList.remove('on');
    if(ouviu&&!erro&&tab==='novo'&&said){const t=said;said='';newQuote(t)}
    else if(!erro)aviso('Não ouvi nada. Toque e fale de novo.')};
  try{rec.start();$('#mic').classList.add('on');aviso('Ouvindo... toque de novo para montar o orçamento.')}
  catch(e){rec=null;aviso('Não consegui ligar o microfone. Digite no campo abaixo.')}
};

/* ---------- PDF do cliente: visual novo, com endereço clicável ---------- */
const ENDERECO='SOF Norte, Brasília - DF', MAPA='https://maps.app.goo.gl/w1iSRbmK4DntcTQAA';
draw=function(d,x){
  const W=420,M=28,R=W-M;let y=M;
  const fonte=(s,b)=>{d.setFont('helvetica',b?'bold':'normal');d.setFontSize(s)};
  const txt=(s,px,py,size,o={})=>{fonte(size,o.b);d.setTextColor(o.c||'#232428');d.text(safe(s),px,py,{align:o.a||'left'})};
  const linhas=(s,w,size,b)=>{fonte(size,b);return d.splitTextToSize(safe(s),w)};
  const caixa=(px,py,w,h,cor,r=10)=>{d.setFillColor(cor);d.roundedRect(px,py,w,h,r,r,'F')};
  const endereco=cfg.endereco||ENDERECO, mapa=/^https:\/\//.test(cfg.mapa||'')?cfg.mapa:MAPA;
  d.setFillColor('#2d5aa6');d.rect(0,0,W,6,'F');
  let logou=false;
  if(cfg.logo){try{const p=d.getImageProperties(cfg.logo),k=Math.min(118/p.width,56/p.height);d.addImage(cfg.logo,M,y,p.width*k,p.height*k);logou=true}catch(e){}}
  if(!logou||cfg.loja)txt(cfg.loja||'Orçar Já',M,logou?y+68:y+24,13,{b:1});
  txt('ORÇAMENTO',R,y+12,8,{a:'right',c:'#2d5aa6',b:1});txt('Nº '+x.n,R,y+36,24,{a:'right',b:1});txt(new Date(x.date).toLocaleDateString('pt-BR'),R,y+51,9,{a:'right',c:'#7a7d84'});
  y+=cfg.loja&&logou?82:70;
  const contato=[cfg.nome,cfg.fone].filter(Boolean).join('  ·  ');if(contato){txt(contato,M,y,9,{c:'#7a7d84'});y+=13}
  txt(endereco,M,y,9,{c:'#2d5aa6',b:1});d.link(M,y-9,d.getTextWidth(safe(endereco)),13,{url:mapa});y+=16;
  const meia=(W-2*M-10)/2;
  const cli=linhas(x.cliente||'-',meia-24,13,true), car=linhas([x.carro,x.modelo,x.cor].filter(Boolean).join(' ')||'-',meia-24,13,true);
  const alto=38+Math.max(cli.length,car.length)*16+(x.fone||x.placa?12:0);
  [[M,'CLIENTE',cli,x.fone],[M+meia+10,'VEÍCULO',car,x.placa?'Placa '+x.placa.toUpperCase():'']].forEach(([px,t,ls,extra])=>{
    caixa(px,y,meia,alto,'#f1f4f9');txt(t,px+12,y+18,7.5,{b:1,c:'#7a7d84'});ls.forEach((l,n)=>txt(l,px+12,y+35+n*16,13,{b:1}));if(extra)txt(extra,px+12,y+alto-10,8.5,{c:'#7a7d84'})});
  y+=alto+18;
  y=holoPDF(d,x,y,M,W);
  const titulos={MATERIAL:'Material',MAO:'Mão de obra',PECA:'Peças',IMPREVISTO:'Imprevistos'};
  for(const[k,label]of Object.entries(titulos)){const it=x.items.filter(i=>i.type===k);if(!it.length)continue;
    y+=6;caixa(M,y,3,12,'#2d5aa6',1.5);txt(label.toUpperCase(),M+10,y+10,9,{b:1,c:'#2d5aa6'});
    txt(money(it.reduce((s,i)=>s+i.qty*i.price,0)),R,y+10,9,{b:1,c:'#2d5aa6',a:'right'});y+=28;
    it.forEach((i,n)=>{
      txt(money(i.qty*i.price),R,y,10.5,{a:'right',b:1});
      for(const l of linhas(i.name+(i.qty!==1?'  (x'+i.qty+')':''),W-2*M-90,10.5,true)){txt(l,M,y,10.5,{b:1});y+=13}
      if(i.detail)for(const l of linhas(i.detail,W-2*M-90,8.5)){txt(l,M,y,8.5,{c:'#7a7d84'});y+=11}
      if(n<it.length-1){d.setDrawColor('#e6e8ee');d.setLineWidth(.7);d.line(M,y-2,R,y-2)}
      y+=12});
  }
  if(+x.desconto){txt('Desconto',M,y+6,10.5);txt('- '+money(x.desconto),R,y+6,10.5,{a:'right',b:1});y+=22}
  y+=8;caixa(M,y,W-2*M,62,'#232428',16);txt('TOTAL',M+18,y+36,11,{b:1,c:'#9fc6f0'});txt(money(total(x)),R-18,y+40,25,{b:1,c:'#ffffff',a:'right'});y+=82;
  if(x.obs){for(const l of linhas(x.obs,W-2*M,9.5)){txt(l,M,y,9.5);y+=13}y+=4}
  txt('Válido por '+cfg.validade+' dias. Pagamento: '+cfg.pag+'.',W/2,y,8.5,{c:'#7a7d84',a:'center'});y+=14;
  caixa(M,y,W-2*M,34,'#e3f0fb',17);txt('Para aprovar, é só responder APROVO.',W/2,y+21,10,{b:1,c:'#2d5aa6',a:'center'});y+=46;
  caixa(M,y,W-2*M,52,'#f1f4f9',12);txt('ONDE ESTAMOS',M+14,y+19,7.5,{b:1,c:'#7a7d84'});txt(endereco,M+14,y+36,9.5,{b:1});
  caixa(R-104,y+12,92,28,'#2d5aa6',14);txt('Abrir no mapa',R-58,y+30,9,{b:1,c:'#ffffff',a:'center'});
  d.link(M,y,W-2*M,52,{url:mapa});y+=52;
  return assinaPDF(d,y,W)+M;
};
const lojaEnd=views.loja;
views.loja=()=>lojaEnd().replace('<label>Logo</label>',`<label>Endereço da oficina</label><input data-c="endereco" value="${esc(cfg.endereco||ENDERECO)}"><label>Link do mapa</label><input data-c="mapa" value="${esc(cfg.mapa||MAPA)}"><label>Logo</label>`);
render();

/* Nissan Tiida: nome reconhecido na fala e desenho de hatch */
if(!hasWord(CARS.p.replace(/,/g,' '),'tiida')){CARS.p+=',tiida';MODELOS.tiida=['hatch',4295,1695,1535]}

/* Peça sem preço na tabela: pede ao Apps Script para procurar na loja. */
const buscadas=new Set();
function procurarFaltantes(){
  if(!PLANILHA||!q)return;
  const ano=anoDe(q), orc=q.id;
  if(!ano||!q.carro)return;
  for(const i of q.items.filter(i=>i.auto&&!i.price)){
    const peca=i.name.replace(/^Peça: /,''), k=orc+'|'+peca+'|'+q.carro+'|'+ano;
    if(buscadas.has(k))continue;
    buscadas.add(k);
    fetch(PLANILHA+'?'+new URLSearchParams({peca,carro:q.carro,ano})).then(r=>r.json()).then(({achado})=>{
      if(!achado||q.id!==orc||i.price||!q.items.includes(i))return;
      i.auto=false;i.price=achado.preco;i.detail='paralela, '+achado.loja+': '+achado.nome;
      save('oj_draft',q);if(tab==='orc'){const y=scrollY;render();scrollTo(0,y)}
    }).catch(()=>buscadas.delete(k));
  }
}
const buscaBase=render;
render=function(){buscaBase();if(tab==='orc')procurarFaltantes()};
