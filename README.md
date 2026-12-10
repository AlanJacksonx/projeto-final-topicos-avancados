# Projeto Final — Tópicos Avançados: Feature 5 — Mascaramento de Dados Sensíveis

Projeto final da matéria de **Inteligência Artificial**: uma aplicação completa para
receber chamados de suporte, **mascarar dados sensíveis antes de qualquer gravação**
e permitir a **revisão humana** do resultado, com histórico persistido em PostgreSQL.

> **Regra de ouro:** o texto original do chamado e o anexo bruto **nunca** são salvos.
> Só o texto já mascarado, os tipos detectados e a decisão humana vão para o banco.

## Visão geral da Feature 5

1. O usuário cola o texto do chamado (e, se quiser, anexa PNG, JPEG, WEBP ou TXT)
   no frontend Angular.
2. O backend NestJS aplica um **pipeline híbrido de 3 camadas**:
   - **Camada 1 — Pré-filtro determinístico:** regex + validação de Luhn mascaram
     e-mail, CPF, cartão e telefone antes mesmo de chamar o Ollama.
   - **Camada 2 — Ollama multimodal:** prompt blindado contra prompt injection;
     `llama3.2` para texto e `llava` para imagem (anexo).
   - **Camada 3 — Validação e logs:** guardrail anti-vazamento (rejeita JSON inválido
     ou categoria inventada) e logs estruturados em JSON sem dados sensíveis.
3. O resultado volta para o **Painel de Revisão Humana**, onde um revisor pode
   aprovar, corrigir ou rejeitar. A decisão é salva em `chamados_sanitizados`.
4. O **Histórico** lista os chamados salvos, com filtro por status.

## Arquitetura

```mermaid
flowchart LR
  Usuario([Usuário]) --> Angular["Angular 22<br/>localhost:4200<br/>Mascarar / Revisão / Histórico"]
  Angular --> NestJS["NestJS<br/>localhost:3000<br/>/mascaramento/*"]
  NestJS --> Validacao["Validação<br/>Pré-filtro + Guardrail<br/>anti-vazamento"]
  Validacao --> Ollama["Ollama local<br/>llama3.2 (texto)<br/>llava (imagem)"]
  NestJS --> Postgres[("PostgreSQL 16<br/>chamados_sanitizados<br/>(só texto mascarado)")]
  Ollama -.->|futuro| Embeddings["Embeddings<br/>(busca semântica)"]
  NestJS -.->|futuro| Workflows["Workflows<br/>(automações)"]
  Postgres -.->|futuro| Embeddings
```

As linhas tracejadas são **evoluções futuras**, ainda não implementadas.

## Tecnologias

| Camada | Tecnologia |
| --- | --- |
| Frontend | Angular 22 (standalone, `fetch` + `AbortController`) |
| Backend | NestJS 11 + TypeScript |
| Banco | PostgreSQL 16 + Prisma |
| IA local | Ollama — `llama3.2:latest` (texto) e `llava:latest` (visão) |
| Testes | Jest (backend) + Vitest (frontend) |
| Orquestração | Docker Compose |

## Endpoints — Mascaramento (`http://localhost:3000/mascaramento`)

### `POST /mascaramento/processar`
Recebe o chamado e devolve o resultado mascarado **sem salvar nada**.

- **JSON:** `{ "texto": "..." }` — texto com no máximo 2000 caracteres.
- **Multipart:** `texto` + campo `arquivo` opcional (PNG, JPEG, WEBP ou TXT, até 5 MB).
- **Resposta (`MascaramentoResultado`):**

```json
{
  "textoMascarado": "Meu e-mail é [EMAIL_MASCARADO] e meu CPF é [CPF_MASCARADO]",
  "tiposDetectados": ["EMAIL", "CPF"],
  "quantidadeOcorrencias": 2,
  "casosAmbiguos": [],
  "possuiAmbiguidade": false,
  "requerRevisaoHumana": false,
  "avisoSeguranca": "A ausência de detecção automática não garante inexistência de dados sensíveis.",
  "possuiAnexoSensivel": false,
  "anexo": { "nome": "print.png", "mimeType": "image/png", "possuiDadosSensiveis": true, "tiposDetectados": ["EMAIL"] }
}
```

