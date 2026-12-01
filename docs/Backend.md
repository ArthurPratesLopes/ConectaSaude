# Backend do Conecta Saúde — Documentação Completa

> Este documento foi escrito para ser carregado como fonte de conhecimento.
> para explicar, do zero, tudo o que existe dentro da pasta `Backend/` do
> projeto Conecta Saúde: por que cada arquivo existe, como as peças se conectam, o
> contrato de cada rota da API, os modelos de dados, os testes e os pontos de atenção.
>
> Contexto do produto: o Conecta Saúde é uma plataforma que conecta **instituições de
> saúde** (como a AACD) — que precisam de órteses e próteses — a **FabLabs
> universitários** que têm impressoras 3D disponíveis para fabricá-las. O backend é o
> "cérebro" que guarda os cadastros, intermedia os pedidos e autentica quem pode ver o
> quê.

---

## 1. Visão geral e papel desta pasta

`Backend/` é uma API REST feita em **Node.js + Express**, com **MongoDB** (via
**Mongoose**) como banco de dados. Ela:

1. Serve a própria aplicação front-end estática (a pasta `Front/`, que fica *fora* de
   `Backend/`, um nível acima).
2. Expõe endpoints HTTP em `/api/...` para cadastro/login, listagem de laboratórios e
   impressoras, criação e acompanhamento de pedidos de impressão, e troca de mensagens
   entre cliente e fornecedor dentro de um pedido.
3. Tem testes automatizados (Jest + Cucumber) rodando em CI via GitHub Actions.

Não há camada de front-end dentro de `Backend/` — a única relação com o front é que o
`servidor.js` serve os arquivos estáticos de `../Front`.

---

## 2. Stack tecnológica — o que cada dependência faz

Do `Backend/package.json`:

| Pacote | Tipo | Função no projeto |
|---|---|---|
| `express` (`^5.3.0`) | dependência | Framework web: rotas, middlewares, servidor HTTP |
| `mongoose` (`^9.11.2`) | dependência | ODM (Object-Document Mapper) para o MongoDB — define *schemas*, valida dados e gera os modelos `Usuario`, `Impressora`, `Pedido`, `Mensagem` |
| `dotenv` (`^18.0.8`) | dependência | Lê o arquivo `.env` e injeta as variáveis em `process.env` |
| `cors` (`^2.8.6`) | dependência | Libera o front-end (rodando em outra origem, ex. Live Server) a chamar a API |
| `bcryptjs` (`^3.0.2`) | dependência | Gera o hash da senha no cadastro e confere a senha no login |
| `jsonwebtoken` (`^9.0.3`) | dependência | Cria e valida o token JWT usado como "crachá" de sessão |
| `jest` (`^30.5.2`) | devDependency | Framework de testes unitários e de integração |
| `supertest` (`^7.3.2`) | devDependency | Faz requisições HTTP simuladas contra o `aplicativo` Express, sem precisar subir um servidor de verdade |
| `@cucumber/cucumber` (`^13.3.0`) | devDependency | Executa testes BDD (Gherkin, arquivos `.feature`) |

Scripts definidos (`package.json > scripts`):

| Comando | O que roda | Quando usar |
|---|---|---|
| `npm start` | `node servidor.js` | Sobe o servidor de verdade (conecta no Mongo, escuta na porta) |
| `npm run popular-banco` | `node seed.js` | Apaga as coleções e recria dados de exemplo |
| `npm test` | `jest` | Roda os testes unitários/integração em `testes/*.test.js` |

> **Atenção:** o teste em Cucumber (`testes/features/impressoras.feature`) **não** é
> disparado por `npm test` — não existe script `test:cucumber` nem config do Cucumber
> no `package.json`. Ele só roda explicitamente via
> `npx cucumber-js --require ./testes/features/steps/impressoras.steps.js ./testes/features/impressoras.feature`,
> que é exatamente o comando usado no workflow de CI (seção 17). Rodar só `npm test`
> localmente não cobre os cenários Gherkin.

---

## 3. Glossário — por que as variáveis têm nomes em português

Uma característica deliberada deste código: **os nomes de variáveis que representam
bibliotecas e conceitos técnicos em inglês foram traduzidos para português**, inclusive
de forma literal/lúdica (ex.: `mongoose` → `mangusto`, que é o nome do animal
"mangusto" em português). Isso é consistente em todo o backend e ajuda quem está
aprendendo a ler o código sem se perder em termos em inglês. Tabela de tradução usada
no projeto:

| Nome no código | Biblioteca/conceito real | Onde aparece |
|---|---|---|
| `mangusto` | `mongoose` | `Configuracao/banco.js`, todos os `Modelos/*.js`, `seed.js` |
| `bibliotecaExpress` | `express` | `servidor.js`, todas as `Rotas/*.js` |
| `bibliotecaJwt` | `jsonwebtoken` | `Intermediarios/autenticacao.js`, testes |
| `bibliotecaHash` | `bcryptjs` | `Modelos/usuario.js` |
| `carregadorAmbiente` | `dotenv` | `servidor.js`, `seed.js` |
| `politicaCors` | `cors` | `servidor.js` |
| `caminhos` | `path` (nativo do Node) | `servidor.js` |
| `aplicativo` | a instância do Express (`app`) | `servidor.js` |
| `requisicao` / `resposta` / `proximo` | `req` / `res` / `next` (parâmetros de rota/middleware) | em todas as rotas e middlewares |
| `rotas` | `router` (`express.Router()`) | todos os arquivos em `Rotas/` |
| `sessao` | `req.user` / payload decodificado do JWT (`req.sessao`) | middleware `exigirLogin` e todas as rotas protegidas |

Vale a pena ter essa tabela em mente ao ler qualquer arquivo: sempre que aparecer um
nome "estranho" iniciando uma `require(...)`, é quase certo que é uma biblioteca
conhecida com nome traduzido.

---

## 4. Estrutura de arquivos da pasta `Backend/`

