# 🍔 Fila Certa - Sistema de Autoatendimento e Gestão de Pedidos

O **Fila Certa** é uma plataforma completa (_End-to-End_) para restaurantes, lanchonetes e food-trucks, projetada para eliminar gargalos no atendimento, organizar a produção da chapa em tempo real e oferecer controle financeiro preciso. O cliente faz o pedido pelo smartphone (QR Code) ou presencialmente no balcão, enquanto Cozinha e Caixa operam sincronizados ao vivo sem recarregar a página.

Em produção em: [mikael-lanches.dssystech.com](https://mikael-lanches.dssystech.com) — vitrine arquitetural SaaS da **DS SysTech**.

## 🚀 O Problema que Resolvemos

Estabelecimentos de fast-food sofrem com filas no caixa, erros de anotação, bebidas misturadas na tela da chapa e perda de tempo operacional. O Fila Certa descentraliza o lançamento para o celular do cliente, separa automaticamente o que vai para a **Cozinha** do que sai direto no **Balcão**, e entrega um painel financeiro e operacional otimizado para celular, tablet e desktop.

---

## 🏗️ Arquitetura e Tecnologias

O sistema segue o princípio **Backend Pesado, Frontend Leve (Thin Client)**: todo cálculo financeiro, controle de estoque, roteamento operacional, métricas e segurança acontecem exclusivamente no servidor (fonte única de verdade), enquanto o frontend foca em exibição reativa e UX.

- **Backend:** Java 17 + Spring Boot 3.2 (REST, Spring Security, Spring Data JPA, Spring Retry, WebSocket/STOMP)
- **Frontend:** Angular 17+ (Standalone Components, Signals, `OnPush`, Control Flow `@if`/`@for`) + TailwindCSS
- **Tempo Real:** WebSockets com STOMP (`@stomp/stompjs`) via `/api/ws-filacerta` com heartbeat e reconexão automática
- **Banco de Dados:** PostgreSQL 18+ (Produção via Railway) / H2 em memória (Desenvolvimento)
- **Segurança:** JWT Stateless com Role-Based Access Control (`RBAC` via Enums) e controle de versão de sessão
- **Infraestrutura e Deploy:** Docker (Multi-stage builds) + **Nginx** como Proxy Reverso + Railway App

---

## ✨ Funcionalidades Implementadas

### 📱 Autoatendimento e Operação Presencial

- **Pedido via QR Code ou Balcão (`MANUAL`):** Criação de pedidos pelo cliente ou lançamento rápido presencial no caixa (funcionando mesmo com a cozinha pausada para pedidos online).
- **Edição e Acréscimos em Andamento:** Permite editar pedidos enquanto ainda estão em `RECEBIDO` e acrescentar novos itens (`+ Item`) tanto pelo rastreio quanto pelo balcão, recalculando saldo e pagamento automaticamente.

### 🍳 Roteamento Inteligente (Cozinha vs. Balcão)

- **Separação por Destino de Preparo (`COZINHA` | `BALCAO`):** Produtos de entrega imediata (como refrigerantes e águas) não aparecem na tela da chapa nem disparam o sino da cozinha.
- **Painel da Cozinha:** Organizado em abas (**Novos**, **Na Chapa**, **Prontos**) com priorização de hambúrgueres, checklist por item, cancelamento unitário ou total (com devolução automática de estoque) e modal de QR Code.
- **Baixa Rápida de Bebidas no Balcão:** Pedidos mistos exibem bloco destacado de itens de balcão com entrega em 1 toque; pedidos somente de bebidas já nascem `PRONTO` diretamente no balcão.

### 💳 Caixa, Balcão (Otimizado para Tablet) e Financeiro

- **Gestão Ágil no Balcão:** Filtros rápidos com contadores (**Todos**, **Bebidas**, **Falta Pagar**, **Prontos**, **Na Mesa**), selo de tempo de espera em tempo real, acordeão expansível de itens e fluxo inteligente de entrega (`COMER_AQUI` vs. `LEVAR`).
- **Pagamentos Parciais, Mistos e Troco:** Suporte a múltiplos lançamentos no mesmo pedido (`PIX`, `Cartão`, `Dinheiro`) com controle automático de `AGUARDANDO`, `PARCIAL` e `PAGO`, além de calculadora de troco integrada com atalhos de cédulas.
- **Fechamento e Histórico Analítico:**
  - Trava de fechamento que impede encerrar o turno com pedidos ou pagamentos pendentes.
  - Modo privacidade (ocultar/exibir valores), cálculo de **Ticket Médio**, ranking **Top 5 produtos mais vendidos** e botão **Copiar resumo para WhatsApp**.
  - Histórico consolidado por período (7, 30, 90 dias ou personalizado) utilizando consultas JPQL agregadas em lote (sem problema de N+1).

### 🔄 Tempo Real Resiliente e Experiência Mobile

- **Conexão Monitorada:** Badge _Online / Reconectando / Offline_ na Cozinha e no Balcão com botão de atualização manual e ressincronização automática ao retomar a aba (`visibilitychange`).
- **Alertas Sonoros:** Notificações de áudio configuráveis para novos pedidos na Cozinha e pedidos prontos no Balcão.
- **Interface Adaptativa:** Navegação inferior **Liquid Glass Notch** no mobile e Top Glass no desktop, com supressão automática de logs de console em builds de produção.

### 📦 Estoque, Cardápio e Usuários

- Gestão completa de produtos e categorias com controle de estoque, destino de preparo, pausa rápida de disponibilidade e exclusão lógica (_Soft Delete_) para preservar históricos financeiros.

---

## 🛡️ Diferenciais: Segurança e Anti-Fraude (Enterprise-Grade)

Desenhado com postura defensiva (_Security by Design_) para evitar falhas e fraudes operacionais:

1. **Role-Based Access Control (RBAC) Forte:** Perfis (`ADMIN` e `DONO`) definidos via Enums no banco e injetados no payload do JWT, validados pelo `SecurityFilter` no Backend e `RoleGuard` no Frontend.
2. **Vínculo de Sessão (Device Binding):** Controle por tokens versionados (`versao_token`). Ao alterar credenciais ou iniciar nova sessão controlada, tokens anteriores são invalidados automaticamente.
3. **Proteção contra IDOR:** Rastreio de pedidos feito via código único de 8 caracteres (ex: `8F3A2B19`) em vez de IDs sequenciais previsíveis na URL.
4. **Backend Soberano (Status Lock):** Regras críticas não dependem do cliente. O servidor bloqueia edições/cancelamentos após o início do preparo, impede fechar caixa com pendências e recalcula todos os valores via `BigDecimal`.
5. **Controle de Concorrência:** Numeração sequencial de pedidos por turno protegida por _Optimistic Locking_ (`@Version` + `@Retryable`), evitando colisões em horários de pico.
6. **Isolamento Financeiro:** Separação clara entre a visão operacional do Balcão e a aba Financeira/Histórico (com ocultação rápida de valores em tela).

---

## ⚖️ Conformidade Legal (LGPD)

Alinhado às diretrizes da Lei Geral de Proteção de Dados (Lei nº 13.709/2018):

- **Minimização de Dados (Art. 6º, III):** Exige apenas um "Nome ou Apelido" para identificação visual, sem coleta de CPF, e-mail, telefone ou endereço físico.
- **Finalidade Clara (Art. 6º, I):** O dado recolhido serve exclusivamente para identificação e chamada do pedido na entrega.

---

## 📂 Documentação dos Módulos

- **Backend (API REST):** consulte [`backend/README.md`](./backend/README.md) para detalhes de endpoints, camadas e execução local.
- **Frontend (Web App):** consulte [`frontend/README.md`](./frontend/README.md) para estrutura de componentes, guards e build de produção.

---

## 🗺️ Roadmap e Próximos Passos

### Em desenvolvimento

- [ ] **Fila Dinâmica com Tempo Estimado (ETA) e Alertas Progressivos (`feat/fila-tempo-estimado`):**
  - Cálculo no backend da posição na fila da cozinha, quantidade de lanches na frente e faixa de espera considerando o tempo de preparo e a capacidade simultânea da chapa.
  - Escada de alertas sonoros progressivos no acompanhamento (_2 pedidos na frente → Próximo → Na chapa → Pronto_), Screen Wake Lock e **Web Push (VAPID)** para notificar mesmo com a tela bloqueada.

### Evolução de Produção e Observabilidade

- [ ] **Observabilidade e Health Checks:** Spring Boot Actuator para monitoramento de RAM, CPU e latência.
- [ ] **Circuit Breakers & Rate Limiting:** Proteção contra sobrecarga em dias de pico usando Bucket4j / Resilience4j.
- [ ] **Anonimização Noturna Automatizada (`@Scheduled`):** Limpeza automática de nomes de clientes após 24h.
- [ ] **Relatórios PDF:** Geração automática de comprovantes e relatórios de fechamento de caixa.

---

_Desenvolvido pela **DS SysTech** com foco em eficiência operacional, segurança e experiência do usuário._
