/* Admin do bolão: edita os dados no navegador e gera o dados.json para publicar */
{
  const B = Bolao;
  const esc = B.esc;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];

  let dados = B.vazio();
  let alterado = false;
  let jogoSel = [];        // dezenas do editor de jogo
  let jogoEditId = null;   // id do jogo em edição

  /* ---------- persistência local ---------- */
  function persistir() {
    try {
      localStorage.setItem(B.CHAVE_RASCUNHO, JSON.stringify(dados));
      localStorage.setItem(B.CHAVE_ALTERADO, alterado ? '1' : '');
    } catch { /* sem localStorage: segue só em memória */ }
  }
  function salvar() { alterado = true; persistir(); renderEstado(); }

  function renderEstado() {
    const el = $('#estado');
    el.textContent = alterado ? 'Alterações ainda não publicadas' : 'Igual ao arquivo publicado';
    el.classList.toggle('alterado', alterado);
  }

  function renderAvisos() {
    $('#avisos').innerHTML = naoAbriuPublicado
      ? `<div class="aviso erro">Você não abriu o bolão publicado, então está editando um bolão vazio. Se baixar e publicar agora, ele substitui o que está no site. <button type="button" class="btn mini" onclick="location.reload()">Digitar a chave</button></div>`
      : dados.exemplo
      ? `<div class="aviso">Você está vendo dados de exemplo. Para lançar o bolão de verdade, clique em <button type="button" class="btn mini" id="btnNovoAviso">Começar bolão novo</button></div>`
      : '';
    const b = $('#btnNovoAviso');
    if (b) b.onclick = novoBolao;
  }

  /* ---------- confirmação (o navegador do GitHub aceita confirm, mas este é mais claro) ---------- */
  function confirmar(texto, rotuloSim = 'Confirmar') {
    return new Promise(res => {
      $('#modalTexto').textContent = texto;
      $('#modalSim').textContent = rotuloSim;
      $('#modal').hidden = false;
      $('#modalSim').focus();
      const fim = v => { $('#modal').hidden = true; $('#modalSim').onclick = $('#modalNao').onclick = null; res(v); };
      $('#modalSim').onclick = () => fim(true);
      $('#modalNao').onclick = () => fim(false);
    });
  }

  /* ---------- chave de acesso ---------- */
  const CHAVE_ADMIN = 'bolao:chave-admin';
  let chaveAdmin = '';
  let naoAbriuPublicado = false;
  try { chaveAdmin = localStorage.getItem(CHAVE_ADMIN) || ''; } catch {}

  function guardarChaveAdmin(c) {
    chaveAdmin = c;
    try { localStorage.setItem(CHAVE_ADMIN, c); } catch {}
    renderChave();
  }
  function renderChave() {
    $('#chaveEstado').textContent = chaveAdmin
      ? 'Chave definida neste navegador.'
      : 'Nenhuma chave definida ainda. Ela será pedida quando você baixar o dados.json.';
    $('#btnChave').textContent = chaveAdmin ? 'Trocar chave' : 'Definir chave';
  }

  function pedirChave({ titulo, texto, confirmar = false, rotuloOk = 'Salvar', rotuloCancelar = 'Cancelar', validar = null }) {
    return new Promise(res => {
      const erro = t => { $('#mcErro').textContent = t; };
      $('#mcTitulo').textContent = titulo;
      $('#mcTexto').textContent = texto;
      $('#mcChave').value = ''; $('#mcConf').value = ''; erro('');
      $('#mcChave').type = $('#mcConf').type = 'password';
      $('#mcMostrar').checked = false;
      $('#mcConfLabel').hidden = !confirmar;
      $('#mcOk').textContent = rotuloOk;
      $('#mcCancelar').textContent = rotuloCancelar;
      $('#modalChave').hidden = false;
      $('#mcChave').focus();
      const fim = v => { $('#modalChave').hidden = true; $('#mcForm').onsubmit = null; $('#mcCancelar').onclick = null; res(v); };
      $('#mcCancelar').onclick = () => fim(null);
      $('#mcForm').onsubmit = async e => {
        e.preventDefault();
        const c = B.limparChave($('#mcChave').value);
        if (!c) return erro('Digite a chave.');
        if (confirmar) {
          if (c.length < 8) return erro('Use pelo menos 8 caracteres.');
          if (c !== B.limparChave($('#mcConf').value)) return erro('As duas chaves não são iguais.');
        }
        if (validar) {
          $('#mcOk').disabled = true;
          const msg = await validar(c);
          $('#mcOk').disabled = false;
          if (msg) return erro(msg);
        }
        fim(c);
      };
    });
  }
  $('#mcMostrar').addEventListener('change', e => { $('#mcChave').type = $('#mcConf').type = e.target.checked ? 'text' : 'password'; });

  async function definirChave() {
    const c = await pedirChave({
      titulo: chaveAdmin ? 'Trocar a chave' : 'Definir a chave',
      texto: chaveAdmin
        ? 'Depois de trocar, baixe e publique o dados.json de novo e avise os participantes da chave nova. A antiga deixa de funcionar.'
        : 'Mínimo de 8 caracteres. Prefira uma frase fácil de lembrar e difícil de adivinhar, como "mega-virada-b2-2026".',
      confirmar: true,
    });
    if (!c) return null;
    const mudou = c !== chaveAdmin;
    guardarChaveAdmin(c);
    if (mudou) salvar();
    return c;
  }
  $('#btnChave').addEventListener('click', definirChave);

  // Abre um arquivo do bolão (criptografado ou não). Devolve os dados ou null se o usuário desistir.
  async function abrirArquivo(bruto, descricao) {
    if (!B.ehCriptografado(bruto)) return B.normalizar(bruto);
    if (!B.criptoDisponivel()) throw new Error('Este navegador não consegue abrir dados protegidos. Use o link https do site.');
    if (chaveAdmin) {
      try { return B.normalizar(await B.descriptografar(bruto, chaveAdmin)); } catch {}
    }
    let aberto = null;
    const c = await pedirChave({
      titulo: 'Abrir o bolão',
      texto: `O ${descricao} está protegido. Digite a chave do bolão para editar.`,
      rotuloOk: 'Abrir',
      validar: async ch => {
        try { aberto = await B.descriptografar(bruto, ch); return ''; }
        catch { return 'Chave incorreta.'; }
      },
    });
    if (!c) return null;
    guardarChaveAdmin(c);
    return B.normalizar(aberto);
  }

  /* ---------- abas ---------- */
  function abrirAba(nome) {
    $$('.abas button').forEach(b => b.classList.toggle('ativa', b.dataset.aba === nome));
    $$('[data-painel]').forEach(p => { p.hidden = p.dataset.painel !== nome; });
    try { sessionStorage.setItem('bolao:aba', nome); } catch {}
    if (nome === 'sorteio') renderConferencia();
  }
  $$('.abas button').forEach(b => b.addEventListener('click', () => abrirAba(b.dataset.aba)));

  /* ---------- aba Bolão ---------- */
  function preencherBolao() {
    $$('[data-campo]').forEach(el => {
      const v = dados.bolao[el.dataset.campo];
      el.value = el.hasAttribute('data-moeda') ? (v ? B.numeroBR(v) : '') : (v ?? '');
    });
  }
  $$('[data-campo]').forEach(el => {
    el.addEventListener('input', () => {
      const campo = el.dataset.campo;
      dados.bolao[campo] = el.hasAttribute('data-moeda') ? B.lerMoeda(el.value) : el.value;
      salvar();
      if (campo === 'precoAposta') { renderJogos(); renderInfoJogo(); }
      if (campo === 'valorCota') renderPessoas();
    });
    if (el.hasAttribute('data-moeda')) el.addEventListener('blur', () => { const v = dados.bolao[el.dataset.campo]; el.value = v ? B.numeroBR(v) : ''; });
  });

  async function novoBolao() {
    if (!(await confirmar('Apagar participantes, jogos e sorteio e começar um bolão novo? O arquivo publicado só muda quando você subir um dados.json novo.', 'Começar do zero'))) return;
    const preco = dados.bolao.precoAposta;
    dados = B.vazio();
    dados.bolao.precoAposta = preco || 6;
    limparEditorJogo();
    salvar();
    renderTudo();
  }
  $('#btnNovo').addEventListener('click', novoBolao);

  $('#btnRecarregar').addEventListener('click', async () => {
    if (!(await confirmar('Descartar o rascunho deste navegador e carregar o que está publicado no site?', 'Descartar rascunho'))) return;
    try {
      const d = await abrirArquivo(await buscarPublicado(), 'dados.json publicado');
      if (!d) return;
      dados = d;
      naoAbriuPublicado = false;
      alterado = false;
      persistir();
      limparEditorJogo();
      renderTudo();
    } catch (e) {
      $('#avisos').innerHTML = `<div class="aviso erro">${esc(e.message)}</div>`;
    }
  });

  async function buscarPublicado() {
    if (gh.token) {
      const { bruto, sha } = await lerPublicadoGh();
      if (!bruto) throw new Error('Ainda não há dados.json publicado no repositório.');
      lsSet(GH_SHA, sha);
      return bruto;
    }
    const r = await fetch('dados.json?v=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error(`Não consegui ler o dados.json publicado (erro ${r.status}).`);
    return r.json();
  }

  /* ---------- aba Participantes ---------- */
  function nomeExiste(nome, ignorarId) {
    const n = B.semAcento(nome.trim());
    return dados.participantes.some(p => p.id !== ignorarId && B.semAcento(p.nome) === n);
  }

  $('#formPessoa').addEventListener('submit', e => {
    e.preventDefault();
    const nome = $('#pNome').value.trim();
    if (!nome) return;
    if (nomeExiste(nome)) { $('#pErro').textContent = `Já existe um participante chamado "${nome}".`; return; }
    dados.participantes.push({ id: B.novoId('p'), nome, cotas: Math.max(1, parseInt($('#pCotas').value, 10) || 1), pago: $('#pPago').checked });
    $('#pErro').textContent = '';
    $('#pNome').value = '';
    $('#pCotas').value = 1;
    $('#pNome').focus();
    salvar();
    renderPessoas();
  });

  $('#btnLotePessoas').addEventListener('click', () => {
    const linhas = $('#pLote').value.split('\n').map(l => l.trim()).filter(Boolean);
    let ok = 0; const pulados = [];
    for (const l of linhas) {
      const [nomeBruto, cotasBruto] = l.split(/[;\t]/);
      const nome = (nomeBruto || '').trim();
      if (!nome) continue;
      if (nomeExiste(nome)) { pulados.push(nome); continue; }
      dados.participantes.push({ id: B.novoId('p'), nome, cotas: Math.max(1, parseInt(cotasBruto, 10) || 1), pago: $('#pLotePago').checked });
      ok++;
    }
    $('#pLoteMsg').textContent = `${B.plural(ok, 'participante adicionado', 'participantes adicionados')}.` + (pulados.length ? ` Já existiam: ${pulados.join(', ')}.` : '');
    if (ok) { $('#pLote').value = ''; salvar(); renderPessoas(); }
  });

  function renderPessoas() {
    const lista = [...dados.participantes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const c = B.calcular(dados);
    $('#pResumo').textContent = `${lista.length} no total · ${c.pagos.length} pagaram · ${B.plural(c.totalCotas, 'cota paga', 'cotas pagas')}${c.arrecadado ? ' · ' + B.moeda(c.arrecadado) : ''}`;
    if (!lista.length) { $('#pLista').innerHTML = '<p class="vazio">Nenhum participante ainda.</p>'; return; }
    $('#pLista').innerHTML = `<div class="scroll"><table class="tabela-pessoas">
      <thead><tr><th>Nome</th><th>Cotas</th><th>Pagamento</th><th></th></tr></thead>
      <tbody>${lista.map(p => `<tr data-id="${esc(p.id)}" class="${p.pago ? '' : 'pendente'}">
        <td><input class="pNome" value="${esc(p.nome)}" aria-label="Nome"></td>
        <td><input class="pCotas" type="number" min="1" value="${p.cotas}" aria-label="Cotas"></td>
        <td><label class="check"><input class="pPago" type="checkbox" ${p.pago ? 'checked' : ''}> ${p.pago ? 'Pago' : 'Pendente'}</label></td>
        <td class="num"><button type="button" class="btn mini perigo pRemover">Remover</button></td>
      </tr>`).join('')}</tbody></table></div>`;
  }

  $('#pLista').addEventListener('change', e => {
    const tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    const p = dados.participantes.find(x => x.id === tr.dataset.id);
    if (!p) return;
    if (e.target.classList.contains('pNome')) {
      const nome = e.target.value.trim();
      if (!nome || nomeExiste(nome, p.id)) { e.target.value = p.nome; return; }
      p.nome = nome;
    }
    if (e.target.classList.contains('pCotas')) { p.cotas = Math.max(1, parseInt(e.target.value, 10) || 1); e.target.value = p.cotas; }
    if (e.target.classList.contains('pPago')) p.pago = e.target.checked;
    salvar();
    renderPessoas();
  });

  $('#pLista').addEventListener('click', async e => {
    if (!e.target.classList.contains('pRemover')) return;
    const id = e.target.closest('tr').dataset.id;
    const p = dados.participantes.find(x => x.id === id);
    if (!(await confirmar(`Remover ${p.nome} do bolão?`, 'Remover'))) return;
    dados.participantes = dados.participantes.filter(x => x.id !== id);
    salvar();
    renderPessoas();
  });

  /* ---------- grade de números (jogos e sorteio) ---------- */
  function montarGrade(el) {
    el.innerHTML = Array.from({ length: B.NUM_MAX }, (_, i) => `<button type="button" data-n="${i + 1}">${B.pad2(i + 1)}</button>`).join('');
  }
  function marcarGrade(el, selecionadas, max) {
    const set = new Set(selecionadas);
    const cheio = selecionadas.length >= max;
    el.querySelectorAll('button').forEach(b => {
      const n = +b.dataset.n;
      b.classList.toggle('on', set.has(n));
      b.disabled = cheio && !set.has(n);
    });
  }

  /* ---------- aba Jogos ---------- */
  const gradeJogo = $('#jGrade');
  montarGrade(gradeJogo);

  function renderInfoJogo() {
    const n = jogoSel.length;
    const erros = n ? B.validarDezenas(jogoSel) : [];
    const valido = n && !erros.length;
    const simples = B.comb(n, 6);
    $('#jInfo').textContent = n
      ? `${n} dezenas${valido && simples > 1 ? ` · equivale a ${simples} apostas simples` : ''}${valido && dados.bolao.precoAposta ? ` · ${B.moeda(simples * dados.bolao.precoAposta)}` : ''}`
      : 'Nenhuma dezena escolhida.';
    $('#jErro').textContent = n >= B.DEZ_MIN || erros.some(x => !x.startsWith('Precisa')) ? erros.join(' ') : '';
    marcarGrade(gradeJogo, jogoSel.filter(x => x >= 1 && x <= 60), B.DEZ_MAX);
  }

  $('#jTexto').addEventListener('input', () => { jogoSel = B.parseDezenas($('#jTexto').value); renderInfoJogo(); });
  gradeJogo.addEventListener('click', e => {
    const n = +e.target.dataset.n;
    if (!n) return;
    jogoSel = jogoSel.includes(n) ? jogoSel.filter(x => x !== n) : B.ordenar([...jogoSel, n]);
    $('#jTexto').value = jogoSel.map(B.pad2).join(' ');
    renderInfoJogo();
  });

  function limparEditorJogo() {
    jogoSel = []; jogoEditId = null;
    $('#jTexto').value = ''; $('#jObs').value = ''; $('#jErro').textContent = '';
    $('#jTitulo').textContent = 'Novo jogo';
    $('#jSalvar').textContent = 'Adicionar jogo';
    $('#jCancelar').hidden = true;
    renderInfoJogo();
  }
  $('#jLimpar').addEventListener('click', limparEditorJogo);
  $('#jCancelar').addEventListener('click', limparEditorJogo);

  const chaveJogo = dez => B.ordenar(dez).join('-');

  $('#jSalvar').addEventListener('click', async () => {
    const erros = B.validarDezenas(jogoSel);
    if (erros.length) { $('#jErro').textContent = erros.join(' '); return; }
    const dezenas = B.ordenar(jogoSel);
    const igual = dados.jogos.findIndex(j => j.id !== jogoEditId && chaveJogo(j.dezenas) === chaveJogo(dezenas));
    if (igual >= 0 && !(await confirmar(`O Jogo ${B.pad2(igual + 1)} tem exatamente as mesmas dezenas. Salvar mesmo assim?`, 'Salvar repetido'))) return;
    const obs = $('#jObs').value.trim();
    if (jogoEditId) {
      const j = dados.jogos.find(x => x.id === jogoEditId);
      if (j) { j.dezenas = dezenas; j.obs = obs; }
    } else {
      dados.jogos.push({ id: B.novoId('j'), dezenas, obs });
    }
    limparEditorJogo();
    salvar();
    renderJogos();
    $('#jTexto').focus();
  });

  $('#btnLoteJogos').addEventListener('click', () => {
    const linhas = $('#jLote').value.split('\n').map(l => l.trim()).filter(Boolean);
    let ok = 0; const problemas = [];
    const existentes = new Set(dados.jogos.map(j => chaveJogo(j.dezenas)));
    linhas.forEach((l, i) => {
      const dez = B.parseDezenas(l);
      const erros = B.validarDezenas(dez);
      if (erros.length) { problemas.push(`Linha ${i + 1}: ${erros.join(' ')}`); return; }
      const k = chaveJogo(dez);
      if (existentes.has(k)) { problemas.push(`Linha ${i + 1}: jogo repetido, não adicionado.`); return; }
      existentes.add(k);
      dados.jogos.push({ id: B.novoId('j'), dezenas: B.ordenar(dez), obs: '' });
      ok++;
    });
    $('#jLoteMsg').textContent = `${B.plural(ok, 'jogo adicionado', 'jogos adicionados')}.` + (problemas.length ? '\n' + problemas.join('\n') : '');
    if (ok) {
      $('#jLote').value = problemas.length ? linhas.filter((_, i) => problemas.some(p => p.startsWith(`Linha ${i + 1}:`))).join('\n') : '';
      salvar();
      renderJogos();
    }
  });

  function renderJogos() {
    const c = B.calcular(dados);
    $('#jResumo').textContent = dados.jogos.length
      ? `${B.plural(dados.jogos.length, 'jogo', 'jogos')} · ${B.plural(c.apostasSimples, 'aposta simples', 'apostas simples')}${c.investido ? ' · ' + B.moeda(c.investido) : ''}`
      : '';
    $('#jLista').innerHTML = c.jogos.length
      ? c.jogos.map(r => B.cartaoJogo(r, c.qtdSorteadas, c.sorteioCompleto,
          `<span class="acoes-jogo"><button type="button" class="btn mini jEditar">Editar</button><button type="button" class="btn mini perigo jRemover">Remover</button></span>`)).join('')
      : '<p class="vazio">Nenhum jogo lançado ainda.</p>';
    filtrarJogos();
  }

  function filtrarJogos() {
    const nums = B.parseDezenas($('#jBusca').value);
    let vis = 0;
    $$('#jLista .jogo').forEach(c => {
      const dez = c.dataset.dezenas.split(' ').map(Number);
      const ok = !nums.length
        || (nums.length === 1 && (Number(c.dataset.numero) === nums[0] || dez.includes(nums[0])))
        || (nums.length > 1 && nums.every(n => dez.includes(n)));
      c.hidden = !ok;
      if (ok) vis++;
    });
    $('#jBuscaInfo').textContent = nums.length ? B.plural(vis, 'jogo encontrado', 'jogos encontrados') + '.' : '';
  }
  $('#jBusca').addEventListener('input', filtrarJogos);

  $('#jLista').addEventListener('click', async e => {
    const card = e.target.closest('.jogo');
    if (!card) return;
    const idx = dados.jogos.findIndex(j => j.id === card.dataset.id);
    const j = dados.jogos[idx];
    if (!j) return;
    if (e.target.classList.contains('jEditar')) {
      jogoEditId = j.id;
      jogoSel = [...j.dezenas];
      $('#jTexto').value = jogoSel.map(B.pad2).join(' ');
      $('#jObs').value = j.obs;
      $('#jTitulo').textContent = `Editando o Jogo ${B.pad2(idx + 1)}`;
      $('#jSalvar').textContent = 'Salvar alterações';
      $('#jCancelar').hidden = false;
      renderInfoJogo();
      $('#jTitulo').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (e.target.classList.contains('jRemover')) {
      if (!(await confirmar(`Remover o Jogo ${B.pad2(idx + 1)} (${j.dezenas.map(B.pad2).join(' ')})?`, 'Remover'))) return;
      dados.jogos.splice(idx, 1);
      if (jogoEditId === j.id) limparEditorJogo();
      salvar();
      renderJogos();
    }
  });

  /* ---------- resultado oficial ---------- */
  $('#sBuscar').addEventListener('click', async () => {
    const msg = $('#sOficial');
    if (!dados.bolao.concurso && !dados.bolao.dataSorteio) { msg.textContent = 'Preencha o número do concurso na aba Bolão.'; return; }
    const btn = $('#sBuscar');
    btn.disabled = true;
    msg.textContent = 'Buscando na Caixa…';
    const r = await B.buscarResultado({ concurso: dados.bolao.concurso, dataSorteio: dados.bolao.dataSorteio });
    btn.disabled = false;
    if (!r) {
      msg.textContent = dados.bolao.concurso
        ? `O resultado do concurso ${dados.bolao.concurso} ainda não está disponível.`
        : 'Não achei sorteio na data do bolão. Preencha o número do concurso na aba Bolão.';
      return;
    }
    if (!dados.bolao.concurso) { dados.bolao.concurso = String(r.concurso); preencherBolao(); }
    dados.sorteio.dezenas = [...r.dezenas];
    B.FAIXAS.forEach(f => { dados.sorteio.premios[f.id] = r.premios[f.id]; });
    salvar();
    preencherSorteio();
    renderConferencia();
    renderJogos();
    msg.textContent = `Concurso ${r.concurso} (${r.data}) · fonte: ${r.fonte}\n`
      + (r.rateioDivulgado
        ? `Prêmio por aposta: sena ${B.moeda(r.premios.sena)} · quina ${B.moeda(r.premios.quina)} · quadra ${B.moeda(r.premios.quadra)}`
        : 'A Caixa ainda não divulgou o rateio. Busque de novo mais tarde.')
      + '\nPara fixar no site, baixe e publique o dados.json.';
  });

  /* ---------- aba Sorteio ---------- */
  const gradeSorteio = $('#sGrade');
  montarGrade(gradeSorteio);

  function aplicarSorteio(dez, atualizarTexto) {
    const erros = B.validarDezenas(dez, { min: 0, max: B.QTD_SORTEIO });
    $('#sErro').textContent = erros.join(' ');
    if (atualizarTexto) $('#sTexto').value = dez.map(B.pad2).join(' ');
    marcarGrade(gradeSorteio, dez.filter(x => x >= 1 && x <= 60), B.QTD_SORTEIO);
    if (erros.length) return;
    dados.sorteio.dezenas = dez;
    salvar();
    renderConferencia();
    renderJogos();
  }

  $('#sTexto').addEventListener('input', () => aplicarSorteio(B.parseDezenas($('#sTexto').value), false));
  gradeSorteio.addEventListener('click', e => {
    const n = +e.target.dataset.n;
    if (!n) return;
    const atual = dados.sorteio.dezenas;
    aplicarSorteio(atual.includes(n) ? atual.filter(x => x !== n) : [...atual, n], true);
  });
  $('#sLimpar').addEventListener('click', async () => {
    if (!dados.sorteio.dezenas.length) return;
    if (!(await confirmar('Apagar as dezenas sorteadas?', 'Apagar'))) return;
    aplicarSorteio([], true);
  });

  $$('[data-premio]').forEach(el => {
    el.addEventListener('input', () => { dados.sorteio.premios[el.dataset.premio] = B.lerMoeda(el.value); salvar(); renderConferencia(); renderJogos(); });
    el.addEventListener('blur', () => { const v = dados.sorteio.premios[el.dataset.premio]; el.value = v ? B.numeroBR(v) : ''; });
  });

  function preencherSorteio() {
    $('#sTexto').value = dados.sorteio.dezenas.map(B.pad2).join(' ');
    $('#sErro').textContent = '';
    marcarGrade(gradeSorteio, dados.sorteio.dezenas, B.QTD_SORTEIO);
    $$('[data-premio]').forEach(el => { const v = dados.sorteio.premios[el.dataset.premio]; el.value = v ? B.numeroBR(v) : ''; });
  }

  function renderConferencia() {
    const c = B.calcular(dados);
    const alvo = $('#sConferencia');
    if (!c.qtdSorteadas) { alvo.innerHTML = '<p class="vazio">Lance as dezenas sorteadas para conferir os jogos.</p>'; return; }
    if (!c.jogos.length) { alvo.innerHTML = '<p class="vazio">Nenhum jogo lançado para conferir.</p>'; return; }

    const faltaValor = c.sorteioCompleto && B.FAIXAS.filter(f => c.totais[f.id] > 0 && !dados.sorteio.premios[f.id]);
    const avisoValor = faltaValor && faltaValor.length
      ? `<div class="aviso" style="margin-top:12px">Falta lançar o prêmio de: ${faltaValor.map(f => f.nome).join(', ')}.</div>` : '';

    const rateio = c.premioTotal > 0
      ? `<h3 style="margin:20px 0 8px">Valor de cada participante</h3>
         <div class="scroll"><table><thead><tr><th>Participante</th><th class="num">Cotas</th><th class="num">Valor</th></tr></thead><tbody>
         ${[...c.rateio].sort((a, b) => a.p.nome.localeCompare(b.p.nome, 'pt-BR')).map(r => `<tr><td>${esc(r.p.nome)}</td><td class="num">${r.p.cotas}</td><td class="num">${B.moeda(r.valor)}</td></tr>`).join('')}
         </tbody></table></div>
         <p class="sub">${B.moeda(c.valorPorCota)} por cota · ${B.plural(c.totalCotas, 'cota paga', 'cotas pagas')}${c.sobra > 0 ? ` · sobra de ${B.moeda(c.sobra)} por arredondamento` : ''}</p>`
      : '';

    const premiados = [...c.jogos].filter(r => r.acertos > 0).sort((a, b) => b.premio - a.premio || b.acertos - a.acertos || a.numero - b.numero);
    alvo.innerHTML = `
      <div class="bolas" style="margin-bottom:14px">${dados.sorteio.dezenas.map(n => B.bola(n, 'grande')).join('')}</div>
      ${B.destaqueResultado(c)}
      ${avisoValor}
      ${rateio}
      <h3 style="margin:20px 0 8px">Jogos com acertos</h3>
      ${premiados.length ? `<div class="jogos">${premiados.map(r => B.cartaoJogo(r, c.qtdSorteadas, c.sorteioCompleto)).join('')}</div>` : '<p class="vazio">Nenhum jogo acertou dezenas até agora.</p>'}`;
  }

  /* ---------- publicar direto no GitHub ---------- */
  const GH_TOKEN = 'bolao:gh-token', GH_REPO = 'bolao:gh-repo', GH_SHA = 'bolao:gh-sha';
  function lsGet(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } }
  function lsSet(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch {} }
  function repoPadrao() {
    const m = /^([^.]+)\.github\.io$/i.exec(location.hostname);
    if (!m) return '';
    const pasta = location.pathname.split('/').filter(Boolean)[0] || '';
    return pasta && !pasta.includes('.') ? `${m[1]}/${pasta}` : `${m[1]}/${m[1]}.github.io`;
  }
  const gh = { token: lsGet(GH_TOKEN), repo: lsGet(GH_REPO) || repoPadrao() };

  function utf8B64(txt) {
    const u = new TextEncoder().encode(txt);
    let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function b64Utf8(b64) {
    const s = atob(String(b64).replace(/\s/g, ''));
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return new TextDecoder().decode(u);
  }

  async function ghApi(caminho, opcoes = {}) {
    const headers = { Accept: 'application/vnd.github+json', Authorization: `Bearer ${gh.token}`, 'X-GitHub-Api-Version': '2022-11-28' };
    if (opcoes.body) headers['Content-Type'] = 'application/json';
    try {
      const r = await fetch(`https://api.github.com/repos/${gh.repo}${caminho}`, { ...opcoes, headers, cache: 'no-store' });
      let j = null;
      try { j = await r.json(); } catch {}
      return { ok: r.ok, status: r.status, j };
    } catch {
      return { ok: false, status: 0, j: null };
    }
  }
  function msgErroGh(res) {
    if (res.status === 0) return 'Sem conexão com o GitHub. Verifique a internet e tente de novo.';
    if (res.status === 401) return 'Token do GitHub inválido ou vencido. Gere outro na aba Publicar.';
    if (res.status === 403) return 'O token não tem permissão de escrita (Contents: Read and write) neste repositório.';
    if (res.status === 404) return 'Repositório não encontrado, ou o token não tem acesso a ele.';
    if (res.status === 409) return 'O arquivo foi alterado ao mesmo tempo em outro lugar. Tente publicar de novo.';
    return `Erro do GitHub (${res.status})${res.j && res.j.message ? ': ' + res.j.message : ''}.`;
  }
  async function lerPublicadoGh() {   // { bruto, sha }; bruto null se o arquivo ainda não existe
    const res = await ghApi('/contents/dados.json');
    if (res.status === 404 && res.j && res.j.message === 'Not Found') {
      const repo = await ghApi('');
      if (repo.ok) return { bruto: null, sha: null };
    }
    if (!res.ok) throw new Error(msgErroGh(res));
    return { bruto: JSON.parse(b64Utf8(res.j.content)), sha: res.j.sha };
  }

  function renderGh() {
    $('#ghRepo').value = gh.repo;
    $('#ghToken').value = '';
    $('#ghToken').placeholder = gh.token ? 'Token salvo neste navegador' : 'github_pat_…';
    $('#ghEstado').textContent = gh.token
      ? `Conectado a ${gh.repo}. O botão Publicar grava direto no GitHub.`
      : 'Sem token: use Baixar dados.json e suba o arquivo no GitHub.';
    $('#btnPublicar').hidden = !gh.token;
    $('#btnBaixar').classList.toggle('primario', !gh.token);
  }

  function avisoTemp(texto) {
    $('#avisos').innerHTML = `<div class="aviso">${esc(texto)}</div>`;
    setTimeout(renderAvisos, 8000);
  }

  $('#ghSalvar').addEventListener('click', async () => {
    const repo = $('#ghRepo').value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
    const token = $('#ghToken').value.trim() || gh.token;
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { $('#ghEstado').textContent = 'Informe o repositório no formato usuario/repositorio.'; return; }
    if (!token) { $('#ghEstado').textContent = 'Cole o token do GitHub.'; return; }
    const antes = { ...gh };
    gh.repo = repo;
    gh.token = token;
    $('#ghEstado').textContent = 'Testando a conexão…';
    try {
      const { sha } = await lerPublicadoGh();
      lsSet(GH_REPO, repo);
      lsSet(GH_TOKEN, token);
      if (sha && !alterado) lsSet(GH_SHA, sha);
      renderGh();
    } catch (e) {
      Object.assign(gh, antes);
      $('#ghEstado').textContent = e.message;
    }
  });

  $('#ghEsquecer').addEventListener('click', async () => {
    if (!gh.token) return;
    if (!(await confirmar('Apagar o token do GitHub deste navegador?', 'Apagar token'))) return;
    gh.token = '';
    lsSet(GH_TOKEN, '');
    renderGh();
  });

  async function publicar() {
    if (!gh.token) { abrirAba('publicar'); return; }
    if (!B.criptoDisponivel()) {
      $('#avisos').innerHTML = '<div class="aviso erro">Este navegador não consegue criptografar. Abra o admin pelo link https do site.</div>';
      return;
    }
    if (!chaveAdmin && !(await definirChave())) return;
    const btn = $('#btnPublicar');
    btn.disabled = true;
    btn.textContent = 'Publicando…';
    try {
      const atual = await lerPublicadoGh();
      const conhecido = lsGet(GH_SHA);
      const mudouFora = atual.sha && ((conhecido && atual.sha !== conhecido) || naoAbriuPublicado);
      if (mudouFora && !(await confirmar('O bolão publicado foi alterado em outro lugar depois que você o abriu aqui. Publicar agora substitui aquela versão pela deste navegador.', 'Substituir'))) return;
      dados.atualizadoEm = new Date().toISOString();
      const envelope = await B.criptografar(dados, chaveAdmin);
      const corpo = { message: `Atualiza bolão (${B.formatarDataHora(dados.atualizadoEm)})`, content: utf8B64(JSON.stringify(envelope, null, 2)) };
      if (atual.sha) corpo.sha = atual.sha;
      const res = await ghApi('/contents/dados.json', { method: 'PUT', body: JSON.stringify(corpo) });
      if (!res.ok) throw new Error(msgErroGh(res));
      lsSet(GH_SHA, res.j.content.sha);
      naoAbriuPublicado = false;
      alterado = false;
      persistir();
      renderEstado();
      avisoTemp('Publicado. O site dos participantes atualiza em cerca de 1 minuto.');
    } catch (e) {
      $('#avisos').innerHTML = `<div class="aviso erro">${esc(e.message)}</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Publicar';
    }
  }
  $('#btnPublicar').addEventListener('click', publicar);

  /* ---------- baixar / importar ---------- */
  async function baixar() {
    if (!B.criptoDisponivel()) {
      $('#avisos').innerHTML = '<div class="aviso erro">Este navegador não consegue criptografar. Abra o admin pelo link https do site.</div>';
      return;
    }
    if (!chaveAdmin && !(await definirChave())) return;
    dados.atualizadoEm = new Date().toISOString();
    const envelope = await B.criptografar(dados, chaveAdmin);
    const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'dados.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    alterado = false;
    persistir();
    renderEstado();
  }
  $('#btnBaixar').addEventListener('click', baixar);
  $('#btnBaixar2').addEventListener('click', baixar);

  $('#btnImportar').addEventListener('click', () => $('#arquivo').click());
  $('#arquivo').addEventListener('change', async () => {
    const f = $('#arquivo').files[0];
    $('#arquivo').value = '';
    if (!f) return;
    try {
      const novo = await abrirArquivo(JSON.parse(await f.text()), `arquivo "${f.name}"`);
      if (!novo) return;
      if (!(await confirmar(`Substituir o rascunho atual pelo arquivo "${f.name}" (${novo.participantes.length} participantes, ${novo.jogos.length} jogos)?`, 'Importar'))) return;
      dados = novo;
      limparEditorJogo();
      salvar();
      renderTudo();
    } catch {
      $('#avisos').innerHTML = '<div class="aviso erro">Esse arquivo não é um dados.json válido.</div>';
    }
  });

  /* ---------- início ---------- */
  function renderTudo() {
    preencherBolao();
    renderPessoas();
    renderJogos();
    renderInfoJogo();
    preencherSorteio();
    renderConferencia();
    renderEstado();
    renderAvisos();
  }

  (async () => {
    let raw = null;
    try { raw = localStorage.getItem(B.CHAVE_RASCUNHO); alterado = !!localStorage.getItem(B.CHAVE_ALTERADO); } catch {}
    if (raw) {
      try { dados = B.normalizar(JSON.parse(raw)); } catch { raw = null; }
    }
    renderChave();
    renderGh();
    if (!raw) {
      alterado = false;
      try {
        const d = await abrirArquivo(await buscarPublicado(), 'dados.json publicado');
        if (d) dados = d; else { dados = B.vazio(); naoAbriuPublicado = true; }
      } catch { dados = B.vazio(); naoAbriuPublicado = true; }
      if (!naoAbriuPublicado) persistir();
    }
    renderTudo();
    let aba = 'bolao';
    try { aba = sessionStorage.getItem('bolao:aba') || 'bolao'; } catch {}
    abrirAba(aba);
  })();
}
