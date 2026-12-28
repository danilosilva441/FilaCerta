import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { debounceTime } from 'rxjs';

import { MarcoFila, PedidoResponse } from '../../../core/models/pedido.model';
import { AudioService } from '../../../core/services/audio.service';
import { ModalService } from '../../../core/services/modal.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PedidoService } from '../../../core/services/pedido.service';
import { PushNotificationService } from '../../../core/services/push-notification.service';
import { WebsocketService } from '../../../core/services/websocket.service';

import { AcompanhamentoAcoesComponent } from './components/acompanhamento-acoes/acompanhamento-acoes';
import { AcompanhamentoAlertasBannerComponent } from './components/acompanhamento-alertas-banner/acompanhamento-alertas-banner';
import { AcompanhamentoFilaCardComponent } from './components/acompanhamento-fila-card/acompanhamento-fila-card';
import { AcompanhamentoItensCardComponent } from './components/acompanhamento-itens-card/acompanhamento-itens-card';
import { AcompanhamentoResumoFinanceiroComponent } from './components/acompanhamento-resumo-financeiro/acompanhamento-resumo-financeiro';
import { AcompanhamentoStatusHeaderComponent } from './components/acompanhamento-status-header/acompanhamento-status-header';

interface WakeLockSentinelLike {
  released?: boolean;
  release(): Promise<void>;
}

const MENSAGENS: Record<string, string> = {
  RECEBIDO: 'Pedido recebido! Aguardando preparo...',
  PREPARANDO: 'Seu pedido está sendo preparado.',
  PRONTO: 'Seu pedido está PRONTO! Pode retirar.',
  SERVIDO: 'Bom apetite.',
  ENTREGUE: 'Pedido entregue. Bom apetite! Obrigado pela preferência.',
  CANCELADO: 'Pedido cancelado.',
};

const MARCOS_ALERTAVEIS: ReadonlySet<MarcoFila> = new Set([
  'CHEGANDO_PERTO',
  'PROXIMO',
  'NA_CHAPA',
  'PRONTO',
]);

