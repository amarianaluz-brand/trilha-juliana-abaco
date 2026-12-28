/* Os nove formatos de exercício. Arquivo público: aqui só há formato, nunca nome, pergunta ou exemplo de cliente.
   As perguntas chegam do servidor em x.m. Cada formato recebe c (configuração), e (resposta, um mapa simples) e v (o que está aberto na tela). */
window.MODELOS = function (H) {
'use strict';
var E = H.E, tem = H.tem, mic = H.mic, arq = H.arq;
function campo(e, k, rot, dica, alto) { return '<label class="cp" for="c-' + k + '">' + E(rot) + '</label><textarea ' + (alto ? '' : 'rows="1" class="auto" ') + 'id="c-' + k + '" data-c="' + k + '" maxlength="1500" placeholder="' + E(dica || '') + '">' + E(e[k]) + '</textarea>'; }
function chip(k, valor, on, multi) { return '<button class="chip" data-k="' + k + '" data-v="' + E(valor) + '"' + (multi ? ' data-multi' : '') + ' aria-pressed="' + !!on + '">' + E(valor) + '</button>'; }
function marcado(e, k, o) { return Array.isArray(e[k]) ? e[k].indexOf(o) > -1 : e[k] === o; }
function cheio(t) { return !!String(t == null ? '' : t).trim(); }
function voz(k) { return tem(k) ? ' (em áudio)' : ''; }
function num(t) { t = String(t || '').replace(/[^\d,]/g, '').replace(',', '.'); return parseFloat(t) || 0; }
function reais(n) { return 'R$ ' + Math.round(n).toLocaleString('pt-BR'); }
function q(F, s, f) { Array.prototype.forEach.call(F.querySelectorAll(s), f); }
var M = {};

/* 1. Cartões: um caso, uma pessoa ou uma objeção por vez */
M.cartoes = {
  cheia: function (c, e, i) { return tem('p' + i) || c.campos.every(function (f) { return cheio(e['p' + i + '-' + f[0]]); }); },
  ver: function (c, e, v) {
    var t = this, h = '<div class="abas' + (c.n > 3 ? ' curtas' : '') + '" role="tablist">';
    for (var i = 0; i < c.n; i++) h += '<button role="tab" data-ir="' + i + '" aria-selected="' + (i === v.i) + '" class="' + (t.cheia(c, e, i) ? 'cheia' : '') + '" aria-label="' + E(c.cartao + ' ' + (i + 1)) + '">' + (c.n > 3 ? '' : E(c.cartao) + ' ') + (i + 1) + '</button>';
    h += '</div><div class="cartao"><h2>' + E((c.nomes && c.nomes[v.i]) || c.cartao + ' ' + (v.i + 1)) + '</h2>' + mic('p' + v.i, c.cartao + ' ' + (v.i + 1), 'Contar em áudio') + '<p class="dica ou">Ou escreva:</p>' + c.campos.map(function (f) { return campo(e, 'p' + v.i + '-' + f[0], f[1], f[2]); }).join('');
    if (v.i < c.n - 1) h += '<button class="btn" data-ir="' + (v.i + 1) + '" style="margin-top:18px">Próximo cartão</button>';
    return h + '</div>' + (c.junto ? '<div class="depois">' + campo(e, 'junto', c.junto[0], c.junto[1]) + mic('junto', c.junto[0]) + '</div>' : '');
  },
  resumo: function (c, e) {
    var R = [];
    for (var i = 0; i < c.n; i++) { var L = c.campos.filter(function (f) { return cheio(e['p' + i + '-' + f[0]]); }).map(function (f) { return f[1] + ' ' + e['p' + i + '-' + f[0]]; }); if (L.length || tem('p' + i)) R.push([((c.nomes && c.nomes[i]) || c.cartao + ' ' + (i + 1)) + voz('p' + i), L.join(' | ')]); }
    if (c.junto && (cheio(e.junto) || tem('junto'))) R.push([c.junto[0] + voz('junto'), e.junto || '']);
    return R;
  },
  falta: function (c, e) { var L = []; for (var i = 0; i < c.n; i++) if (!this.cheia(c, e, i)) L.push((c.nomes && c.nomes[i]) || c.cartao + ' ' + (i + 1)); if (c.junto && !cheio(e.junto) && !tem('junto')) L.push(c.junto[0]); return L; }
};

/* 2. Frase para montar */
var NUMERO = /R\$|\d[\d.,]*\s*(mil|milh|reais|%|por cento|vezes)|\bdobr\w*|\btriplic\w*|\bgarant\w*|\bcom certeza\b/i;
M.frase = {
  frase: function (c, e, j) {
    var o = c.partes, g = function (k) { return String(e['f' + j + '-' + k] || '').trim().replace(/[.\s]+$/, ''); };
    return { quem: g('quem'), faz: g('faz'), mesmo: g('mesmo'), ajuda: g('ajuda'), o: o };
  },
  linha: function (c, e, j) { var f = this.frase(c, e, j); return f.quem || f.faz ? 'Ao final, ' + (f.quem || '...') + ' consegue ' + (f.faz || '...') + (f.mesmo ? ', mesmo ' + f.mesmo : '') + (f.ajuda ? '. Isso ajuda a ' + f.ajuda : '') + '.' : ''; },
  ver: function (c, e, v) {
    var j = v.i, F = c.frases, h = '';
    if (F.length > 1) h += '<div class="abas" role="tablist">' + F.map(function (n, i) { return '<button role="tab" data-ir="' + i + '" aria-selected="' + (i === j) + '">' + E(n) + '</button>'; }).join('') + '</div>';
    h += '<p class="frase" id="fr"></p><div id="av" role="status"></div>';
    c.partes.forEach(function (p) {
      var k = 'f' + j + '-' + p.k, op = (p.op[j] || p.op[0] || []);
      h += '<section class="parte"><h2>' + E(p.t) + '</h2>' + (p.dica ? '<p class="dica">' + E(p.dica) + '</p>' : '') + '<div class="chips">' + op.map(function (o) { return chip(k, o, e[k] === o); }).join('') + '</div>' + campo(e, k, 'Ou escreva do seu jeito', '') + '</section>';
    });
    return h + '<fieldset><legend>Leia em voz alta e marque o que for verdade</legend><div class="chips">' + c.testes.map(function (t) { return chip('t' + j, t, marcado(e, 't' + j, t), 1); }).join('') + '</div></fieldset>' + mic('f' + j, F[j] || 'Frase', 'Comentar em áudio');
  },
  pinta: function (F, c, e, v) {
    var f = this.frase(c, e, v.i), s = function (x, y) { return '<span class="' + (x ? 'sim' : '') + '">' + E(x || y) + '</span>'; };
    F.querySelector('#fr').innerHTML = 'Ao final, ' + s(f.quem, 'quem') + ' consegue ' + s(f.faz, 'fazer o quê') + (f.mesmo ? ', mesmo ' + s(f.mesmo) : '') + (f.ajuda ? '. Isso ajuda a ' + s(f.ajuda) : '') + '.';
    var m = NUMERO.exec([f.quem, f.faz, f.mesmo, f.ajuda].join(' . '));
    F.querySelector('#av').innerHTML = m ? '<p class="aviso2">"' + E(m[0]) + '" soa como valor ou resultado garantido. Pode dizer que ajuda a faturar mais, sem número e sem garantia.</p>' : '';
  },
  resumo: function (c, e) { var t = this; return c.frases.map(function (n, j) { return [n + voz('f' + j), t.linha(c, e, j) + ((e['t' + j] || []).length ? ' [' + e['t' + j].join(' ') + ']' : '')]; }).filter(function (l) { return l[1] || / \(em áudio\)$/.test(l[0]); }); },
  falta: function (c, e) { var t = this, L = []; c.frases.forEach(function (n, j) { var f = t.frase(c, e, j); if (!f.quem || !f.faz) L.push(n); }); return L; }
};

/* 3. Conversa por voz: uma pergunta por tela */
M.conversa = {
  ver: function (c, e, v) {
    var Q = c.qs, k = 'q' + v.i, ok = function (i) { return tem('q' + i) || cheio(e['q' + i]); };
    return '<div class="pts" aria-hidden="true">' + Q.map(function (_, i) { return '<i class="' + (ok(i) ? 'sim' : i === v.i ? 'aqui' : '') + '"></i>'; }).join('') + '</div><div class="conv"><div><p class="n">Pergunta ' + (v.i + 1) + ' de ' + Q.length + '</p><p class="q">' + E(Q[v.i][0]) + '</p></div>' + (Q[v.i][1] ? '<p class="t">' + E(Q[v.i][1]) + '</p>' : '') + H.redondo(k, 'Pergunta ' + (v.i + 1) + ' ' + Q[v.i][0]) + '<div class="nav"><button data-ir="' + (v.i - 1) + '"' + (v.i ? '' : ' disabled') + '>Voltar</button><button data-ir="' + (v.i + 1) + '"' + (v.i < Q.length - 1 ? '' : ' disabled') + '>' + (ok(v.i) ? 'Próxima' : 'Pular por enquanto') + '</button></div></div>' + campo(e, k, 'Prefere escrever?', 'Escreva como você fala');
  },
  resumo: function (c, e) { return c.qs.map(function (x, i) { return [x[0] + voz('q' + i), e['q' + i] || '']; }).filter(function (l, i) { return cheio(l[1]) || tem('q' + i); }); },
  falta: function (c, e) { return c.qs.filter(function (_, i) { return !tem('q' + i) && !cheio(e['q' + i]); }).map(function (x) { return x[0]; }); }
};

/* 4. Ordenar e dividir em etapas */
var CE = ['#7a2030', '#1f5d7a', '#8a5a00', '#1d6b45', '#5a3d8a', '#7a3b1f'];
M.ordenar = {
  l: function (c, e) { return e.l || c.lista; },
  et: function (c, e) { var n = -1; return this.l(c, e).map(function (_, i) { if (i === 0 || (e.c || {})[i]) n++; return n; }); },
  ver: function (c, e) {
    var L = this.l(c, e), T = this.et(c, e), h = '';
    L.forEach(function (x, i) {
      var cor = CE[T[i] % 6];
      if (i === 0 || (e.c || {})[i]) h += '<li class="et" style="--e:' + cor + '"><span>Etapa ' + (T[i] + 1) + '</span>' + (i ? '<button data-corte="' + i + '">Juntar com a de cima</button>' : '') + '</li>';
      else h += '<li><button class="corte" data-corte="' + i + '">+ Começar nova etapa aqui</button></li>';
      h += '<li class="p" style="--e:' + cor + '"><textarea rows="1" class="auto" data-l="' + i + '" maxlength="200" aria-label="Passo ' + (i + 1) + '">' + E(x) + '</textarea><button data-mv="' + i + ',-1" aria-label="Subir"' + (i ? '' : ' disabled') + '>↑</button><button data-mv="' + i + ',1" aria-label="Descer"' + (i < L.length - 1 ? '' : ' disabled') + '>↓</button></li>';
    });
    var n = T[T.length - 1] + 1;
    h = '<h2>1. Arrume e divida</h2><p class="dica">Toque no texto para corrigir. Apague o texto de um passo para tirar ele da lista.</p><ol class="ord">' + h + '</ol><button class="mic" id="mais">+ Incluir um passo que faltou</button>';
    h += n < 3 || n > 5 ? '<p class="aviso2">' + (n < 3 ? 'Você tem ' + n + (n > 1 ? ' etapas' : ' etapa') + '. Divida até chegar a pelo menos 3.' : 'Você tem ' + n + ' etapas. Junte algumas: até 5 o aluno guarda de cabeça.') + '</p>' : '<p class="bom">' + n + ' etapas. Agora dê nome a cada uma.</p>';
    h += '<h2 class="sep">2. Dê nome</h2><p class="dica">Uma ou duas palavras. O nome que você usaria com a sua equipe.</p>';
    for (var k = 0; k < n; k++) h += '<div class="dupla" style="--e:' + CE[k % 6] + '">' + campo(e, 'nome' + k, 'Nome da etapa ' + (k + 1)) + campo(e, 'pronto' + k, 'O que fica pronto no fim dela?') + '</div>';
    return h + mic('etapas', 'Explicação das etapas', 'Explicar as etapas em áudio');
  },
  liga: function (F, c, e, v, r, mudou) {
    var t = this, L = function () { if (!e.l) e.l = c.lista.slice(); if (!e.c) e.c = {}; return e.l; };
    q(F, '[data-corte]', function (b) { b.onclick = function () { var i = b.dataset.corte; L(); if (e.c[i]) delete e.c[i]; else e.c[i] = 1; mudou(); r('[data-corte="' + i + '"]'); }; });
    q(F, '[data-mv]', function (b) { b.onclick = function () { var x = b.dataset.mv.split(','), i = +x[0], j = i + +x[1], l = L(), a = l[i]; l[i] = l[j]; l[j] = a; mudou(); r('[data-mv="' + j + ',' + x[1] + '"]'); }; });
    q(F, '[data-l]', function (b) {
      b.oninput = function () { L()[+b.dataset.l] = b.value; mudou(); };
      b.onchange = function () { if (cheio(b.value) || t.l(c, e).length < 2) return; var i = +b.dataset.l, n = {}; L(); Object.keys(e.c).forEach(function (k) { k = +k; k = k > i ? k - 1 : k; if (k) n[k] = 1; }); e.l.splice(i, 1); e.c = n; mudou(); r(); };
    });
    F.querySelector('#mais').onclick = function () { L().push('Novo passo'); mudou(); r('[data-l="' + (e.l.length - 1) + '"]'); };
  },
  resumo: function (c, e) { if (!e.l && !tem('etapas')) return []; var T = this.et(c, e), L = this.l(c, e), R = []; for (var k = 0; k <= T[T.length - 1]; k++) R.push(['Etapa ' + (k + 1) + (cheio(e['nome' + k]) ? ': ' + e['nome' + k] : ''), L.filter(function (_, i) { return T[i] === k; }).join('; ') + (cheio(e['pronto' + k]) ? '. Fica pronto: ' + e['pronto' + k] : '')]); if (tem('etapas')) R.push(['Explicação (em áudio)', '']); return R; },
  falta: function (c, e) { var n = this.et(c, e).pop() + 1, L = []; if (n < 3) L.push('Dividir em pelo menos 3 etapas'); for (var k = 0; k < n; k++) if (!cheio(e['nome' + k])) L.push('Nome da etapa ' + (k + 1)); return L; }
};

/* 5. Linha do tempo ao contrário */
M.tempo = {
  at: function (c, e) { var a = c.n; while (a > 0 && cheio(e['m' + a])) a--; return a; },
  nome: function (c, m) { return (c.nomes && c.nomes[m - 1]) || c.unid + ' ' + m; },
  ver: function (c, e, v) {
    var t = this, at = t.at(c, e), h, m;
    if (at === 0 && v.f === undefined && c.rasc.some(function (_, i) { return c.det.some(function (d) { return cheio(e['d' + (i + 1) + '-' + d[0]]) || tem('m' + (i + 1)); }); })) v.f = 2;
    if (v.f !== 2 || at) {
      h = '<h2>1. O caminho</h2><p class="dica">Prefere corrigir em vez de criar?</p><button class="mic" id="rasc">Começar com um rascunho</button><ol class="meses" reversed>';
      for (m = c.n; m >= Math.max(1, at); m--) {
        h += '<li data-m="' + m + '" class="' + (cheio(e['m' + m]) ? 'sim' : '') + '">';
        if (m === at) h += '<p class="forte">' + E(m === c.n ? c.fim : c.antes.replace('{x}', t.nome(c, m).toLowerCase())) + '</p><div class="chips">' + c.rasc.filter(function (x) { for (var k = 1; k <= c.n; k++) if (e['m' + k] === x) return false; return true; }).map(function (x) { return chip('m' + m, x); }).join('') + '</div><label class="cp" for="outro">Ou escreva</label><textarea rows="1" class="auto" id="outro" maxlength="400"></textarea><button class="mic" id="usar">Usar este</button>';
        else h += '<span class="mm">' + E(t.nome(c, m)) + '</span><textarea rows="1" class="auto forte" data-c="m' + m + '" maxlength="400" aria-label="' + E(t.nome(c, m)) + '">' + E(e['m' + m]) + '</textarea>';
        h += '</li>';
      }
      return h + '</ol>' + (at === 0 ? '<button class="btn" id="f2">' + E(c.seguir) + '</button>' : '');
    }
    h = '<h2>2. ' + E(c.titulo2) + '</h2><p class="dica">Agora do começo. Pode falar em vez de escrever.</p><ol class="meses">';
    for (m = 1; m <= c.n; m++) h += '<li data-m="' + m + '" class="sim"><span class="mm">' + E(t.nome(c, m)) + '</span><strong>' + E(e['m' + m]) + '</strong>' + mic('m' + m, t.nome(c, m), 'Contar em áudio') + c.det.map(function (d) { return campo(e, 'd' + m + '-' + d[0], d[1], d[2]); }).join('') + '</li>';
    return h + '</ol><button class="btn linha" id="f1">Voltar ao caminho</button>';
  },
  liga: function (F, c, e, v, r, mudou) {
    var at = this.at(c, e), g = function (s, f) { var b = F.querySelector(s); if (b) b.onclick = f; };
    g('#usar', function () { var x = F.querySelector('#outro').value.trim(); if (x) { e['m' + at] = x; mudou(); r('#outro,#f2'); } });
    g('#rasc', function () { for (var i = 1; i <= c.n; i++) if (!cheio(e['m' + i])) e['m' + i] = c.rasc[i - 1]; mudou(); r('#f2'); });
    g('#f2', function () { v.f = 2; r(); F.scrollIntoView(); }); g('#f1', function () { v.f = 1; r(); F.scrollIntoView(); });
  },
  resumo: function (c, e) { var R = []; for (var m = 1; m <= c.n; m++) { var D = c.det.filter(function (d) { return cheio(e['d' + m + '-' + d[0]]); }).map(function (d) { return d[1] + ' ' + e['d' + m + '-' + d[0]]; }); if (cheio(e['m' + m]) || tem('m' + m)) R.push([this.nome(c, m) + voz('m' + m), [e['m' + m] || ''].concat(D).join(' | ')]); } return R; },
  falta: function (c, e) { var L = []; for (var m = 1; m <= c.n; m++) if (!cheio(e['m' + m])) L.push(this.nome(c, m)); else if (!tem('m' + m) && !c.det.every(function (d) { return cheio(e['d' + m + '-' + d[0]]); })) L.push('Detalhes: ' + this.nome(c, m).toLowerCase()); return L; }
};

/* 6. Aula em blocos */
M.blocos = {
  min: function (c, e, i) { return +(e['min' + i] || c.bl[i][2]); },
  ok: function (e, i) { return tem('b' + i) || cheio(e['b' + i]); },
  ver: function (c, e, v) {
    var t = this, b = c.bl[v.i], k = 'b' + v.i, tot = c.bl.reduce(function (a, _, i) { return a + t.min(c, e, i); }, 0), u = v.i === c.bl.length - 1;
    return '<h2>' + E(c.nome) + ' tem ' + tot + ' minutos</h2><p class="dica">O tempo é a nossa sugestão. Mude se quiser.</p><div class="barra-aula">' + c.bl.map(function (x, i) { var m = t.min(c, e, i); return '<button style="--m:' + Math.max(m, 8) + '" data-ir="' + i + '" aria-pressed="' + (i === v.i) + '" aria-label="' + E(x[0]) + ', ' + m + ' minutos" class="' + (t.ok(e, i) ? 'sim' : '') + '">' + m + '</button>'; }).join('') + '</div><div class="bloco"><div class="cab"><h2>' + E(b[0]) + '</h2><div class="min"><button data-min="-5" aria-label="Menos 5 minutos">−</button>' + t.min(c, e, v.i) + ' min<button data-min="5" aria-label="Mais 5 minutos">+</button></div></div><p class="q">' + E(b[1]) + '</p><div class="lado">' + mic(k, b[0], 'Contar em áudio') + arq(k, b[0], 'Enviar imagem ou arquivo') + '</div>' + campo(e, k, 'Ou escreva em tópicos') + '<button class="btn" data-ir="' + (u ? 0 : v.i + 1) + '" data-topo style="margin-top:14px">' + (u ? 'Voltar para o primeiro bloco' : 'Próximo bloco: ' + E(c.bl[v.i + 1][0].toLowerCase())) + '</button></div>' + (c.fora ? campo(e, 'fora', c.fora[0], c.fora[1]) : '');
  },
  liga: function (F, c, e, v, r, mudou) { var t = this; q(F, '[data-min]', function (b) { b.onclick = function () { e['min' + v.i] = Math.max(5, t.min(c, e, v.i) + +b.dataset.min); mudou(); r('[data-min="' + b.dataset.min + '"]'); }; }); },
  resumo: function (c, e) { var t = this, R = c.bl.map(function (b, i) { return [b[0] + ', ' + t.min(c, e, i) + ' min' + voz('b' + i), e['b' + i] || '', t.ok(e, i)]; }).filter(function (l) { return l[2]; }); if (cheio(e.fora)) R.push(['Fica para depois', e.fora]); return R; },
  falta: function (c, e) { var t = this; return c.bl.filter(function (_, i) { return !t.ok(e, i); }).map(function (b) { return b[0]; }); }
};

/* 7. Separar */
M.separar = {
  resta: function (c, e) { return c.temas.filter(function (x) { return !e.o || e.o[x] === undefined; }); },
  ver: function (c, e) {
    var f = this.resta(c, e);
    return (f.length ? '<p class="dica">' + (f.length > 1 ? 'Faltam ' + f.length : 'Falta 1') + '</p><div class="vez" aria-live="polite">' + E(f[0]) + '</div><div class="dest">' + c.dest.map(function (d, i) { return '<button class="btn' + (i === c.dest.length - 1 ? ' linha' : '') + '" data-d="' + i + '">' + E(d[0]) + '<small>' + E(d[1]) + '</small></button>'; }).join('') + '</div>' : '<p class="bom">Tudo separado. Toque em um tema para mudar.</p>' + campo(e, 'mais', 'Faltou algum tema?', 'Escreva o tema e onde ele entra')) + '<div class="cols">' + c.dest.map(function (d, i) { return '<div><h3>' + E(d[0]) + '</h3>' + c.temas.filter(function (x) { return e.o && e.o[x] === i; }).map(function (x) { return '<button data-volta="' + E(x) + '">' + E(x) + '</button>'; }).join('') + '</div>'; }).join('') + '</div>' + mic('porque', 'Comentário', 'Comentar em áudio');
  },
  liga: function (F, c, e, v, r, mudou) {
    var f = this.resta(c, e);
    q(F, '[data-d]', function (b) { b.onclick = function () { e.o = e.o || {}; e.o[f[0]] = +b.dataset.d; mudou(); r('[data-d="' + b.dataset.d + '"]'); }; });
    q(F, '[data-volta]', function (b) { b.onclick = function () { delete e.o[b.dataset.volta]; mudou(); r('[data-d]'); }; });
  },
  resumo: function (c, e) { var R = c.dest.map(function (d, i) { return [d[0], c.temas.filter(function (x) { return e.o && e.o[x] === i; }).join('; ')]; }).filter(function (l) { return l[1]; }); if (cheio(e.mais)) R.push(['Faltava', e.mais]); if (tem('porque')) R.push(['Comentário (em áudio)', '']); return R; },
  falta: function (c, e) { return this.resta(c, e); }
};

/* 8. Decidir: escolhas, números e uma conta que muda na hora */
var CONTA = {
  pratica: function (g) { var m = Math.floor(g('h') * 60 * g('sc') / g('al')), n = Math.ceil(g('al') / g('sc')); return ['' + m + ' min por aluno', 'Grupos de até ' + n + (n > 1 ? ' pessoas' : ' pessoa') + ' por equipamento. ' + (m < 20 ? 'É pouco para uma captura completa: tire alunos ou inclua um equipamento.' : 'Dá para fazer uma captura nesse tempo?')]; },
  mesa: function (g) { var a = g('enc') * g('dur'), b = a * g('vag'); return [b + ' h por mês, se for individual', 'Em grupo, seriam ' + a + ' h por mês. Preparar e responder mensagem fica fora dessa conta.']; },
  turma: function (g, c) { var T = 0, L = []; c.produtos.forEach(function (p) { var x = g(p[1]) * g(p[2]); T += x; if (x) L.push(p[0] + ': ' + reais(x)); }); return T ? [reais(T), (L.length > 1 ? L.join('. ') + '. ' : '') + 'É a turma cheia, antes de taxas, impostos, custos e divisão. É uma conta de planejamento, não uma previsão.'] : ['A conta aparece aqui', 'Preencha o valor e o número de vagas.']; }
};
M.decidir = {
  ver: function (c, e) {
    return c.pecas.map(function (p) {
      var k = p.k;
      if (p.t === 'faixa') return '<div class="conta-r"><label for="f-' + k + '">' + E(p.r) + '</label><output data-out="' + k + '"></output><input type="range" id="f-' + k + '" data-n="' + k + '" min="' + p.min + '" max="' + p.max + '" step="' + (p.passo || 1) + '" value="' + (e[k] || p.ini) + '"></div>';
      if (p.t === 'conta') return '<div class="total" id="tot" role="status"></div>';
      if (p.t === 'num') return '<label class="cp" for="c-' + k + '">' + E(p.r) + '</label><input type="text" inputmode="decimal" id="c-' + k + '" data-c="' + k + '" maxlength="30" placeholder="' + E(p.d || '') + '" value="' + E(e[k]) + '">';
      if (p.t === 'texto') return campo(e, k, p.r, p.d) + (p.voz ? mic(k, p.r) : '');
      return '<fieldset><legend>' + E(p.r) + '</legend>' + (p.multi ? '<p class="dica">Marque quantas quiser.</p>' : '') + '<div class="chips">' + p.op.map(function (o) { return chip(k, o, marcado(e, k, o), p.multi); }).join('') + '</div></fieldset>';
    }).join('');
  },
  pinta: function (F, c, e) {
    var P = {}; c.pecas.forEach(function (p) { P[p.k] = p; });
    q(F, '[data-out]', function (o) { var k = o.dataset.out; o.textContent = e[k] || P[k].ini; });
    var t = F.querySelector('#tot'); if (t) { var x = CONTA[c.conta](function (k) { return P[k].t === 'faixa' ? +(e[k] || P[k].ini) : num(e[k]); }, c); t.innerHTML = '<b>' + E(x[0]) + '</b>' + E(x[1]); }
  },
  liga: function (F, c, e, v, r, mudou) { var t = this; q(F, '[data-n]', function (b) { b.oninput = function () { e[b.dataset.n] = +b.value; mudou(); t.pinta(F, c, e); }; }); },
  resumo: function (c, e) { return c.pecas.filter(function (p) { return p.t !== 'conta'; }).map(function (p) { var x = e[p.k]; if (Array.isArray(x)) x = x.join('; '); if (p.t === 'faixa' && !cheio(x)) x = Object.keys(e).length ? p.ini + ' (não mexeu)' : ''; return [p.r + voz(p.k), cheio(x) ? '' + x : '', tem(p.k)]; }).filter(function (l) { return l[1] || l[2]; }); },
  falta: function (c, e) { return c.pecas.filter(function (p) { return p.t !== 'conta' && p.t !== 'faixa' && !p.livre && !tem(p.k) && (Array.isArray(e[p.k]) ? !e[p.k].length : !cheio(e[p.k])); }).map(function (p) { return p.r; }); }
};

/* 9. Separar e enviar */
M.docs = {
  ver: function (c, e) {
    return c.itens.map(function (x, i) {
      var s = e['s' + i], o = c.op[s], k = 'd' + i, f = '';
      if (o) f = (o[2] ? '<p>' + E(o[2]) + '</p>' : '') + (o[1] === 'arq' ? arq(k, x, 'Enviar arquivo ou foto') : o[1] === 'audio' ? mic(k, x, 'Explicar em áudio') : '') + (o[1] !== 'nada' ? campo(e, 'd' + i, o[1] === 'texto' ? o[3] : 'Quer explicar algo? (se quiser)') : '');
      return '<div class="doc"><h3>' + E(x) + '</h3><div class="seg">' + c.op.map(function (y, n) { return '<button data-s="' + i + ',' + n + '" aria-pressed="' + (s === n) + '">' + E(y[0]) + '</button>'; }).join('') + '</div>' + (f ? '<div class="faz">' + f + '</div>' : '') + '</div>';
    }).join('') + campo(e, 'outro', c.outro[0], c.outro[1]) + '<div class="lado">' + arq('outro', 'Outro', 'Enviar outro arquivo') + mic('outro', 'Outro', 'Contar em áudio') + '</div>';
  },
  liga: function (F, c, e, v, r, mudou) { q(F, '[data-s]', function (b) { b.onclick = function () { var x = b.dataset.s.split(','); e['s' + x[0]] = +x[1]; mudou(); r('[data-s="' + b.dataset.s + '"]'); }; }); },
  resumo: function (c, e) { var R = []; c.itens.forEach(function (x, i) { var o = c.op[e['s' + i]]; if (o) R.push([x, o[0] + (tem('d' + i) ? ' (enviado)' : '') + (cheio(e['d' + i]) ? '. ' + e['d' + i] : '')]); }); if (cheio(e.outro) || tem('outro')) R.push(['Outro' + (tem('outro') ? ' (enviado)' : ''), e.outro || '']); return R; },
  falta: function (c, e) { var L = []; c.itens.forEach(function (x, i) { var o = c.op[e['s' + i]]; if (!o) L.push(x); else if (o[1] === 'arq' && !tem('d' + i)) L.push('Enviar: ' + x); }); return L; }
};
return M;
};
