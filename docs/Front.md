# Front-end do Conecta Saúde — Documentação Completa

> Este documento foi escrito para ser carregado como fonte para explicar, do zero, tudo o que existe dentro da pasta `Front/` do
> projeto Conecta Saúde. Ele complementa o documento irmão `docs/Backend.md` — aqui o
> foco é a interface: como as páginas são montadas, como o JavaScript "puro" (sem
> framework) organiza sessão, rotas e dados vindos da API, e como cada tela se conecta
> aos endpoints descritos no documento do backend.
>
> Pré-requisito de contexto: vale ler antes (ou em paralelo) o `docs/Backend.md`,
> porque toda a lógica daqui gira em torno de consumir a API REST documentada lá
> (`POST /api/auth/login`, `GET /api/orders`, etc.).

---

## 1. Visão geral e filosofia técnica

`Front/` é um site **estático**: HTML, CSS e JavaScript "puro" (*vanilla*), sem
framework (React/Vue/Angular), sem bundler (Webpack/Vite) e sem `npm` — o próprio
`README.md` da raiz do projeto é explícito: *"o front-end não tem dependências: não
usa frameworks nem precisa de npm"*.

Isso significa:

- Não há *build step*. O que está escrito nos arquivos `.js`/`.css`/`.html` é
  exatamente o que o navegador executa.
- Não há import/export de módulos ES (`import`/`export`) — cada arquivo `.js` é
  carregado via `<script src="...">` e se comunica com os outros por meio de **um
  único objeto global**: `window.ConectaSaude`.
- O servidor que entrega esses arquivos é o próprio backend Express (ver
  `docs/Backend.md`, seção 5): `servidor.js` serve `Front/` como pasta estática na
  raiz do site. Ou seja, abrir `http://localhost:5000/` já entrega
  `Front/index.html`.

---

## 2. Estrutura de arquivos da pasta `Front/`

```
Front/
├── index.html                          # landing page pública + formulário de login/cadastro
├── css/
│   ├── inicio.css                      # base global: tokens de cor, header, index.html
│   ├── interacoes.css                  # estados dinâmicos (toast, listas vazias/erro)
│   ├── pedidos.css                     # telas de pedidos (cliente)
│   ├── conversa.css                    # o chat dentro do pedido (usado por 2 telas)
│   ├── laboratorio.css                 # tela de cadastro/equipamentos do fornecedor (fablab.html)
│   ├── laboratorio_instituicao.css     # listagem/detalhe de laboratórios (visão do cliente)
│   ├── solicitacoes.css                # quadro kanban de solicitações (fornecedor)
│   └── cadastro_instituicao.css        # tela de edição de cadastro do cliente
├── html/
│   ├── aacd.html                            # home do CLIENTE: lista de pedidos
│   ├── pedido.html                          # detalhe de 1 pedido (visão cliente) + chat
│   ├── laboratorio_instituicao.html         # lista de laboratórios/fornecedores (visão cliente)
│   ├── detalhe_laboratorio_instituicao.html # detalhe de 1 laboratório + form de novo pedido
│   ├── cadastro_instituicao.html            # editar cadastro do cliente (⚠ estático, ver seção 9)
│   ├── fablab.html                          # home do FORNECEDOR: editar cadastro + gerenciar impressoras
│   ├── solicitacoes.html                    # quadro kanban de pedidos recebidos (visão fornecedor)
│   ├── detalhe_solicitacao.html              # detalhe de 1 pedido (visão fornecedor) + chat + mudar status
│   ├── termos.html                          # texto estático dos Termos de Uso
│   └── privacidade.html                     # texto estático da Política de Privacidade
├── img/                                 # ícones e imagens (logo, ícones de perfil, setas, etc.)
└── js/
    ├── aplicativo.js                    # núcleo: sessão, roteamento por página, proteção de rota, acessibilidade
    ├── autenticacao.js                  # módulo da tela de login/cadastro (index.html)
    ├── laboratorios.js                  # módulo das telas de listagem/detalhe de laboratório (cliente)
    ├── pedidos.js                       # módulo das telas de pedidos (cliente) + chat
    └── solicitacoes.js                  # módulo das telas de solicitações/cadastro (fornecedor) + chat
```

Note que **todo HTML, exceto `index.html`, vive em `Front/html/`**, enquanto os
recursos (`css/`, `js/`, `img/`) ficam um nível acima, em `Front/`. Por isso, dentro de
`Front/html/*.html` os caminhos de recurso sempre começam com `../` (ex.:
`../css/inicio.css`, `../js/aplicativo.js`), enquanto em `index.html` (que fica na
raiz de `Front/`) os mesmos caminhos não levam `../` (ex.: `css/inicio.css`).

---

## 3. O núcleo: `js/aplicativo.js`

Este é o arquivo mais importante de todo o front-end — carregado em **todas** as
páginas via `<script src="js/aplicativo.js">` (ou `../js/aplicativo.js` dentro de
`html/`). Ele faz 5 coisas:

### 3.1 Define o objeto global `window.ConectaSaude`

Esse objeto é o "contrato" compartilhado entre todos os módulos de página. Contém:

| Propriedade | O que é |
|---|---|
| `ENDERECO_API` | `'http://localhost:5000/api'` — **hard-coded** (ver seção 9) |
| `$(id)` | atalho para `document.getElementById(id)` |
| `escaparHtml(valor)` | escapa `& < > " '` — usado em **toda** interpolação de dados vindos da API dentro de HTML (proteção contra XSS refletido, já que os textos vêm de outros usuários: nome de instituição, mensagens de chat, etc.) |
| `formatarData(valor)` | formata uma data ISO para `dd/mm/aaaa` em `pt-BR`, fixando o fuso em UTC (evita que uma data "pule" um dia por causa do fuso local do navegador) |
| `ROTULOS_SITUACAO` | mapa de `status` do pedido (banco) → `[classe-css, texto-exibido]`, ex.: `analise → ['registrado', 'Registrado']` |
| `ROTULOS_URGENCIA` | mapa de `urgencia` do banco (`Normal/Prioritário/Urgente`) → rótulo de tela (`Baixa/Média/Alta`) |
| `lerSessao()` | lê e valida a sessão do `localStorage` (seção 3.2) |
| `salvarSessao(token, usuario)` | grava `{ token, usuario }` no `localStorage` |
| `limparSessao()` | remove a sessão (logout) |
| `fetchAutenticado(caminho, opcoes)` | *wrapper* de `fetch` que já injeta `Content-Type: application/json` e `Authorization: Bearer <token>` |

### 3.2 Gerencia a sessão no `localStorage`

```js
function lerSessao() {
    try {
        const sessao = JSON.parse(localStorage.getItem(CHAVE_SESSAO));
        if (!sessao || !sessao.token || !sessao.usuario) return null;
        const dados = JSON.parse(atob(sessao.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        if (dados.exp && dados.exp * 1000 < Date.now()) {
            limparSessao();
            return null;
        }
        return sessao;
    } catch {
        return null;
    }
}
```

- A sessão fica guardada em `localStorage` sob a chave `'conectasaude.sessao'`, como
  `{ token: '<jwt>', usuario: {...} }` (o `usuario` é o objeto "público" devolvido
  pela API — ver `docs/Backend.md`, seção 9.2).
- **O front decodifica o JWT manualmente**, sem nenhuma biblioteca: pega a 2ª parte do
  token (separada por `.`), converte de Base64URL para Base64 normal
  (trocando `-`→`+` e `_`→`/`) e usa `atob` + `JSON.parse` para ler o payload.
- Isso é usado **só para ler o campo `exp`** (data de expiração) e decidir
  localmente, sem round-trip ao servidor, se a sessão "parece" expirada — e se sim,
  já limpa e devolve `null` antes mesmo de qualquer requisição falhar com `401`.
- **Importante entender o que isso NÃO é:** o front não verifica a assinatura do
  token (não teria como, sem o `JWT_SECRET`, que fica só no servidor). Essa
  decodificação é puramente para UX (evitar mandar uma requisição que o servidor já
  vai recusar) — a validação de segurança de verdade acontece no backend, no
  middleware `exigirLogin` (ver `docs/Backend.md`, seção 9.3).

### 3.3 Roteamento por nome de arquivo + proteção de página

Não existe um *router* de verdade (tipo React Router) — o "roteamento" é feito
olhando o **nome do arquivo HTML atual** e decidindo o que fazer:

```js
const PAGINAS_PUBLICAS = ['index.html'];
const PAGINAS_INICIAIS = { cliente: 'html/aacd.html', fornecedor: 'html/fablab.html', admin: 'html/aacd.html' };
const PAGINAS_PERMITIDAS = {
    cliente: ['aacd.html', 'pedido.html', 'laboratorio_instituicao.html', 'detalhe_laboratorio_instituicao.html', 'cadastro_instituicao.html'],
    fornecedor: ['fablab.html', 'solicitacoes.html', 'detalhe_solicitacao.html']
};
```

A função `protegerPagina(pagina)`:

1. Lê a sessão (`lerSessao()`) — se não existir, grava um motivo em
   `sessionStorage` (`'Sessão não encontrada ou expirada. Entre novamente.'`) e
   redireciona para `../index.html` (a página de login mostra esse motivo depois,
   seção 4).
2. Se existir sessão, confere se a página atual está na lista de páginas permitidas
   **para aquele perfil** (`PAGINAS_PERMITIDAS[perfil]`). Se não estiver (ex.: um
   `fornecedor` tentando abrir `aacd.html`), redireciona para a página inicial do
   perfil dele.

Isso é a **única camada de controle de acesso no front** — puramente cosmética/UX,
já que qualquer um pode editar o HTML/JS no navegador. A segurança de verdade (o que
realmente impede um fornecedor de, por exemplo, criar um pedido) está nos middlewares
`exigirLogin`/`exigirPerfil` do backend.

### 3.4 Carregamento dinâmico do "módulo" da página

