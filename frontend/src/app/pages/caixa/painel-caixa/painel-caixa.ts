import {
  Component,
  OnDestroy,
  OnInit,
  ChangeDetectionStrategy,
  inject,
  signal,
  computed,
  DestroyRef,
  ChangeDetectorRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule, DecimalPipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subscription, finalize } from 'rxjs';

import { CaixaDiarioResponse } from '../../../core/models/caixa-diario.model';
import { CaixaService } from '../../../core/services/caixa.service';
import { PedidoService } from '../../../core/services/pedido.service';
import { ModalService } from '../../../core/services/modal.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PedidoResponse, FormaPagamento } from '../../../core/models/pedido.model';
import { WebsocketService } from '../../../core/services/websocket.service';

interface ResumoCaixa {
  faturamentoTotal: number;
  totalPix: number;
  totalCartao: number;
  totalDinheiro: number;
  totalEmGaveta: number;
  valorInicialTroco: number;

  // ---> NOVOS CAMPOS DO BACKEND <---
  totalPedidos: number;
  totalConcluidos: number;
  totalCancelados: number;
  qtdPix: number;
  qtdCartao: number;
  qtdDinheiro: number;
}

type EstadoTela = 'CARREGANDO' | 'FECHADO' | 'ABERTO';
type AbaAtiva = 'BALCAO' | 'FINANCEIRO';