```
Backend/
├── .env                              # variáveis de ambiente locais (não versionado)
├── package.json                      # dependências e scripts npm
├── package-lock.json
├── servidor.js                       # ponto de entrada: monta o Express e registra as rotas
├── seed.js                           # script para popular o banco com dados de exemplo
├── Configuracao/
│   └── banco.js                      # conecta no MongoDB via mongoose
├── Intermediarios/
│   └── autenticacao.js               # geração/validação de JWT + middlewares de auth
├── Modelos/
│   ├── usuario.js                    # schema Usuario (cliente, fornecedor ou admin)
│   ├── impressora.js                 # schema Impressora (pertence a um fornecedor)
│   ├── pedido.js                     # schema Pedido (a "ordem de serviço" de impressão)
│   └── mensagem.js                   # schema Mensagem (chat dentro de um pedido)
├── Rotas/
│   ├── autenticacao.js                # POST /register, POST /login, GET /me
│   ├── laboratorios.js                # CRUD de laboratórios (fornecedores) e suas impressoras
│   ├── pedidos.js                     # listar/criar/atualizar pedidos
│   └── mensagens.js                   # listar/enviar mensagens de um pedido
├── testes/
│   ├── impressora.test.js            # teste unitário Jest do schema Impressora
│   ├── laboratorios.test.js          # teste de integração Jest+Supertest da rota de laboratórios
│   └── features/
│       ├── impressoras.feature       # cenários Gherkin (BDD) de validação da Impressora
│       └── steps/
│           └── impressoras.steps.js  # implementação dos steps do Cucumber
```

Observação de nomenclatura: as pastas usam **PascalCase em português**
(`Configuracao`, `Intermediarios`, `Modelos`, `Rotas`) — um padrão próprio do projeto,
diferente da convenção mais comum em Node (`config/`, `middlewares/`, `models/`,
`routes/`, tudo minúsculo). Isso é só estilo; não muda nada de funcionamento.

---

## 5. Ponto de entrada: `servidor.js`

Este é o arquivo que organiza tudo. Lendo de cima a baixo:

```js
carregadorAmbiente.config();                 // 1. carrega o .env para process.env

const conectarBanco = require('./Configuracao/banco');

const aplicativo = bibliotecaExpress();       // 2. cria a instância do Express

aplicativo.use(politicaCors());                                              // 3. libera CORS para qualquer origem
aplicativo.use(bibliotecaExpress.json());                                    // 4. faz parse de JSON no corpo das requisições
aplicativo.use(bibliotecaExpress.static(caminhos.join(__dirname, '..', 'Front'))); // 5. serve o front-end estático

aplicativo.use('/api/auth', require('./Rotas/autenticacao'));        // 6. monta cada grupo de rotas
aplicativo.use('/api/laboratorios', require('./Rotas/laboratorios'));
aplicativo.use('/api/orders', require('./Rotas/pedidos'));
aplicativo.use('/api/messages', require('./Rotas/mensagens'));

if (require.main === module) {                // 7. só sobe o servidor "de verdade" se este arquivo for executado diretamente
    if (!process.env.JWT_SECRET) {            //    (e não quando é importado por um teste)
        console.error('Falta JWT_SECRET no arquivo .env (veja .env.example).');
        process.exit(1);
    }
    conectarBanco();
    const porta = process.env.PORT || 5000;
    aplicativo.listen(porta, () => console.log(`🚀 Servidor rodando na porta ${porta}`));
}

module.exports = aplicativo;                  // 8. exporta o app para os testes (Supertest) importarem
```

**Pontos importantes para quem está aprendendo:**

- **`require.main === module`** é o truque padrão do Node para diferenciar "este
  arquivo foi rodado com `node servidor.js`" de "este arquivo foi importado por outro
  módulo" (como fazem os testes em `testes/laboratorios.test.js`, que fazem
  `require('../servidor')`). Isso evita que, ao rodar os testes, o Jest tente abrir
  uma porta de verdade e conectar no banco de produção.
- A ordem dos `aplicativo.use(...)` importa: CORS e o parser de JSON precisam vir antes
  das rotas, senão `requisicao.body` chegaria vazio nas rotas.
- Antes de subir o servidor real, há uma checagem explícita de que `JWT_SECRET` existe
  — sem ela, qualquer `jsonwebtoken.sign`/`verify` falharia silenciosamente ou geraria
  tokens inseguros, então o projeto prefere **falhar rápido e alto** (`process.exit(1)`)
  a subir num estado inseguro.
- Repare que a verificação do `JWT_SECRET` só acontece dentro do bloco
  `require.main === module`. Isso significa que, em testes que importam `servidor.js`
  diretamente, é responsabilidade do próprio teste definir
  `process.env.JWT_SECRET` antes do `require` (é o que `laboratorios.test.js` faz na
  linha 5, antes de importar o servidor).

---

## 6. Configuração (`Configuracao/`)

### 6.1 `banco.js` — conexão com o MongoDB

```js
const conectarBanco = async () => {
    try {
        const conexao = await mangusto.connect(process.env.MONGO_URI);
        console.log(`Conectado: ${conexao.connection.host}`);
    } catch (erro) {
        console.error(`Não conectado: ${erro.message}`);
        process.exit(1)
    }
};
```

- Usa `process.env.MONGO_URI` (definido no `.env`, ex.:
  `mongodb://localhost:27017/ConectaSaude`).
- Se a conexão falhar (Mongo não está rodando, URI errada, etc.), o processo é
  encerrado (`process.exit(1)`) — o backend **não** tenta rodar sem banco.
- Não há *retry* nem *reconnect* configurado — se o Mongo cair depois que o servidor já
  subiu, o comportamento depende do driver do Mongoose (não há tratamento custom
  aqui).

---

## 7. Variáveis de ambiente (`.env`)

O arquivo `Backend/.env` (não versionado) define:

