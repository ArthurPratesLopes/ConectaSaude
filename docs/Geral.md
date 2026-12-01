# Conecta Saúde — Documentação Geral do Projeto

> Este é o documento de **entrada** da documentação do Conecta Saúde, pensado para
> ser carregado junto com `docs/Backend.md` e `docs/Front.md`. Ele explica o que o projeto
> é, como as duas metades (back-end e front-end) se encaixam, como rodar tudo do
> zero, e resume — sem repetir todo o detalhe — o que cada documento irmão aprofunda.
>
> Mapa da documentação:
> - **`docs/Geral.md`** (este arquivo) — visão de produto, arquitetura, como rodar,
>   fluxos de ponta a ponta cruzando front + back, glossário geral.
> - **`docs/Backend.md`** — tudo sobre a API: modelos de dados, rotas, autenticação,
>   testes, dívida técnica do servidor.
> - **`docs/Front.md`** — tudo sobre as telas: páginas HTML, módulos JavaScript,
>   CSS, dívida técnica da interface.

---

## 1. O que é o Conecta Saúde

Uma plataforma que conecta **instituições de saúde** (como a AACD — Associação de
Assistência à Criança Deficiente) a **laboratórios FabLab universitários** (ex.: do
Instituto Mauá de Tecnologia) para a produção de **órteses e próteses por impressão
3D**.

A ideia central: uma instituição de saúde identifica a necessidade de uma peça
(órtese, prótese ou acessório) e descreve as especificações técnicas; um laboratório
com a impressora e o material certos assume o pedido, acompanha a produção e
entrega. A plataforma é o elo de comunicação e
rastreamento entre as duas pontas — ela não fabrica nem presta atendimento clínico
(isso está explícito nos Termos de Uso, `Front/html/termos.html`).

### 1.1 Os dois perfis de usuário

| Perfil (no código: `cliente`) | Perfil (no código: `fornecedor`) |
|---|---|
| Instituição de saúde (ex.: AACD) | Laboratório FabLab (ex.: FabLab Mauá) |
| Registra pedidos com as necessidades do paciente | Cadastra suas impressoras 3D e capacidades |
| Acompanha o andamento da produção | Avalia, aceita/recusa e avança pedidos |
| Conversa com o laboratório responsável | Conversa com a instituição solicitante |

Existe ainda um terceiro valor de perfil no banco, `admin`, mas **não há cadastro
público para ele** (não é uma opção no formulário de registro) nem nenhuma tela ou
rota dedicada a funcionalidades administrativas hoje — é um valor do `enum`
preparado para o futuro, não uma função implementada (ver `docs/Backend.md`, seção
8.1, e `docs/Front.md`, seção 4.2).

---

## 2. Arquitetura em uma imagem

```
┌─────────────────────────────────────────────────────────────────┐
│                         Navegador do usuário                     │
│                                                                   │
│   Front/   (HTML + CSS + JavaScript "puro", sem framework)       │
│   ├── index.html  → login/cadastro                               │
│   └── html/*.html → telas internas (protegidas por perfil)       │
│                                                                   │
│   window.ConectaSaude (js/aplicativo.js) guarda a sessão          │
│   (token JWT) e chama a API via fetch()                          │
└───────────────────────────────┬───────────────────────────────────┘
                                 │  HTTP (fetch), JSON
                                 │  Authorization: Bearer <token>
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Backend/  (Node.js + Express)                │
│                                                                   │
│   servidor.js                                                    │
│   ├── serve Front/ como site estático (mesma origem, mesma porta) │
│   └── monta as rotas /api/auth, /api/laboratorios,                │
│       /api/orders, /api/messages                                 │
│                                                                   │
│   Intermediarios/autenticacao.js → gera/valida o JWT              │
│   Modelos/*.js (Mongoose)         → Usuario, Impressora, Pedido,  │
│                                      Mensagem                     │
└───────────────────────────────┬───────────────────────────────────┘
                                 │ mongoose (driver MongoDB)
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                    MongoDB (localhost:27017)                     │
│       banco "ConectaSaude": coleções users, printers, orders,    │
│       messages                                                   │
└─────────────────────────────────────────────────────────────────┘
```

**Ponto-chave de arquitetura:** este não é um projeto com front e back "separados" em
servidores/portas diferentes em produção — o próprio Express (`Backend/servidor.js`)
serve os arquivos do front-end estaticamente. Rodar `npm start` dentro de `Backend/`
sobe **a aplicação inteira** em uma única porta (`http://localhost:5000`). Não existe
(nem é necessário) um segundo servidor tipo *Live Server* para o front em produção —
ele é mencionado no `README.md` só como opção de conveniência durante o
desenvolvimento do front isoladamente (e é por isso que o backend tem CORS
totalmente aberto: para aceitar chamadas vindas dessa origem alternativa durante o
desenvolvimento — ver `docs/Backend.md`, seção 16, achado 7).

---

## 3. Como rodar o projeto do zero

