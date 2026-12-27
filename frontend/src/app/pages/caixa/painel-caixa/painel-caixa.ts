import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterModule } from '@angular/router';
import { Subject, debounceTime, finalize } from 'rxjs';

import { CaixaDiarioResponse, ResumoCaixa } from '../../../core/models/caixa-diario.model';
import {
  CriarPedidoRequest,
  ItemPedidoRequest,
  PedidoResponse,
  RegistrarPagamentoRequest,
} from '../../../core/models/pedido.model';
import { Produto } from '../../../core/models/produto.model';
import { ProdutoService } from '../../../core/services/produto.service';
import { ModalLancamentoBalcaoComponent } from '../components/modal-lancamento-balcao/modal-lancamento-balcao';
import { CaixaService } from '../../../core/services/caixa.service';
import { ModalService } from '../../../core/services/modal.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PedidoService } from '../../../core/services/pedido.service';
import { WebsocketService } from '../../../core/services/websocket.service';

import { BalcaoPedidoCardComponent } from '../components/balcao-pedido-card/balcao-pedido-card';
import { CaixaAberturaComponent } from '../components/caixa-abertura/caixa-abertura';
import { CaixaFinanceiroComponent } from '../components/caixa-financeiro/caixa-financeiro';
import { ModalFechamentoComponent } from '../components/modal-fechamento/modal-fechamento';
import { ModalPagamentoComponent } from '../components/modal-pagamento/modal-pagamento';
import { CaixaHistoricoComponent } from '../components/caixa-historico/caixa-historico';

import { AudioService } from '../../../core/services/audio.service';
import { StatusConexaoComponent } from '../../../shared/components/status-conexao/status-conexao';

type EstadoTela = 'CARREGANDO' | 'FECHADO' | 'ABERTO';
type AbaAtiva = 'BALCAO' | 'FINANCEIRO' | 'HISTORICO';
type FiltroBalcao = 'TODOS' | 'BEBIDAS' | 'FALTA_PAGAR' | 'PRONTOS' | 'MESA';