| Variável | Exemplo | Obrigatória? | Usada em |
|---|---|---|---|
| `PORT` | `5000` | Não (padrão 5000) | `servidor.js` |
| `MONGO_URI` | `mongodb://localhost:27017/ConectaSaude` | Sim, na prática | `Configuracao/banco.js`, `seed.js` |
| `JWT_SECRET` | uma string longa e aleatória | **Sim** — o servidor recusa subir sem ela | `Intermediarios/autenticacao.js` (assinar/validar token) |

> O README menciona um arquivo `Backend/.env.example` como modelo, mas **ele não
> existe hoje no repositório** (só `Backend/.env`, que é local e ignorado pelo Git).
> Isso é uma divergência entre a documentação e o estado real do projeto — vale criar
> esse arquivo-modelo se for onboarding de alguém novo (ver seção 16).

---

## 8. Modelos de dados (`Modelos/`)

Todos os modelos usam **Mongoose Schemas** com a opção `timestamps: true`, então cada
documento ganha automaticamente `createdAt` e `updatedAt`.

### 8.1 `Usuario` (coleção Mongo: `users`)

Representa tanto uma **instituição de saúde (cliente)** quanto um **FabLab
(fornecedor)** — o mesmo modelo serve para os dois perfis, diferenciados pelo campo
`perfil`.

| Campo | Tipo | Regras |
|---|---|---|
| `nomeInstituicao` | String | obrigatório, `trim` |
| `email` | String | obrigatório, **único**, `lowercase`, `trim` |
| `senha` | String | obrigatório, `select: false` (nunca volta em consultas normais) |
| `perfil` | String enum | `'cliente'` \| `'fornecedor'` \| `'admin'`, obrigatório |
| `cidade` | String | obrigatório, `trim` |
| `estado` | String | obrigatório, `trim`, `uppercase` (vira UF em maiúsculas) |
| `cnpj`, `cep`, `rua`, `bairro`, `numero`, `complemento` | String | opcionais, default `''` |
| `requisitos` | Array de String | opcional — provavelmente usado pelo fornecedor para listar requisitos de atendimento |

**Comportamentos especiais do schema:**

- **Hash automático da senha** — hook `pre('save')`:
  ```js
  esquemaUsuario.pre('save', async function () {
    if (!this.isModified('senha')) return;
    this.senha = await bibliotecaHash.hash(this.senha, 10);
  });
  ```
  Só re-hasheia a senha se ela foi criada ou alterada nesta operação de `save()` — isso
  evita, por exemplo, re-hashear o hash já existente se o documento for salvo de novo
  por outro motivo (ex.: `impressora.save()` em outro fluxo não afeta isso, mas se
  algum código fizer `usuario.save()` sem tocar na senha, o hash permanece intacto).
- **Conferência de senha** — método de instância:
  ```js
  esquemaUsuario.methods.conferirSenha = function (senhaDigitada) {
    return bibliotecaHash.compare(senhaDigitada, this.senha);
  };
  ```
  Só funciona se o documento foi buscado com `.select('+senha')` (porque o campo é
  `select: false` por padrão) — é exatamente o que a rota de login faz.
- **E-mail como identificador único e normalizado:** o `lowercase: true` no schema
  garante que variações de caixa (`Contato@AACD.org` vs `contato@aacd.org`) sejam
  tratadas como o mesmo e-mail — e as rotas de `register`/`login` também normalizam
  (`.trim().toLowerCase()`) antes de consultar, então a normalização é reforçada em
  dois lugares (schema + rota).

### 8.2 `Impressora` (coleção: `printers`)

Representa uma impressora 3D cadastrada por um fornecedor.

| Campo | Tipo | Regras |
|---|---|---|
| `fornecedorId` | ObjectId → ref `Usuario` | obrigatório |
| `marca` | String | obrigatório |
| `modelo` | String | obrigatório |
| `tecnologia` | String enum | `'FDM'` \| `'SLA'` \| `'FFF'`, obrigatório |
| `disponibilidade` | String enum | `'Disponível'` \| `'Limitada'` \| `'Manutenção'`, default `'Disponível'` |
| `volumeConstrucao` | objeto `{ larguraX, profundidadeY, alturaZ }` (Number) | opcional, sem validação de obrigatoriedade |
| `materiaisCompativeis` | Array de String | opcional |
| `descricao` | String | opcional |

Uma impressora sempre pertence a exatamente um fornecedor (`fornecedorId`). Não há
validação de que `fornecedorId` aponte de fato para um `Usuario` com `perfil ===
'fornecedor'` no nível do schema — essa regra é garantida **na camada de rota**, pela
combinação do middleware `exigirPerfil('fornecedor')` com o uso de
`requisicao.sessao.id` como `fornecedorId` (seção 10.2).

### 8.3 `Pedido` (coleção: `orders`)

É a entidade central do sistema: uma solicitação de impressão de uma peça (órtese ou
prótese) feita por uma instituição de saúde.

| Campo | Tipo | Regras |
|---|---|---|
| `codigo` | String | gerado no backend, formato `CS-<ano>-<sequencial de 4 dígitos>` |
| `paciente` | String | identificador/código do paciente (não há campo de nome — provavelmente por privacidade/LGPD, só um código) |
| `peca` | String | tipo de peça solicitada |
| `prazo` | Date | prazo desejado |
| `urgencia` | String enum | `'Normal'` \| `'Prioritário'` \| `'Urgente'`, default `'Normal'` |
| `clienteId` | ObjectId → ref `Usuario` | obrigatório — quem fez o pedido |
| `fornecedorId` | ObjectId → ref `Usuario` | opcional — quem vai (ou já vai) atender |
| `impressoraId` | ObjectId → ref `Impressora` | opcional |
| `material` | String | opcional |
| `resolucaoCamada` | String | opcional |
| `quantidade` | Number | default `1` |
| `observacoesTecnicas` | String | opcional |
| `status` | String enum | `'analise'` \| `'aceito'` \| `'producao'` \| `'pronto'` \| `'recusado'`, default `'analise'` |
| `validacaoClinica` | objeto `{ aprovado: Boolean, responsavel: String, observacoes: String }` | opcional, sem validação própria |