@Component({
  selector: 'app-acompanhamento',
  standalone: true,
  imports: [
    RouterModule,
    AcompanhamentoStatusHeaderComponent,
    AcompanhamentoFilaCardComponent,
    AcompanhamentoAlertasBannerComponent,
    AcompanhamentoItensCardComponent,
    AcompanhamentoResumoFinanceiroComponent,
    AcompanhamentoAcoesComponent,
  ],
  templateUrl: './acompanhamento.html',
  styleUrls: ['./acompanhamento.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AcompanhamentoComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly pedidoService = inject(PedidoService);
  private readonly modalService = inject(ModalService);
  private readonly notificationService = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly audioService = inject(AudioService);
  private readonly websocketService = inject(WebsocketService);
  private readonly router = inject(Router);
  private readonly pushService = inject(PushNotificationService);

  // ====== Signals de estado ======
  readonly pedido = signal<PedidoResponse | null>(null);
  readonly statusMensagem = signal('Carregando pedido...');
  readonly erroRede = signal(false);
  readonly alertasAtivos = this.audioService.audioDesbloqueado;
  readonly telaMantidaAcesa = signal(false);
  readonly pushAtivo = this.pushService.pushAtivo;
  readonly isIosSemPwa = this.pushService.isIosSemPwa();

  // ====== Computed ======
  readonly filaInfo = computed(() => this.pedido()?.filaInfo ?? null);

  readonly mostrarBannerAlertas = computed(() => {
    const status = this.pedido()?.status;
    return (
      status != null &&
      status !== 'PRONTO' &&
      status !== 'SERVIDO' &&
      status !== 'ENTREGUE' &&
      status !== 'CANCELADO'
    );
  });

  // ====== Controle interno ======
  private codigoAcompanhamento: string | null = null;
  private wakeLockSentinel: WakeLockSentinelLike | null = null;
  private cargaInicialConcluida = false;
  private marcosDisparados = new Set<string>();

  private readonly aoMudarVisibilidade = (): void => {
    if (document.visibilityState !== 'visible') return;
    this.carregarPedido();
    if (this.alertasAtivos() && this.mostrarBannerAlertas()) {
      void this.ativarWakeLock();
    }
  };

  ngOnInit(): void {
    const codigo = this.route.snapshot.paramMap.get('codigo');
    if (!codigo) return;

    this.codigoAcompanhamento = codigo;
    this.carregarMarcosDisparados(codigo);
    this.carregarPedido();
    void this.pushService.ativarPushParaPedido(codigo, true);

    this.websocketService.pedidos$
      .pipe(debounceTime(150), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.carregarPedido());

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.aoMudarVisibilidade);
    }
  }

  ngOnDestroy(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.aoMudarVisibilidade);
    }
    void this.liberarWakeLock();
  }

  // ====== Alertas Sonoros + Wake Lock + Push ======
  async ativarAlertas(): Promise<void> {
    const somOk = await this.audioService.desbloquear(true);
    await this.ativarWakeLock();

    let resultadoPush = 'INDISPONIVEL';
    if (this.codigoAcompanhamento) {
      resultadoPush = await this.pushService.ativarPushParaPedido(this.codigoAcompanhamento);
    }

    if (resultadoPush === 'ATIVADO') {
      this.notificationService.sucesso(
        'Alertas e notificações ativados!',
        'Você será avisado mesmo se bloquear a tela. Deixe o volume alto.',
      );
    } else if (somOk) {
      this.notificationService.sucesso(
        'Alertas sonoros ativados!',
        'Deixe o volume alto e a tela aberta para ouvir os avisos da fila.',
      );
    }
  }

  testarSomAlerta(): void {
    this.audioService.tocarAlertaFila('TESTE');
  }

  // ====== Ações do cliente ======
  editarPedido(): void {
    if (this.pedido()?.status !== 'RECEBIDO') {
      this.notificationService.aviso(
        'Atenção',
        'A cozinha já começou a preparar. Não é possível alterar.',
      );
      return;
    }
    sessionStorage.setItem('filacerta_modo_edicao', 'true');
    void this.router.navigate(['/cliente/cardapio']);
  }

  adicionarMaisItens(): void {
    sessionStorage.setItem('filacerta_modo_acrescimo', 'true');
    void this.router.navigate(['/cliente/cardapio']);
  }

  fazerNovoPedido(): void {
    this.limparEstadoLocalPedido();
    sessionStorage.removeItem('filacerta_modo_edicao');
    void this.router.navigate(['/cliente/cardapio']);
  }

  cancelarPedidoPeloCliente(): void {
    const pedido = this.pedido();
    if (!pedido) return;

    this.modalService.abrir({
      titulo: 'Cancelar pedido?',
      mensagem: 'Se a cozinha já começou o preparo, o cancelamento pode não ser aceito.',
      tipo: 'perigo',
      textoConfirmar: 'Sim, cancelar',
      textoCancelar: 'Manter pedido',
      onConfirm: () => this.executarCancelamento(pedido.id),
    });
  }

  // ====== Carregamento e processamento ======
  private carregarPedido(): void {
    if (!this.codigoAcompanhamento) return;

    this.pedidoService
      .acompanharPedido(this.codigoAcompanhamento)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pedido) => {
          const filtrado: PedidoResponse = {
            ...pedido,
            itens: (pedido.itens ?? []).filter((item) => item.status !== 'CANCELADO'),
          };
          this.processarAtualizacao(filtrado);
        },
        error: (err) => {
          if (err.status === 404 || err.status === 400 || err.status === 500) {
            this.limparEstadoLocalPedido();
            this.notificationService.aviso(
              'Atenção',
              'Seu pedido foi finalizado ou não foi encontrado.',
            );
            void this.router.navigate(['/cliente/cardapio']);
          } else {
            this.erroRede.set(true);
            this.statusMensagem.set('Sem conexão. Tentando reconectar...');
          }
        },
      });
  }

  private processarAtualizacao(pedido: PedidoResponse): void {
    const anterior = this.pedido();

    this.erroRede.set(false);
    this.pedido.set(pedido);
    this.statusMensagem.set(MENSAGENS[pedido.status] ?? 'Aguarde...');

    const marcoAtual = pedido.filaInfo?.marco;
    let disparouAlertaMarco = false;

    if (marcoAtual && MARCOS_ALERTAVEIS.has(marcoAtual)) {
      if (!this.cargaInicialConcluida) {
        this.registrarMarcoDisparado(marcoAtual);
      } else if (!this.marcosDisparados.has(marcoAtual)) {
        this.registrarMarcoDisparado(marcoAtual);
        this.dispararAlertaDoMarco(marcoAtual);
        disparouAlertaMarco = true;
      }
    }

    const recebeuPagamentoNovo =
      anterior != null &&
      ((pedido.valorPago ?? 0) > (anterior.valorPago ?? 0) ||
        (anterior.statusPagamento !== 'PAGO' && pedido.statusPagamento === 'PAGO'));

    const ficouServido =
      anterior != null && anterior.status !== 'SERVIDO' && pedido.status === 'SERVIDO';

    if (!disparouAlertaMarco && (recebeuPagamentoNovo || ficouServido)) {
      this.audioService.tocarSino();
    }

    this.cargaInicialConcluida = true;

    if (pedido.status === 'ENTREGUE' || pedido.status === 'CANCELADO') {
      this.limparEstadoLocalPedido();
      void this.liberarWakeLock();
    }
  }

  private executarCancelamento(pedidoId: number): void {
    this.pedidoService
      .cancelarPedido(pedidoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const atual = this.pedido();
          if (atual) {
            this.pedido.set({ ...atual, status: 'CANCELADO' });
            this.statusMensagem.set(MENSAGENS['CANCELADO']);
          }
          this.limparEstadoLocalPedido();
          void this.liberarWakeLock();
          this.notificationService.info('Pedido cancelado', 'Esperamos você na próxima!');
        },
        error: () => {
          this.notificationService.erro(
            'Não foi possível cancelar',
            'A cozinha pode já ter iniciado o preparo.',
          );
        },
      });
  }

  private dispararAlertaDoMarco(marco: MarcoFila): void {
    switch (marco) {
      case 'CHEGANDO_PERTO':
        this.audioService.tocarAlertaFila('CHEGANDO_PERTO');
        this.notificationService.info('Quase sua vez!', 'Faltam apenas 2 pedidos na sua frente.');
        break;
      case 'PROXIMO':
        this.audioService.tocarAlertaFila('PROXIMO');
        this.notificationService.aviso('Você é o próximo!', 'Seu pedido vai para a chapa já já.');
        break;
      case 'NA_CHAPA':
        this.audioService.tocarAlertaFila('NA_CHAPA');
        this.notificationService.info('Na chapa!', 'Seu lanche começou a ser preparado.');
        break;
      case 'PRONTO':
        this.audioService.tocarAlertaFila('PRONTO');
        this.notificationService.sucesso('Pedido PRONTO!', 'Pode retirar no balcão.');
        break;
    }
  }

  private limparEstadoLocalPedido(): void {
    localStorage.removeItem('filacerta_pedido_ativo');
    sessionStorage.removeItem('filacerta_modo_acrescimo');
    if (this.codigoAcompanhamento) {
      sessionStorage.removeItem(`filacerta_marcos_${this.codigoAcompanhamento}`);
    }
  }

  private carregarMarcosDisparados(codigo: string): void {
    try {
      const salvo = sessionStorage.getItem(`filacerta_marcos_${codigo}`);
      this.marcosDisparados = salvo ? new Set(JSON.parse(salvo) as string[]) : new Set();
    } catch {
      this.marcosDisparados = new Set();
    }
  }

  private registrarMarcoDisparado(marco: MarcoFila): void {
    this.marcosDisparados.add(marco);
    if (!this.codigoAcompanhamento) return;
    try {
      sessionStorage.setItem(
        `filacerta_marcos_${this.codigoAcompanhamento}`,
        JSON.stringify(Array.from(this.marcosDisparados)),
      );
    } catch {
      /* ignore */
    }
  }

  private async ativarWakeLock(): Promise<void> {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as Navigator & {
      wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock) return;

    try {
      this.wakeLockSentinel = await nav.wakeLock.request('screen');
      this.telaMantidaAcesa.set(true);
    } catch {
      this.telaMantidaAcesa.set(false);
    }
  }

  private async liberarWakeLock(): Promise<void> {
    if (!this.wakeLockSentinel) return;
    try {
      await this.wakeLockSentinel.release();
    } catch {
      /* ignore */
    } finally {
      this.wakeLockSentinel = null;
      this.telaMantidaAcesa.set(false);
    }
  }
}