```js
async function iniciarPagina() {
    const pagina = location.pathname.split('/').pop() || 'index.html';
    const modulo = PAGINAS_PUBLICAS.includes(pagina)
        ? 'autenticacao'
        : ['aacd.html', 'pedido.html'].includes(pagina)
            ? 'pedidos'
            : ['laboratorio_instituicao.html', 'detalhe_laboratorio_instituicao.html'].includes(pagina)
                ? 'laboratorios'
                : ['solicitacoes.html', 'detalhe_solicitacao.html', 'fablab.html'].includes(pagina)
                    ? 'solicitacoes'
                    : null;

    carregarAcessibilidade();
    configurarBotaoSair();
    configurarJanelasLegais();

    if (!PAGINAS_PUBLICAS.includes(pagina) && !protegerPagina(pagina)) return;
    if (!modulo) return;

    await carregarScript(modulo);
    window.ConectaSaude[modulo]?.();
}
```

Ou seja: para cada página, `aplicativo.js` decide **qual arquivo `.js` adicional
carregar** (`autenticacao`, `pedidos`, `laboratorios` ou `solicitacoes`), injeta essa
`<script>` dinamicamente via `carregarScript(nome)`, espera carregar, e então chama a
função que aquele módulo registrou em `window.ConectaSaude[modulo]`.

**Tabela de mapeamento página → módulo:**

| Página (arquivo) | Módulo carregado | Perfil de acesso |
|---|---|---|
| `index.html` | `autenticacao.js` | público |
| `aacd.html`, `pedido.html` | `pedidos.js` | cliente |
| `laboratorio_instituicao.html`, `detalhe_laboratorio_instituicao.html` | `laboratorios.js` | cliente |
| `solicitacoes.html`, `detalhe_solicitacao.html`, `fablab.html` | `solicitacoes.js` | fornecedor |
| `cadastro_instituicao.html` | **nenhum** | cliente (ver seção 9 — página sem lógica dinâmica) |
| `termos.html`, `privacidade.html` | nenhum (não passam por `iniciarPagina`, são abertas dentro de um `<iframe>`) | qualquer um |

Repare que cada módulo "sabe" sozinho quais elementos procurar: dentro de
`pedidos.js`, por exemplo, `iniciarPedidos()` começa com
`if (!$('pedidos')) return;` — ou seja, a mesma função é chamada tanto em `aacd.html`
quanto em `pedido.html`, mas só faz algo na página que realmente tem o elemento
`#pedidos`. Esse é o padrão usado em **todos** os módulos: várias funções
"candidatas" são chamadas, e cada uma decide sozinha, pela presença de um elemento no
DOM, se deve agir naquela página.

### 3.5 Acessibilidade e janelas legais (presentes em toda página)

- **`carregarAcessibilidade()`**: injeta dois widgets de terceiros em **toda**
  página (pública ou protegida):
  - **VLibras** (`vlibras.gov.br`) — tradutor de Libras do governo federal.
  - **UserWay** (`cdn.userway.org`, com uma conta fixa `USERWAY_ID =
    '0bH9G4qEju'`) — painel de acessibilidade (contraste, tamanho de fonte, etc.).
  Ambos são carregados via `<script>` apontando para CDNs externas — ou seja, toda
  visita a qualquer página do site dispara chamadas de rede para esses dois domínios
  de terceiros.
- **`configurarJanelasLegais()`**: ouve cliques em qualquer elemento
  `[data-legal="termos"]` ou `[data-legal="privacidade"]` em toda a página e abre um
  `<dialog>` modal com um `<iframe>` apontando para `termos.html`/`privacidade.html`
  (criado dinamicamente se ainda não existir na página). Em algumas páginas (as mais
  novas, como `fablab.html` e `laboratorio_instituicao.html`) o mesmo padrão é feito
  **sem JavaScript**, usando os atributos nativos de HTML
  `command="show-modal" commandfor="janela-termos"` num `<dialog>` já presente no
  HTML — os dois mecanismos convivem no projeto (ver seção 9).
- **`configurarBotaoSair()`**: liga o clique em `#botao-sair` a `limparSessao()` +
  redirecionamento para `../index.html`.

---

## 4. Módulo `js/autenticacao.js` — login e cadastro (`index.html`)

Registra `window.ConectaSaude.autenticacao`, chamado só em `index.html`.

### 4.1 Um único formulário para login e cadastro

A tela tem duas "abas" (`Entrar` / `Criar conta`) que alternam um único
`<form id="formulario-acesso">` entre dois modos (`modo = 'login' | 'cadastro'`),
mostrando/escondendo campos (`campo-nome`, `campo-local`, `campo-termo`) conforme o
modo — não são duas páginas, é a mesma tela mudando de aparência via
`definirModo(novo)`.

### 4.2 Seleção de perfil no cadastro

```js
const PERFIS = { aacd: 'cliente', fablab: 'fornecedor' };
```

Na tela, os rádios se chamam `aacd`/`fablab` (nomes de produto/marketing), mas são
traduzidos para os valores reais que a API espera (`cliente`/`fornecedor`) só no
momento de montar o corpo da requisição — a UI nunca expõe os nomes técnicos do
banco ao usuário.

### 4.3 Validação client-side (antes de chamar a API)

`validar()` roda antes de qualquer `fetch`:
- E-mail precisa bater com a mesma regex usada no backend
  (`^[^\s@]+@[^\s@]+\.[^\s@]+$`) — **duplicação intencional** da regra, para dar
  feedback imediato sem esperar o servidor.