Resumo operacional (detalhes completos no `README.md` da raiz e em
`docs/Backend.md`, seções 2 e 7):

1. **Pré-requisitos:** Node.js 20 LTS+ e MongoDB Community Server 6.0+ rodando em
   `localhost:27017`.
2. **Configurar variáveis de ambiente:** criar `Backend/.env` com `PORT`,
   `MONGO_URI` e `JWT_SECRET` (este último é obrigatório — o servidor recusa subir
   sem ele).
3. **Instalar e rodar:**
   ```
   cd Backend
   npm install
   npm start
   ```
4. **Abrir `http://localhost:5000`** no navegador — essa única URL já entrega o
   front-end completo e a API.
5. **(Opcional) Popular dados de teste:** `npm run popular-banco` dentro de
   `Backend/`, que cria 2 contas de exemplo (uma `cliente`, uma `fornecedora`) com
   impressoras e um pedido de demonstração já prontos.

Não existe nenhum passo de *build* do front (nenhum `npm run build`, `vite build`,
etc.) — os arquivos de `Front/` são servidos exatamente como estão no disco.

---

## 4. O ciclo de vida de um pedido, do início ao fim

Esta é a jornada central do produto, cruzando front e back. Ela já está detalhada
separadamente em cada documento irmão (`docs/Backend.md` seção 14, `docs/Front.md`
seção 10) — aqui ela aparece **unificada**, com as duas pontas lado a lado:

| Etapa | Tela (front) | Chamada à API (back) | O que muda no banco |
|---|---|---|---|
| 1. Instituição se cadastra/entra | `index.html` | `POST /api/auth/register` ou `/login` | cria/autentica um `Usuario` (`perfil: cliente`) |
| 2. Instituição registra um pedido | `aacd.html` (gaveta "Novo pedido") ou `detalhe_laboratorio_instituicao.html` (já escolhendo o laboratório) | `POST /api/orders` (JSON) | cria um `Pedido` com `status: 'analise'`; se veio da tela de laboratório específico, já nasce com `fornecedorId` definido — senão, fica no "pool" |
| 3. Laboratório vê o pedido | `solicitacoes.html` (quadro kanban) | `GET /api/orders` (fornecedor vê os seus + os do pool) | — |
| 4. Laboratório aceita | `detalhe_solicitacao.html` ou o próprio quadro | `PATCH /api/orders/:id/status` com `status: 'aceito'` | `Pedido.fornecedorId` é atribuído a esse laboratório; `status` muda |
| 5. Produção em andamento | `detalhe_solicitacao.html` | `PATCH /api/orders/:id/status` com `status: 'producao'` | `status` muda |
| 6. Troca de mensagens durante o processo | `pedido.html` (instituição) / `detalhe_solicitacao.html` (laboratório) | `GET`/`POST /api/messages` (consultado a cada 5s por *polling*) | cria documentos `Mensagem` |
| 7. Peça pronta | `detalhe_solicitacao.html` | `PATCH /api/orders/:id/status` com `status: 'pronto'` | `status` muda; instituição vê a mudança ao recarregar `pedido.html` |

O pedido também pode ser **recusado** em qualquer ponto antes de "pronto"
(`status: 'recusado'`), o que o remove das colunas do quadro kanban do fornecedor
(mas ele continua acessível por link direto).

---

## 5. Modelo de dados, de forma resumida

(Detalhe completo, com todos os campos e validações, em `docs/Backend.md`, seção 8.)

```mermaid
erDiagram
    USUARIO ||--o{ IMPRESSORA : "possui (se fornecedor)"
    USUARIO ||--o{ PEDIDO : "cria (se cliente)"
    USUARIO ||--o{ PEDIDO : "atende (se fornecedor, opcional)"
    PEDIDO ||--o{ MENSAGEM : "tem"
    USUARIO ||--o{ MENSAGEM : "envia"
    IMPRESSORA ||--o{ PEDIDO : "usada em (opcional)"
```

- **`Usuario`** — serve tanto para instituições (`cliente`) quanto laboratórios
  (`fornecedor`); senha sempre guardada como hash (`bcryptjs`).
- **`Impressora`** — pertence a um fornecedor; tem tecnologia (`FDM`/`SLA`/`FFF`),
  disponibilidade e materiais compatíveis.
- **`Pedido`** — a entidade central: paciente (só um código, nunca o nome, por
  privacidade), peça, prazo, urgência, status do fluxo de produção.
- **`Mensagem`** — chat simples amarrado a um `Pedido`.

---

## 6. Autenticação e segurança, em resumo

- **JWT** (`jsonwebtoken`), assinado com `JWT_SECRET` do `.env`, expira em 8 horas.
- O token guarda só `{ id, perfil }` — nunca dados sensíveis.
- O front guarda o token no `localStorage` e o reenvia em todo `fetch` autenticado
  via cabeçalho `Authorization: Bearer <token>`.