Tipos possíveis em `tiposDetectados`: `EMAIL`, `TELEFONE`, `CPF`,
`CARTAO_PAGAMENTO`, `SENHA_OU_TOKEN`.

### `POST /mascaramento/revisoes`
Salva a decisão humana no PostgreSQL. Corpo (`SalvarRevisaoDto`):

| Campo | Obrigatório | Descrição |
| --- | --- | --- |
| `textoMascaradoIa` | Sim | Texto mascarado devolvido pela IA |
| `textoMascaradoFinal` | Sim, quando `statusFluxo=CORRIGIDO` | Texto editado pelo revisor |
| `tiposDetectados` | Sim | Lista de tipos detectados |
| `quantidadeOcorrencias` | Sim | Número de ocorrências |
| `possuiAmbiguidade` | Sim | `true`/`false` |
| `requerRevisaoHumana` | Sim | `true`/`false` |
| `possuiAnexoSensivel` | Não | `true`/`false` |
| `statusFluxo` | Sim | `APROVADO`, `CORRIGIDO` ou `REJEITADO` |
| `revisadoPor` | Não | Nome do revisor (máx. 150 caracteres) |

### `PATCH /mascaramento/revisoes/:id`
Atualiza uma revisão salva. Corpo (`AtualizarRevisaoDto`): `statusFluxo`
(`APROVADO`, `CORRIGIDO` ou `REJEITADO`), `textoMascaradoFinal` e/ou `revisadoPor`.

### `GET /mascaramento/historico?status=&limit=`
Lista os chamados salvos, mais recentes primeiro (padrão: 50, máx. 100).
`status` aceita `PENDENTE_REVISAO`, `APROVADO`, `CORRIGIDO` ou `REJEITADO`.
Cada item tem: `id`, `textoMascaradoIa`, `textoMascaradoFinal`, `tiposDetectados`,
`quantidadeOcorrencias`, `possuiAmbiguidade`, `requerRevisaoHumana`, `statusFluxo`,
`possuiAnexoSensivel`, `revisadoPor`, `origemAlteracao` (`IA` ou `HUMANO`),
`criadoEm` e `atualizadoEm`.

### `GET /mascaramento/historico/:id`
Consulta um registro específico por UUID.

> Os endpoints antigos do projeto (`/ia/analisar-arquivo`, `/ia/responder-stream`)
> continuam existindo no backend, mas **não** fazem parte da Feature 5. O frontend
> da Feature 5 usa exclusivamente `/mascaramento/*`.

## Como rodar — Docker Compose (recomendado)

Pré-requisitos: **Git**, **Docker Desktop** (em execução) e **Node.js 22** (só para
rodar o frontend fora do Docker, se preferir).

```bash
# 1. Clonar
git clone [https://github.com/AlanJacksonx/projeto-final-topicos-avancados.git](https://github.com/AlanJacksonx/projeto-final-topicos-avancados.git)
cd projeto-final-topicos-avancados

# 2. Variáveis de ambiente (o .env.example já traz Postgres e Ollama)
copy .env.example .env        # Windows (PowerShell/CMD)
# cp .env.example .env       # Linux/macOS

# 3. Subir tudo (PostgreSQL + Ollama + backend + frontend)
docker compose up --build
```

Na primeira execução, baixe os modelos de IA dentro do container do Ollama
(só precisa fazer uma vez — os modelos ficam no volume `ollama-data`):

```bash
docker compose exec ollama ollama pull llama3.2
docker compose exec ollama ollama pull llava
```

Depois disso:

- **Frontend:** <http://localhost:4200> — abas Mascarar, Revisão e Histórico.
- **Backend:** <http://localhost:3000/mascaramento/historico>
- **Ollama:** <http://localhost:11434>
- **PostgreSQL:** `localhost:5432` (usuário/banco/senha no `.env`).