- No modo cadastro, exige nome, cidade, UF e aceite dos termos.
- Mostra erro por campo (`erroCampo`) e um aviso geral (`mostrarAviso`).

Essa validação é só de **conveniência/UX** — o backend sempre revalida tudo de novo
(ver `docs/Backend.md`, seção 10.1), então mesmo que alguém burle o JS do navegador,
nada de inválido chega a ser salvo.

### 4.4 Envio e redirecionamento pós-login

```js
const resposta = await fetch(`${plataforma.ENDERECO_API}/auth/${cadastro ? 'register' : 'login'}`, { ... });
const dados = await resposta.json().catch(() => ({}));
if (!resposta.ok) return mostrarAviso(dados.erro || 'Não foi possível concluir.');
plataforma.salvarSessao(dados.token, dados.usuario);
location.href = PAGINAS_INICIAIS[dados.usuario.perfil] || 'html/aacd.html';
```

Chama `POST /api/auth/register` ou `POST /api/auth/login` (conforme o modo), salva a
sessão e redireciona para a home do perfil retornado pela API — não confia no que o
rádio de perfil "achava" que era, usa o `perfil` que **voltou do backend** no
`usuario`.

### 4.5 Outros detalhes da tela

- **Mostrar/ocultar senha**: botão `#ver-senha` alterna `type="password"`/`type="text"`
  do campo e troca dois ícones (olho aberto/fechado) via `style.display`.
- **Mensagem de motivo ao chegar redirecionado**: se `sessionStorage` tiver
  `'conectasaude.motivo'` (setado por `protegerPagina` quando a sessão expirou),
  mostra como aviso informativo e limpa a chave.
- Preenche o `<select id="estado">` com as 27 UFs via JavaScript (array `UFS`
  hard-coded no topo do arquivo).

---

## 5. Módulo `js/laboratorios.js` — visão do cliente sobre os laboratórios

Registra `window.ConectaSaude.laboratorios`, usado em `laboratorio_instituicao.html`
(lista) e `detalhe_laboratorio_instituicao.html` (detalhe + formulário de pedido).

### 5.1 `iniciarListagemLaboratorios()` — `laboratorio_instituicao.html`

- Busca `GET /api/laboratorios` (`carregarLaboratorios`), que já devolve cada
  fornecedor com suas impressoras embutidas (ver `docs/Backend.md`, seção 10.2).
- `obterMateriaisDisponiveis(laboratorio)` agrega, sem duplicar
  (`[...new Set(...)]`), todos os `materiaisCompativeis` de todas as impressoras
  daquele laboratório — usado tanto para exibir quanto para a busca.
- A busca (`#busca-lab`) filtra **em memória**, sem nova requisição, comparando o
  texto digitado contra nome, cidade e lista de materiais (tudo em minúsculas).
- Monta os cartões de laboratório via *template string* diretamente em
  `innerHTML`, sempre passando textos de origem do usuário por
  `plataforma.escaparHtml(...)` antes de interpolar.

### 5.2 `iniciarDetalheLaboratorio()` — `detalhe_laboratorio_instituicao.html`

- Lê o `id` da *query string* (`?id=...`) e localiza o laboratório correspondente
  dentro da mesma lista completa buscada por `carregarLaboratorios()` (não existe
  endpoint de "buscar 1 laboratório por id" — o front busca todos e filtra
  localmente).
- Preenche os dados do cabeçalho (nome, cidade, "iniciais" do avatar) e a lista de
  impressoras daquele laboratório (marca, modelo, tecnologia, volume de construção,
  materiais, disponibilidade).
- **Formulário de novo pedido** (`#formulario-pedido`): monta um `FormData` com os
  campos `paciente, peca, material, prazo, medidas, urgencia`, o arquivo `arquivoStl` e o
  `fornecedorId` **fixo como o `id` do laboratório da página atual** — ou seja, ao
  criar um pedido a partir da tela de detalhe de um laboratório específico, o pedido
  já nasce atribuído a esse fornecedor (diferente da criação "genérica" feita em
  `pedidos.js`, seção 6.1, que manda `fornecedorId: ''`, deixando o pedido no pool —
  ver `docs/Backend.md`, seção 10.3).
- Envia via `plataforma.fetchAutenticado('/orders', { method: 'POST', body:
  JSON.stringify(dados) })`, igual ao restante das chamadas autenticadas do app.

---

## 6. Módulo `js/pedidos.js` — pedidos e chat, visão do cliente

Registra `window.ConectaSaude.pedidos`, usado em `aacd.html` (lista) e `pedido.html`
(detalhe + chat).

### 6.1 `iniciarPedidos()` — `aacd.html`

- Busca `GET /api/orders` e monta tanto os **contadores do resumo** (`nTodos`,
  `nAbertos`, `nImpressao`, `nEntregues`, `nRecusados`) quanto a **lista de cartões**
  de pedido, cada um linkando para `pedido.html?id=<id>`.
- Também chama `configurarFormularioPedido('', carregar)` — o mesmo formulário de
  "novo pedido" que existe na gaveta lateral (`#registrar`) desta página, mas aqui
  com `fornecedorId` vazio (`''`), ou seja, pedidos criados a partir de `aacd.html`
  nascem **sem fornecedor definido** (vão para o pool de pedidos abertos — ver
  `docs/Backend.md`, seção 10.3 e 14.3).

