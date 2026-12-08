# Bolão da Mega-Sena — portal

Site estático para o GitHub Pages. Mostra os participantes que pagaram, os jogos do bolão e, no dia do sorteio, confere os jogos e calcula o prêmio de cada participante.

## Arquivos

| Arquivo | Para que serve |
|---|---|
| `index.html` | Página que os participantes abrem (só leitura) |
| `admin.html` | Onde você lança participantes, jogos, sorteio e prêmios |
| `dados.json` | Os dados do bolão. É o único arquivo que muda no dia a dia |
| `bolao.js` | Regras de conferência, rateio e criptografia |
| `publico.js`, `admin.js`, `estilo.css` | Telas |

## Publicar no GitHub Pages (uma vez)

1. Crie um repositório **público** no GitHub (ex.: `bolao`). No plano gratuito, o Pages só funciona com repositório público.
2. Envie todos os arquivos: **Add file → Upload files**, arraste tudo e clique em **Commit changes**.
3. Vá em **Settings → Pages**. Em *Source*, escolha **Deploy from a branch**, branch **main**, pasta **/ (root)**, e salve.
4. Em 1 ou 2 minutos o site fica em `https://SEU-USUARIO.github.io/bolao/`. Esse é o link para divulgar.
5. O admin fica em `https://SEU-USUARIO.github.io/bolao/admin.html`. Não divulgue esse link.

## Atualizar o bolão

1. Abra o `admin.html` pelo link do site e edite o que precisar. O rascunho fica salvo no seu navegador.
2. Use **Ver prévia** para ver como a página vai ficar.
3. Clique em **Baixar dados.json**. Na primeira vez ele pede para você definir a chave de acesso.
4. No GitHub: **Add file → Upload files**, arraste o `dados.json` (ele substitui o anterior) e clique em **Commit changes**.
5. Em cerca de 1 minuto o site mostra a versão nova. Quem estiver com a página aberta vê a atualização sozinho.

O `dados.json` que vem no projeto tem **dados de exemplo**. No admin, clique em **Começar bolão novo** para lançar o bolão de verdade.

## Publicar direto pelo admin (sem baixar e subir arquivo)

1. Crie um token em [github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new): **Only select repositories** → só este repositório; **Permissions → Contents → Read and write**.
2. No admin, aba **Publicar**, cole o token e clique em **Salvar e testar conexão**.
3. A partir daí, o botão **Publicar** (no topo) grava o `dados.json` direto no repositório. O site atualiza em cerca de 1 minuto.

O token fica só no navegador onde foi salvo. Se o bolão publicado tiver sido alterado em outro lugar depois que você abriu o admin, ele avisa antes de substituir.

## Chave de acesso e segurança

- O `dados.json` publicado vai **criptografado** (AES-256-GCM, chave derivada com PBKDF2-SHA256, 310 mil iterações). A página pede a chave e só então abre os dados.
- Sem a chave, quem abrir o link ou baixar o `dados.json` direto do GitHub vê só dados embaralhados. Só o nome do bolão fica aparente, na tela de entrada.
- A chave é definida no admin (aba **Publicar**) e fica guardada só no seu navegador. Ela não vai para o GitHub.
- Use pelo menos 8 caracteres, de preferência uma frase (ex.: `mega-virada-b2-2026`). Uma chave curta ou óbvia pode ser descoberta por tentativa.
- Para trocar a chave: **Trocar chave** → **Baixar dados.json** → suba no GitHub → avise o pessoal. A chave antiga para de funcionar.
- Os participantes podem marcar "Lembrar neste aparelho" para não digitar toda vez. O botão **Sair deste aparelho** fica no rodapé.
- Qualquer pessoa pode abrir o `admin.html`, mas sem a chave não vê nada, e as edições ficam só no navegador dela. O site só muda quando alguém com acesso ao repositório sobe um `dados.json` novo.
- Os arquivos antigos continuam no histórico do repositório. Se um dia subir um `dados.json` **sem** criptografia, ele fica no histórico.

## Conferência automática

- Preencha o **número do concurso** (está no bilhete) na aba Bolão do admin.
- A partir do dia do sorteio, a página dos participantes busca o resultado oficial na API pública do portal Loterias CAIXA (com uma API comunitária de reserva) e confere os jogos sozinha, atualizando a cada minuto até a Caixa divulgar o rateio.
- No admin, a aba Sorteio tem o botão **Buscar resultado na Caixa**, que preenche dezenas e prêmios. Baixe e publique o `dados.json` para fixar o resultado.
- Se você lançar as dezenas à mão, vale o que você lançou.

## Regras de conferência

- Apostas de 6 a 20 dezenas. Uma aposta de *n* dezenas vale C(*n*, 6) apostas simples.
- Com *k* acertos numa aposta de *n* dezenas, o bolão ganha:
  - senas = C(*k*, 6)
  - quinas = C(*k*, 5) × (*n* − *k*)
  - quadras = C(*k*, 4) × C(*n* − *k*, 2)
- Prêmio do bolão = soma de (quantidade em cada faixa × valor do rateio da Caixa para aquela faixa).
- Rateio proporcional às cotas **pagas**. Os centavos são arredondados para baixo e a sobra aparece na tela.
- Os valores de prêmio usados são os que você lançar. A Caixa retém imposto de renda nos prêmios acima do limite de isenção. Se quiser mostrar o valor líquido, lance o valor já descontado.
