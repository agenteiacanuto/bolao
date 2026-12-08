/* Página pública do bolão: lê dados.json e mostra participantes, jogos e conferência */
{
  const B = Bolao;
  const esc = B.esc;
  const app = document.getElementById('app');
  const modoRascunho = new URLSearchParams(location.search).has('rascunho');
  let busca = '';
  let ultimoJson = '';
  let ultimoBruto = null;

  async function carregar() {
    if (modoRascunho) {
      const raw = B.lerRascunho();
      if (!raw) throw new Error('Nenhum rascunho encontrado neste navegador. Abra o admin.html primeiro.');
      return JSON.parse(raw);
    }
    const r = await fetch('dados.json?v=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error(`Não consegui ler o arquivo dados.json (erro ${r.status}).`);
    return r.json();
  }

  /* ---------- chave de acesso ---------- */
  const CHAVE_ACESSO = 'bolao:chave';
  let envPendente = null;   // arquivo criptografado aguardando a chave
  function lerChave() {
    try { return sessionStorage.getItem(CHAVE_ACESSO) || localStorage.getItem(CHAVE_ACESSO) || ''; } catch { return ''; }
  }
  function guardarChave(chave, lembrar) {
    try {
      sessionStorage.setItem(CHAVE_ACESSO, chave);
      if (lembrar) localStorage.setItem(CHAVE_ACESSO, chave); else localStorage.removeItem(CHAVE_ACESSO);
    } catch {}
  }
  function esquecerChave() {
    try { sessionStorage.removeItem(CHAVE_ACESSO); localStorage.removeItem(CHAVE_ACESSO); } catch {}
  }

  function mostrarLogin(env, erro = '') {
    envPendente = env;
    document.title = env.titulo || 'Bolão';
    app.innerHTML = `
      <header class="topo"><div class="wrap">
        <h1>${esc(env.titulo || 'Bolão')}</h1>
        <span class="chip">Acesso restrito aos participantes</span>
      </div></header>
      <main class="wrap">
        <form class="cartao login" id="formLogin" autocomplete="off">
          <h2>Digite a chave do bolão</h2>
          <p class="sub">A chave foi enviada pela organização do bolão.</p>
          <label>Chave <input id="chave" type="password" autocomplete="current-password" required autofocus></label>
          <label class="check"><input id="mostrar" type="checkbox"> Mostrar chave</label>
          <label class="check"><input id="lembrar" type="checkbox" checked> Lembrar neste aparelho</label>
          <p class="erro-txt" id="erroLogin">${esc(erro)}</p>
          <button class="btn primario" type="submit" id="entrar">Entrar</button>
        </form>
      </main>`;
    const campo = document.getElementById('chave');
    document.getElementById('mostrar').addEventListener('change', e => { campo.type = e.target.checked ? 'text' : 'password'; });
    document.getElementById('formLogin').addEventListener('submit', async e => {
      e.preventDefault();
      const chave = B.limparChave(campo.value);
      if (!chave) return;
      const btn = document.getElementById('entrar');
      btn.disabled = true; btn.textContent = 'Abrindo…';
      try {
        const dados = await B.descriptografar(envPendente, chave);
        guardarChave(chave, document.getElementById('lembrar').checked);
        envPendente = null;
        render(B.normalizar(dados));
      } catch {
        document.getElementById('erroLogin').textContent = 'Chave incorreta. Confira com a organização do bolão.';
        btn.disabled = false; btn.textContent = 'Entrar';
        campo.select();
      }
    });
  }

  function mostrarNaoPublicado() {
    document.title = 'Bolão';
    app.innerHTML = `
      <header class="topo"><div class="wrap">
        <h1>Bolão</h1>
        <span class="chip">Acesso restrito aos participantes</span>
      </div></header>
      <main class="wrap">
        <section class="cartao login">
          <h2>Bolão ainda não liberado</h2>
          <p class="sub">A organização ainda não publicou o bolão com chave de acesso. Tente de novo mais tarde.</p>
        </section>
      </main>`;
  }

  async function abrir(bruto) {
    // Fora da prévia local, dados sem criptografia nunca são exibidos.
    if (!B.ehCriptografado(bruto)) return modoRascunho ? render(B.normalizar(bruto)) : mostrarNaoPublicado();
    if (!B.criptoDisponivel()) throw new Error('Este navegador não consegue abrir dados protegidos. Abra o site pelo link https do GitHub Pages.');
    if (envPendente) { envPendente = bruto; return; }   // tela de chave aberta: só troca o arquivo pendente
    const chave = lerChave();
    if (!chave) return mostrarLogin(bruto);
    try {
      render(B.normalizar(await B.descriptografar(bruto, chave)));
    } catch {
      esquecerChave();
      mostrarLogin(bruto, 'A chave do bolão mudou. Digite a chave nova.');
    }
  }

  async function atualizar(primeiraVez) {
    try {
      const bruto = await carregar();
      const json = JSON.stringify(bruto);
      if (json === ultimoJson) return;
      ultimoJson = json;
      ultimoBruto = bruto;
      await abrir(bruto);
    } catch (e) {
      if (!primeiraVez) return;
      const local = location.protocol === 'file:'
        ? '<p>Abrindo o arquivo direto do computador o navegador bloqueia a leitura do dados.json. Abra pelo link do GitHub Pages.</p>'
        : '';
      app.innerHTML = `<div class="wrap" style="padding-top:40px"><div class="aviso erro"><strong>Não foi possível carregar o bolão.</strong><p>${esc(e.message)}</p>${local}</div></div>`;
    }
  }

  function render(d) {
    const c = B.calcular(d);
    document.title = d.bolao.nome || 'Bolão';

    let status = '<span class="chip">Aguardando sorteio</span>';
    if (c.sorteioCompleto) status = '<span class="chip chip-ok">Sorteio realizado</span>';
    else if (c.qtdSorteadas) status = `<span class="chip chip-vivo">Sorteio em andamento · ${c.qtdSorteadas} de 6</span>`;

    const meta = [
      d.bolao.concurso && `Concurso ${esc(d.bolao.concurso)}`,
      d.bolao.dataSorteio && `Sorteio em ${B.formatarData(d.bolao.dataSorteio)}`,
    ].filter(Boolean).join(' · ');

    app.innerHTML = `
      <header class="topo"><div class="wrap">
        ${meta ? `<p class="sobre">${meta}</p>` : ''}
        <h1>${esc(d.bolao.nome || 'Bolão')}</h1>
        ${status}
        ${d.bolao.observacoes ? `<p class="obs">${esc(d.bolao.observacoes)}</p>` : ''}
      </div></header>
      <main class="wrap">
        ${modoRascunho ? '<div class="aviso">Prévia do rascunho deste navegador. O que está aqui ainda não foi publicado.</div>' : ''}
        ${d.exemplo ? '<div class="aviso">Dados de exemplo. Os participantes e jogos reais vão aparecer aqui assim que o bolão for lançado.</div>' : ''}
        ${secaoResultado(d, c)}
        ${secaoResumo(d, c)}
        ${secaoPessoas(c)}
        ${secaoJogos(d, c)}
      </main>
      <footer class="wrap rodape">${d.atualizadoEm ? 'Atualizado em ' + esc(B.formatarDataHora(d.atualizadoEm)) + '. ' : ''}A página se atualiza sozinha a cada minuto.
        ${B.ehCriptografado(ultimoBruto) ? ' <button type="button" class="btn mini" id="sair">Sair deste aparelho</button>' : ''}</footer>`;

    const sair = document.getElementById('sair');
    if (sair) sair.addEventListener('click', () => { esquecerChave(); location.reload(); });

    const campo = document.getElementById('busca');
    if (campo) {
      campo.value = busca;
      campo.addEventListener('input', () => { busca = campo.value; filtrar(); });
      filtrar();
    }
  }

  function secaoResultado(d, c) {
    if (!c.qtdSorteadas) return '';
    const bolas = d.sorteio.dezenas.map(n => B.bola(n, 'grande')).join('');
    return `<section class="cartao resultado">
      <h2>Dezenas sorteadas</h2>
      <div class="bolas">${bolas}</div>
      ${B.destaqueResultado(c)}
    </section>`;
  }

  function secaoResumo(d, c) {
    const itens = [
      [c.pagos.length, c.pagos.length === 1 ? 'participante' : 'participantes'],
      [c.totalCotas, c.totalCotas === 1 ? 'cota paga' : 'cotas pagas'],
      [d.jogos.length, d.jogos.length === 1 ? 'jogo' : `jogos${c.apostasSimples > d.jogos.length ? ` (${c.apostasSimples} apostas simples)` : ''}`],
    ];
    if (c.arrecadado > 0) itens.push([B.moeda(c.arrecadado), 'arrecadado']);
    if (c.investido > 0) itens.push([B.moeda(c.investido), 'investido nos jogos']);
    return `<section class="cartao"><div class="numeros">
      ${itens.map(([n, t]) => `<div><span class="numero">${n}</span><span>${t}</span></div>`).join('')}
    </div></section>`;
  }

  function secaoPessoas(c) {
    const lista = [...c.rateio].sort((a, b) => a.p.nome.localeCompare(b.p.nome, 'pt-BR'));
    const campoBusca = lista.length > 8 ? '<input id="busca" class="busca" type="search" placeholder="Procurar meu nome" aria-label="Procurar participante">' : '';

    if (!lista.length) {
      return `<section class="cartao"><h2>Participantes</h2><p class="vazio">Nenhum pagamento confirmado ainda.</p></section>`;
    }

    if (c.premioTotal > 0) {
      const linhas = lista.map(r => `<tr data-nome="${esc(B.semAcento(r.p.nome))}">
        <td>${esc(r.p.nome)}</td><td class="num">${r.p.cotas}</td><td class="num"><strong>${B.moeda(r.valor)}</strong></td></tr>`).join('');
      return `<section class="cartao">
        <div class="titulo-linha"><h2>Prêmio de cada participante</h2>${campoBusca}</div>
        <table><thead><tr><th>Participante</th><th class="num">Cotas</th><th class="num">Valor a receber</th></tr></thead>
        <tbody>${linhas}</tbody></table>
        <p class="sub">Rateio proporcional às cotas pagas: ${B.moeda(c.valorPorCota)} por cota.${c.sobra > 0 ? ` Sobra de ${B.moeda(c.sobra)} por arredondamento dos centavos.` : ''}</p>
      </section>`;
    }

    const itens = lista.map(r => `<li data-nome="${esc(B.semAcento(r.p.nome))}"><span>${esc(r.p.nome)}</span><span class="sub">${B.plural(r.p.cotas, 'cota', 'cotas')}</span></li>`).join('');
    return `<section class="cartao">
      <div class="titulo-linha"><h2>Participantes com pagamento confirmado</h2>${campoBusca}</div>
      <ul class="pessoas">${itens}</ul>
    </section>`;
  }

  function secaoJogos(d, c) {
    if (!c.jogos.length) {
      return `<section class="cartao"><h2>Jogos</h2><p class="vazio">Os jogos ainda não foram lançados.</p></section>`;
    }
    const ordem = c.qtdSorteadas
      ? [...c.jogos].sort((a, b) => b.premio - a.premio || b.acertos - a.acertos || a.numero - b.numero)
      : c.jogos;
    return `<section class="cartao">
      <div class="titulo-linha"><h2>Jogos do bolão</h2>${c.qtdSorteadas ? '<span class="sub">Ordenados por acertos</span>' : ''}</div>
      <div class="jogos">${ordem.map(r => B.cartaoJogo(r, c.qtdSorteadas, c.sorteioCompleto)).join('')}</div>
    </section>`;
  }

  function filtrar() {
    const q = B.semAcento(busca.trim());
    document.querySelectorAll('[data-nome]').forEach(el => { el.hidden = q && !el.dataset.nome.includes(q); });
  }

  atualizar(true);
  setInterval(() => { if (!document.hidden) atualizar(false); }, modoRascunho ? 3000 : 60000);
}