### 6.2 `iniciarDetalhePedido()` — `pedido.html`

- Lê `?id=...`, busca `GET /api/orders/:id` e preenche todos os campos de detalhe.
- `pintarAndamento(situacao)` acende visualmente as "bolinhas" de progresso
  (Registrado/Aceito/Impressão/Pronto) conforme o `status` do pedido, usando um mapa
  fixo `{ analise: 0, aceito: 1, producao: 2, pronto: 3, recusado: 0 }`.
- Chama `iniciarConversa(id)` ao final — o chat (seção 6.3) fica disponível na mesma
  página.

### 6.3 `iniciarConversa(id)` — chat de um pedido

Implementação **duplicada de forma quase idêntica** em `pedidos.js` e em
`solicitacoes.js` (ver seção 9 — é uma oportunidade clara de extrair para um módulo
compartilhado):

```js
function iniciarConversa(id) {
    if (!$('conversa-mensagens')) return;
    const mostrar = () => plataforma.fetchAutenticado('/messages/' + id)
        .then((resposta) => resposta.json())
        .then(({ mensagens }) => { /* desenha as bolhas de mensagem */ });
    $('conversa-enviar').addEventListener('click', async () => { /* POST /api/messages */ mostrar(); });
    mostrar();
    setInterval(mostrar, 5000);
}
```

- Busca `GET /api/messages/:orderId` e desenha cada mensagem como uma bolha,
  classificando `mensagem-enviada` (se `remetenteId._id` for o próprio usuário
  logado) ou `mensagem-recebida` (caso contrário).
- Envio: `POST /api/messages` com `{ orderId, texto }`.
- **"Tempo real" via polling**: `setInterval(mostrar, 5000)` — a cada 5 segundos
  refaz a busca das mensagens. Não há WebSocket/SSE; é só *poll* simples. Esse
  `setInterval` nunca é cancelado explicitamente (não há `clearInterval` ao sair da
  página) — o navegador se encarrega disso ao navegar para outra página/descarregar o
  documento, então não é um vazamento de memória de longa duração, mas é uma prática
  que vale observar caso a página vire uma SPA de verdade no futuro.

---

## 7. Módulo `js/solicitacoes.js` — visão do fornecedor

Registra `window.ConectaSaude.solicitacoes`, usado em `solicitacoes.html` (quadro
kanban), `detalhe_solicitacao.html` (detalhe + chat + decisão) e `fablab.html`
(cadastro do laboratório + gerenciar impressoras). É o módulo mais extenso do
front-end porque cobre três telas distintas.

### 7.1 `atualizarSituacaoPedido(id, situacao)` — função compartilhada

```js
async function atualizarSituacaoPedido(id, situacao) {
    const resposta = await plataforma.fetchAutenticado(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status: situacao }) });
    if (resposta.ok) return true;
    alert((await resposta.json().catch(() => ({}))).erro || 'Não foi possível atualizar o pedido.');
    return false;
}
```

Usada tanto pelo quadro kanban (mudar coluna) quanto pela tela de detalhe (botões
Aceitar/Recusar/`<select>` de situação). Chama exatamente o `PATCH
/api/orders/:id/status` documentado em `docs/Backend.md` (seção 10.3) — e é esse
mesmo endpoint que, no backend, sempre reatribui o `fornecedorId` ao fornecedor que
chamou a rota (o "assumir pedido do pool" acontece de forma transparente aqui).

### 7.2 `iniciarSolicitacoes()` — quadro kanban em `solicitacoes.html`

- Busca `GET /api/orders` uma vez e guarda em `pedidos` (variável do módulo).
- Desenha 4 colunas fixas — `ROTULOS_SITUACAO = { analise: 'Nova', aceito: 'Aceita',
  producao: 'Em produção', pronto: 'Pronta para entrega' }` — **sem incluir
  `recusado`**: pedidos recusados somem do quadro kanban (continuam existindo e
  acessíveis por link direto/detalhe, só não aparecem numa coluna).
  > Atenção: este `ROTULOS_SITUACAO` é uma constante **local** deste arquivo, com
  > valores diferentes do `plataforma.ROTULOS_SITUACAO` global definido em
  > `aplicativo.js` (que é um mapa `status → [classe, texto]` usado para estilizar
  > selos). Os dois têm o mesmo nome mas propósitos e formatos diferentes — uma
  > colisão de nomenclatura que pode confundir quem for dar manutenção (ver seção 9).
- Cada cartão tem um `<select>` para mudar a situação diretamente e botões
  "Aceitar"/"Cancelar" (que chamam `atualizarSituacaoPedido` com `'aceito'` ou
  `'recusado'`, pedindo confirmação via `confirm()` nativo do navegador no caso de
  recusa).
- A busca (`#busca-solicitacoes`) filtra em memória por código + tipo de peça.

### 7.3 `iniciarDetalheSolicitacao()` — `detalhe_solicitacao.html`