**Observação importante:** o campo `validacaoClinica` existe no schema e é preenchido
pelo `seed.js` nos dados de exemplo, mas **nenhuma rota atual (`Rotas/pedidos.js`)
lê ou escreve esse campo**. Ou seja, é um campo modelado para uma funcionalidade futura
(provavelmente um fluxo de aprovação clínica por um responsável do lado do cliente)
que ainda não tem endpoint dedicado.

### 8.4 `Mensagem` (coleção: `messages`)

Chat simples amarrado a um pedido específico.

| Campo | Tipo | Regras |
|---|---|---|
| `orderId` | ObjectId → ref `Pedido` | obrigatório |
| `remetenteId` | ObjectId → ref `Usuario` | obrigatório |
| `texto` | String | obrigatório |

Não há campo de "lida/não lida", anexos ou tipo de mensagem — é só texto simples,
ordenável por `createdAt`.

### 8.5 Diagrama de relacionamento

```
Usuario (users)
  ├─ perfil: cliente ──┐
  └─ perfil: fornecedor┤
                        │
                        ├──< Impressora (printers)         [1 fornecedor : N impressoras]
                        │        fornecedorId → Usuario
                        │
                        ├──< Pedido (orders)                [1 cliente : N pedidos]
                        │        clienteId → Usuario (obrigatório)
                        │        fornecedorId → Usuario (opcional)
                        │        impressoraId → Impressora (opcional)
                        │
                        └──< Mensagem (messages)             [N mensagens : 1 pedido]
                                 remetenteId → Usuario
                                 orderId → Pedido
```

Em formato Mermaid (caso a ferramenta que for ler este documento renderize diagramas):

```mermaid
erDiagram
    USUARIO ||--o{ IMPRESSORA : "possui (se fornecedor)"
    USUARIO ||--o{ PEDIDO : "cria (se cliente)"
    USUARIO ||--o{ PEDIDO : "atende (se fornecedor, opcional)"
    PEDIDO ||--o{ MENSAGEM : "tem"
    USUARIO ||--o{ MENSAGEM : "envia"
    IMPRESSORA ||--o{ PEDIDO : "usada em (opcional)"
```

---

## 9. Autenticação e autorização (`Intermediarios/autenticacao.js`)

Este arquivo é o coração da segurança da API. Tem 4 funções exportadas:

### 9.1 `gerarToken(usuario)`

```js
function gerarToken(usuario) {
  return bibliotecaJwt.sign(
    { id: usuario._id, perfil: usuario.perfil },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );
}
```

Gera um **JWT (JSON Web Token)** cujo *payload* contém só o `id` do usuário e o
`perfil` — nada de dados sensíveis. Expira em **8 horas**. É chamado no cadastro e no
login (seção 10.1) para devolver o token ao front-end.

### 9.2 `usuarioPublico(usuario)`

Monta a versão "segura para expor" de um `Usuario` — usada em toda resposta de API que
devolve dados de usuário, para garantir que a `senha` (mesmo que o hash) nunca vaze,
mesmo que o documento Mongoose tenha vindo com `.select('+senha')` em algum ponto do
código.

### 9.3 `exigirLogin(requisicao, resposta, proximo)` — middleware de autenticação

```js
function exigirLogin(requisicao, resposta, proximo) {
  const cabecalho = requisicao.headers.authorization || '';
  const token = cabecalho.startsWith('Bearer ') ? cabecalho.slice(7) : null;
  if (!token) return resposta.status(401).json({ erro: 'Faça login para continuar.' });

  try {
    requisicao.sessao = bibliotecaJwt.verify(token, process.env.JWT_SECRET);
    proximo();
  } catch {
    resposta.status(401).json({ erro: 'Sessão expirada. Entre novamente.' });
  }
}
```

- Espera o cabeçalho HTTP `Authorization: Bearer <token>`.
- Se o token for válido, o payload decodificado (`{ id, perfil, iat, exp }`) fica
  disponível em `requisicao.sessao` para as rotas seguintes usarem.
- Qualquer falha de verificação (token ausente, expirado, assinatura inválida) resulta
  em `401`.

### 9.4 `exigirPerfil(perfil)` — fábrica de middleware de autorização

```js
function exigirPerfil(perfil) {
  return (requisicao, resposta, proximo) => {
    if (requisicao.sessao.perfil !== perfil) {
      return resposta.status(403).json({ erro: 'Você não tem permissão para esta ação.' });
    }
    proximo();
  };
}
```

É uma *higher-order function*: você chama `exigirPerfil('fornecedor')` e isso devolve
um middleware específico para aquele perfil. **Sempre precisa vir depois de
`exigirLogin`** na cadeia de middlewares, porque depende de `requisicao.sessao` já
existir.

### 9.5 Fluxo de autenticação de ponta a ponta

1. Usuário se cadastra (`POST /api/auth/register`) ou faz login
   (`POST /api/auth/login`) → recebe um `token` JWT.
2. O front-end guarda esse token (ex.: `localStorage`) e o envia em todas as
   requisições protegidas no cabeçalho `Authorization: Bearer <token>`.
3. Cada rota protegida usa `rotas.use(exigirLogin)` (aplicado a **todas** as rotas
   daquele arquivo de uma vez, como em `laboratorios.js`, `pedidos.js`,
   `mensagens.js`) ou, no caso de `autenticacao.js`, aplica `exigirLogin` só na rota
   `GET /me` especificamente.
4. Onde a ação é restrita a um perfil (ex.: só fornecedor pode cadastrar impressora, só
   cliente pode criar pedido), a rota também usa `exigirPerfil('fornecedor')` ou
   `exigirPerfil('cliente')`.

---

## 10. Referência completa da API

Prefixo base de todas as rotas: `http://localhost:5000` (porta configurável via
`.env`). Todas as respostas são JSON. Convenção de resposta do projeto:

