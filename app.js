/* Minha trilha: exercícios com resposta por áudio, texto e arquivo.
   Este arquivo é público e não tem nome, exercício nem código: tudo vem do servidor depois da entrada. */
(function () {
'use strict';
var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
var ENVIO_URL = LOCAL ? '/api' : 'https://script.google.com/macros/s/AKfycby3NZFEnBziFd_ioPlFwZXSkvePVARksjKjzZobVqw8AHuZ4Em4FPbEfFYpd5SPRcyc/exec';   // endereço /exec do Apps Script
var app = document.getElementById('app');
var codigo = '', T = null, itens = {}, fila = [], tocar = {}, tela = null, grav = null, ultimoSalvo = '';

/* ---------- utilidades ---------- */
function $(s) { return app.querySelector(s); }
function E(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function ic(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
var MIC = 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3', CLIPE = 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4', CERTO = 'M5 12.5l4.5 4.5L19 7.5', SETA = 'M15 5l-7 7 7 7', PARA = 'M7 7h10v10H7z';
function relogio(s) { s = Math.round(s); var m = Math.floor(s / 60); return m + ':' + ('0' + s % 60).slice(-2); }
function tamanho(b) { return b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
function hora() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + 'h' + ('0' + d.getMinutes()).slice(-2); }
function novoUid() { var a = crypto.getRandomValues(new Uint8Array(12)); return Array.from(a, function (n) { return ('0' + n.toString(16)).slice(-2); }).join(''); }
var CASA = location.pathname.replace(/index\.html$/, '');   // cada site guarda o seu, mesmo no mesmo domínio
function guarda(k, v) { k = CASA + k; try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return null; } }
function espera(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
async function api(p, limite) {
  var corta = new AbortController(), t = setTimeout(function () { corta.abort(); }, limite || 45000);
  try {
    var r = await fetch(ENVIO_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ codigo: codigo }, p)), signal: corta.signal });
    var j = await r.json();
    if (j.erro === 'servidor') throw new Error('servidor');
    return j;
  } finally { clearTimeout(t); }
}

/* ---------- banco do aparelho: gravações e arquivos ficam aqui até o envio terminar ---------- */
var banco = new Promise(function (ok) {
  try {
    var r = indexedDB.open('trilha' + CASA, 1);
    r.onupgradeneeded = function () { r.result.createObjectStore('envios', { keyPath: 'uid' }); r.result.createObjectStore('pedacos', { keyPath: ['uid', 'n'] }); };
    r.onsuccess = function () { ok(r.result); }; r.onerror = function () { ok(null); };
  } catch (e) { ok(null); }
});
async function bd(loja, modo, f) {
  var b = await banco; if (!b) throw new Error('sem banco');
  return new Promise(function (ok, nao) { var t = b.transaction(loja, modo), r = f(t.objectStore(loja)); t.oncomplete = function () { ok(r && r.result); }; t.onerror = t.onabort = function () { nao(t.error); }; });
}
function faixa(uid) { return IDBKeyRange.bound([uid, 0], [uid, 1e9]); }
async function esquecer(uid) {
  try { await bd('envios', 'readwrite', function (s) { return s.delete(uid); }); await bd('pedacos', 'readwrite', function (s) { return s.delete(faixa(uid)); }); } catch (e) {}
}
/* Se a página fechou no meio de uma gravação, junta os pedaços e envia. */
async function recuperar() {
  var L; try { L = await bd('envios', 'readonly', function (s) { return s.getAll(); }); } catch (e) { return; }
  for (var x of L) {
    if (x.codigo !== codigo || fila.some(function (f) { return f.uid === x.uid; })) continue;
    if (x.gravando) {
      if (navigator.locks) { var livre = await navigator.locks.request('grav-' + x.uid, { ifAvailable: true }, function (l) { return !!l; }); if (!livre) continue; }
      var P = await bd('pedacos', 'readonly', function (s) { return s.getAll(faixa(x.uid)); });
      if (!P.length) { esquecer(x.uid); continue; }
      x.blob = new Blob(P.map(function (p) { return p.b; }), { type: x.mime }); x.dur = P.length * 3; x.gravando = false;
      try { await bd('envios', 'readwrite', function (s) { return s.put(x); }); } catch (e) {}
    }
    x.estado = 'espera'; fila.push(x);
  }
}