- Busca `GET /api/orders/:id`, preenche os dados e:
  - `pintarAcompanhamento(situacao)` acende as 3 etapas (Aceito/Produção/Pronto) e
    marca a seção inteira com a classe `.recusada` quando aplicável.
  - Mostra/esconde o bloco de decisão (`#decisao-pedido`, com botões
    Aceitar/Recusar) só quando `status === 'analise'`.
  - Mostra um aviso (`#recusa-aviso`) só quando `status === 'recusado'`.
  - Sincroniza o `<select id="situacao-atual">` com o status atual e permite mudar
    diretamente por ele também (mesma função `atualizarSituacaoPedido`).
- Também chama `iniciarConversa(id)` (a mesma lógica de chat da seção 6.3, duplicada
  aqui).

### 7.4 `iniciarLaboratorio()` — cadastro/equipamentos em `fablab.html`

Esta é a função que torna `fablab.html` funcional (a página que, apesar do nome,
funciona como a *home* do fornecedor — ver seção 8).

- `carregar()`: busca `GET /api/laboratorios/me` e preenche o formulário de dados do
  laboratório (razão social, CNPJ, responsável, telefone, cidade/UF combinados num
  único campo de texto "Cidade / UF", CEP, endereço) e a lista de impressoras
  (`impressoras = laboratorio.impressoras || []`).
- **Salvar dados do laboratório** (`#salvar-cadastro`): separa o campo combinado
  "Cidade / UF" de volta em dois (`split('/')`) e envia `PATCH
  /api/laboratorios/me` com todos os campos editáveis + os `requisitos` marcados
  (checkboxes `[name="req"]`).
- **Adicionar impressora** (`#add-imp`): lê marca, modelo, tecnologia (rádio
  `outra-tec`), volume (texto livre, convertido por `volumeDe(texto)` — ver abaixo)
  e materiais (checkboxes `outra-mat`), e envia `POST /api/laboratorios/impressoras`.
  Depois reseta o formulário e recarrega a lista.
- **Remover impressora**: clique delegado em `[data-remover]` dentro de `#parque`,
  confirma com `confirm()` e chama `DELETE /api/laboratorios/impressoras/:id`.
- **`volumeDe(texto)`**: função utilitária que extrai até 3 números de uma string
  livre (ex.: o usuário digita `"220 × 220 × 250 mm"` num único campo de texto) via
  regex `\d+(?:[,.]\d+)?` e monta `{ larguraX, profundidadeY, alturaZ }` — é a ponte
  entre um campo de texto único na UI e o objeto estruturado que o schema
  `Impressora` espera (`docs/Backend.md`, seção 8.2).

> Nota: o HTML de `fablab.html` também contém um bloco `.equipamento-editando` (com
> campos de id `marca`, `modelo`, `tec`, `volume`, `disponibilidade`, `obs-disp`,
> `mat`, e um botão `#salvar-imp`) que **parece** destinado a editar uma impressora
> já existente — mas nenhuma função deste arquivo lê ou escreve nesses ids. É
> *markup* morto hoje (ver seção 9): editar uma impressora existente não está
> implementado, só cadastrar uma nova (via a gaveta `#nova-impressora`, com os ids
> `outra-*`) e remover.

---

## 8. Páginas HTML — referência página por página

| Arquivo | Título / propósito | Perfil | Módulo JS | CSS específico |
|---|---|---|---|---|
| `index.html` | Landing page pública + login/cadastro | público | `autenticacao` | `inicio.css` |
| `html/aacd.html` | **Home do cliente** — lista de pedidos + formulário de novo pedido (gaveta) | cliente | `pedidos` | `inicio.css`, `pedidos.css`, `interacoes.css` |
| `html/pedido.html` | Detalhe de 1 pedido (cliente) + andamento + chat | cliente | `pedidos` | + `conversa.css` |
| `html/laboratorio_instituicao.html` | Lista/busca de laboratórios parceiros | cliente | `laboratorios` | `laboratorio_instituicao.css` |
| `html/detalhe_laboratorio_instituicao.html` | Detalhe de 1 laboratório + impressoras + form de pedido já atribuído a ele | cliente | `laboratorios` | `laboratorio_instituicao.css` |
| `html/cadastro_instituicao.html` | Editar cadastro do cliente | cliente | **nenhum** (estático — ver seção 9) | `laboratorio.css`, `solicitacoes.css`, `cadastro_instituicao.css` |
| `html/fablab.html` | **Home do fornecedor** — editar dados do laboratório + cadastrar/remover impressoras | fornecedor | `solicitacoes` (via `iniciarLaboratorio`) | `laboratorio.css` |
| `html/solicitacoes.html` | Quadro kanban dos pedidos recebidos (Novos/Aceito/Em produção/Pronto) | fornecedor | `solicitacoes` (via `iniciarSolicitacoes`) | `solicitacoes.css` |
| `html/detalhe_solicitacao.html` | Detalhe de 1 pedido (fornecedor) + aceitar/recusar/avançar status + chat | fornecedor | `solicitacoes` (via `iniciarDetalheSolicitacao`) | `solicitacoes.css`, `conversa.css` |
| `html/termos.html` | Texto estático — Termos de Uso | qualquer | nenhum (só HTML+CSS, aberto em `<iframe>`) | `inicio.css` |
| `html/privacidade.html` | Texto estático — Política de Privacidade | qualquer | nenhum (idem) | `inicio.css` |