- Sucesso: `{ "sucesso": true, ...dados }`
- Erro: `{ "erro": "mensagem em português para mostrar ao usuário" }`

### 10.1 `Rotas/autenticacao.js` → montada em `/api/auth`

#### `POST /api/auth/register`

Cria uma conta nova. **Não exige login** (é o próprio cadastro).

- Corpo esperado:
  ```json
  {
    "nomeInstituicao": "AACD Central",
    "email": "contato@aacd.org.br",
    "senha": "12345678",
    "perfil": "cliente",
    "cidade": "São Paulo",
    "estado": "SP"
  }
  ```
- Regras de validação (nesta ordem):
  1. Todos os 6 campos acima são obrigatórios → senão `400`.
  2. `email` precisa bater com a regex `^[^\s@]+@[^\s@]+\.[^\s@]+$` → senão `400`.
  3. `perfil` só pode ser `'cliente'` ou `'fornecedor'` **neste endpoint** (nunca
     `'admin'` — não existe cadastro público de admin) → senão `400`.
  4. E-mail (normalizado para minúsculas) não pode já existir → senão `409`.
- Resposta de sucesso (`201`):
  ```json
  {
    "sucesso": true,
    "token": "<jwt>",
    "usuario": { "id": "...", "nomeInstituicao": "...", "email": "...", "perfil": "cliente", "cidade": "...", "estado": "SP", "cnpj": "", "cep": "", "rua": "", "bairro": "", "numero": "", "complemento": "", "requisitos": [] }
  }
  ```
- Erros possíveis: `400` (campo faltando/email inválido/perfil inválido/dados
  inválidos de validação do Mongoose), `409` (e-mail duplicado — tratado tanto pela
  checagem manual quanto pelo `catch` do código de erro `11000` do Mongo, cobrindo
  condição de corrida), `500` (erro interno).

#### `POST /api/auth/login`

- Corpo: `{ "email": "...", "senha": "..." }`.
- Busca o usuário **com a senha** (`.select('+senha')`) e usa
  `usuario.conferirSenha(senha)` para comparar o hash.
- Mesma mensagem de erro genérica (`'E-mail ou senha incorretos.'`, `401`) tanto para
  e-mail inexistente quanto para senha errada — isso é intencional, para não revelar a
  quem está tentando login se o e-mail existe ou não (boa prática de segurança).
- Sucesso (`200`): mesmo formato de `register` (`sucesso`, `token`, `usuario`).

#### `GET /api/auth/me`

- **Protegida** por `exigirLogin`.
- Usa `requisicao.sessao.id` (do token) para buscar o usuário atual e devolver seus
  dados públicos. É assim que o front "revalida" a sessão ao recarregar a página.
- `401` se o usuário do token não existir mais no banco (ex.: conta deletada).

### 10.2 `Rotas/laboratorios.js` → montada em `/api/laboratorios`

Toda a rota exige login (`rotas.use(exigirLogin)` logo no topo). "Laboratório" aqui é
sinônimo de **usuário com `perfil: 'fornecedor'`**.

#### `GET /api/laboratorios/`

- Qualquer usuário logado (cliente ou fornecedor) pode listar.
- Devolve **todos** os fornecedores, cada um já com a lista de suas impressoras
  embutida (`laboratorio.impressoras`), montada no código (não é uma referência
  populada do Mongoose, é um `filter` manual em memória após buscar as duas coleções
  em paralelo com `Promise.all`).
- Pensado para a tela em que o cliente escolhe/explora qual FabLab e qual impressora
  quer usar ao criar um pedido.

#### `GET /api/laboratorios/me`

- Só `fornecedor` (`exigirPerfil('fornecedor')`).
- Devolve o próprio perfil do fornecedor logado + suas impressoras (via `findById` +
  query separada, não a listagem geral).
- `404` se por algum motivo o usuário do token não existir mais.

#### `PATCH /api/laboratorios/me`

- Só `fornecedor`.
- Atualiza o perfil do próprio fornecedor. Campos permitidos (*allowlist* explícita —
  importante notar que isso é uma proteção contra *mass assignment*):
  `nomeInstituicao, cidade, estado, cnpj, cep, rua, bairro, numero, complemento,
  requisitos`.
- Validação: se `nomeInstituicao`, `cidade` ou `estado` vierem no corpo, não podem ser
  string vazia/só espaços → `400`.
- Usa `findByIdAndUpdate(..., { new: true, runValidators: true })` — `new: true` faz
  devolver o documento **já atualizado**; `runValidators: true` garante que as
  validações do schema (ex.: `enum`, `required`) rodem também num `update`, que por
  padrão o Mongoose não valida.

#### `POST /api/laboratorios/impressoras`

- Só `fornecedor`.
- Cadastra uma impressora nova, sempre amarrada ao `fornecedorId` do usuário logado
  (nunca aceito do corpo da requisição — outra proteção contra um fornecedor cadastrar
  impressora em nome de outro).
- Exige `marca`, `modelo`, `tecnologia` → senão `400`.
- `201` com a impressora criada.

#### `PATCH /api/laboratorios/impressoras/:id`

- Só `fornecedor`, e só se a impressora **pertencer** a ele
  (`findOne({ _id, fornecedorId: sessao.id })`) → `404` se não encontrar (seja porque
  não existe, seja porque é de outro fornecedor — a mensagem não diferencia os dois
  casos, o que é bom para não vazar a existência de recursos de terceiros).
- Atualiza campo a campo os que vierem no corpo, depois `impressora.save()` (que,
  diferente do `findByIdAndUpdate`, dispara validações do schema naturalmente).

#### `DELETE /api/laboratorios/impressoras/:id`

- Mesma regra de posse. `findOneAndDelete` com `.catch(() => null)` para tratar IDs
  malformados sem derrubar o processo (um `ObjectId` inválido lançaria exceção).

### 10.3 `Rotas/pedidos.js` → montada em `/api/orders`

Toda a rota exige login. A função `filtroPedidos` é a peça-chave para entender o
modelo de negócio:

```js
const filtroPedidos = (requisicao) => requisicao.sessao.perfil === 'fornecedor'
  ? { $or: [{ fornecedorId: requisicao.sessao.id }, { fornecedorId: null }] }
  : { clienteId: requisicao.sessao.id };
```

- **Cliente** só vê os próprios pedidos (`clienteId` = ele mesmo).
- **Fornecedor** vê dois grupos: pedidos já atribuídos a ele **e** pedidos ainda
  "sem dono" (`fornecedorId: null`) — isto é, um **pool de pedidos abertos** que
  qualquer fornecedor pode ver e disputar/assumir. Essa é a lógica central do
  "marketplace": um pedido pode nascer sem fornecedor definido (se o cliente não
  escolher um ao criar) e qualquer fornecedor pode depois assumir.

#### `GET /api/orders/`

- Lista os pedidos conforme `filtroPedidos`, com `fornecedorId` e `clienteId`
  populados (só trazendo `nomeInstituicao` de cada um via `.populate(..., 'nomeInstituicao')`),
  ordenados do mais recente para o mais antigo.

#### `GET /api/orders/:id`

- Mesmo filtro, para um pedido específico. `404` tanto se não existir quanto se existir
  mas não pertencer ao usuário (mesmo "esconder a existência de recursos alheios" da
  seção anterior). Tratado com `try/catch` porque um `id` mal formado lança exceção do
  Mongoose ao converter para `ObjectId`.

#### `PATCH /api/orders/:id/status`

- Só `fornecedor`.
- Corpo: `{ "status": "aceito" | "producao" | "pronto" | "recusado" | "analise" }`
  (precisa ser um dos valores do `enum` do schema, verificado via
  `Pedido.schema.path('status').enumValues.includes(...)`) → senão `400`.
- **Este é o mecanismo de "assumir um pedido do pool":** a rota sempre faz
  `pedido.fornecedorId = requisicao.sessao.id` antes de salvar — ou seja, **qualquer**
  mudança de status por um fornecedor automaticamente vincula aquele pedido a ele,
  mesmo que já estivesse vinculado a outro fornecedor. Não há checagem de "só pode
  mudar status se já for o dono" — qualquer fornecedor que enxergue o pedido (via
  `filtroPedidos`, ou seja, um pedido do pool, ou um que já é seu) pode reatribuí-lo a
  si mesmo ao mudar o status. Ver seção 16 para o risco disso.

#### `POST /api/orders/`

- Só `cliente`.
- Recebe JSON puro (`express.json()`): `paciente`, `peca`, `material`, `prazo`,
  `medidas` (vira `observacoesTecnicas` no banco — nomes diferentes!), `urgencia`,
  `fornecedorId` (opcional).
- Exige `paciente`, `peca` e `prazo` → senão `400`. Repare que `material` e
  `fornecedorId` são **opcionais** na criação, batendo com o modelo "pool de pedidos".
- Gera o `codigo` automaticamente: `CS-<ano atual>-<contagem total + 1, com 4 dígitos>`
  (ex.: `CS-2026-0007`). **Atenção:** esse esquema de numeração usa
  `Pedido.countDocuments()` no momento da criação — se dois pedidos forem criados
  "ao mesmo tempo" (corrida), ambos podem calcular o mesmo `total` e gerar o mesmo
  `codigo` (não há transação nem índice único garantindo unicidade de `codigo`). Ver
  seção 16.

### 10.4 `Rotas/mensagens.js` → montada em `/api/messages`

Toda a rota exige login. A função auxiliar `pedidoDoUsuario` garante que só
participantes de um pedido (cliente **dono** ou fornecedor **já atribuído**) possam
ver/enviar mensagens dele:

```js
async function pedidoDoUsuario(orderId, usuarioId) {
  return Pedido.findOne({
    _id: orderId,
    $or: [{ clienteId: usuarioId }, { fornecedorId: usuarioId }]
  }).catch(() => null);
}
```

Importante: diferente do `filtroPedidos` de `pedidos.js`, aqui **não** existe a
condição `fornecedorId: null`. Ou seja, um fornecedor só consegue ver/mandar mensagem
em um pedido depois que ele (ou outro) já tiver assumido o pedido — pedidos ainda no
pool, sem fornecedor, não têm chat acessível a ninguém além do cliente.

#### `GET /api/messages/:orderId`

- Confirma que o usuário participa do pedido (`404` se não).
- Lista as mensagens daquele pedido, da mais antiga para a mais nova (`createdAt: 1`),
  com o nome do remetente populado.

#### `POST /api/messages/`

- Corpo: `{ "orderId": "...", "texto": "..." }`.
- Exige `texto` não vazio (depois de `trim()`) e que o pedido pertença ao usuário →
  senão `400` (note que aqui o erro é `400`, não `404`, mesmo quando o problema é "o
  pedido não é seu" — inconsistente com o padrão `404` usado em outros arquivos de
  rota; ver seção 16).

---

## 11. Dados de exemplo (`seed.js`)

Rodado via `npm run popular-banco`. O que ele faz, em ordem:

1. Conecta no Mongo usando `MONGO_URI` do `.env` (ou, se não existir,
   `mongodb://127.0.0.1:27017/printbridge` como *fallback* — repare que esse fallback
   usa um nome de banco diferente, `printbridge`, resquício de um nome anterior do
   projeto. Na prática, como o `.env` sempre define `MONGO_URI=.../ConectaSaude`, esse
   fallback quase nunca é usado).
2. **Apaga tudo** de `Usuario`, `Impressora`, `Pedido` e `Mensagem`
   (`deleteMany({})`) — é destrutivo, não é incremental.
3. Cria 2 usuários:
   - `contato@aacd.org.br` / senha `12345678` / perfil `cliente` / "AACD Central".
   - `fablab@maua.br` / senha `12345678` / perfil `fornecedor` / "FabLab Mauá".