/* ---------- fila de envio de áudios e arquivos ---------- */
async function enfileirar(ex, blob, nome, tipo, dur, uid) {
  var x = { uid: uid || novoUid(), codigo: codigo, ex: ex, nome: nome, mime: (blob.type || '').split(';')[0], tipo: tipo, dur: dur || 0, blob: blob, estado: 'espera', pct: 0 };
  if (!blob.size) x.estado = 'falha', x.msg = 'O arquivo está vazio.';
  if (blob.size > 1073741824) x.estado = 'falha', x.msg = 'O arquivo passa de 1 GB. Mande uma versão menor.';
  if (tipo === 'audio') tocar[x.uid] = URL.createObjectURL(blob);
  if (x.estado === 'falha') { fila.push(x); return pintarEnvios(); }
  try { await bd('envios', 'readwrite', function (s) { return s.put({ uid: x.uid, codigo: codigo, ex: ex, nome: nome, mime: x.mime, tipo: tipo, dur: x.dur, blob: blob }); }); }
  catch (e) { x.soMemoria = true; }
  fila.push(x); pintarEnvios(); processar();
}
var ocupado = false, acorda = null;
function dormir(ms) { return new Promise(function (r) { var t = setTimeout(r, ms); acorda = function () { clearTimeout(t); r(); }; }); }
async function processar() {
  if (ocupado) return; ocupado = true;
  var trabalho = async function () {
    var x, falhas = 0;
    while ((x = fila.find(function (f) { return f.estado === 'espera'; }))) {
      try { await enviar(x); falhas = 0; }
      catch (e) { if (fila.indexOf(x) < 0) continue; x.pausa = true; pintarEnvios(); await dormir(Math.min(60000, 3000 * Math.pow(2, falhas++))); }
    }
  };
  try {
    // Com o app aberto em duas abas, só uma envia por vez.
    if (navigator.locks) await navigator.locks.request('envio-' + codigo, trabalho); else await trabalho();
  } finally { ocupado = false; }
}
function base64(b) { return new Promise(function (ok, nao) { var r = new FileReader(); r.onload = function () { ok(r.result.slice(r.result.indexOf(',') + 1)); }; r.onerror = function () { nao(r.error); }; r.readAsDataURL(b); }); }
async function enviar(x) {
  var p = { uid: x.uid, exercicio: x.ex, nome: x.nome, tipo: x.tipo, dur: x.dur, mime: x.mime, tamanho: x.blob.size }, r;
  r = await api(Object.assign({ acao: x.aberto ? 'parte' : 'abrir' }, p));   // reabrindo: pergunta quanto já chegou
  if (r.erro === 'sessao') r = await api(Object.assign({ acao: 'abrir' }, p));
  while (!r.pronto) {
    if (r.erro === 'sessao') { x.aberto = false; throw new Error('sessao'); }
    if (r.erro) { x.estado = 'falha'; x.msg = r.erro === 'codigo' ? 'Seu acesso mudou. Abra de novo o link que você recebeu.' : 'Não deu para enviar este arquivo. Tire e tente outra vez.'; pintarEnvios(); return; }
    if (fila.indexOf(x) < 0) return;
    x.aberto = true; x.pausa = false; x.parte = r.parte || x.parte || 4194304; x.pct = Math.round(r.recebido / x.blob.size * 100); pintarEnvios();
    r = await api(Object.assign({ acao: 'parte', inicio: r.recebido, dados: await base64(x.blob.slice(r.recebido, r.recebido + x.parte)) }, p), 180000);
  }
  if (fila.indexOf(x) < 0) { await api({ acao: 'retirar', exercicio: x.ex, uid: x.uid }); return; }   // retirado enquanto a última parte subia
  itens['arquivo:' + x.uid] = { k: 'arquivo', uid: x.uid, ex: x.ex, tipo: x.tipo, nome: x.nome, dur: x.dur, tam: x.blob.size };
  fila.splice(fila.indexOf(x), 1); await esquecer(x.uid); ultimoSalvo = hora(); pintarEnvios();
}
async function tirar(uid) {
  if (!confirm('Tirar este arquivo da sua resposta?')) return;
  var i = fila.findIndex(function (f) { return f.uid === uid; });
  if (i > -1) { fila.splice(i, 1); esquecer(uid); pintarEnvios(); return redesenhar(); }
  var a = itens['arquivo:' + uid]; if (!a) return;
  try { var r = await api({ acao: 'retirar', exercicio: a.ex, uid: uid }); if (!r.ok) throw 0; delete itens['arquivo:' + uid]; pintarEnvios(); redesenhar(); }
  catch (e) { alert('Não deu para tirar agora. Confira a internet e tente de novo.'); }
}