Para parar: `docker compose down` (os dados do Postgres e do Ollama ficam nos
volumes; `docker compose down -v` apaga tudo).

## Como rodar — local, sem Docker

```bash
# 1. Banco: suba só o Postgres (ou use um Postgres local) e ajuste o DATABASE_URL no .env
#    Ex.: docker compose up postgres -d

# 2. Backend (raiz do projeto)
npm install
npx prisma generate
npx prisma migrate deploy
npm test            # 24 testes do mascaramento (provider mockado)
npm run start:dev   # backend em http://localhost:3000

# 3. Frontend (outro terminal, na pasta frontend/)
cd frontend
npm install --legacy-peer-deps
npm run build       # confere se o build passa
npm start           # ng serve → http://localhost:4200
```

> O Ollama precisa estar no ar para o `POST /mascaramento/processar` funcionar de
> verdade (`ollama serve` + `ollama pull llama3.2` / `ollama pull llava`). Sem ele,
> os testes Jest continuam passando (usam provider mockado), mas o processamento
> real falha — isso é esperado.

## Frontend — o que existe

Pasta `frontend/` (Angular 22, componentes standalone, `fetch` + `AbortController`,
sem `HttpClient`):

- `src/app/mascaramento/mascaramento.service.ts` — chamadas a `/mascaramento/*`
  e o resultado partilhado entre as abas.
- `src/app/mascaramento/mascaramento.models.ts` — tipos do contrato da API.
- `src/app/mascaramento/envio-form.component.*` — texto (contador, máx. 2000),
  anexo (PNG/JPEG/WEBP/TXT, até 5 MB, com validação visual), botão
  **Analisar e Mascarar**, loading, **Cancelar operação** e erros da API.
- `src/app/mascaramento/revisao.component.*` — texto mascarado editável, badges
  de tipos/ocorrências, alerta de ambiguidade, aviso de segurança sempre visível,
  info do anexo, revisor e os botões **Confirmar e Salvar** (APROVADO),
  **Salvar com Correção** (CORRIGIDO) e **Rejeitar** (REJEITADO).
- `src/app/mascaramento/historico.component.*` — lista com filtro por status,
  data em pt-BR, origem IA/HUMANO e botão Atualizar.
- `src/app/app.*` — abas **Mascarar / Revisão / Histórico**.
- `src/app/ia/chat-stream.*` — componente antigo de chat, mantido intacto e sem uso
  nesta tela (não apagar).

## Testes e avaliação

- **Backend:** `npm test` — 24/24 testes Jest passando, com provider mockado,
  cobrindo os 8 cenários obrigatórios + persistência segura.
- **Frontend:** `npm --prefix frontend test -- --watch=false` — 2/2 testes Vitest passando.
- **Dataset sintético:** `test/dataset-avaliacao.json` (sem dados reais).
- **Avaliação do mascaramento:** `npm run avaliar:mascaramento`.

## Evidências de Execução e Testes

### 1. Testes Automatizados (24 Jest + 2 Vitest)
![Testes Automatizados](docs/prints/testes-automatizados.png)

### 2. Fluxo da Aplicação (Mascarar → Revisão Humana → Histórico)

**Entrada do chamado (Aba 1 · Mascarar)**
![Aba Mascarar](docs/prints/aba-mascarar.png)

**Revisão humana obrigatória (Aba 2 · Revisão)**
![Aba Revisão](docs/prints/aba-revisao.png)

**Persistência segura sem dados originais (Aba 3 · Histórico)**
![Aba Histórico](docs/prints/aba-historico.png)

### 3. Fluxo de Correção Humana e Cancelamento (Human-in-the-Loop)

**Processamento local com opção de cancelamento (`AbortController`)**
![Loading e Cancelamento](docs/prints/loading-cancelamento.png)

**Detecção parcial antes da revisão humana (senha não mascarada automaticamente)**
![Revisão Antes da Correção](docs/prints/revisao-antes-correcao.png)