4. Cria 2 impressoras para o FabLab Mauá: uma FDM (Ender 3 V2) e uma SLA (Photon Mono
   X), com `volumeConstrucao` e `materiaisCompativeis` preenchidos.
5. Cria 1 pedido de exemplo já vinculado a cliente + fornecedor + impressora, com
   `validacaoClinica` preenchida (o único lugar no código onde esse campo é escrito —
   reforça que é um dado só "de demonstração" hoje).
6. Cria 1 mensagem de exemplo nesse pedido.
7. Ao final, `process.exit(0)` em sucesso ou `process.exit(1)` logando o erro.

> Use este script sempre que quiser "resetar" o ambiente local para um estado
> conhecido — por exemplo, depois de testar manualmente e bagunçar os dados, ou quando
> o login parar de funcionar após uma mudança no formato de senha.

---

## 12. Testes automatizados (`testes/`)

O projeto combina **duas abordagens de teste**:

### 12.1 Jest — testes unitários e de integração

- **`testes/impressora.test.js`** (unitário, sem tocar banco nem rede): instancia um
  `Impressora` do Mongoose e chama `validateSync()` diretamente, testando:
  - que uma `tecnologia` fora do `enum` (`'LASER'`) é rejeitada;
  - que `marca`, `modelo` e `tecnologia` são exigidos quando ausentes.
  - `validateSync()` roda as validações do schema **sem precisar salvar no banco** —
    ideal para testar regras de modelo isoladamente e rápido.

- **`testes/laboratorios.test.js`** (integração, via Supertest): importa o
  `aplicativo` Express diretamente (sem subir uma porta de verdade) e faz requisições
  HTTP simuladas:
  - Define `process.env.JWT_SECRET` **antes** de importar `servidor.js` (como
    explicado na seção 5, isso é necessário porque fora do bloco
    `require.main === module` ninguém mais garante essa variável).
  - Testa que `POST /api/laboratorios/impressoras` sem token devolve `401`.
  - Testa que, mesmo autenticado (token JWT gerado manualmente no teste, assinado com
    o mesmo `JWT_SECRET`), faltar campos obrigatórios devolve `400` com a mensagem
    exata esperada.
  - Repare que o teste **gera o próprio token JWT** com `jwt.sign(...)`, sem passar
    por cadastro/login reais nem por um banco de dados real — isso funciona porque
    `exigirLogin` só verifica a assinatura do token, não se o usuário existe no banco.
    Ou seja, este teste específico **não precisa de MongoDB rodando** para passar.

Rodar: `npm test` (de dentro de `Backend/`). O CI roda com `--runInBand` (testes em
série, não em paralelo) — provavelmente para evitar conflitos de porta/estado quando
vários testes de integração sobem o mesmo `aplicativo` Express.

### 12.2 Cucumber — testes BDD (Gherkin)

- **`testes/features/impressoras.feature`**: escrito em português (`# language: pt`),
  descreve 3 cenários sobre validação de `Impressora`:
  1. Aceitar uma tecnologia permitida (`FDM`).
  2. Rejeitar uma tecnologia inválida (`LASER`).
  3. Exigir os campos obrigatórios quando vazios.
- **`testes/features/steps/impressoras.steps.js`**: implementa cada `Given/When/Then`
  do `.feature` acima, chamando `impressora.validate()` (versão assíncrona de
  `validateSync`) e usando `node:assert/strict` para as asserções (não usa Jest aqui —
  Cucumber tem seu próprio executor).
- Cobre **a mesma regra de negócio** que `impressora.test.js` (validação do schema),
  só que em formato BDD/Gherkin — uma é a versão "para leitura de negócio", a outra é
  a versão "unitária rápida". É comum times manterem as duas quando querem tanto
  documentação executável (Gherkin, legível por quem não programa) quanto testes
  técnicos de baixo nível.

Rodar manualmente (não está em nenhum script do `package.json`):
```
npx cucumber-js --require ./testes/features/steps/impressoras.steps.js ./testes/features/impressoras.feature
```

---

## 13. Integração Contínua (`.github/workflows/testes.yml`)

Dispara em `push` e `pull_request` contra a branch `main`. Passos:

1. `actions/checkout@v4` — baixa o repositório.
2. `actions/setup-node@v4` com **Node 22**, com cache de `npm` configurado para a
   `Backend/package-lock.json` (nota: a versão recomendada no README é "Node 20 LTS ou
   superior" para desenvolvimento local, mas o CI usa Node 22 — ambas são compatíveis
   com o `^` do `package.json`, mas vale saber que não são idênticas).
3. `npm ci` dentro de `Backend/` (instala exatamente o que está no lockfile).
4. `npm test -- --runInBand` dentro de `Backend/` (os testes Jest).
5. `npx cucumber-js --require ./testes/features/steps/impressoras.steps.js
   ./testes/features/impressoras.feature` dentro de `Backend/` (os testes Gherkin,
   executados **manualmente** no workflow já que não há script `npm` para isso — ver
   seção 2).

Não há etapa de *lint*, build, nem deploy automático neste workflow — é só a
verificação de testes.

---

## 14. Fluxos de ponta a ponta (como as peças se conectam na prática)

### 14.1 Cadastro e login

```
Front → POST /api/auth/register {nomeInstituicao, email, senha, perfil, cidade, estado}
Backend → valida campos → normaliza e-mail → verifica duplicidade
        → Usuario.create(...) → hook pre('save') gera hash da senha
        → gerarToken(usuario) → responde { token, usuario }
Front → guarda o token → em toda chamada seguinte, manda Authorization: Bearer <token>
```

### 14.2 Fornecedor cadastra uma impressora

```
Front → POST /api/laboratorios/impressoras (com token de um usuário perfil=fornecedor)
Backend → exigirLogin decodifica o token → exigirPerfil('fornecedor') confere o perfil
        → Impressora.create({ fornecedorId: sessao.id, ... })
```

### 14.3 Cliente cria um pedido (com ou sem escolher fornecedor)

