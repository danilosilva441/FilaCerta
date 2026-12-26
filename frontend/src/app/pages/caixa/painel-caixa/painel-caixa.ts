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
import { PedidoResponse, RegistrarPagamentoRequest } from '../../../core/models/pedido.model';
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

type EstadoTela = 'CARREGANDO' | 'FECHADO' | 'ABERTO';
type AbaAtiva = 'BALCAO' | 'FINANCEIRO' | 'HISTORICO';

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
    CaixaHistoricoComponent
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

  // ====== Computed ======
  readonly isAberto = computed(() => this.estadoTela() === 'ABERTO');
  readonly isPausado = computed(() => this.caixaAtual()?.cozinhaPausada === true);

  // Unifica atualizações de WebSocket para evitar chamadas duplicadas
  private readonly reloadDados$ = new Subject<void>();

  ngOnInit(): void {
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
        next: (pedidos) => this.pedidosBalcao.set(pedidos as PedidoResponse[]),
        error: (err) => console.error('Erro ao carregar pedidos do balcão', err),
      });
  }

  private limparEstadoFechado(): void {
    this.caixaAtual.set(null);
    this.resumoAtual.set(null);
    this.pedidosBalcao.set([]);
    this.estadoTela.set('FECHADO');
    this.abaAtiva.set('BALCAO');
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
}
