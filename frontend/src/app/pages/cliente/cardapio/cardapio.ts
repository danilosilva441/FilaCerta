import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { debounceTime } from 'rxjs';

import {
  AtualizarPedidoRequest,
  CriarPedidoRequest,
  ItemPedidoRequest,
} from '../../../core/models/pedido.model';
import { Produto } from '../../../core/models/produto.model';
import { AuthService } from '../../../core/services/auth.service';
import { CaixaService } from '../../../core/services/caixa.service';
import { CategoriaService } from '../../../core/services/categoria.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PedidoService } from '../../../core/services/pedido.service';
import { ProdutoService } from '../../../core/services/produto.service';
import { WebsocketService } from '../../../core/services/websocket.service';

import {
  CategoriaFiltro,
  FormaPagamentoCliente,
  ItemCarrinho,
  TipoPedidoCliente,
} from './cardapio.types';
import { CardapioCarrinhoBarComponent } from './components/cardapio-carrinho-bar/cardapio-carrinho-bar';
import { CardapioCarrinhoModalComponent } from './components/cardapio-carrinho-modal/cardapio-carrinho-modal';
import { CardapioFiltrosComponent } from './components/cardapio-filtros/cardapio-filtros';
import { CardapioHeaderComponent } from './components/cardapio-header/cardapio-header';
import { CardapioProdutoCardComponent } from './components/cardapio-produto-card/cardapio-produto-card';

const CHAVE_RASCUNHO = 'filacerta_rascunho_pedido';
const VALIDADE_RASCUNHO_MS = 6 * 60 * 60 * 1000; // 6h