/* ---------- texto e conclusão: gravam no aparelho na hora e no servidor logo depois ---------- */
function kPend() { return 'trilha:' + codigo + ':pend'; }
var pend = {}, salvando = null, relogioSalvar = 0, semRede = false;
function pendurar(chave, v) { pend[chave] = v; if (!guarda(kPend(), pend)) semEspaco = true; pintarEstado(); }
var semEspaco = false;
function agendar(ms) { clearTimeout(relogioSalvar); relogioSalvar = setTimeout(salvar, ms); }
function salvar() {
  clearTimeout(relogioSalvar);
  if (salvando) return salvando.then(function (ok) { return ok && Object.keys(pend).length ? salvar() : ok; });
  if (!Object.keys(pend).length) return Promise.resolve(true);
  salvando = (async function () {
    for (var ch of Object.keys(pend)) {
      var v = pend[ch], q = ch.split(':'), r;
      if (q[0] === 'texto') r = await api({ acao: 'texto', exercicio: q[1], texto: v.texto, base: v.base });
      else r = await api({ acao: 'feito', exercicio: q[1], valor: v.valor });
      if (!r.ok) throw new Error(r.erro);
      if (q[0] === 'texto') itens[ch] = { k: 'texto', ex: q[1], texto: v.texto, rev: r.rev }; else itens[ch] = { k: 'feito', ex: q[1], valor: v.valor };
      if (pend[ch] === v) delete pend[ch]; else if (q[0] === 'texto') pend[ch].base = r.rev;
      guarda(kPend(), pend);
    }
  })().then(function () { semRede = false; ultimoSalvo = hora(); return true; }, function () { semRede = true; return false; })
    .then(function (ok) { salvando = null; pintarEstado(); if (Object.keys(pend).length) agendar(ok ? 1500 : 15000); return ok; });
  pintarEstado(); return salvando;
}
function textoDe(id) { var p = pend['texto:' + id], a = itens['texto:' + id]; return p ? p.texto : a ? a.texto : ''; }
/* Nos formatos novos, a resposta vai para a planilha em texto que se lê, seguida de uma linha com os dados do app. */
var MARCA = '\n\n[dados do app, não apagar] ';
function dadosDe(id) { var s = textoDe(id), i = s.lastIndexOf(MARCA); if (i < 0) return {}; try { return JSON.parse(s.slice(i + MARCA.length)); } catch (e) { return {}; } }
function escrever(id, texto) { var a = itens['texto:' + id], p = pend['texto:' + id]; pendurar('texto:' + id, { texto: texto, base: p ? p.base : a ? a.rev : 0 }); agendar(1500); }
function vaga(a) { var m = /^\(([\w-]+)\) /.exec(a.nome || ''); return m ? m[1] : ''; }
function semVaga(n) { return String(n || '').replace(/^\([\w-]+\) /, '').replace(/\.(webm|m4a|ogg)$/, ''); }
function naVaga(id, k) { return arquivos(id).concat(fila.filter(function (f) { return f.ex === id && f.estado !== 'falha'; })).filter(function (a) { return vaga(a) === k; }); }
function nomeVaga(k, rot) { return '(' + k + ') ' + String(rot || '').replace(/[\\\/:*?"<>|()]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 55).trim(); }
function feito(id) { var p = pend['feito:' + id], a = itens['feito:' + id]; return !!(p || a || {}).valor; }
function arquivos(id) { return Object.values(itens).filter(function (a) { return a.k === 'arquivo' && a.ex === id; }); }
function temResposta(id) { return !!textoDe(id).trim() || arquivos(id).length > 0 || fila.some(function (f) { return f.ex === id && f.estado !== 'falha'; }); }
function situacao(id) { return feito(id) ? 'sim' : temResposta(id) ? 'meio' : ''; }

/* ---------- gravação de áudio ---------- */
async function gravar(ex, k, rot) {
  if (grav) return;
  if (!navigator.mediaDevices || !window.MediaRecorder) return alert('Este navegador não grava áudio. Grave no celular e use "Enviar arquivo".');
  var som; grav = { ex: ex, k: k, abrindo: true };
  try { som = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { grav = null; return alert(e.name === 'NotFoundError' ? 'Não encontrei um microfone neste aparelho.' : 'O microfone está bloqueado. Libere o microfone nas permissões do navegador para este site e toque de novo em "Gravar áudio".'); }
  if (!tela || tela.id !== ex) { som.getTracks().forEach(function (t) { t.stop(); }); grav = null; return; }
  var mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find(function (m) { return MediaRecorder.isTypeSupported(m); }) || '';
  var g = grav = { ex: ex, k: k, uid: novoUid(), partes: [], tempo: 0, som: som, rec: new MediaRecorder(som, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : {}) };
  g.mime = (g.rec.mimeType || mime || 'audio/webm').split(';')[0]; g.nome = (k ? nomeVaga(k, rot) : 'áudio') + '.' + (/mp4|aac/.test(g.mime) ? 'm4a' : /ogg/.test(g.mime) ? 'ogg' : 'webm');
  if (navigator.locks) navigator.locks.request('grav-' + g.uid, function () { return new Promise(function (r) { g.soltar = r; }); });
  bd('envios', 'readwrite', function (s) { return s.put({ uid: g.uid, codigo: codigo, ex: ex, nome: g.nome, mime: g.mime, tipo: 'audio', gravando: true }); }).catch(function () {});
  g.rec.ondataavailable = function (e) {
    if (!e.data.size) return; var n = g.partes.push(e.data);
    if (!g.descartar) bd('pedacos', 'readwrite', function (s) { return s.put({ uid: g.uid, n: n, b: e.data }); }).catch(function () {});
  };
  g.rec.onstop = async function () {
    som.getTracks().forEach(function (t) { t.stop(); }); clearInterval(g.rel); if (g.ctx) g.ctx.close(); if (g.tela) g.tela.release().catch(function () {});
    grav = null;
    if (g.descartar || !g.partes.length) await esquecer(g.uid);
    else {
      await enfileirar(ex, new Blob(g.partes, { type: g.mime }), g.nome, 'audio', g.tempo, g.uid);
      bd('pedacos', 'readwrite', function (s) { return s.delete(faixa(g.uid)); }).catch(function () {});
    }
    if (g.soltar) g.soltar(); pintarMeios();
  };
  som.getAudioTracks()[0].onended = function () { if (g.rec.state !== 'inactive') g.rec.stop(); };
  try { g.ctx = new (window.AudioContext || window.webkitAudioContext)(); g.an = g.ctx.createAnalyser(); g.an.fftSize = 512; g.ctx.createMediaStreamSource(som).connect(g.an); } catch (e) {}
  if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (t) { if (grav === g) g.tela = t; else t.release(); }).catch(function () {});
  g.rec.start(3000); var antes = performance.now(), dados = new Uint8Array(256);
  g.rel = setInterval(function () {
    var a = performance.now(); if (g.rec.state === 'recording') g.tempo += (a - antes) / 1000; antes = a;
    var t = $('.grav .tempo'), n = $('.nivel i'); if (t) t.textContent = relogio(g.tempo);
    if (n && g.an) { g.an.getByteTimeDomainData(dados); var p = 0; dados.forEach(function (v) { p = Math.max(p, Math.abs(v - 128)); }); n.style.width = (g.rec.state === 'recording' ? Math.min(100, p * 1.6) : 0) + '%'; }
  }, 150);
  pintarMeios();
}
function parar(descartar) { if (!grav || !grav.rec) return; if (descartar && !confirm('Descartar esta gravação?')) return; if (!grav || !grav.rec) return; grav.descartar = descartar; if (grav.rec.state !== 'inactive') grav.rec.stop(); }

/* ---------- telas ---------- */
var NOME = (/\/trilha-([a-z]+)/.exec(location.pathname) || ['', ''])[1];   // vem do endereço do site: trilha-<nome>-<empresa>
var TITULO = NOME ? 'Trilha ' + NOME.charAt(0).toUpperCase() + NOME.slice(1) : 'Minha trilha';
document.title = TITULO;
function telaEntrada(msg) {
  T = null; tela = null; document.title = TITULO; document.documentElement.style.removeProperty('--cor');
  app.innerHTML = '<main class="entrada"><form><h1>Minha trilha</h1><p>Abra pelo link que você recebeu ou digite o seu código.</p><label for="cod">Código</label><input id="cod" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" required><p class="aviso" role="alert">' + E(msg || '') + '</p><button class="btn">Entrar</button></form></main>';
  $('form').onsubmit = function (e) { e.preventDefault(); var v = $('#cod').value; if (v.trim()) { $('.btn').disabled = true; $('.btn').textContent = 'Entrando...'; entrar(v); } };
}
function semExtra() { return T.dias.filter(function (s) { return !s.extra; }); }
function todos() { return semExtra().reduce(function (l, s) { return l.concat(exs(s)); }, []); }
function exs(s) { return s.itens.filter(function (x) { return !x.duvida; }); }   // as dúvidas do dia não contam como exercício
function duvidas() { return T.dias.reduce(function (l, s) { return l.concat(s.itens.filter(function (x) { return x.duvida; })); }, []); }
function proximo(depois) { var L = todos(), i = depois ? L.findIndex(function (x) { return x.id === depois; }) + 1 : 0; return L.slice(i).concat(L.slice(0, i)).find(function (x) { return !feito(x.id); }); }
function duracao(L) { var m = L.reduce(function (t, x) { return t + x.min; }, 0); return Math.floor(m / 60) + 'h' + ('0' + m % 60).slice(-2); }
function rotulo(s) { return s === 'sim' ? 'Concluído' : 'Em andamento'; }
function telaInicio() {
  var L = todos(), ok = L.filter(function (x) { return feito(x.id); }).length, px = proximo();
  document.title = TITULO;
  app.innerHTML = '<header class="topo"><div class="larg"><p class="ola">Olá, ' + E(T.nome) + '</p><h1>' + E(T.projeto) + '</h1><p class="intro">' + E(T.intro) + '</p>' +
    '<div class="trilho" aria-hidden="true">' + semExtra().map(function (s) { return '<span style="--n:' + exs(s).length + '">' + exs(s).map(function (x) { return '<i class="' + situacao(x.id) + '"></i>'; }).join('') + '</span>'; }).join('') + '</div>' +
    '<p class="conta">' + ok + ' de ' + L.length + ' exercícios concluídos</p></div></header><main class="larg">' +
    duvidas().filter(function (x) { return !feito(x.id); }).map(function (x) { return '<section class="aviso-duv"><div><h2>' + E(x.titulo) + '</h2><p>' + E(x.resumo) + '</p></div><a class="btn" href="#/' + x.id + '">' + (x.conferir ? 'Conferir respostas' : temResposta(x.id) ? 'Continuar' : 'Ver dúvidas') + '</a></section>'; }).join('') +
    (faltam().length ? '<section class="aviso-duv fim"><div><h2>' + E(T.pendencias.titulo) + '</h2><p>' + E(T.pendencias.resumo) + '</p></div><a class="btn" href="#/pendencias">' + (faltam().length < T.pendencias.itens.length ? 'Continuar' : 'Começar') + '</a></section>' : px ? '<section class="prox"><div><p class="rot">' + (ok || temResposta(px.id) ? 'Continue por aqui' : 'Comece por aqui') + '</p><h2>' + E(px.titulo) + '</h2><p>Leva cerca de ' + px.min + ' minutos.</p></div><a class="btn" href="#/' + px.id + '">Abrir exercício</a></section>'
        : '<section class="prox"><div><h2>Você concluiu os ' + semExtra().length + ' dias</h2><p>' + E(T.fim) + '</p></div>' + (T.aviso ? '<a class="btn" target="_blank" rel="noopener" href="' + E(T.aviso.url) + '">' + E(T.aviso.texto) + '</a>' : '') + '</section>') +
    T.dias.map(function (s, i) {
      return '<section class="semana"><header><h2>' + (s.extra ? '' : 'Dia ' + (i + 1) + '. ') + E(s.titulo) + '</h2><span>' + duracao(exs(s)) + '</span></header><p>' + E(s.objetivo) + '</p><ul class="lista">' +
        exs(s).map(function (x) { var st = situacao(x.id); return linha(x.id, (s.extra ? '' : x.n + '. ') + x.titulo, st, st ? rotulo(st) : x.min + ' min'); }).join('') +
        s.itens.filter(function (x) { return x.duvida; }).map(function (x) { var st = situacao(x.id); return linha(x.id, x.titulo, st, st === 'sim' && x.conferir ? 'Conferido' : st ? rotulo(st) : x.conferir ? 'Já respondidas' : 'Para responder').replace('<li>', '<li class="duv">'); }).join('') + '</ul>' + (s.espera ? '<p class="espera-duv">' + E(s.espera) + '</p>' : '') + '</section>';
    }).join('') + '</main><footer class="notas"><div class="larg"><div><h2>Como funciona</h2><ul><li>São ' + semExtra().length + ' dias. Reserve cerca de 2 horas por dia, de uma vez ou em blocos.</li><li>Áudio é o jeito mais rápido de responder.</li><li>Pode deixar uma pergunta em branco e voltar depois.</li><li>Tudo é salvo sozinho. Você pode parar e voltar quando quiser.</li></ul></div><div><h2>Um cuidado</h2><p>' + E(T.regra) + '</p></div><button class="sair">Sair deste aparelho</button></div></footer>';
  $('.sair').onclick = sair;
}
function linha(id, t, st, lado) { return '<li><a href="#/' + id + '"><span class="marca ' + st + '">' + ic(CERTO) + '</span><span>' + E(t) + '</span><em class="' + (st === 'sim' ? 'sim' : '') + '">' + E(lado) + '</em></a></li>'; }
/* ---------- complementos depois do último dia: levam de volta ao campo original ---------- */
function pendencias() { return T.pendencias && !proximo() ? T.pendencias.itens : []; }   // só aparecem com todos os exercícios concluídos
function faltam() { return pendencias().filter(function (q) { return estadoPend(q) !== 'sim'; }); }
/* Cada regra de q.ok precisa valer; "|" separa alternativas. k: texto ou envio, .k: só texto, @k: só áudio, #k: só envio, a!b: a preenchido e diferente de b, *: nada falta no exercício. */
function estadoPend(q) {
  var x = exercicio(q.id), e = dadosDe(q.id), txt = function (k) { return Array.isArray(e[k]) ? e[k].length > 0 : !!String(e[k] == null ? '' : e[k]).trim(); };
  var n = q.ok.filter(function (r) { return r.split('|').some(function (k) {
    var c = k.charAt(0), d = k.slice(1), ab = k.split('!');
    if (k === '*') return !F[x.m.tipo].falta(x.m, e).length;
    if (ab[1]) return txt(ab[0]) && String(e[ab[0]]).trim() !== String(e[ab[1]] || '').trim();
    if (c === '.') return txt(d);
    if (c === '@') return naVaga(q.id, d).some(function (a) { return a.tipo === 'audio'; });
    if (c === '#') return naVaga(q.id, d).length > 0;
    return txt(k) || naVaga(q.id, k).length > 0;
  }); }).length;
  return n === q.ok.length ? 'sim' : n ? 'meio' : '';
}
function guiaHtml(q) { return '<p><b>O que falta:</b> ' + E(q.falta) + '</p><p><b>O que esperamos:</b> ' + E(q.espera) + '</p>' + (q.exemplo ? '<p class="exp"><b>Exemplo:</b> ' + E(q.exemplo) + '<small>' + E(T.ficticia) + '</small></p>' : ''); }
function telaPendencias() {
  var P = T.pendencias, L = pendencias(), fal = faltam(); if (!L.length) { location.hash = '#/'; return; }
  document.title = P.titulo + ' · ' + TITULO;
  app.innerHTML = '<main class="larg ex mod"><a class="volta" href="#/">' + ic(SETA) + 'Todos os exercícios</a><h1 tabindex="-1">' + E(P.titulo) + '</h1><p class="perg">' + E(P.texto) + '</p><p class="conta">' + (L.length - fal.length) + ' de ' + L.length + ' completos</p>' +
    (fal.length ? '' : '<div class="feito"><strong>Tudo completo</strong>' + (T.aviso ? '<a target="_blank" rel="noopener" href="' + E(T.aviso.url) + '">' + E(T.aviso.texto) + '</a>' : '<a href="#/">Ver a trilha</a>') + '</div>') +
    L.map(function (q) { var st = estadoPend(q); return '<details class="pend"' + (q === fal[0] ? ' open' : '') + '><summary><span class="marca ' + st + '">' + ic(CERTO) + '</span><span>' + E(q.titulo) + '<small>' + (st ? (st === 'sim' ? 'Completo' : 'Em andamento') : 'cerca de ' + q.min + ' min') + '</small></span></summary><div>' + guiaHtml(q) + '<a class="btn' + (st === 'sim' ? ' linha' : '') + '" href="#/p/' + q.id + '">' + (st === 'sim' ? 'Rever a resposta' : 'Ir para a pergunta') + '</a></div></details>'; }).join('') + '</main>';
  scrollTo(0, 0);
}
function telaExercicio(id, q) {
  var x, s;
  T.dias.forEach(function (w, i) { w.itens.forEach(function (y) { if (y.id === id) { x = y; s = i; } }); });
  if (!x) { location.hash = '#/'; return; }
  tela = { id: id };
  document.title = x.titulo + ' · ' + TITULO;
  if (x.m && F[x.m.tipo]) return telaModelo(x, s, q);
  app.innerHTML = '<main class="larg ex"><a class="volta" href="#/">' + ic(SETA) + 'Todos os exercícios</a><p class="onde">Dia ' + (s + 1) + ' · Exercício ' + x.n + ' de ' + T.total + ' · ' + x.min + ' min</p><h1 tabindex="-1">' + E(x.titulo) + '</h1><p class="perg">' + E(x.pergunta) + '</p>' +
    (x.pontos && x.pontos.length ? '<section class="ficha"><h2>Passe por estes pontos</h2><ul>' + x.pontos.map(function (f) { return '<li>' + E(f) + '</li>'; }).join('') + '</ul></section>' : '') +
    (x.vira ? '<p class="vira">Sua resposta vira: ' + E(x.vira.toLowerCase()) + '.</p>' : '') +
    (x.ficha ? '<section class="ficha"><h2>Ficha de aula: passe por estes pontos</h2><ol>' + T.ficha.map(function (f) { return '<li>' + E(f) + '</li>'; }).join('') + '</ol></section>' : '') +
    '<div id="feito"></div><section class="resp"><h2>' + 'Sua resposta' + '</h2><p class="cuidado">' + 'Melhor formato: ' + E(x.responda.toLowerCase()) + '. ' + E(T.regra) + '</p><div id="meios"></div><ul class="env"></ul><label class="txt" for="txt">Se preferir, escreva</label><textarea id="txt" maxlength="20000" placeholder="Escreva como você fala"></textarea></section></main>' +
    '<div class="pe"><div class="larg"><p role="status"></p><button class="btn linha" id="salvar">Salvar</button><button class="btn" id="concluir">Concluir</button></div></div>';
  scrollTo(0, 0);
  var t = $('#txt'); t.value = textoDe(id);
  t.oninput = function () { var a = itens['texto:' + id], p = pend['texto:' + id]; pendurar('texto:' + id, { texto: t.value, base: p ? p.base : a ? a.rev : 0 }); agendar(1500); };
  t.onblur = function () { if (pend['texto:' + id]) salvar(); };
  $('#salvar').onclick = async function () { semRede = false; processarJa(); if (!Object.keys(pend).length && !fila.length) avisar(temResposta(id) ? 'Tudo salvo' : 'Ainda não há resposta para salvar', temResposta(id) ? 'sim' : ''); else await salvar(); };
  $('#concluir').onclick = function () {
    if (grav) return avisar('Termine a gravação antes de concluir', 'nao');
    concluir(id);
  };
  $('.env').onclick = function (e) { var b = e.target.closest('button'); if (b) tirar(b.dataset.uid); };
  pintarMeios(); pintarEnvios(); pintarFeito();
}
function concluir(id) {
  var vai = !feito(id); if (vai && !temResposta(id) && !(exercicio(id) || {}).conferir) return avisar('Responda antes de concluir', 'nao');
  pendurar('feito:' + id, { valor: vai }); salvar(); pintarFeito(); if (vai) $('#feito').scrollIntoView({ block: 'center' });
}

/* ---------- formatos novos (modelos.js) ---------- */
function botaoMic(k, rot, txt) { var on = grav && grav.k === k && grav.ex === tela.id, n = naVaga(tela.id, k).filter(function (a) { return a.tipo === 'audio'; }).length; return '<button class="mic' + (on ? ' on' : n ? ' ok' : '') + '" data-mic="' + k + '" data-rot="' + E(rot) + '"' + (grav && !on ? ' disabled' : '') + '>' + ic(on ? PARA : MIC) + (on ? 'Gravando' : n ? (n > 1 ? n + ' áudios' : 'Áudio gravado') + '. Gravar mais' : E(txt || 'Contar em áudio')) + '</button>'; }
function botaoArq(k, rot, txt) { var n = naVaga(tela.id, k).filter(function (a) { return a.tipo !== 'audio'; }).length; return '<button class="mic' + (n ? ' ok' : '') + '" data-arq="' + k + '" data-rot="' + E(rot) + '">' + ic(CLIPE) + (n ? (n > 1 ? n + ' arquivos' : '1 arquivo') + '. Enviar mais' : E(txt)) + '</button>'; }
var F = window.MODELOS({ E: E,
  tem: function (k) { return naVaga(tela ? tela.lendo || tela.id : '', k).length > 0; },
  mic: botaoMic,
  arq: botaoArq,
  redondo: function (k, rot) { var on = grav && grav.k === k && grav.ex === tela.id, n = naVaga(tela.id, k).length; return '<div class="centro"><button class="redondo' + (on ? ' on' : '') + '" data-mic="' + k + '" data-rot="' + E(rot) + '" aria-label="' + (on ? 'Terminar gravação' : 'Gravar resposta') + '">' + ic(on ? PARA : MIC) + '</button><p class="leg">' + (on ? 'Gravando' : n ? 'Resposta guardada. Toque para gravar mais' : 'Toque para responder') + '</p></div>'; }
});
function exercicio(id) { var r = null; T.dias.forEach(function (d) { d.itens.forEach(function (y) { if (y.id === id) r = y; }); }); return r; }
function resumoDe(y) { var a = tela.lendo; tela.lendo = y.id; try { return F[y.m.tipo].resumo(y.m, dadosDe(y.id)); } finally { tela.lendo = a; } }
function linhasHtml(L) { return '<ul>' + L.map(function (l) { return '<li>' + (l[0] ? '<b>' + E(l[0]) + '</b>' + (l[1] ? ': ' : '') : '') + E(l[1]) + '</li>'; }).join('') + '</ul>'; }
function redesenhar(foco) { if (tela && tela.r) tela.r(foco); }
function telaModelo(x, s, q) {
  var c = x.m, m = F[c.tipo], extra = T.dias[s].extra, e = dadosDe(x.id), v = Object.assign({ i: 0 }, q && q.v);
  if (c.de && !Object.keys(e).length) { var d = dadosDe(c.de); Object.keys(d).forEach(function (k) { if (/^f0-/.test(k)) e[k] = d[k]; }); }
  tela = { id: x.id, x: x, e: e, q: q };
  var antes = (x.lembra || []).map(exercicio).filter(function (y) { return y && y.m; }).map(function (y) { var L = resumoDe(y).filter(function (l) { return l[1]; }); return L.length ? '<h3>' + E(y.titulo) + '</h3>' + linhasHtml(L) : ''; }).join('');
  app.innerHTML = '<main class="larg ex mod"><a class="volta" href="#/' + (q ? 'pendencias' : '') + '">' + ic(SETA) + (q ? 'Voltar para a lista' : 'Todos os exercícios') + '</a><p class="onde">' + (x.duvida ? 'Depois do Dia ' + (s + 1) : extra ? E(T.dias[s].titulo) : 'Dia ' + (s + 1) + ' · Exercício ' + x.n + ' de ' + T.total) + ' · cerca de ' + (q || x).min + ' min</p><h1 tabindex="-1">' + E((q || x).titulo) + '</h1>' + (q ? '<section class="guia">' + guiaHtml(q) + '<div class="gmic"></div><button class="btn linha" id="irpara">' + (q.mic ? 'Prefiro escrever' : 'Ir para o campo') + '</button></section><h2 class="sep">' + E(x.titulo) + '</h2>' : '<p class="perg">' + E(x.pergunta) + '</p>') +
    (x.ctx && !q ? '<section class="ficha"><h2>' + E(x.ctx.t) + '</h2><ul>' + x.ctx.l.map(function (l) { return '<li>' + E(l) + '</li>'; }).join('') + '</ul></section>' : '') +
    (antes && !q ? '<details class="exemplo antes"><summary>Rever o que você já respondeu</summary><div>' + antes + '</div></details>' : '') +
    (x.ex && !q ? '<details class="exemplo"><summary>Ver um exemplo</summary><div><p>' + E(x.ex) + '</p><small>' + E(T.ficticia) + '</small></div></details>' : '') +
    '<section class="ferr"></section><section class="ideias"></section><section class="resp" hidden><h2>Seus áudios e arquivos</h2><ul class="env"></ul></section><div id="feito"></div></main><div id="meios" class="flut"></div><input type="file" id="arqs" multiple hidden>' +
    '<div class="pe"><div class="larg"><p role="status"></p><button class="btn linha" id="salvar">Salvar</button><button class="btn" id="concluir">Concluir</button></div></div>';
  scrollTo(0, 0);
  var caixa = $('.ferr'), ide = $('.ideias'), gmic = $('.gmic'), alvo = null;
  function legivel() { var L = m.resumo(c, e); if (String(e.ideias || '').trim()) L = L.concat([['Ideias novas', e.ideias]]); return L.map(function (l) { return l[0] + (l[0] && l[1] ? ': ' : '') + l[1]; }).join('\n'); }
  function mudou() {
    var j = JSON.stringify(e); if (j.length > 19000) return avisar('Texto longo demais. Conte o resto em áudio.', 'nao');
    escrever(x.id, legivel().slice(0, 19900 - MARCA.length - j.length) + MARCA + j);
  }
  tela.mudou = mudou;
  function cada(q, f) { [caixa, ide, gmic].forEach(function (b) { if (b) Array.prototype.forEach.call(b.querySelectorAll(q), f); }); }
  function r(foco) {
    caixa.innerHTML = m.ver(c, e, v);
    ide.innerHTML = '<label class="cp" for="c-ideias">Tem uma ideia nova ou quer mudar algo aqui?</label><textarea rows="1" class="auto" id="c-ideias" data-c="ideias" maxlength="1500" placeholder="Espaço livre, se quiser">' + E(e.ideias) + '</textarea><div class="lado">' + botaoMic('ideias', 'Ideias novas') + '</div><div class="anexos"><h2>Fotos e arquivos</h2><p class="dica">Escreveu à mão? Mande a foto. Também pode enviar imagem, vídeo, áudio ou documento, quantos quiser.</p>' + botaoArq('anexo', 'Anexo', 'Enviar foto ou arquivo') + '</div>';
    if (q && q.mic) gmic.innerHTML = botaoMic(q.mic[0], q.mic[1], 'Gravar a resposta');
    if (m.liga) m.liga(caixa, c, e, v, r, mudou);
    if (m.pinta) m.pinta(caixa, c, e, v);
    cada('[data-c]', function (b) { b.addEventListener('input', function () { e[b.dataset.c] = b.value; mudou(); if (m.pinta) m.pinta(caixa, c, e, v); }); b.addEventListener('blur', function () { if (pend['texto:' + x.id]) salvar(); }); });
    cada('[data-k]', function (b) { b.onclick = function () { var k = b.dataset.k, o = b.dataset.v; if ('multi' in b.dataset) { var a = Array.isArray(e[k]) ? e[k] : []; e[k] = a.indexOf(o) > -1 ? a.filter(function (z) { return z !== o; }) : a.concat(o); } else e[k] = e[k] === o ? '' : o; mudou(); r('[data-k="' + k + '"][data-v="' + CSS.escape(o) + '"]'); }; });
    cada('[data-ir]', function (b) { b.onclick = function () { if (grav) parar(false); v.i = +b.dataset.ir; r(); if (caixa.getBoundingClientRect().top < 0) caixa.scrollIntoView(); }; });
    cada('[data-mic]', function (b) { b.onclick = function () { if (grav && grav.k === b.dataset.mic) parar(false); else gravar(x.id, b.dataset.mic, b.dataset.rot); }; });
    cada('[data-arq]', function (b) { b.onclick = function () { alvo = [b.dataset.arq, b.dataset.rot]; $('#arqs').click(); }; });
    cada('textarea.auto', function (t) { var f = function () { t.style.height = 'auto'; t.style.height = t.scrollHeight + 4 + 'px'; }; f(); t.addEventListener('input', f); });
    if (q) Array.prototype.forEach.call(caixa.querySelectorAll(q.alvo), function (b) { (b.closest('fieldset') || b).classList.add('alvo'); });
    if (foco) { var y = caixa.querySelector(foco); if (y) y.focus({ preventScroll: true }); }
  }
  tela.r = r;
  if (q) $('#irpara').onclick = function () { var b = caixa.querySelector(q.alvo) || caixa; (b.closest('fieldset') || b).scrollIntoView({ block: 'center' }); if (b.focus) b.focus({ preventScroll: true }); };
  $('#arqs').onchange = function () { var i = this; Array.from(i.files).forEach(function (f) { enfileirar(x.id, f, nomeVaga(alvo[0], alvo[1]) + ' - ' + f.name, 'arquivo'); }); i.value = ''; r(); };
  $('.env').onclick = function (ev) { var b = ev.target.closest('button'); if (b) tirar(b.dataset.uid); };
  $('#salvar').onclick = async function () { semRede = false; processarJa(); if (!Object.keys(pend).length && !fila.length) avisar(temResposta(x.id) ? 'Tudo salvo' : 'Ainda não há resposta para salvar', temResposta(x.id) ? 'sim' : ''); else await salvar(); };
  $('#concluir').onclick = function () { if (grav) return avisar('Termine a gravação antes de concluir', 'nao'); if (q) { location.hash = '#/pendencias'; return; } if (!feito(x.id) && legivel()) mudou(); concluir(x.id); };
  r(); pintarMeios(); pintarEnvios(); pintarFeito();
}
function fecho() {
  var x = tela.x, L = resumoDe(x), a = tela.lendo; tela.lendo = x.id; var N = F[x.m.tipo].falta(x.m, tela.e); tela.lendo = a;
  return '<div class="fecho">' + (x.conferir && !L.length ? '' : '<h2>' + (x.conferir ? 'O que você acrescentou' : 'O que você definiu') + '</h2>') + (L.length ? linhasHtml(L) : x.conferir ? '' : '<p>Está tudo nos seus áudios e arquivos.</p>') + (N.length ? '<h2>Se quiser completar</h2><ul>' + N.map(function (n) { return '<li>' + E(n) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
}
function pintarFeito() {
  if (!tela || !$('#feito')) return; if (tela.q) { $('#concluir').textContent = 'Pronto'; return; } var f = feito(tela.id), px = proximo(tela.id);
  $('#feito').innerHTML = f ? '<div class="feito"><strong>' + (tela.x && tela.x.conferir ? 'Respostas conferidas' : 'Exercício concluído') + '</strong><a href="#/' + (px ? px.id : '') + '">' + (px ? 'Próximo: ' + E(px.titulo) : 'Ver a trilha') + '</a></div>' + (tela.x ? fecho() : '') : '';
  $('#concluir').textContent = f ? 'Reabrir' : tela.x && tela.x.conferir ? 'Está certo' : 'Concluir'; $('#concluir').className = f ? 'btn linha' : 'btn';
}
function pintarMeios() {
  var m = tela && $('#meios'); if (!m) return;
  $('.pe').classList.toggle('some', !!(grav && grav.rec));
  if (grav && grav.rec) {
    var pausado = grav.rec.state === 'paused';
    m.innerHTML = '<div class="grav"><div><strong>' + (pausado ? 'Gravação pausada' : 'Gravando') + '</strong><p>Fale com calma. Deixe esta tela aberta.</p></div><div class="tempo">' + relogio(grav.tempo) + '</div><div class="nivel" aria-hidden="true"><i></i></div><div class="acoes"><button class="btn" id="fim">Terminar e enviar</button><button class="btn linha" id="pausa">' + (pausado ? 'Continuar' : 'Pausar') + '</button><button class="btn linha" id="fora">Descartar</button></div></div>';
    $('#fim').onclick = function () { parar(false); }; $('#fora').onclick = function () { parar(true); };
    $('#pausa').onclick = function () { if (pausado) grav.rec.resume(); else grav.rec.pause(); pintarMeios(); };
    if (!tela.r) m.scrollIntoView({ block: 'nearest' });
  } else if (tela.r) m.innerHTML = '';
  else {
    m.innerHTML = '<div class="meios"><button class="btn" id="gravar">' + ic(MIC) + 'Gravar áudio</button><button class="btn linha" id="anexar">' + ic(CLIPE) + 'Enviar arquivo</button><input type="file" multiple hidden></div>';
    var id = tela.id, inp = $('#meios input');
    $('#gravar').onclick = function () { gravar(id); }; $('#anexar').onclick = function () { inp.click(); };
    inp.onchange = function () { Array.from(inp.files).forEach(function (f) { enfileirar(id, f, f.name, 'arquivo'); }); inp.value = ''; };
  }
  if (tela.r) tela.r();
}
function pintarEnvios() {
  if (tela && tela.r) $('.resp').hidden = !(arquivos(tela.id).length || fila.some(function (f) { return f.ex === tela.id; }));
  var u = tela && $('.env'); if (u) {
    var L = arquivos(tela.id).concat(fila.filter(function (f) { return f.ex === tela.id; })), vistos = {};
    L.forEach(function (a) {
      vistos[a.uid] = 1; var li = u.querySelector('[data-li="' + a.uid + '"]'), est = a.estado, nome = a.tipo === 'audio' ? 'Áudio' + (a.dur ? ' de ' + relogio(a.dur) : '') + (vaga(a) ? ' · ' + semVaga(a.nome) : '') : semVaga(a.nome);
      if (!li) { li = document.createElement('li'); li.dataset.li = a.uid; li.innerHTML = '<b></b><small></small><button data-uid="' + a.uid + '">Tirar</button><div class="barra" hidden><i></i></div>' + (tocar[a.uid] ? '<audio controls src="' + tocar[a.uid] + '"></audio>' : ''); u.appendChild(li); }
      li.querySelector('b').textContent = nome; li.querySelector('button').setAttribute('aria-label', 'Tirar ' + nome);
      var s = li.querySelector('small');
      s.className = !est ? 'sim' : est === 'falha' ? 'nao' : '';
      s.textContent = !est ? 'Enviado · ' + tamanho(a.tam) : est === 'falha' ? a.msg : a.pausa ? (a.soMemoria ? 'Esperando a internet. Não feche esta página.' : 'Esperando a internet. Está guardado neste aparelho.') : 'Enviando ' + (a.pct || 0) + '%';
      var b = li.querySelector('.barra'); b.hidden = est !== 'espera'; b.firstChild.style.width = (a.pct || 0) + '%';
    });
    Array.from(u.children).forEach(function (li) { if (!vistos[li.dataset.li]) li.remove(); });
  }
  pintarEstado();
}
function avisar(t, c) { var p = $('.pe p'); if (p) { p.textContent = t; p.className = c || ''; } }
function pintarEstado() {
  if (!tela) return;
  var n = fila.filter(function (f) { return f.estado === 'espera'; }), ha = Object.keys(pend).length;
  if (salvando) avisar('Salvando...');
  else if (ha && semRede) avisar(semEspaco ? 'Sem internet. Não feche esta página.' : 'Sem internet. Guardado neste aparelho.', 'nao');
  else if (ha) avisar('Salvando...');
  else if (n.length) avisar(n.some(function (f) { return f.pausa; }) ? 'Arquivo esperando a internet' : 'Enviando ' + (n.length > 1 ? n.length + ' arquivos' : 'arquivo') + '...');
  else if (ultimoSalvo) avisar('Salvo às ' + ultimoSalvo, 'sim');
  else avisar(temResposta(tela.id) ? 'Tudo salvo' : 'Salva sozinho enquanto você responde', temResposta(tela.id) ? 'sim' : '');
}

/* ---------- entrada e navegação ---------- */
function rota() {
  var k = /^#k=([\w-]+)/.exec(location.hash);
  if (k) { history.replaceState(null, '', location.pathname); if (T) { guarda('trilha:codigo', limpa(k[1])); return location.reload(); } return entrar(k[1]); }
  if (!T) return;
  if (grav) parar(false);
  if (Object.keys(pend).length) salvar();
  tela = null; var id = location.hash.replace(/^#\/?/, '');
  var p = /^p\/(.+)$/.exec(id), q = p && pendencias().find(function (y) { return y.id === p[1]; });
  if (id === 'pendencias') telaPendencias(); else if (id) telaExercicio(p ? p[1] : id, q); else { telaInicio(); scrollTo(0, 0); }
  var h = $('h1[tabindex]'); if (h) h.focus({ preventScroll: true });
}
function limpa(c) { return String(c).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
async function entrar(c) {
  codigo = limpa(c); var r;
  for (var i = 0; i < 3 && !r; i++) { try { r = await api({ acao: 'entrar' }); } catch (e) { await espera(1200); } }
  if (r && r.erro) { guarda('trilha:codigo', null); return telaEntrada(r.erro === 'codigo' ? 'Código não encontrado. Confira e tente de novo.' : 'A trilha não abriu. Tente de novo em alguns minutos.'); }
  guarda('trilha:codigo', codigo); var kc = 'trilha:' + codigo + ':copia-dias';
  if (r) guarda(kc, r);
  else {
    r = guarda(kc); semRede = true;   // sem internet: abre a última cópia deste aparelho
    if (!r) { app.innerHTML = '<div class="espera"><p>Não deu para abrir a trilha. Confira a internet.</p><p><button class="btn" style="margin-top:20px">Tentar de novo</button></p></div>'; $('button').onclick = function () { location.reload(); }; return; }
  }
  T = r.trilha; itens = {};
  r.itens.forEach(function (a) { itens[a.k + ':' + (a.uid || a.ex)] = a; });
  pend = guarda(kPend()) || {};
  document.documentElement.style.setProperty('--cor', /^#[0-9a-f]{6}$/i.test(T.cor) ? T.cor : '#2b2430');
  await recuperar(); rota(); processar(); if (Object.keys(pend).length) salvar();
}
async function sair() {
  if (!confirm('Sair deste aparelho? Para voltar, você vai precisar do seu link ou código.')) return;
  await salvar();
  if (Object.keys(pend).length || fila.length) return alert('Ainda há respostas sendo enviadas. Espere terminar para sair.');
  guarda('trilha:' + codigo + ':copia-dias', null); guarda(kPend(), null); guarda('trilha:codigo', null); location.href = location.pathname;
}
function processarJa() { if (acorda) acorda(); processar(); }
addEventListener('hashchange', rota);
addEventListener('online', function () { processarJa(); if (Object.keys(pend).length) salvar(); });
document.addEventListener('visibilitychange', function () { if (document.hidden && Object.keys(pend).length) salvar(); });
addEventListener('beforeunload', function (e) { if (grav || fila.some(function (f) { return f.estado === 'espera'; }) || (semEspaco && Object.keys(pend).length)) { e.preventDefault(); e.returnValue = ''; } });

if (/^#k=/.test(location.hash)) rota();
else { var c = guarda('trilha:codigo'); if (c) entrar(c); else telaEntrada(); }
})();
