# ⚙️ Fila Certa - API REST (Backend)

Núcleo da aplicação **Fila Certa**, responsável por atuar como **fonte única de verdade** para todas as regras de negócio, cálculos financeiros, controle de estoque, roteamento operacional, métricas analíticas, comunicação em tempo real e segurança. Construído em Java com Spring Boot e otimizado para deploy contínuo em container/nuvem (Railway e Nginx).

## 🛠️ Tecnologias e Arquitetura
- **Linguagem:** Java 17 (incluindo `record` para DTOs imutáveis)
- **Framework Principal:** Spring Boot 3.2 (Web, Validation, Retry, WebSocket/STOMP)
- **Segurança:** Spring Security + Auth0 Java JWT (Autenticação Stateless + RBAC)
- **Persistência:** Spring Data JPA / Hibernate (`BigDecimal` para precisão monetária)
- **Banco de Dados:** PostgreSQL (Produção) / H2 em memória (Desenvolvimento)
- **Documentação de API:** Springdoc OpenAPI / Swagger (`@Tag`, `@Operation`)

O projeto segue uma **Arquitetura em Camadas** com separação estrita de responsabilidades:

```text
src/main/java/com/filacerta/
├── presentation/controller/   # Endpoints REST, validação de entrada (@Valid) e ResponseEntity
├── application/
│   ├── dto/request/           # Contratos de entrada (DTOs e records)
│   ├── dto/response/          # Contratos de saída (nunca expõe entidades JPA diretamente)
│   ├── mapper/                # Conversão isolada entre Entidades e DTOs
│   └── service/               # Regras de negócio, cálculos, métricas e transações (@Transactional)
├── domain/
│   ├── entity/                # Entidades JPA com regras de domínio (Pedido, ItemPedido, CaixaDiario, Produto, PagamentoPedido)
│   ├── enums/                 # Enums de domínio e segurança (DestinoPreparo, StatusPedido, StatusPagamento, Role, etc.)
│   └── exception/             # Exceções de negócio padronizadas (NegocioException)
├── infrastructure/repository/ # Repositórios Spring Data JPA e projeções JPQL otimizadas
└── config/security/           # Filtros JWT, CORS, WebSocket e controle de versão de sessão
```

## ✨ Funcionalidades e Regras de Negócio

### 🧾 Pedidos, Pagamentos Parciais/Mistos e Concorrência
- **Numeração Sequencial Segura:** Geração de número de pedido por turno protegida por *Optimistic Locking* (`@Version`) com retentativa automática (`@Retryable` para `ObjectOptimisticLockingFailureException`), evitando colisão em picos de acesso simultâneo.
- **Pagamentos Parciais e Mistos (`PagamentoPedido`):** Um mesmo pedido aceita múltiplos lançamentos em diferentes formas (`PIX`, `CARTAO`, `DINHEIRO`), com recálculo automático no servidor de `valorPago`, `valorPendente` e `statusPagamento` (`AGUARDANDO`, `PARCIAL`, `PAGO`).
- **Rastreio e Acréscimos:** Consulta pública por código único de 8 caracteres (`/api/pedidos/rastreio/{codigo}`), edição enquanto `RECEBIDO` e acréscimo de itens tanto pelo cliente quanto internamente pelo balcão (`POST /api/pedidos/{id}/itens`).
- **Fluxo Inteligente de Entrega:** Transição diferenciada para consumo local (`COMER_AQUI`: `PRONTO → SERVIDO → ENTREGUE`) e retirada (`LEVAR`: `PRONTO → ENTREGUE`), com quitação automática do saldo pendente na liberação final.
- **Estoque Integrado:** Baixa automática de `quantidadeDisponivel` ao criar/acrescentar itens e devolução imediata ao estoque no cancelamento de um item ou do pedido inteiro.

### 🍳 Roteamento Inteligente (Cozinha vs. Balcão)
- **Destino de Preparo (`DestinoPreparo`):** Cada produto define se sai na `COZINHA` (chapa) ou diretamente no `BALCAO` (ex.: bebidas prontas, com tempo de preparo zerado automaticamente).
- **Chapa Livre de Ruído:** A fila da cozinha (`GET /api/cozinha/fila`) retorna exclusivamente pedidos com itens ativos de `COZINHA`, priorizando hambúrgueres e ordem cronológica, sem exibir bebidas de balcão.
- **Pedidos Somente de Balcão:** Nascem diretamente como `PRONTO` no balcão sem disparar alertas na cozinha.
- **Baixa Direta de Bebidas:** Endpoint dedicado (`POST /api/caixa/pedidos/{pedidoId}/itens/{itemId}/entregar`) para entrega imediata de itens de balcão sem interferir no andamento dos lanches na chapa. Acréscimos somente de itens `BALCAO` não retornam pedidos já `PRONTO`/`SERVIDO` para a cozinha.

### 💰 Caixa Diário, Fechamento e Histórico Analítico
- **Controle de Turno (`CaixaDiario`):** Abertura com troco inicial, pausa/retomada do recebimento pela cozinha (`cozinhaPausada`, permitindo pedidos `MANUAL` do balcão mesmo pausado) e trava de fechamento que impede encerrar o turno enquanto houver pedidos em aberto ou com pagamento pendente.
- **Dashboard e Fechamento em Tempo Real:** Cálculo exclusivo no backend de faturamento total, totais e quantidades por forma de pagamento (`PIX`, `CARTAO`, `DINHEIRO`), dinheiro físico em gaveta (`valorInicial + totalDinheiro`), cancelamentos, **Ticket Médio** e ranking **Top 5 produtos mais vendidos** do turno.
- **Histórico Consolidado por Período (`GET /api/caixa/historico`):** Consulta turnos fechados entre `inicio` e `fim` retornando o consolidado do período e a lista de turnos. Utiliza consultas JPQL agregadas em lote (`IN :caixaIds`) para eliminar o problema de consultas N+1.