@Component({
  selector: 'app-cardapio',
  standalone: true,
  imports: [
    CardapioHeaderComponent,
    CardapioFiltrosComponent,
    CardapioProdutoCardComponent,
    CardapioCarrinhoBarComponent,
    CardapioCarrinhoModalComponent,
  ],
  templateUrl: './cardapio.html',
  styleUrls: ['./cardapio.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardapioComponent implements OnInit {
  private readonly produtoService = inject(ProdutoService);
  private readonly pedidoService = inject(PedidoService);
  private readonly router = inject(Router);
  private readonly notificationService = inject(NotificationService);
  private readonly authService = inject(AuthService);
  private readonly caixaService = inject(CaixaService);
  private readonly categoriaService = inject(CategoriaService);
  private readonly websocketService = inject(WebsocketService);
  private readonly destroyRef = inject(DestroyRef);

  // ====== Estado do Cardápio ======
  readonly categorias = signal<CategoriaFiltro[]>([{ nome: 'Todos' }]);
  readonly categoriaSelecionada = signal<number | undefined>(undefined);
  readonly produtos = signal<Produto[]>([]);
  readonly carregandoProdutos = signal(true);
  readonly termoBusca = signal('');
  readonly skeletons = [1, 2, 3];

  // ====== Estado do Carrinho & Identificação ======
  readonly carrinho = signal<ItemCarrinho[]>([]);
  readonly isCarrinhoAberto = signal(false);
  readonly nomeCliente = signal('');
  readonly tipoPedido = signal<TipoPedidoCliente>('COMER_AQUI');
  readonly formaPagamento = signal<FormaPagamentoCliente>('PIX');

  // ====== Contexto ======
  readonly isDono = signal(false);
  readonly jaPago = signal(false);
  readonly isModoEdicao = signal(false);
  readonly isModoAcrescimo = signal(false);
  readonly isProcessando = signal(false);
  readonly cozinhaDisponivel = signal(false);

  // ====== Computed ======
  readonly produtosFiltrados = computed(() => {
    const lista = this.produtos();
    const termo = this.normalizar(this.termoBusca());
    if (!termo) return lista;

    return lista.filter(
      (p) =>
        this.normalizar(p.nome).includes(termo) ||
        this.normalizar(p.descricao ?? '').includes(termo),
    );
  });

  readonly quantidadesPorProduto = computed(() => {
    const mapa = new Map<number, number>();
    for (const item of this.carrinho()) {
      mapa.set(item.produto.id, item.quantidade);
    }
    return mapa;
  });

  readonly totalItens = computed(() =>
    this.carrinho().reduce((acc, item) => acc + item.quantidade, 0),
  );

  readonly total = computed(() =>
    this.carrinho().reduce((acc, item) => acc + item.produto.preco * item.quantidade, 0),
  );

  // ====== Ciclo de Vida ======
  ngOnInit(): void {
    const dono = this.authService.isDono();
    this.isDono.set(dono);

    const pedidoAtivo = localStorage.getItem('filacerta_pedido_ativo');

    if (!pedidoAtivo) {
      sessionStorage.removeItem('filacerta_modo_edicao');
      sessionStorage.removeItem('filacerta_modo_acrescimo');
    }

    const modoEdicao = Boolean(sessionStorage.getItem('filacerta_modo_edicao'));
    const modoAcrescimo = Boolean(sessionStorage.getItem('filacerta_modo_acrescimo'));

    this.isModoEdicao.set(modoEdicao);
    this.isModoAcrescimo.set(modoAcrescimo);

    // Cliente com pedido ativo sem intenção de editar/acrescentar → vai acompanhar
    if (pedidoAtivo && !modoEdicao && !modoAcrescimo && !dono) {
      void this.router.navigate(['/cliente/acompanhamento', pedidoAtivo]);
      return;
    }

    // Dono com pedido antigo salvo localmente → limpa em silêncio
    if (dono && pedidoAtivo && !modoEdicao && !modoAcrescimo) {
      localStorage.removeItem('filacerta_pedido_ativo');
    }

    if (pedidoAtivo && modoEdicao) {
      this.carregarCarrinhoParaEdicao(pedidoAtivo);
      this.iniciarMonitoramentoPedido(pedidoAtivo);
    } else if (pedidoAtivo && modoAcrescimo) {
      this.prepararAcrescimo(pedidoAtivo);
      this.iniciarMonitoramentoPedido(pedidoAtivo);
    } else if (!dono) {
      this.restaurarRascunho();
    }

    this.carregarCategorias();
    this.carregarProdutos();
    this.iniciarMonitoramentoCaixa();
  }

  // ====== Filtros ======
  filtrarPorCategoria(id?: number): void {
    if (this.categoriaSelecionada() === id) return;
    this.categoriaSelecionada.set(id);
    this.produtos.set([]);
    this.carregarProdutos();
  }

  // ====== Carrinho ======
  adicionarItem(produto: Produto): void {
    if (!this.cozinhaDisponivel()) {
      this.notificationService.aviso('Cozinha indisponível', 'A cozinha está pausada no momento.');
      return;
    }
    if (!produto.disponivel) {
      this.notificationService.aviso('Pausado', 'Este item não está disponível no momento.');
      return;
    }
    if (produto.quantidadeDisponivel === 0) {
      this.notificationService.aviso('Esgotado', 'Poxa, este item acabou agora mesmo!');
      return;
    }

    const qtdAtual = this.quantidadesPorProduto().get(produto.id) ?? 0;
    if (produto.quantidadeDisponivel != null && qtdAtual >= produto.quantidadeDisponivel) {
      this.notificationService.aviso(
        'Limite Atingido',
        `Temos apenas ${produto.quantidadeDisponivel} unidades disponíveis no momento.`,
      );
      return;
    }

    this.carrinho.update((lista) => {
      const existe = lista.some((i) => i.produto.id === produto.id);
      if (existe) {
        return lista.map((i) =>
          i.produto.id === produto.id ? { ...i, quantidade: i.quantidade + 1 } : i,
        );
      }
      return [...lista, { produto, quantidade: 1, observacao: '' }];
    });

    this.salvarRascunho();
  }

  removerItem(produto: Produto): void {
    this.carrinho.update((lista) =>
      lista
        .map((i) => (i.produto.id === produto.id ? { ...i, quantidade: i.quantidade - 1 } : i))
        .filter((i) => i.quantidade > 0),
    );

    this.salvarRascunho();

    if (this.carrinho().length === 0 && this.isCarrinhoAberto()) {
      this.fecharCarrinho();
    }
  }

  atualizarObservacao(evento: { produtoId: number; observacao: string }): void {
    this.carrinho.update((lista) =>
      lista.map((i) =>
        i.produto.id === evento.produtoId ? { ...i, observacao: evento.observacao } : i,
      ),
    );
    this.salvarRascunho();
  }

  atualizarNomeCliente(nome: string): void {
    this.nomeCliente.set(nome);
    this.salvarRascunho();
  }

  atualizarTipoPedido(tipo: TipoPedidoCliente): void {
    this.tipoPedido.set(tipo);
    this.salvarRascunho();
  }

  abrirCarrinho(): void {
    if (!this.cozinhaDisponivel()) {
      this.notificationService.aviso('Cozinha indisponível', 'A cozinha está pausada no momento.');
      return;
    }
    if (this.totalItens() === 0) {
      this.notificationService.aviso('Carrinho Vazio', 'Adicione itens antes de fechar o pedido.');
      return;
    }
    this.isCarrinhoAberto.set(true);
  }

  fecharCarrinho(): void {
    this.isCarrinhoAberto.set(false);
  }

  // ====== Envio do Pedido ======
  enviarPedido(): void {
    if (this.isProcessando()) return;

    if (!this.cozinhaDisponivel()) {
      this.notificationService.aviso('Cozinha indisponível', 'A cozinha está pausada no momento.');
      return;
    }

    if (this.nomeCliente().trim().length < 2) {
      this.notificationService.aviso(
        'Atenção',
        'Por favor, informe seu nome para chamarmos quando estiver pronto!',
      );
      return;
    }

    if (this.carrinho().length === 0) return;

    this.isProcessando.set(true);

    const itens: ItemPedidoRequest[] = this.carrinho().map((item) => ({
      produtoId: item.produto.id,
      quantidade: item.quantidade,
      observacaoItem: item.observacao.trim() || undefined,
    }));

    const codigoAtivo = localStorage.getItem('filacerta_pedido_ativo');

    // 1. MODO EDIÇÃO (PUT)
    if (this.isModoEdicao() && codigoAtivo) {
      const updateRequest: AtualizarPedidoRequest = { itens };
      this.pedidoService
        .atualizarPedido(codigoAtivo, updateRequest)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (response) => {
            sessionStorage.removeItem('filacerta_modo_edicao');
            this.finalizarEnvio(response.codigoAcompanhamento);
          },
          error: (err) => this.tratarErroBackend(err),
        });
      return;
    }

    // 2. MODO ACRÉSCIMO (POST)
    if (this.isModoAcrescimo() && codigoAtivo) {
      const addRequest: AtualizarPedidoRequest = { itens };
      this.pedidoService
        .adicionarItensAoPedido(codigoAtivo, addRequest)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (response) => {
            sessionStorage.removeItem('filacerta_modo_acrescimo');
            this.finalizarEnvio(response.codigoAcompanhamento);
          },
          error: (err) => this.tratarErroBackend(err),
        });
      return;
    }

    // 3. NOVO PEDIDO (POST)
    const request: CriarPedidoRequest = {
      nomeCliente: this.nomeCliente().trim(),
      tipo: this.tipoPedido(),
      origem: this.isDono() ? 'MANUAL' : 'QR_CODE',
      formaPagamento: this.formaPagamento(),
      statusPagamento: this.isDono() ? (this.jaPago() ? 'PAGO' : 'AGUARDANDO') : 'AGUARDANDO',
      itens,
    };

    this.pedidoService
      .criarPedido(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (response.codigoAcompanhamento && !this.isDono()) {
            localStorage.setItem('filacerta_pedido_ativo', response.codigoAcompanhamento);
          }
          this.finalizarEnvio(response.codigoAcompanhamento);
        },
        error: (err) => this.tratarErroBackend(err),
      });
  }

  // ====== Carregamento de dados e WebSockets ======
  private carregarCategorias(): void {
    this.categoriaService
      .listarTodas()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (dados) => this.categorias.set([{ nome: 'Todos' }, ...dados]),
      });
  }

  private carregarProdutos(): void {
    this.carregandoProdutos.set(true);
    this.produtoService
      .listar(this.categoriaSelecionada())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.produtos.set(data ?? []);
          this.reconciliarCarrinho();
          this.carregandoProdutos.set(false);
        },
        error: () => {
          this.produtos.set([]);
          this.carregandoProdutos.set(false);
        },
      });
  }

  private reconciliarCarrinho(): void {
    if (this.carrinho().length === 0) return;
    const listaAtual = this.produtos();
    this.carrinho.update((itens) =>
      itens.map((item) => {
        const fresco = listaAtual.find((p) => p.id === item.produto.id);
        return fresco ? { ...item, produto: fresco } : item;
      }),
    );
  }

  private carregarCarrinhoParaEdicao(codigo: string): void {
    this.pedidoService
      .acompanharPedido(codigo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pedidoAntigo) => {
          this.nomeCliente.set(pedidoAntigo.nomeCliente);
          this.tipoPedido.set(this.normalizarTipoPedido(pedidoAntigo.tipo));
          this.formaPagamento.set(this.normalizarFormaPagamento(pedidoAntigo.formaPagamento));

          const itensCarregados: ItemCarrinho[] = (pedidoAntigo.itens ?? [])
            .filter((item) => item.status !== 'CANCELADO')
            .map((item) => ({
              produto: {
                id: item.produtoId,
                nome: item.nomeProduto,
                preco: item.precoUnitario,
                disponivel: true,
                descricao: '',
                tempoPreparoMinutos: 0,
                categoriaId: 0,
                destinoPreparo: item.destinoPreparo,
              },
              quantidade: item.quantidade,
              observacao: item.observacaoItem ?? '',
            }));

          this.carrinho.set(itensCarregados);
          this.reconciliarCarrinho();
          this.notificationService.sucesso(
            'Modo Edição',
            'Seu pedido foi carregado. Adicione ou remova itens à vontade!',
          );
        },
        error: () => {
          sessionStorage.removeItem('filacerta_modo_edicao');
          localStorage.removeItem('filacerta_pedido_ativo');
        },
      });
  }

  private prepararAcrescimo(codigo: string): void {
    this.pedidoService
      .acompanharPedido(codigo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pedidoAntigo) => {
          this.nomeCliente.set(pedidoAntigo.nomeCliente);
          this.tipoPedido.set(this.normalizarTipoPedido(pedidoAntigo.tipo));
          this.formaPagamento.set(this.normalizarFormaPagamento(pedidoAntigo.formaPagamento));
          this.notificationService.sucesso(
            'Conta Aberta',
            'Escolha o que deseja adicionar à sua mesa!',
          );
        },
        error: () => {
          sessionStorage.removeItem('filacerta_modo_acrescimo');
          localStorage.removeItem('filacerta_pedido_ativo');
          void this.router.navigate(['/']);
        },
      });
  }

  private iniciarMonitoramentoCaixa(): void {
    this.atualizarStatusCaixa();
    this.websocketService.caixa$
      .pipe(debounceTime(150), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.atualizarStatusCaixa());
  }

  private atualizarStatusCaixa(): void {
    this.caixaService
      .buscarCaixaAtual()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (caixa) => {
          const disponivel =
            this.authService.isDono() ||
            (Boolean(caixa) && caixa?.status === 'ABERTO' && caixa.cozinhaPausada !== true);

          this.cozinhaDisponivel.set(disponivel);

          if (!disponivel && this.carrinho().length > 0) {
            this.carrinho.set([]);
            this.isCarrinhoAberto.set(false);
            this.limparRascunho();
            this.notificationService.aviso(
              'Cozinha indisponível',
              'A cozinha foi pausada ou o caixa foi encerrado. Seu carrinho foi limpo.',
            );
          }

          if (!disponivel) {
            void this.router.navigate(['/']);
          }
        },
      });
  }

  private iniciarMonitoramentoPedido(codigo: string): void {
    this.websocketService.pedidos$
      .pipe(debounceTime(150), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.pedidoService
          .acompanharPedido(codigo)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (pedidoAtualizado) => {
              if (this.isModoEdicao() && pedidoAtualizado.status !== 'RECEBIDO') {
                this.notificationService.aviso(
                  'Edição Encerrada',
                  'O status do seu pedido mudou na cozinha. Não é mais possível editar.',
                );
                sessionStorage.removeItem('filacerta_modo_edicao');
                void this.router.navigate(['/cliente/acompanhamento', codigo]);
              }

              if (
                this.isModoAcrescimo() &&
                (pedidoAtualizado.status === 'ENTREGUE' || pedidoAtualizado.status === 'CANCELADO')
              ) {
                this.notificationService.aviso(
                  'Conta Encerrada',
                  'Esta conta já foi finalizada pelo caixa.',
                );
                sessionStorage.removeItem('filacerta_modo_acrescimo');
                void this.router.navigate(['/cliente/acompanhamento', codigo]);
              }
            },
            error: (err) => {
              if (err.status === 404 || err.status === 400 || err.status === 500) {
                sessionStorage.removeItem('filacerta_modo_edicao');
                sessionStorage.removeItem('filacerta_modo_acrescimo');
                localStorage.removeItem('filacerta_pedido_ativo');
                void this.router.navigate(['/']);
              }
            },
          });
      });
  }

  private finalizarEnvio(codigoAcompanhamento: string): void {
    this.carrinho.set([]);
    this.nomeCliente.set('');
    this.isProcessando.set(false);
    this.isCarrinhoAberto.set(false);
    this.limparRascunho();

    if (this.authService.isLogado()) {
      void this.router.navigate(['/cozinha/painel']);
    } else {
      void this.router.navigate(['/cliente/acompanhamento', codigoAcompanhamento]);
    }
  }

  private tratarErroBackend(err: unknown): void {
    let mensagem = 'O pedido não pôde ser enviado. Tente novamente.';
    let titulo = 'Erro no Pedido';

    const payloadBruto = (err as { error?: unknown })?.error;
    if (payloadBruto) {
      try {
        const formatado = (
          typeof payloadBruto === 'string' ? JSON.parse(payloadBruto) : payloadBruto
        ) as { mensagem?: string; erro?: string };
        if (formatado?.mensagem) mensagem = formatado.mensagem;
        if (formatado?.erro) titulo = formatado.erro;
      } catch {
        /* mantém mensagem padrão */
      }
    }

    this.notificationService.erro(titulo, mensagem);
    this.isProcessando.set(false);

    const codigoAtivo = localStorage.getItem('filacerta_pedido_ativo');
    if (sessionStorage.getItem('filacerta_modo_edicao') && codigoAtivo) {
      sessionStorage.removeItem('filacerta_modo_edicao');
      void this.router.navigate(['/cliente/acompanhamento', codigoAtivo]);
    }
  }

  // ====== Rascunho (localStorage) ======
  private salvarRascunho(): void {
    if (this.isDono() || this.isModoEdicao() || this.isModoAcrescimo()) return;

    if (this.carrinho().length === 0 && !this.nomeCliente().trim()) {
      this.limparRascunho();
      return;
    }

    localStorage.setItem(
      CHAVE_RASCUNHO,
      JSON.stringify({
        nomeCliente: this.nomeCliente(),
        tipoPedido: this.tipoPedido(),
        carrinho: this.carrinho(),
        salvoEm: Date.now(),
      }),
    );
  }

  private restaurarRascunho(): void {
    const bruto = localStorage.getItem(CHAVE_RASCUNHO);
    if (!bruto) return;

    try {
      const r = JSON.parse(bruto) as {
        nomeCliente?: string;
        tipoPedido?: string;
        carrinho?: ItemCarrinho[];
        salvoEm?: number;
      };

      if (!r?.salvoEm || Date.now() - r.salvoEm > VALIDADE_RASCUNHO_MS) {
        this.limparRascunho();
        return;
      }

      this.nomeCliente.set(r.nomeCliente ?? '');
      this.tipoPedido.set(this.normalizarTipoPedido(r.tipoPedido));
      this.carrinho.set(Array.isArray(r.carrinho) ? r.carrinho : []);
    } catch {
      this.limparRascunho();
    }
  }

  private limparRascunho(): void {
    localStorage.removeItem(CHAVE_RASCUNHO);
  }

  // ====== Helpers ======
  private normalizar(texto: string): string {
    return (texto ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  private normalizarTipoPedido(tipo?: string): TipoPedidoCliente {
    return tipo === 'LEVAR' ? 'LEVAR' : 'COMER_AQUI';
  }

  private normalizarFormaPagamento(forma?: string): FormaPagamentoCliente {
    if (forma === 'CARTAO' || forma === 'DINHEIRO') return forma;
    return 'PIX';
  }
}