- A validação de segurança de verdade é **sempre no backend**
  (`Intermediarios/autenticacao.js`, middlewares `exigirLogin`/`exigirPerfil`) — o
  front também lê o token (para saber quando ele expirou e evitar uma chamada
  desnecessária), mas isso é só conveniência de UX, nunca uma camada de segurança.
- Senhas: hash com `bcryptjs` (custo 10), nunca retornadas em nenhuma resposta da
  API (`select: false` no schema + função `usuarioPublico` que monta manualmente só
  os campos seguros).

Detalhe completo em `docs/Backend.md`, seção 9.

---

## 7. O que já existe vs. o que é protótipo/incompleto

Visão consolidada (cada item é detalhado no documento correspondente):

| Área | Situação | Onde está detalhado |
|---|---|---|
| Cadastro, login, pedidos, chat, gestão de impressoras (fornecedor) | **Funcional de ponta a ponta** | `docs/Backend.md` + `docs/Front.md` |
| Editar cadastro da **instituição** (cliente) | Tela existe (`cadastro_instituicao.html`), mas é **estática** — o formulário só previne o envio padrão, não salva nada | `docs/Front.md`, seção 11, achado 1 |
| Editar uma impressora já cadastrada (fornecedor) | Markup de edição existe em `fablab.html`, mas sem JavaScript algum ligado — só cadastrar e remover funcionam | `docs/Front.md`, seção 11, achado 2 |
| Validação clínica do pedido (`validacaoClinica`) | Campo existe no modelo `Pedido` e é usado pelo `seed.js`, mas nenhuma rota da API expõe isso | `docs/Backend.md`, seção 16, achado 6 |
| Perfil `admin` | Existe no `enum` do schema `Usuario`, sem nenhuma tela/rota dedicada | seção 1.1 acima |

---

## 8. Pontos de atenção que afetam o projeto como um todo

Resumo dos achados mais relevantes de cada documento (lista completa em cada um):

- **Sem `.env.example`** no repositório, apesar de o `README.md` mencioná-lo — quem
  configura o projeto do zero precisa montar o `.env` olhando a documentação, sem
  arquivo-modelo pronto.
- **Condição de corrida na geração do código do pedido** (`Pedido.countDocuments()`
  sem transação) — dois pedidos criados ao mesmo tempo podem colidir no mesmo
  código (`docs/Backend.md`, seção 16, achado 2).
- **Qualquer fornecedor pode "roubar" um pedido de outro** ao mudar o status, porque
  a rota sempre reatribui `fornecedorId` ao fornecedor que fez a chamada, sem
  checar se o pedido já tinha dono (`docs/Backend.md`, seção 16, achado 3).
- **CORS totalmente aberto** — aceitável em desenvolvimento, precisa ser restringido
  antes de qualquer exposição pública (`docs/Backend.md`, seção 16, achado 5).
- **`ENDERECO_API` hard-coded** no front para `http://localhost:5000/api` — não há
  como apontar para outro ambiente sem editar o código-fonte
  (`docs/Front.md`, seção 11, achado 4).
- **Duplicação de código do chat** (`iniciarConversa`) entre `js/pedidos.js` e
  `js/solicitacoes.js` (`docs/Front.md`, seção 11, achado 6).

---

## 9. Glossário rápido (consolidado)

| Termo no código/produto | Significado |
|---|---|
| `cliente` | Perfil de instituição de saúde (quem pede a peça) |
| `fornecedor` | Perfil de laboratório FabLab (quem produz a peça) |
| "laboratório" | Sinônimo de usuário `fornecedor`, usado nas telas e rotas (`/api/laboratorios`) |
| "pool de pedidos" | Conjunto de pedidos sem `fornecedorId` definido, visível a todos os fornecedores até alguém assumir |
| `status` do pedido | `analise → aceito → producao → pronto`, ou `recusado` a qualquer momento antes de `pronto` |
| `urgencia` do pedido | `Normal/Prioritário/Urgente` no banco, exibido como `Baixa/Média/Alta` na tela |
| `mangusto`, `bibliotecaExpress`, etc. | Nomes de bibliotecas conhecidas (mongoose, express...) traduzidos para português no código — tabela completa em `docs/Backend.md`, seção 3 |
| `window.ConectaSaude` | Objeto global do front-end que guarda sessão, utilitários e é o ponto de comunicação entre os arquivos `.js` — detalhado em `docs/Front.md`, seção 3 |

---

## 10. Perguntas que você pode fazer a este conjunto de documentos no NotebookLM

- "Explique o ciclo de vida completo de um pedido, da criação à entrega."
- "O front-end e o back-end rodam no mesmo servidor? Como isso funciona?"
- "Quais funcionalidades da interface existem visualmente mas não funcionam de
  verdade ainda?"
- "Como a autenticação funciona entre o navegador e a API?"
- "O que é o 'pool de pedidos' e por que ele existe?"
- "Quais são os principais riscos de segurança e de dados identificados no
  projeto hoje?"