### 📦 Catálogo e Soft Delete
- Gestão completa de produtos e categorias com listagem paginada ou simples, controle de disponibilidade instantânea e inativação lógica (`ativo = false`), preservando a integridade de pedidos e históricos financeiros antigos.

### 🔄 Tempo Real (WebSocket / STOMP)
- Publicação automática via `SimpMessagingTemplate` nos tópicos `/topic/pedidos` e `/topic/caixa` (endpoint `/api/ws-filacerta`) a cada criação, alteração de item, pagamento, pausa ou fechamento de caixa.

## 🛡️ Segurança e Autenticação (RBAC)
Autenticação stateless baseada em **JWT** com controle de versão de sessão no banco de dados:
- **Payload Tipado:** A permissão (`Role.ADMIN`, `Role.DONO`) e a versão da sessão são gravadas no token no momento do login.
- **Validação Dinâmica (`SecurityFilter`):** Intercepta requisições privadas, valida assinatura e versão da sessão no banco e injeta as autoridades no `SecurityContextHolder` para checagens como `@PreAuthorize("hasRole('ADMIN')")`.
- **Segregação de Rotas:**
  1. **Públicas (`permitAll`):** Autenticação (`/api/auth/login`), consultas do cardápio (`/api/produtos`), criação e acompanhamento de pedidos pelo cliente (`/api/pedidos/**`), além de requisições *preflight* (`OPTIONS`).
  2. **Privadas (`authenticated`):** Operações administrativas de caixa, cozinha, estoque, categorias e usuários exigem `Authorization: Bearer <token>`.

## 📌 Principais Endpoints

| Módulo | Método | Rota | Descrição |
| :--- | :--- | :--- | :--- |
| **Caixa** | `GET` | `/api/caixa/atual` | Retorna o caixa aberto atual (ou `204 No Content`) |
| **Caixa** | `POST` | `/api/caixa/abrir` | Abre um novo turno com valor inicial de troco |
| **Caixa** | `GET` | `/api/caixa/{id}/resumo-atual` | Dashboard financeiro do turno (totais, ticket médio e Top 5) |
| **Caixa** | `POST` | `/api/caixa/{id}/fechar` | Encerra o turno (validando pendências) e retorna resumo final |
| **Caixa** | `GET` | `/api/caixa/historico?inicio=&fim=` | Consolidado do período e lista de turnos fechados |
| **Caixa** | `PATCH` | `/api/caixa/{id}/pausar-cozinha` | Pausa ou retoma recebimento de pedidos online |
| **Balcão** | `GET` | `/api/caixa/pagamentos-pendentes` | Lista pedidos ativos no balcão (pagamento, entrega ou bebidas) |
| **Balcão** | `POST` | `/api/caixa/pedidos/{id}/entregar` | Avança entrega inteligente (`SERVIDO` / `ENTREGUE`) |
| **Balcão** | `POST` | `/api/caixa/pedidos/{pedidoId}/itens/{itemId}/entregar` | Marca item de `BALCAO` (ex.: bebida) como entregue |
| **Pedidos** | `POST` | `/api/pedidos` | Cria novo pedido (`QR_CODE` ou `MANUAL`) |
| **Pedidos** | `GET` | `/api/pedidos/rastreio/{codigo}` | Consulta status e itens pelo código de acompanhamento |
| **Pedidos** | `POST` | `/api/pedidos/{id}/itens` | Acrescenta itens a um pedido ativo pelo balcão |
| **Pedidos** | `POST` | `/api/pedidos/{id}/pagamentos` | Registra pagamento total ou parcial no pedido |
| **Pedidos** | `PATCH` | `/api/pedidos/{id}/cancelar` | Cancela pedido com devolução automática ao estoque |
| **Cozinha** | `GET` | `/api/cozinha/fila` | Fila de preparo filtrada apenas para itens `COZINHA` |
| **Cozinha** | `PATCH` | `/api/cozinha/pedidos/{pedidoId}/itens/{itemId}` | Atualiza status do item (`PREPARANDO`, `PRONTO`, `CANCELADO`) |
| **Catálogo** | `GET / POST / PUT / DELETE` | `/api/produtos` | CRUD de produtos com `destinoPreparo`, estoque e soft delete |

## 🗄️ Estratégia de Banco de Dados (PostgreSQL no Railway)
- Para manter compatibilidade direta com instâncias gerenciadas recentes de PostgreSQL no Railway, o Flyway foi desabilitado em produção e a evolução do schema (DDL) é gerida pelo **Hibernate** (`spring.jpa.hibernate.ddl-auto=update`), com valores padrão explícitos nas novas colunas (ex.: `destino_preparo` com default `'COZINHA'`).
- Credenciais, chave JWT e parâmetros de conexão são injetados exclusivamente via variáveis de ambiente (`PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`, entre outras).

## 🚀 Como Executar Localmente
1. Certifique-se de estar na pasta raiz do backend (com **Java 17+** instalado).
2. Compile e baixe as dependências:
```bash
./mvnw clean install
```
3. Inicie a aplicação (usando o perfil padrão de desenvolvimento com H2 em memória):
```bash
./mvnw spring-boot:run
```
4. A API estará acessível em `http://localhost:8080/api/` (e o WebSocket em `ws://localhost:8080/api/ws-filacerta`).