@Component({
  selector: 'app-painel-caixa',
  standalone: true,
  imports: [CommonModule, DecimalPipe, FormsModule, RouterModule],
  templateUrl: './painel-caixa.html',
  styleUrls: ['./painel-caixa.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PainelCaixaComponent implements OnInit, OnDestroy {
  // ====== Injeções ======
  private readonly caixaService = inject(CaixaService);
  private readonly pedidoService = inject(PedidoService);
  private readonly notificationService = inject(NotificationService);
  private readonly modalService = inject(ModalService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly websocketService = inject(WebsocketService);
  private readonly cdr = inject(ChangeDetectorRef);

  // ====== Signals ======
  readonly caixaAtual = signal<CaixaDiarioResponse | null>(null);
  readonly resumoAtual = signal<ResumoCaixa | null>(null);
  readonly resumoFechamento = signal<ResumoCaixa | null>(null);
  readonly estadoTela = signal<EstadoTela>('CARREGANDO');
  readonly abaAtiva = signal<AbaAtiva>('BALCAO'); // Controle das abas
  readonly pedidosBalcao = signal<PedidoResponse[]>([]);
  readonly valorAbertura = signal<number>(0);
  readonly isProcessando = signal<boolean>(false);
  // Controle do modal de recebimento (parcial ou total)
  readonly pedidoParaPagamento = signal<PedidoResponse | null>(null);
  readonly valorPagamentoModal = signal<number>(0);
  readonly formaPagamentoModal = signal<FormaPagamento>('PIX');

  // ====== Computed ======
  readonly isAberto = computed(() => this.estadoTela() === 'ABERTO');
  readonly isPausado = computed(() => this.caixaAtual()?.cozinhaPausada === true);

  // ====== Inscrições do WebSocket ======
  private caixaWsSub?: Subscription;
  private pedidosWsSub?: Subscription;

  // ====== Lifecycle ======
  ngOnInit(): void {
    this.verificarCaixa();

    this.caixaWsSub = this.websocketService.caixa$.subscribe(() => {
      this.verificarCaixa();
    });

    this.pedidosWsSub = this.websocketService.pedidos$.subscribe(() => {
      if (this.isAberto()) {
        this.carregarResumoAtual();
        this.carregarPedidosBalcao();
      }
    });
  }

  ngOnDestroy(): void {
    this.caixaWsSub?.unsubscribe();
    this.pedidosWsSub?.unsubscribe();
  }

  // ====== Caixa ======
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
            this.carregarResumoAtual();
            this.carregarPedidosBalcao();
          } else {
            this.limparEstadoFechado();
          }
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error('Erro ao buscar status do caixa', err);
          this.limparEstadoFechado();
        },
      });
  }

  private limparEstadoFechado(): void {
    this.caixaAtual.set(null);
    this.resumoAtual.set(null);
    this.pedidosBalcao.set([]);
    this.estadoTela.set('FECHADO');
    this.abaAtiva.set('BALCAO'); // Reseta a aba ao fechar o caixa
    this.cdr.detectChanges();
  }

  abrirCaixa(): void {
    const valor = Number(this.valorAbertura()) || 0;

    if (valor < 0) {
      this.notificationService.erro(
        'Valor inválido',
        'O valor de abertura do caixa não pode ser negativo.',
      );
      return;
    }

    if (this.isProcessando()) return;

    this.isProcessando.set(true);

    this.caixaService
      .abrirCaixa({ valorInicial: valor })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isProcessando.set(false)),
      )
      .subscribe({
        next: (caixa) => {
          this.caixaAtual.set(caixa);
          this.estadoTela.set('ABERTO');
          this.carregarResumoAtual();
          this.carregarPedidosBalcao();
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error('Erro ao abrir caixa', err);
          this.notificationService.erro('Erro ao abrir caixa', 'O caixa não pôde ser aberto.');
        },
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
        next: (resumo) => {
          this.resumoFechamento.set(resumo as unknown as ResumoCaixa);
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error('Erro ao fechar caixa', err);
          this.notificationService.erro(
            'Fechamento bloqueado',
            this.extrairMensagemErro(err, 'Não foi possível fechar o caixa.'),
          );
        },
      });
  }

  finalizarTurno(): void {
    this.resumoFechamento.set(null);
    this.limparEstadoFechado();
  }

  // ====== Dados em Tempo Real ======
  carregarResumoAtual(): void {
    const caixa = this.caixaAtual();
    if (!caixa) return;

    this.caixaService
      .obterResumoAtual(caixa.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.resumoAtual.set(data as unknown as ResumoCaixa);
          this.cdr.detectChanges();
        },
        error: (err) => console.error('Erro ao carregar resumo do caixa', err),
      });
  }

  carregarPedidosBalcao(): void {
    if (!this.caixaAtual()) return;

    this.caixaService
      .listarPedidosBalcao()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pedidos) => {
          this.pedidosBalcao.set(pedidos as PedidoResponse[]);
          this.cdr.detectChanges();
        },
        error: (err) => console.error('Erro ao carregar pedidos do balcão', err),
      });
  }

  // ====== Ações de balcão ======
  confirmarPagamento(pedidoId: number): void {
    this.caixaService
      .confirmarPagamento(pedidoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: () =>
          this.notificationService.erro('Erro', 'Não foi possível confirmar o pagamento.'),
      });
  }

  abrirModalPagamento(pedido: PedidoResponse): void {
    const formaAtual = this.obterFormaPagamento(pedido);
    this.pedidoParaPagamento.set(pedido);
    this.valorPagamentoModal.set(pedido.valorPendente);
    this.formaPagamentoModal.set(formaAtual === 'NAO_INFORMADO' ? 'PIX' : formaAtual);
  }

  fecharModalPagamento(): void {
    this.pedidoParaPagamento.set(null);
  }

  confirmarRegistroPagamento(): void {
    const pedido = this.pedidoParaPagamento();
    if (!pedido || this.isProcessando()) return;

    const valor = Number(this.valorPagamentoModal());
    if (!valor || valor <= 0) {
      this.notificationService.erro('Valor inválido', 'Informe um valor maior que zero.');
      return;
    }

    this.isProcessando.set(true);

    this.pedidoService
      .registrarPagamento(pedido.id, {
        valor,
        formaPagamento: this.formaPagamentoModal(),
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isProcessando.set(false)),
      )
      .subscribe({
        next: () => {
          this.notificationService.sucesso(
            'Pagamento registrado',
            `R$ ${valor.toFixed(2)} lançado no caixa.`,
          );
          this.fecharModalPagamento();
          this.carregarPedidosBalcao();
          this.carregarResumoAtual();
        },
        error: (err) => {
          this.notificationService.erro(
            'Pagamento não registrado',
            this.extrairMensagemErro(err, 'Não foi possível registrar o pagamento.'),
          );
        },
      });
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

              // Atualização Otimista: Remove o pedido da tela do caixa instantaneamente!
              this.pedidosBalcao.update((pedidos) => pedidos.filter((p) => p.id !== pedidoId));
            },
            error: (err) => {
              // Tenta ler a mensagem exata de erro que o Spring Boot (Java) enviou
              let mensagemDoBackend = 'Não foi possível cancelar o pedido no momento.';

              if (err.error) {
                try {
                  const erroFormatado =
                    typeof err.error === 'string' ? JSON.parse(err.error) : err.error;
                  if (erroFormatado?.mensagem) {
                    mensagemDoBackend = erroFormatado.mensagem;
                  }
                } catch (e) {
                  console.error('Falha ao ler o erro do backend', e);
                }
              }

              this.notificationService.erro('Ação Negada', mensagemDoBackend);
            },
          });
      },
    });
  }

  // ====== Cozinha ======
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
        next: (caixaAtualizado) => {
          if (caixaAtualizado.cozinhaPausada) {
            this.notificationService.sucesso('Cozinha Pausada!', 'Novos pedidos estão bloqueados.');
          } else {
            this.notificationService.sucesso('Cozinha Aberta!', 'Recebimento de pedidos retomado.');
          }
        },
        error: (err) => {
          console.error('Erro ao alternar pausa da cozinha', err);
          this.notificationService.erro('Erro', 'Não foi possível alterar o status da cozinha.');
        },
      });
  }
  // ============================================================
  // VISIBILIDADE DOS VALORES (Financeiro)
  // true = valores visíveis (padrão) | false = ocultos
  // ============================================================
  valoresVisiveis = signal<boolean>(localStorage.getItem('filacerta_valores_visiveis') !== 'false');

  toggleVisibilidadeValores(): void {
    const novoEstado = !this.valoresVisiveis();
    this.valoresVisiveis.set(novoEstado);
    localStorage.setItem('filacerta_valores_visiveis', String(novoEstado));
  }

  // ============================================================
  // HELPER DE FORMA DE PAGAMENTO (Balcão)
  // ============================================================
  obterFormaPagamento(pedido: PedidoResponse): 'PIX' | 'CARTAO' | 'DINHEIRO' | 'NAO_INFORMADO' {
    const bruto = (
      pedido.formaPagamento ||
      pedido.metodoPagamento ||
      'NAO_INFORMADO'
    ).toUpperCase();

    if (bruto === 'PIX') return 'PIX';
    if (bruto.includes('CARTAO')) return 'CARTAO';
    if (bruto === 'DINHEIRO') return 'DINHEIRO';
    return 'NAO_INFORMADO';
  }
}