@Component({
  selector: 'app-painel-caixa',
  standalone: true,
  imports: [
    RouterModule,
    CaixaAberturaComponent,
    BalcaoPedidoCardComponent,
    CaixaFinanceiroComponent,
    ModalPagamentoComponent,
    ModalFechamentoComponent,
    CaixaHistoricoComponent,
    ModalLancamentoBalcaoComponent,
    StatusConexaoComponent
  ],
  templateUrl: './painel-caixa.html',
  styleUrls: ['./painel-caixa.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PainelCaixaComponent implements OnInit {
  private readonly caixaService = inject(CaixaService);
  private readonly pedidoService = inject(PedidoService);
  private readonly notificationService = inject(NotificationService);
  private readonly modalService = inject(ModalService);
  private readonly websocketService = inject(WebsocketService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly produtoService = inject(ProdutoService);
  private readonly audioService = inject(AudioService);


  // ====== Estado ======
  readonly caixaAtual = signal<CaixaDiarioResponse | null>(null);
  readonly resumoAtual = signal<ResumoCaixa | null>(null);
  readonly resumoFechamento = signal<ResumoCaixa | null>(null);
  readonly estadoTela = signal<EstadoTela>('CARREGANDO');
  readonly abaAtiva = signal<AbaAtiva>('BALCAO');
  readonly pedidosBalcao = signal<PedidoResponse[]>([]);
  readonly isProcessando = signal<boolean>(false);
  readonly pedidoParaPagamento = signal<PedidoResponse | null>(null);
  readonly mostrandoHistoricoFechado = signal<boolean>(false);
  readonly somAtivado = signal<boolean>(localStorage.getItem('filacerta_som_balcao') === 'true');

  // ====== Computed ======
  readonly isAberto = computed(() => this.estadoTela() === 'ABERTO');
  readonly isPausado = computed(() => this.caixaAtual()?.cozinhaPausada === true);
  readonly entregandoItemId = signal<number | null>(null);

  readonly qtdBebidasPendentes = computed(
    () =>
      this.pedidosBalcao().filter((p) =>
        (p.itens ?? []).some(
          (i) =>
            i.destinoPreparo === 'BALCAO' &&
            i.status !== 'CANCELADO' &&
            i.status !== 'ENTREGUE',
        ),
      ).length,
  );


  // Unifica atualizações de WebSocket para evitar chamadas duplicadas
  private readonly reloadDados$ = new Subject<void>();
  private pedidosProntosConhecidos = new Set<number>();
  private cargaInicialBalcaoConcluida = false;

  ngOnInit(): void {
    const timer = setInterval(() => this.agoraMs.set(Date.now()), 30_000);
    this.destroyRef.onDestroy(() => clearInterval(timer));

    this.verificarCaixa();

    this.reloadDados$
      .pipe(debounceTime(150), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (this.isAberto() && !this.resumoFechamento()) {
          this.carregarResumoAtual();
          this.carregarPedidosBalcao();
        }
      });

    this.websocketService.caixa$
      .pipe(debounceTime(150), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (!this.resumoFechamento()) {
          this.verificarCaixa();
        }
      });

    this.websocketService.pedidos$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reloadDados$.next());

    if (this.somAtivado() && typeof window !== 'undefined') {
      const desbloquearNoPrimeiroToque = () => this.audioService.desbloquear();
      window.addEventListener('pointerdown', desbloquearNoPrimeiroToque, { once: true });
      this.destroyRef.onDestroy(() =>
        window.removeEventListener('pointerdown', desbloquearNoPrimeiroToque),
      );
    }
  }

  // ====== Fluxo do Caixa ======
  verificarCaixa(): void {
    if (this.estadoTela() !== 'ABERTO') {
      this.estadoTela.set('CARREGANDO');
    }

    this.caixaService
      .buscarCaixaAtual()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (caixa) => {
          if (caixa?.status === 'ABERTO') {
            this.caixaAtual.set(caixa);
            this.estadoTela.set('ABERTO');
            this.reloadDados$.next();
          } else {
            this.limparEstadoFechado();
          }
        },
        error: () => this.limparEstadoFechado(),
      });
  }

  abrirCaixa(valorInicial: number): void {
    if (valorInicial < 0) {
      this.notificationService.erro(
        'Valor inválido',
        'O valor de abertura do caixa não pode ser negativo.',
      );
      return;
    }
    if (this.isProcessando()) return;
    this.mostrandoHistoricoFechado.set(false);
    this.isProcessando.set(true);
    this.caixaService
      .abrirCaixa({ valorInicial })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isProcessando.set(false)),
      )
      .subscribe({
        next: (caixa) => {
          this.caixaAtual.set(caixa);
          this.estadoTela.set('ABERTO');
          this.reloadDados$.next();
        },
        error: (err) =>
          this.notificationService.erro(
            'Erro ao abrir caixa',
            this.extrairMensagemErro(err, 'O caixa não pôde ser aberto.'),
          ),
      });
  }

  fecharCaixa(): void {
    if (!this.caixaAtual() || this.isProcessando()) return;

    this.modalService.abrir({
      titulo: 'Fechar o caixa agora?',
      mensagem: 'O turno será encerrado e o resumo final será gerado.',
      tipo: 'perigo',
      textoConfirmar: 'Sim, encerrar turno',
      textoCancelar: 'Voltar',
      onConfirm: () => this.executarFechamento(),
    });
  }

  finalizarTurno(): void {
    this.resumoFechamento.set(null);
    this.limparEstadoFechado();
  }

  pausarCozinha(): void {
    const caixa = this.caixaAtual();
    if (!caixa || this.isProcessando()) return;

    this.isProcessando.set(true);
    this.caixaService
      .alternarPausaCozinha(caixa.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isProcessando.set(false)),
      )
      .subscribe({
        next: (atualizado) => {
          this.caixaAtual.set(atualizado);
          this.notificationService.sucesso(
            atualizado.cozinhaPausada ? 'Cozinha Pausada!' : 'Cozinha Aberta!',
            atualizado.cozinhaPausada
              ? 'Novos pedidos estão bloqueados.'
              : 'Recebimento de pedidos retomado.',
          );
        },
        error: () =>
          this.notificationService.erro('Erro', 'Não foi possível alterar o status da cozinha.'),
      });
  }

  // ====== Ações do Balcão ======
  entregarItemBalcao(evento: { pedidoId: number; itemId: number }): void {
    if (this.entregandoItemId() !== null) return;

    this.entregandoItemId.set(evento.itemId);
    this.caixaService
      .entregarItemBalcao(evento.pedidoId, evento.itemId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.entregandoItemId.set(null)),
      )
      .subscribe({
        next: () => {
          this.notificationService.sucesso(
            'Bebida entregue',
            'Item de balcão marcado como entregue.',
          );
          this.reloadDados$.next();
        },
        error: (err) =>
          this.notificationService.erro(
            'Ação não concluída',
            this.extrairMensagemErro(err, 'Não foi possível entregar o item.'),
          ),
      });
  }

  confirmarRegistroPagamento(request: RegistrarPagamentoRequest): void {
    const pedido = this.pedidoParaPagamento();
    if (!pedido || this.isProcessando()) return;

    if (!request.valor || request.valor <= 0) {
      this.notificationService.erro('Valor inválido', 'Informe um valor maior que zero.');
      return;
    }

    this.isProcessando.set(true);
    this.pedidoService
      .registrarPagamento(pedido.id, request)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isProcessando.set(false)),
      )
      .subscribe({
        next: () => {
          this.notificationService.sucesso(
            'Pagamento registrado',
            `R$ ${request.valor.toFixed(2)} lançado no caixa.`,
          );
          this.pedidoParaPagamento.set(null);
          this.reloadDados$.next();
        },
        error: (err) =>
          this.notificationService.erro(
            'Pagamento não registrado',
            this.extrairMensagemErro(err, 'Não foi possível registrar o pagamento.'),
          ),
      });
  }

  avancarFluxoBalcao(pedidoId: number): void {
    this.caixaService
      .avancarPedido(pedidoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: () => this.notificationService.erro('Erro', 'Não foi possível avançar o pedido.'),
      });
  }

  cancelarPedido(pedidoId: number): void {
    this.modalService.abrir({
      titulo: 'Descartar pedido?',
      mensagem:
        'Os itens serão devolvidos ao estoque e o pedido será cancelado. Esta ação não pode ser desfeita.',
      tipo: 'perigo',
      textoConfirmar: 'Sim, descartar',
      textoCancelar: 'Voltar',
      onConfirm: () => {
        this.pedidoService
          .cancelarPedido(pedidoId)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.notificationService.sucesso('Cancelado', 'O pedido foi descartado com sucesso.');
              this.pedidosBalcao.update((lista) => lista.filter((p) => p.id !== pedidoId));
            },
            error: (err) =>
              this.notificationService.erro(
                'Ação Negada',
                this.extrairMensagemErro(err, 'Não foi possível cancelar o pedido no momento.'),
              ),
          });
      },
    });
  }

  alternarSom(): void {
    const novoEstado = !this.somAtivado();
    this.somAtivado.set(novoEstado);
    localStorage.setItem('filacerta_som_balcao', String(novoEstado));

    if (novoEstado) {
      this.audioService.desbloquear();
      this.notificationService.sucesso(
        'Som ativado no Balcão',
        'Você será avisado quando um pedido ficar pronto.',
      );
    }
  }

  atualizarManual(): void {
    this.verificarCaixa();
  }

  abrirModalNovoPedido(): void {
    this.pedidoParaAcrescimo.set(null);
    this.modalLancamentoAberto.set(true);
    this.carregarProdutosParaBalcao();
  }

  abrirModalAdicionarItens(pedido: PedidoResponse): void {
    this.pedidoParaAcrescimo.set(pedido);
    this.modalLancamentoAberto.set(true);
    this.carregarProdutosParaBalcao();
  }

  fecharModalLancamento(): void {
    this.modalLancamentoAberto.set(false);
    this.pedidoParaAcrescimo.set(null);
  }

  confirmarNovoPedidoBalcao(request: CriarPedidoRequest): void {
    if (this.isProcessando()) return;

    this.isProcessando.set(true);
    this.pedidoService
      .criarPedido(request)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isProcessando.set(false)),
      )
      .subscribe({
        next: (criado) => {
          this.notificationService.sucesso(
            `Pedido #${criado.numero} lançado!`,
            `Enviado para a cozinha (${criado.nomeCliente}).`,
          );
          this.fecharModalLancamento();
          this.reloadDados$.next();
        },
        error: (err) =>
          this.notificationService.erro(
            'Não foi possível lançar o pedido',
            this.extrairMensagemErro(err, 'Verifique o estoque e tente novamente.'),
          ),
      });
  }

  confirmarAcrescimoItens(itens: ItemPedidoRequest[]): void {
    const pedido = this.pedidoParaAcrescimo();
    if (!pedido || this.isProcessando()) return;

    this.isProcessando.set(true);
    this.pedidoService
      .adicionarItensInterno(pedido.id, { itens })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isProcessando.set(false)),
      )
      .subscribe({
        next: () => {
          this.notificationService.sucesso(
            'Itens adicionados',
            `Acréscimo lançado no pedido #${pedido.numero}.`,
          );
          this.fecharModalLancamento();
          this.reloadDados$.next();
        },
        error: (err) =>
          this.notificationService.erro(
            'Acréscimo negado',
            this.extrairMensagemErro(err, 'Não foi possível adicionar os itens.'),
          ),
      });
  }

  private carregarProdutosParaBalcao(): void {
    this.carregandoProdutos.set(true);
    this.produtoService
      .listar()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.carregandoProdutos.set(false)),
      )
      .subscribe({
        next: (lista) => this.produtosDisponiveis.set(lista),
        error: () =>
          this.notificationService.erro('Erro', 'Não foi possível carregar os produtos.'),
      });
  }

  // ====== Helpers privados ======
  private executarFechamento(): void {
    const caixa = this.caixaAtual();
    if (!caixa) return;

    this.isProcessando.set(true);
    this.caixaService
      .fecharCaixa(caixa.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isProcessando.set(false)),
      )
      .subscribe({
        next: (resumo) => this.resumoFechamento.set(resumo as ResumoCaixa),
        error: (err) =>
          this.notificationService.erro(
            'Fechamento bloqueado',
            this.extrairMensagemErro(err, 'Não foi possível fechar o caixa.'),
          ),
      });
  }

  private carregarResumoAtual(): void {
    const caixa = this.caixaAtual();
    if (!caixa) return;

    this.caixaService
      .obterResumoAtual(caixa.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => this.resumoAtual.set(data as ResumoCaixa),
        error: (err) => console.error('Erro ao carregar resumo do caixa', err),
      });
  }

  private carregarPedidosBalcao(): void {
    if (!this.caixaAtual()) return;

    this.caixaService
      .listarPedidosBalcao()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pedidos) => {
          const lista = pedidos as PedidoResponse[];
          const prontosAtuais = lista.filter((p) => p.status === 'PRONTO');

          if (this.cargaInicialBalcaoConcluida && this.somAtivado()) {
            const temNovoPronto = prontosAtuais.some(
              (p) => !this.pedidosProntosConhecidos.has(p.id),
            );
            if (temNovoPronto) {
              this.audioService.tocarSino();
            }
          }

          this.pedidosProntosConhecidos = new Set(prontosAtuais.map((p) => p.id));
          this.cargaInicialBalcaoConcluida = true;
          this.pedidosBalcao.set(lista);
        },
        error: (err) => console.error('Erro ao carregar pedidos do balcão', err),
      });
  }

  private limparEstadoFechado(): void {
    this.caixaAtual.set(null);
    this.resumoAtual.set(null);
    this.pedidosBalcao.set([]);
    this.estadoTela.set('FECHADO');
    this.abaAtiva.set('BALCAO');
    this.pedidosProntosConhecidos.clear();
    this.cargaInicialBalcaoConcluida = false;
  }

  private extrairMensagemErro(err: unknown, fallback: string): string {
    const httpErr = err as { error?: unknown };
    if (!httpErr?.error) return fallback;

    try {
      const corpo = typeof httpErr.error === 'string' ? JSON.parse(httpErr.error) : httpErr.error;
      if (corpo && typeof corpo === 'object') {
        const obj = corpo as { mensagem?: string; message?: string; detail?: string };
        return obj.mensagem || obj.message || obj.detail || fallback;
      }
    } catch {
      if (typeof httpErr.error === 'string' && httpErr.error.trim()) {
        return httpErr.error;
      }
    }
    return fallback;
  }

  // Filtros rápidos + relógio compartilhado de tempo de espera
  readonly filtroBalcao = signal<FiltroBalcao>('TODOS');
  readonly agoraMs = signal<number>(Date.now());

  // Modal de lançamento rápido (+ Novo Pedido / + Item)
  readonly modalLancamentoAberto = signal<boolean>(false);
  readonly pedidoParaAcrescimo = signal<PedidoResponse | null>(null);
  readonly produtosDisponiveis = signal<Produto[]>([]);
  readonly carregandoProdutos = signal<boolean>(false);

  // Contadores e lista filtrada do Balcão
  readonly qtdFaltaPagar = computed(
    () => this.pedidosBalcao().filter((p) => p.statusPagamento !== 'PAGO').length,
  );
  readonly qtdProntos = computed(
    () => this.pedidosBalcao().filter((p) => p.status === 'PRONTO').length,
  );
  readonly qtdMesa = computed(
    () => this.pedidosBalcao().filter((p) => p.tipo === 'COMER_AQUI').length,
  );

  readonly pedidosFiltrados = computed(() => {
    const lista = this.pedidosBalcao();
    switch (this.filtroBalcao()) {
      case 'FALTA_PAGAR':
        return lista.filter((p) => p.statusPagamento !== 'PAGO');
      case 'PRONTOS':
        return lista.filter((p) => p.status === 'PRONTO');
      case 'MESA':
        return lista.filter((p) => p.tipo === 'COMER_AQUI');
      case 'BEBIDAS':
        return lista.filter((p) =>
          (p.itens ?? []).some(
            (i) =>
              i.destinoPreparo === 'BALCAO' &&
              i.status !== 'CANCELADO' &&
              i.status !== 'ENTREGUE',
          ),
        );
      default:
        return lista;
    }
  });
}