```
Front → POST /api/orders (JSON: paciente, peca, prazo, ...)
Backend → gera codigo sequencial CS-<ano>-NNNN
        → Pedido.create({ clienteId: sessao.id, fornecedorId: opcional, ... })
```

Se `fornecedorId` não for enviado, o pedido fica **no pool** (`fornecedorId`
indefinido/null) — visível a todos os fornecedores via `GET /api/orders/`.

### 14.4 Fornecedor assume e avança um pedido

```
Front → GET /api/orders/ (perfil fornecedor) → vê pedidos próprios + pedidos do pool
Front → PATCH /api/orders/:id/status { status: "aceito" }
Backend → valida status contra o enum → seta fornecedorId = sessao.id → salva
```

A partir daqui, aquele pedido deixa de aparecer no pool para outros fornecedores (já
tem `fornecedorId` definido) e passa a aparecer na lista desse fornecedor.

### 14.5 Troca de mensagens dentro do pedido

```
Front → GET /api/messages/:orderId → só funciona se o usuário for o clienteId
        ou o fornecedorId já atribuído daquele pedido
Front → POST /api/messages { orderId, texto }
Backend → confere participação → Mensagem.create({ orderId, remetenteId: sessao.id, texto })
```

---

## 15. Erros comuns / Troubleshooting

(Complementa a tabela já existente no `README.md` da raiz do projeto.)

| Sintoma | Causa provável | Onde olhar |
|---|---|---|
| `Falta JWT_SECRET no arquivo .env` e o processo encerra | `.env` sem a variável `JWT_SECRET` | `servidor.js`, bloco `require.main === module` |
| `Não conectado: connect ECONNREFUSED ...` | MongoDB não está rodando em `MONGO_URI` | `Configuracao/banco.js` |
| Login sempre devolve `401` mesmo com senha certa | Usuário foi criado direto no Mongo (fora da API), sem passar pelo hook de hash — a senha ficaria em texto puro e `bcrypt.compare` falharia | `Modelos/usuario.js`, hook `pre('save')` |
| `403 Você não tem permissão para esta ação` numa rota que "deveria" funcionar | Perfil do token não bate com o exigido pela rota (ex.: cliente tentando `POST /api/laboratorios/impressoras`) | `Intermediarios/autenticacao.js`, `exigirPerfil` |
| Pedido criado por engano some da lista do fornecedor depois que ele mexe no status | Correto — virou dele; não há "devolver ao pool" implementado | `Rotas/pedidos.js`, `PATCH /:id/status` |
| Cucumber "não encontrado" ao rodar `npm test` | Os testes Gherkin não rodam via Jest; precisam do comando `npx cucumber-js ...` à parte | seção 2 e 12.2 |

---

## 16. Pontos de atenção e dívida técnica

Lidos diretamente do código, não suposições — vale revisar antes de evoluir o projeto:

1. **`Backend/.env.example` não existe**, embora o `README.md` da raiz instrua a
   copiá-lo. Quem for configurar o projeto do zero precisa criar o `.env` olhando a
   tabela do README/seção 7 deste documento, sem um arquivo-modelo de fato.

2. **Geração do `codigo` do pedido via `countDocuments()` tem condição de corrida.**
   Duas requisições de criação de pedido processadas ao mesmo tempo podem gerar o
   mesmo `codigo` (ex.: duas vão ler `total = 41` e ambas gerarem `CS-2026-0042`). Não
   há índice único no schema para esse campo nem uso de transação/contador atômico.

3. **`PATCH /api/orders/:id/status` sempre reatribui `fornecedorId` ao fornecedor que
   chamou a rota**, mesmo que o pedido já tivesse outro fornecedor responsável. Não há
   checagem de "só o dono atual pode mudar o status" — qualquer fornecedor que consiga
   visualizar o pedido (porque está no pool, ou porque já é dele) pode "roubar" um
   pedido de outro fornecedor simplesmente enviando um novo status. Se isso não for a
   intenção de negócio, precisa de uma validação adicional (ex.: só permitir
   reatribuição se `fornecedorId` ainda for nulo).

4. **Inconsistência de código HTTP em `mensagens.js`:** quando o pedido não pertence
   ao usuário, a resposta é `400` (`Mensagem ou pedido inválido.`), enquanto o padrão
   usado em `pedidos.js` e `laboratorios.js` para "recurso de outro usuário" é `404`.
   Pequena inconsistência semântica entre arquivos de rota.

5. **CORS totalmente aberto** (`politicaCors()` sem nenhuma opção) — aceita
   requisições de **qualquer origem**. Razoável para desenvolvimento local (o próprio
   README cita "permite que o front chame a API de outra origem, ex. Live Server"),
   mas deve ser restringido a domínios conhecidos antes de qualquer deploy público.

6. **Campo `validacaoClinica` do modelo `Pedido` não tem endpoint.** Só é escrito pelo
   `seed.js`. Se a validação clínica for um requisito de produto real, falta a rota
   (provavelmente um `PATCH` específico, análogo ao de status, restrito a algum perfil
   responsável).

7. **Sem paginação em nenhuma rota de listagem** (`GET /api/orders/`,
   `GET /api/laboratorios/`, `GET /api/messages/:orderId`). Com poucos dados (como
   hoje) não é um problema, mas crescerá linearmente com o uso.

---

## 17. Perguntas que você pode fazer a este documento no NotebookLM

Alguns exemplos de perguntas que este documento já responde, úteis para testar o
notebook depois de carregado:

- "Como o backend gera e valida o token de login?"
- "O que acontece quando um fornecedor muda o status de um pedido que ainda não é
  dele?"
- "Quais campos são obrigatórios para criar um pedido?"
- "Por que a senha nunca aparece nas respostas da API?"
- "O que é o 'pool de pedidos' e como um pedido entra e sai dele?"
- "Quais são os pontos de atenção de segurança identificados no código?"
- "Como rodar os testes Cucumber, e por que `npm test` sozinho não é suficiente?"
