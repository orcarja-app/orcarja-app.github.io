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
const PLANILHA='';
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
