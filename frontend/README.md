# 💻 Fila Certa - Aplicação Web (Frontend)

Interface web do **Fila Certa**, projetada para atender dois perfis distintos em tempo real: o **cliente final** (experiência mobile-first via QR Code) e a **operação do restaurante** (painéis de Cozinha, Balcão/Caixa e Estoque otimizados para celular, tablet e desktop).

## 🛠️ Tecnologias e Padrões

- **Framework:** Angular 17+ (Standalone Components, Signals, Control Flow `@if`/`@for`/`@switch`, `ChangeDetectionStrategy.OnPush`)
- **Estilização:** Tailwind CSS (Mobile-first) + CSS modularizado
- **Reatividade e Tempo Real:** RxJS (`debounceTime`, `takeUntilDestroyed`) + WebSockets com STOMP (`@stomp/stompjs`)
- **Formulários:** Reactive Forms e Template-driven Forms com validações nativas
- **Arquitetura Thin Client:** O frontend foca em exibição e experiência de uso; todos os cálculos financeiros, totais, saldos, métricas, controle de estoque e regras de segurança são executados exclusivamente no Backend (Spring Boot / PostgreSQL).

## ✨ Funcionalidades e Destaques Técnicos

### 🎨 Navegação Híbrida (Liquid Glass + Top Bar)

- **Mobile (`< 768px`):** Barra inferior flutuante em estilo **Liquid Glass Notch** com recorte SVG animado, bolinha com `backdrop-filter`, transição de ícones e suporte a `safe-area-inset-bottom`.
- **Desktop (`>= 768px`):** Barra superior fixa (_sticky_) em dark glass com acesso rápido aos módulos e menu dropdown administrativo.

### 🛡️ Segurança, Interceptors, Guards e Build de Produção

- **AuthInterceptor:** Anexa automaticamente as credenciais/Token JWT nas requisições HTTP de saída.
- **AuthGuard & RoleGuard:** Proteção de rotas por autenticação e nível de permissão (`ADMIN` / `DONO`), impedindo acesso indevido às telas administrativas.
- **Console limpo em produção:** Em builds de deploy (`environment.production === true`), logs de debug do STOMP e saídas de `console` são silenciados automaticamente, permanecendo ativos apenas em ambiente local de desenvolvimento.

### 🔄 Tempo Real Resiliente para Tablet (WebSocket + Áudio)

- **WebsocketService (STOMP):** Conexão automática (`ws://` em dev / `wss://` em produção via proxy `/api/ws-filacerta`) com heartbeat de 10s, reconexão automática, monitoramento de eventos `online`/`offline` e ressincronização automática ao retornar para a aba (`visibilitychange`).
- **Indicador de Conexão (`StatusConexaoComponent`):** Badge reutilizável presente na Cozinha e no Balcão exibindo status _Online / Reconectando / Offline_ com botão de atualização manual.
- **Alertas Sonoros (`AudioService`):** Notificações sonoras configuráveis (salvas em `localStorage`) para novos pedidos na Cozinha e pedidos prontos no Balcão.

### 💳 Painel do Caixa e Balcão (Modularizado)

Estruturado em subcomponentes especializados para operação ágil em tablets:

- **Abertura e Fechamento de Turno:** Controle de troco inicial, validação de fechamento e modal de resumo com **Ticket Médio**, **Top 5 produtos mais vendidos** e botão **Copiar resumo para WhatsApp**.
- **Gestão do Balcão:**
  - Filtros rápidos com contadores (**Todos**, **Bebidas**, **Falta Pagar**, **Prontos**, **Na Mesa**).
  - Cards com selo dinâmico de tempo de espera, acordeão expansível de itens e entrega imediata em 1 toque para itens de **Balcão** (ex.: bebidas prontas).
  - Lançamento rápido de **Novo Pedido presencial** (`origem: MANUAL`) e **acréscimo de itens (`+ Item`)** direto pelo balcão.
- **Pagamentos Parciais, Mistos e Troco:** Registro de pagamentos parciais ou totais (PIX, Cartão e Dinheiro) com calculadora de troco integrada e atalhos rápidos de cédulas (`Exato`, `R$ 20`, `R$ 50`, `R$ 100`, `R$ 200`).
- **Financeiro em Tempo Real:** Visão consolidada do turno atual com botão para ocultar/exibir valores sensíveis.
- **Histórico de Caixas Fechados:** Consulta por período (7, 30, 90 dias ou datas personalizadas), resumo consolidado do período e acesso ao fechamento detalhado de cada turno (disponível com o caixa aberto ou fechado).

### 🍳 Painel da Cozinha

- Fluxo em abas (**Novos**, **Na Chapa**, **Prontos**) com checklist por item, cancelamento unitário ou total com devolução automática de estoque e modal de QR Code do cardápio.
- **Roteamento Inteligente:** Recebe exclusivamente itens configurados com destino `COZINHA`, mantendo a chapa livre de bebidas prontas entregues pelo balcão.

### 📦 Estoque, Cardápio e Usuários

- **Estoque e Cardápio (`PainelProdutosComponent`):** CRUD completo de produtos e categorias, busca/filtro reativo, switch instantâneo de disponibilidade, controle de estoque e configuração do **Destino de Preparo** (`Cozinha / Chapa` vs. `Balcão Direto`).
- **Gestão de Usuários:** Criação e controle de contas com seleção de perfil e tratamento padronizado de respostas HTTP do backend.

## 📂 Estrutura de Diretórios

```text
src/
├── environments/                  # Configurações de ambiente (development e produção)
├── main.ts                        # Bootstrap da aplicação e supressão de logs em produção
└── app/
    ├── core/
    │   ├── guards/                # AuthGuard e RoleGuard
    │   ├── interceptors/          # AuthInterceptor e tratamento de requisições
    │   ├── models/                # Contratos TypeScript (Pedido, Produto, CaixaDiario, Cozinha)
    │   └── services/              # Auth, Caixa, Pedido, Produto, Categoria, Cozinha, WebSocket, Audio, Modal, Notification
    ├── shared/
    │   └── components/
    │       ├── navbar/            # Navegação Liquid Glass (mobile) + Top Glass (desktop)
    │       └── status-conexao/    # Indicador de status WebSocket + refresh manual
    └── pages/
        ├── caixa/
        │   ├── painel-caixa/      # Orquestrador do Caixa/Balcão
        │   └── components/        # caixa-abertura, balcao-pedido-card, caixa-financeiro,
        │                          # caixa-historico, modal-pagamento, modal-fechamento, modal-lancamento-balcao
        ├── cozinha/               # Fila da cozinha (Novos, Na Chapa, Prontos, QR Code)
        ├── estoque/               # Gestão de produtos, categorias e destino de preparo
        ├── cliente/               # Cardápio digital e acompanhamento de pedido
        └── usuarios/              # Gestão de contas e permissões
```

## 🚀 Como Executar

### Desenvolvimento Local

1. Certifique-se de que a API (Backend Spring Boot) esteja rodando na porta `8080`.
2. Instale as dependências:

```bash
npm install
```

3. Inicie o servidor de desenvolvimento:

```bash
ng serve
```

4. Acesse a aplicação em `http://localhost:4200`.

### Build de Produção

```bash
npm run build
```

Os arquivos otimizados serão gerados em `dist/` prontos para serem servidos via **Nginx** (proxy reverso redirecionando `/api` e `/api/ws-filacerta` para o backend).