**Assimetria importante entre os dois perfis:** para o **cliente**, a home
(`aacd.html`) é a lista de pedidos, e "editar cadastro" é uma página separada no
menu. Para o **fornecedor**, é o oposto: a home (`fablab.html`) **é** a tela de
editar cadastro/gerenciar impressoras, e a lista de pedidos recebidos
(`solicitacoes.html`) fica no menu como item secundário. Isso reflete a ideia de que
um fornecedor, ao entrar pela primeira vez, precisa primeiro configurar seu
laboratório e equipamentos antes de conseguir atender pedidos.

---

## 9. CSS: organização e tokens de design

- **`css/inicio.css`** é a base carregada em **toda** página — define as variáveis
  CSS (*custom properties*) usadas em todo o projeto:
  ```css
  :root {
    --petroleo: #006767;       /* cor primária (header, botões principais) */
    --petroleo-escuro: #004f50;
    --petroleo-suave: #e1f1f0;
    --terra: #cb4928;          /* cor de destaque/alerta visual secundário */
    --terra-dark: #aa3519;
    --tinta: #263636;          /* texto mais escuro */
    --texto: #3e4949;          /* texto padrão */
    --apagado: #6b7777;        /* texto secundário/placeholder */
    --fundo: #f4f8f9;          /* fundo da página */
    --linha: #d9e3e4;          /* bordas/divisores */
    --erro: #d94335;
    --sucesso: #16845b;
    --sucesso-suave: #e8f5ef;
    --sombra: 0 14px 40px rgba(20, 67, 67, .09);
  }
  ```
  Fonte: **Plus Jakarta Sans** (Google Fonts), carregada via `<link>` em todo HTML.
- Cada tela tem seu próprio arquivo CSS adicional (ver tabela da seção 8), mas todos
  dependem de `inicio.css` ter sido carregado primeiro para os tokens existirem.
- Não há metodologia formal tipo BEM, mas o padrão informal do projeto é
  `.bloco-elemento` em português, consistente com o restante do código (ex.:
  `.lab-cartao`, `.lab-cartao-topo`, `.pedido-aviso-erro`).
- **`css/interacoes.css`** reúne estados dinâmicos (toast, avisos de lista
  vazia/erro) e também contém regras para `.tela-sucesso` / `body.sem-rolagem` —
  estilo para uma tela de sucesso em tela cheia que **não existe em nenhum HTML nem
  é criada por nenhum JS do projeto hoje** (CSS órfão — ver seção 11, achado 3).

---

## 10. Fluxos de ponta a ponta (como as telas se conectam)

### 10.1 Cliente: do login ao acompanhamento de um pedido

```
index.html → login/cadastro (js/autenticacao.js)
  → salvarSessao(token, usuario) → redireciona para html/aacd.html

aacd.html (js/pedidos.js: iniciarPedidos)
  → GET /api/orders → lista de pedidos + contadores
  → gaveta "Novo pedido" → POST /api/orders (fornecedorId vazio → pool)

laboratorio_instituicao.html (js/laboratorios.js: iniciarListagemLaboratorios)
  → GET /api/laboratorios → lista + busca local
  → "Ver detalhes" → detalhe_laboratorio_instituicao.html?id=...

detalhe_laboratorio_instituicao.html (js/laboratorios.js: iniciarDetalheLaboratorio)
  → acha o laboratório na lista já carregada
  → formulário de pedido aqui já manda fornecedorId = id deste laboratório

pedido.html?id=... (js/pedidos.js: iniciarDetalhePedido + iniciarConversa)
  → GET /api/orders/:id → detalhe + andamento visual
  → GET/POST /api/messages → chat com o laboratório responsável (poll a cada 5s)
```

### 10.2 Fornecedor: do login à entrega de um pedido

```
index.html → login/cadastro (perfil "fablab" → perfil real "fornecedor")
  → redireciona para html/fablab.html

fablab.html (js/solicitacoes.js: iniciarLaboratorio)
  → GET /api/laboratorios/me → dados do laboratório + impressoras
  → editar dados → PATCH /api/laboratorios/me
  → adicionar impressora → POST /api/laboratorios/impressoras
  → remover impressora → DELETE /api/laboratorios/impressoras/:id

solicitacoes.html (js/solicitacoes.js: iniciarSolicitacoes)
  → GET /api/orders → quadro kanban (Novos/Aceito/Em produção/Pronto)
  → mudar coluna ou clicar "Aceitar" → PATCH /api/orders/:id/status

detalhe_solicitacao.html?id=... (js/solicitacoes.js: iniciarDetalheSolicitacao + iniciarConversa)
  → GET /api/orders/:id → detalhe + acompanhamento
  → aceitar/recusar/avançar → PATCH /api/orders/:id/status
  → chat com a instituição → GET/POST /api/messages
```

---

## 11. Pontos de atenção e dívida técnica