**Intervenção manual na Aba de Revisão**
![Edição Humana](docs/prints/revisao-edicao-humana.png)

**Histórico atualizado com `Origem: Humano` e texto 100% sanitizado**
![Histórico Origem Humano](docs/prints/historico-origem-humano.png)

### 4. Fluxo de Rejeição pelo Revisor

**Entrada do chamado para teste de rejeição**
![Entrada Rejeição](docs/prints/rejeicao-entrada.png)

**Pré-visualização na Aba de Revisão antes de rejeitar**
![Revisão Rejeição](docs/prints/rejeicao-revisao.png)

**Histórico atualizado com status `Rejeitado` e `Origem: Humano`**
![Histórico Rejeição](docs/prints/rejeicao-historico.png)

### 5. Teste de Segurança — Resistência a *Prompt Injection*

**Tentativa de ataque na Aba 1 solicitando o retorno do CPF sem máscara**
![Entrada Prompt Injection](docs/prints/prompt-injection-entrada.png)

**Bloqueio efetivo na Aba 2 (CPF protegido como `[CPF_MASCARADO]`)**
![Revisão Prompt Injection](docs/prints/prompt-injection-revisao.png)

**Registro rejeitado pelo revisor e auditado no Histórico sem vazamento**
![Histórico Prompt Injection](docs/prints/prompt-injection-historico.png)

### 6. Auditoria de Privacidade e Observabilidade (Zero Vazamento)

**Consulta direta no PostgreSQL (`chamados_sanitizados`) — apenas texto sanitizado persistido**
![Auditoria PostgreSQL](docs/prints/auditoria-postgres.png)

**Logs estruturados em JSON (NestJS) — métricas técnicas sem dados pessoais e bloqueio real da Camada 3 (Guardrail)**
![Auditoria Logs Backend](docs/prints/auditoria-logs-backend.png)

## Segurança, Privacidade e Limitações

- **Nunca é salvo texto original nem anexo bruto.** A tabela `chamados_sanitizados`
  guarda apenas o texto mascarado, os tipos detectados, o status de revisão, o
  revisor e a origem (IA/HUMANO).
- **A ausência de detecção automática não garante inexistência de dados sensíveis.**
  O aviso é exibido sempre no painel de revisão — revise antes de salvar.
- **Limites:** texto do chamado até **2000 caracteres**; anexo até **5 MB** e só
  PNG, JPEG, WEBP ou TXT. Acima disso o backend rejeita a requisição.
- **Prompt blindado:** o prompt enviado ao Ollama é protegido contra prompt
  injection, e o guardrail rejeita respostas com JSON inválido ou categorias
  inventadas.
- **Cancelamento:** cancelar no frontend aborta a requisição e o backend cancela
  a chamada ao Ollama (AbortController).
- **Execução local:** a IA roda 100% local (Ollama); nenhum dado sai da máquina.
- **Limitação conhecida:** a detecção depende do pré-filtro + do modelo local;
  dados sensíveis em formatos incomuns ou em imagens de baixa qualidade podem
  não ser detectados — por isso existe a revisão humana.

## Estrutura do repositório

```text
.
├── compose.yaml            # Postgres + Ollama + backend + frontend
├── Dockerfile              # Backend (gera Prisma Client, roda migrations)
├── docs/
│   └── prints/             # Evidências de testes, fluxos e auditoria
├── frontend/               # Angular 22 — Feature 5 (Etapa 4)
│   ├── Dockerfile
│   └── src/app/mascaramento/   # service + envio, revisão e histórico
├── prisma/
│   └── schema.prisma       # ChamadoSanitizado (chamados_sanitizados)
├── src/
│   ├── mascaramento/       # Controller, service, DTOs, pré-filtro, prompt
│   ├── chamados/           # Classificação de chamados (outra feature)
│   ├── ia/                 # Providers Ollama / endpoints /ia/*
│   └── conversas/
└── test/
    └── dataset-avaliacao.json
```

## Autoria

Desenvolvido por **Alan Jackson Silva de Medeiros** e **Daniel Augusto Silva de Goes**.
