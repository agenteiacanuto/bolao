/* Bolão — regras, cálculos e componentes compartilhados (página pública e admin) */
const Bolao = (() => {
  const NUM_MAX = 60;          // Mega-Sena: dezenas de 1 a 60
  const DEZ_MIN = 6;           // aposta mínima
  const DEZ_MAX = 20;          // aposta máxima permitida na Mega-Sena
  const QTD_SORTEIO = 6;       // dezenas sorteadas
  const CHAVE_RASCUNHO = 'bolao:rascunho';
  const CHAVE_ALTERADO = 'bolao:alterado';

  const FAIXAS = [
    { id: 'sena', nome: 'Sena', plural: 'senas', acertos: 6 },
    { id: 'quina', nome: 'Quina', plural: 'quinas', acertos: 5 },
    { id: 'quadra', nome: 'Quadra', plural: 'quadras', acertos: 4 },
  ];

  /* ---------- utilidades ---------- */
  function comb(n, k) {
    if (k < 0 || n < 0 || k > n) return 0;
    k = Math.min(k, n - k);
    let r = 1;
    for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
    return Math.round(r);
  }

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const pad2 = n => String(n).padStart(2, '0');
  const ordenar = arr => [...arr].sort((a, b) => a - b);
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function parseDezenas(txt) {
    return (String(txt ?? '').match(/\d+/g) || []).map(n => parseInt(n, 10));
  }

  function lerMoeda(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    let s = String(v ?? '').trim().replace(/[^\d,.-]/g, '');
    if (!s) return 0;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = parseFloat(s);
    return isFinite(n) && n > 0 ? n : 0;
  }

  const fmtMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const moeda = v => fmtMoeda.format(Number(v) || 0);
  const numeroBR = v => (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function formatarData(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
  }
  function formatarDataHora(iso) {
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  }

  function novoId(prefixo) {
    return prefixo + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* ---------- validação ---------- */
  function validarDezenas(dez, { min = DEZ_MIN, max = DEZ_MAX } = {}) {
    const erros = [];
    const fora = dez.filter(n => !Number.isInteger(n) || n < 1 || n > NUM_MAX);
    if (fora.length) erros.push(`Fora de 1 a 60: ${fora.join(', ')}`);
    const rep = [...new Set(dez.filter((n, i) => dez.indexOf(n) !== i))];
    if (rep.length) erros.push(`Repetido: ${rep.map(pad2).join(', ')}`);
    if (dez.length < min || dez.length > max) {
      erros.push(min === max
        ? `Precisa de exatamente ${min} dezenas (tem ${dez.length}).`
        : `Precisa ter de ${min} a ${max} dezenas (tem ${dez.length}).`);
    }
    return erros;
  }

  /* ---------- estrutura dos dados ---------- */
  function vazio() {
    return {
      exemplo: false,
      bolao: { nome: 'Bolão da Empresa', concurso: '', dataSorteio: '', valorCota: 0, precoAposta: 6, observacoes: '' },
      participantes: [],
      jogos: [],
      sorteio: { dezenas: [], premios: { sena: 0, quina: 0, quadra: 0 } },
      atualizadoEm: null,
    };
  }

  function normalizar(d) {
    const base = vazio();
    d = d && typeof d === 'object' ? d : {};
    const b = { ...base.bolao, ...(d.bolao || {}) };
    b.valorCota = lerMoeda(b.valorCota);
    b.precoAposta = lerMoeda(b.precoAposta);
    const s = d.sorteio || {};
    return {
      exemplo: !!d.exemplo,
      bolao: b,
      participantes: (Array.isArray(d.participantes) ? d.participantes : []).map(p => ({
        id: String(p.id || novoId('p')),
        nome: String(p.nome || '').trim(),
        cotas: Math.max(1, parseInt(p.cotas, 10) || 1),
        pago: !!p.pago,
      })),
      jogos: (Array.isArray(d.jogos) ? d.jogos : []).map(j => ({
        id: String(j.id || novoId('j')),
        dezenas: ordenar(parseDezenas(Array.isArray(j.dezenas) ? j.dezenas.join(' ') : j.dezenas)),
        obs: String(j.obs || ''),
      })),
      sorteio: {
        dezenas: parseDezenas(Array.isArray(s.dezenas) ? s.dezenas.join(' ') : s.dezenas).slice(0, QTD_SORTEIO),
        premios: Object.fromEntries(FAIXAS.map(f => [f.id, lerMoeda((s.premios || {})[f.id])])),
      },
      atualizadoEm: d.atualizadoEm || null,
    };
  }

  /* ---------- conferência e rateio ---------- */
  // Uma aposta de n dezenas equivale a C(n,6) apostas simples.
  // Com k acertos (sorteio completo): senas = C(k,6); quinas = C(k,5)·C(n−k,1); quadras = C(k,4)·C(n−k,2).
  function conferirJogo(dezenas, setSorteadas, completo, premios) {
    const n = dezenas.length;
    const acertadas = dezenas.filter(x => setSorteadas.has(x));
    const k = acertadas.length;
    const ganhos = { sena: 0, quina: 0, quadra: 0 };
    if (completo) {
      ganhos.sena = comb(k, 6);
      ganhos.quina = comb(k, 5) * comb(n - k, 1);
      ganhos.quadra = comb(k, 4) * comb(n - k, 2);
    }
    const premio = FAIXAS.reduce((t, f) => t + ganhos[f.id] * (Number(premios[f.id]) || 0), 0);
    return { acertadas, acertos: k, ganhos, premio };
  }

  function calcular(d) {
    const sorteadas = d.sorteio.dezenas;
    const set = new Set(sorteadas);
    const completo = sorteadas.length === QTD_SORTEIO;
    const premios = d.sorteio.premios;
    const preco = Number(d.bolao.precoAposta) || 0;

    const jogos = d.jogos.map((j, i) => {
      const r = conferirJogo(j.dezenas, set, completo, premios);
      const apostasSimples = comb(j.dezenas.length, 6);
      return { jogo: j, numero: i + 1, qtd: j.dezenas.length, apostasSimples, valor: apostasSimples * preco, ...r };
    });

    const totais = { sena: 0, quina: 0, quadra: 0 };
    jogos.forEach(r => FAIXAS.forEach(f => (totais[f.id] += r.ganhos[f.id])));
    const premioTotal = jogos.reduce((t, r) => t + r.premio, 0);

    const pagos = d.participantes.filter(p => p.pago);
    const totalCotas = pagos.reduce((t, p) => t + p.cotas, 0);
    const valorPorCota = totalCotas ? premioTotal / totalCotas : 0;
    // arredonda para baixo no centavo; a sobra fica registrada
    const rateio = pagos.map(p => ({ p, valor: Math.floor(p.cotas * valorPorCota * 100 + 1e-6) / 100 }));
    const distribuido = rateio.reduce((t, r) => t + r.valor, 0);

    return {
      jogos,
      totais,
      premioTotal,
      ganhouAlgo: FAIXAS.some(f => totais[f.id] > 0),
      premiosInformados: FAIXAS.some(f => Number(premios[f.id]) > 0),
      sorteioCompleto: completo,
      qtdSorteadas: sorteadas.length,
      maiorAcerto: jogos.reduce((m, r) => Math.max(m, r.acertos), 0),
      pagos,
      totalCotas,
      valorPorCota: Math.floor(valorPorCota * 100 + 1e-6) / 100,
      rateio,
      sobra: Math.max(0, Math.round((premioTotal - distribuido) * 100) / 100),
      arrecadado: totalCotas * (Number(d.bolao.valorCota) || 0),
      investido: jogos.reduce((t, r) => t + r.valor, 0),
      apostasSimples: jogos.reduce((t, r) => t + r.apostasSimples, 0),
    };
  }

  function descreverGanhos(t) {
    const partes = FAIXAS.filter(f => t[f.id] > 0).map(f => plural(t[f.id], f.nome.toLowerCase(), f.plural));
    if (partes.length <= 1) return partes.join('');
    return partes.slice(0, -1).join(', ') + ' e ' + partes[partes.length - 1];
  }

  /* ---------- componentes HTML ---------- */
  function bola(n, classe = '') {
    return `<span class="bola ${classe}">${pad2(n)}</span>`;
  }

  function cartaoJogo(r, qtdSorteadas, completo, acoes = '') {
    const set = new Set(r.acertadas);
    const temSorteio = qtdSorteadas > 0;
    const bolas = r.jogo.dezenas.map(n => bola(n, set.has(n) ? 'acerto' : temSorteio ? 'erro' : '')).join('');
    const premiado = completo && r.acertos >= 4;
    const chips = FAIXAS.filter(f => r.ganhos[f.id] > 0)
      .map(f => `<span class="chip chip-${f.id}">${plural(r.ganhos[f.id], f.nome.toLowerCase(), f.plural)}</span>`).join('');
    const acertos = temSorteio
      ? `<span class="acertos ${premiado ? 'premiado' : ''}">${plural(r.acertos, 'acerto', 'acertos')}</span>`
      : '';
    const premio = r.premio > 0 ? `<span class="premio-jogo">${moeda(r.premio)}</span>` : '';
    return `
      <article class="jogo ${premiado ? 'jogo-premiado' : ''}" data-id="${esc(r.jogo.id)}" data-numero="${r.numero}" data-dezenas="${r.jogo.dezenas.join(' ')}">
        <header>
          <strong>Jogo ${pad2(r.numero)}</strong>
          <span class="sub">${r.qtd} dezenas${r.apostasSimples > 1 ? ` · ${r.apostasSimples} apostas simples` : ''}</span>
          ${acoes}
        </header>
        <div class="bolas">${bolas}</div>
        ${acertos || chips || premio ? `<footer>${acertos}${chips}${premio}</footer>` : ''}
        ${r.jogo.obs ? `<p class="obs-jogo">${esc(r.jogo.obs)}</p>` : ''}
      </article>`;
  }

  function destaqueResultado(c) {
    const ganhos = descreverGanhos(c.totais);
    if (!c.qtdSorteadas) return '';
    if (!c.sorteioCompleto) {
      return `<div class="destaque">
        <p class="rotulo">Conferência ao vivo · ${c.qtdSorteadas} de ${QTD_SORTEIO} dezenas</p>
        <p class="grande">Melhor jogo até agora: ${plural(c.maiorAcerto, 'acerto', 'acertos')}</p></div>`;
    }
    if (c.premioTotal > 0) {
      return `<div class="destaque ganhou">
        <p class="rotulo">O bolão ganhou</p>
        <p class="valor">${moeda(c.premioTotal)}</p>
        <p>${ganhos}${c.totalCotas ? ` · <strong>${moeda(c.valorPorCota)}</strong> por cota` : ''}</p></div>`;
    }
    if (c.ganhouAlgo) {
      return `<div class="destaque ganhou">
        <p class="rotulo">O bolão ganhou</p>
        <p class="valor">${ganhos}</p>
        <p>Os valores do rateio da Caixa ainda não foram divulgados.</p></div>`;
    }
    return `<div class="destaque">
      <p class="rotulo">Não foi desta vez</p>
      <p class="grande">Melhor jogo: ${plural(c.maiorAcerto, 'acerto', 'acertos')}</p></div>`;
  }

  /* ---------- rascunho local (admin → prévia) ---------- */
  function lerRascunho() {
    try { return localStorage.getItem(CHAVE_RASCUNHO); } catch { return null; }
  }

  /* ---------- criptografia do dados.json (AES-256-GCM, chave derivada com PBKDF2-SHA256) ---------- */
  const FORMATO_CRIPTO = 'bolao-cripto-v1';
  const ITERACOES = 310000;

  function paraB64(bytes) {
    const u = new Uint8Array(bytes);
    let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function deB64(t) {
    const s = atob(t);
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  const limparChave = c => String(c ?? '').normalize('NFC').trim();

  function criptoDisponivel() {
    return typeof crypto !== 'undefined' && !!crypto.subtle;
  }

  async function derivarChave(chave, salt, iteracoes) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(limparChave(chave)), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: iteracoes, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function criptografar(obj, chave) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const k = await derivarChave(chave, salt, ITERACOES);
    const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj)));
    return {
      formato: FORMATO_CRIPTO,
      titulo: obj?.bolao?.nome || 'Bolão',
      kdf: 'PBKDF2-SHA256',
      iteracoes: ITERACOES,
      salt: paraB64(salt),
      iv: paraB64(iv),
      dados: paraB64(cifrado),
    };
  }

  async function descriptografar(env, chave) {
    const k = await derivarChave(chave, deB64(env.salt), env.iteracoes || ITERACOES);
    try {
      const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(env.iv) }, k, deB64(env.dados));
      return JSON.parse(new TextDecoder().decode(claro));
    } catch {
      throw new Error('CHAVE_INVALIDA');
    }
  }

  const ehCriptografado = o => !!o && typeof o === 'object' && o.formato === FORMATO_CRIPTO;

  /* ---------- resultado oficial da Mega-Sena ---------- */
  // Fonte principal: API pública do portal Loterias CAIXA. Reserva: API comunitária loteriascaixa-api.
  const FONTES_RESULTADO = [
    {
      nome: 'Loterias CAIXA',
      url: c => 'https://servicebus2.caixa.gov.br/portaldeloterias/api/megasena/' + (c || ''),
      ler: j => ({
        concurso: j.numero,
        data: j.dataApuracao,
        dezenas: (j.dezenasSorteadasOrdemSorteio && j.dezenasSorteadasOrdemSorteio.length ? j.dezenasSorteadasOrdemSorteio : j.listaDezenas) || [],
        rateio: (j.listaRateioPremio || []).map(x => ({ faixa: x.faixa, valor: x.valorPremio })),
      }),
    },
    {
      nome: 'API comunitária',
      url: c => 'https://loteriascaixa-api.herokuapp.com/api/megasena/' + (c || 'latest'),
      ler: j => ({
        concurso: j.concurso,
        data: j.data,
        dezenas: (j.dezenasOrdemSorteio && j.dezenasOrdemSorteio.length ? j.dezenasOrdemSorteio : j.dezenas) || [],
        rateio: (j.premiacoes || []).map(x => ({ faixa: x.faixa, valor: x.valorPremio })),
      }),
    },
  ];
  const FAIXA_POR_NUMERO = { 1: 'sena', 2: 'quina', 3: 'quadra' };

  function hojeISO() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  async function buscarJson(url, ms = 10000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { cache: 'no-store', signal: ctl.signal });
      return r.ok ? await r.json() : null;
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }

  // Resultado do concurso informado; sem concurso, o último sorteio, se a data bater com a do bolão.
  // Devolve { concurso, data, dezenas, premios, rateioDivulgado, fonte } ou null.
  async function buscarResultado({ concurso, dataSorteio } = {}) {
    const alvo = parseInt(String(concurso || '').replace(/\D/g, ''), 10) || null;
    const dataBR = formatarData(dataSorteio);
    if (!alvo && !dataBR) return null;
    for (const f of FONTES_RESULTADO) {
      const j = await buscarJson(f.url(alvo));
      if (!j) continue;
      let r;
      try { r = f.ler(j); } catch { continue; }
      const dezenas = r.dezenas.map(n => parseInt(n, 10)).filter(n => n >= 1 && n <= NUM_MAX);
      if (dezenas.length !== QTD_SORTEIO) continue;
      if (alvo ? Number(r.concurso) !== alvo : r.data !== dataBR) return null;
      const premios = { sena: 0, quina: 0, quadra: 0 };
      r.rateio.forEach(x => { const id = FAIXA_POR_NUMERO[x.faixa]; if (id) premios[id] = Number(x.valor) || 0; });
      return { concurso: Number(r.concurso), data: r.data, dezenas, premios, rateioDivulgado: premios.quadra > 0, fonte: f.nome };
    }
    return null;
  }

  return {
    criptografar, descriptografar, ehCriptografado, criptoDisponivel, limparChave, buscarResultado, hojeISO,
    NUM_MAX, DEZ_MIN, DEZ_MAX, QTD_SORTEIO, FAIXAS, CHAVE_RASCUNHO, CHAVE_ALTERADO,
    comb, esc, pad2, ordenar, plural, semAcento, parseDezenas, lerMoeda, moeda, numeroBR,
    formatarData, formatarDataHora, novoId, validarDezenas, vazio, normalizar,
    conferirJogo, calcular, descreverGanhos, bola, cartaoJogo, destaqueResultado, lerRascunho,
  };
})();

if (typeof module !== 'undefined') module.exports = Bolao;