1. **`cadastro_instituicao.html` é puramente estático.** A página não é listada em
   nenhum dos grupos de `iniciarPagina()` (não é `pedidos`, `laboratorios` nem
   `solicitacoes`), então **nenhum módulo JS roda nela** além do núcleo comum
   (proteção de rota, acessibilidade, janelas legais). O único script embutido na
   própria página é:
   ```html
   <script>
     document.getElementById('formulario-conta').addEventListener('submit', (e) => e.preventDefault());
   </script>
   ```
   Ou seja: o formulário de "editar cadastro" do **cliente** não busca dados reais,
   não valida, não salva nada — é um protótipo visual. (Em contraste, o equivalente
   do **fornecedor**, em `fablab.html`, é totalmente funcional — seção 7.4.) Se a
   funcionalidade de editar cadastro do cliente for um requisito real, ela precisa
   ser implementada (um módulo novo, análogo a `iniciarLaboratorio()`, chamando
   `GET/PATCH /api/auth/...` ou um endpoint equivalente que hoje não existe no
   backend para o perfil `cliente` — o `PATCH /api/laboratorios/me` documentado em
   `docs/Backend.md` é exclusivo de `fornecedor`).

2. **`fablab.html` tem um bloco de "editar impressora existente" sem nenhum
   JavaScript ligado a ele** (campos `#marca`, `#modelo`, `[name="tec"]`, `#volume`,
   `#disponibilidade`, `#obs-disp`, `[name="mat"]`, botão `#salvar-imp`, dentro de
   `.equipamento-editando`). Hoje só é possível **cadastrar uma impressora nova** ou
   **remover** uma existente — não há fluxo de edição implementado, apesar do HTML
   sugerir que deveria existir.

3. **CSS para funcionalidade não implementada:** `.tela-sucesso` (tela de sucesso em
   tela cheia), em `css/interacoes.css`, não tem nenhum HTML ou JavaScript
   correspondente no projeto atual — é um estilo "adiantado" para uma funcionalidade
   planejada.

4. **`ENDERECO_API` hard-coded** (`js/aplicativo.js`) para
   `http://localhost:5000/api`. Não há nenhuma forma de configurar isso por
   ambiente (variável, build step, etc.) — para apontar o front para um backend em
   outro endereço (produção, staging), é preciso editar esse valor diretamente no
   código-fonte.

5. **Dois mecanismos diferentes para abrir as janelas de Termos/Privacidade
   convivem no projeto:** o mecanismo em JavaScript (`data-legal="termos"` +
   `configurarJanelasLegais()` em `aplicativo.js`, que cria o `<dialog>`
   dinamicamente) usado em `index.html`, `aacd.html` e `pedido.html`; e o mecanismo
   nativo de HTML (`command="show-modal" commandfor="janela-termos"` sobre um
   `<dialog>` já presente no HTML) usado em `fablab.html`,
   `laboratorio_instituicao.html` e `detalhe_laboratorio_instituicao.html`. Os dois
   produzem o mesmo resultado visual, mas são implementações diferentes para a
   mesma funcionalidade — sinal de evolução do código ao longo do tempo sem
   unificar o padrão mais antigo com o mais novo.

6. **`iniciarConversa(id)` está duplicada palavra por palavra** entre `js/pedidos.js`
   e `js/solicitacoes.js`. Qualquer correção de bug no chat precisa ser replicada
   manualmente nos dois arquivos. Seria um bom candidato a virar uma função
   compartilhada exposta em `window.ConectaSaude` (ao lado de `fetchAutenticado`,
   `escaparHtml`, etc.) dentro de `aplicativo.js`.

7. **Colisão de nome `ROTULOS_SITUACAO`**: existe um `plataforma.ROTULOS_SITUACAO`
   global (em `aplicativo.js`, mapa `status → [classe-css, texto]`) e uma constante
   **local**, com o mesmo nome mas formato diferente (`status → texto` simples),
   dentro de `js/solicitacoes.js`. Funcionalmente não há bug (a constante local
   sempre tem prioridade dentro do próprio arquivo, por escopo de módulo), mas é
   facilmente confundível durante manutenção.

8. **Validação de e-mail duplicada** entre front (`js/autenticacao.js`) e backend
   (`Rotas/autenticacao.js`) com a mesma regex — esperado e seguro (o backend é
   quem manda), mas vale lembrar de atualizar os dois lugares caso a regra mude.

9. **Sessão sem verificação de assinatura no cliente** (seção 3.2) — comportamento
   esperado e seguro (o backend é a autoridade), mas vale deixar explícito para
   quem for debugar: nunca confie em dados lidos do token decodificado no
   navegador para decisões de segurança, só para UX (ex.: esconder um botão).

---

## 12. Perguntas que você pode fazer a este documento no NotebookLM

- "Como o front-end decide qual arquivo JavaScript carregar em cada página?"
- "Qual a diferença entre a página inicial do cliente e a do fornecedor?"
- "Como a sessão do usuário é guardada e validada no navegador?"
- "Por que o formulário de pedido usa `FormData` em vez de JSON?"
- "O que acontece quando o fornecedor cria um pedido a partir da tela de detalhe de
  um laboratório específico, comparado a criar pela tela de pedidos geral?"
- "Quais telas e funcionalidades estão só parcialmente implementadas no front-end?"
- "Como funciona o chat dentro de um pedido, e ele é em tempo real de verdade?"
