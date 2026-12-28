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
import { debounceTime } from 'rxjs';

import { FilaCozinhaResponse } from '../../core/models/cozinha.model';
import { AudioService } from '../../core/services/audio.service';
import { CozinhaService } from '../../core/services/cozinha.service';
import { ModalService } from '../../core/services/modal.service';
import { NotificationService } from '../../core/services/notification.service';
import { PedidoService } from '../../core/services/pedido.service';
import { WebsocketService } from '../../core/services/websocket.service';

import { CozinhaHeaderComponent } from './components/cozinha-header/cozinha-header';
import { CozinhaPedidoCardComponent } from './components/cozinha-pedido-card/cozinha-pedido-card';
import { CozinhaPedidoCompactoCardComponent } from './components/cozinha-pedido-compacto-card/cozinha-pedido-compacto-card';
import { ModalQrCodeComponent } from './components/modal-qrcode/modal-qrcode';
import {
  AbaCozinha,
  EventoCancelarItem,
  EventoMarcarItem,
  obterPedidoId,
  StatusItemCozinha,
} from './fila-cozinha.types';

const CHAVE_SOM_COZINHA = 'filacerta_som_cozinha';

@Component({
  selector: 'app-fila-cozinha',
  standalone: true,
  imports: [
    CozinhaHeaderComponent,
    CozinhaPedidoCompactoCardComponent,
    CozinhaPedidoCardComponent,
    ModalQrCodeComponent,
  ],
  templateUrl: './fila-cozinha.html',
  styleUrls: ['./fila-cozinha.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilaCozinhaComponent implements OnInit {
  private readonly cozinhaService = inject(CozinhaService);
  private readonly pedidoService = inject(PedidoService);
  private readonly modalService = inject(ModalService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly audioService = inject(AudioService);
  private readonly notificationService = inject(NotificationService);
  private readonly websocketService = inject(WebsocketService);

  // ====== Estado ======
  readonly filaPedidos = signal<FilaCozinhaResponse[]>([]);
  readonly somAtivado = signal<boolean>(localStorage.getItem(CHAVE_SOM_COZINHA) === 'true');
  readonly abaAtiva = signal<AbaCozinha>('RECEBIDOS');
  readonly exibirModalQrCode = signal<boolean>(false);
  readonly linkCardapio = typeof window !== 'undefined' ? `${window.location.origin}/` : '/';

  // ====== Computed ======
  readonly pedidosRecebidos = computed(() =>
    this.filaPedidos().filter((p) => p.status === 'RECEBIDO' || p.status === 'AGUARDANDO'),
  );
  readonly pedidosEmPreparo = computed(() =>
    this.filaPedidos().filter((p) => p.status === 'PREPARANDO'),
  );
  readonly pedidosProntos = computed(() =>
    this.filaPedidos().filter((p) => p.status === 'PRONTO'),
  );

  private quantidadeAnterior = 0;
  private cargaInicialConcluida = false;

  readonly obterPedidoId = obterPedidoId;

  ngOnInit(): void {
    this.carregarFila();

    this.websocketService.pedidos$
      .pipe(debounceTime(150), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.carregarFila());

    if (this.somAtivado() && typeof window !== 'undefined') {
      const desbloquear = () => void this.audioService.desbloquear();
      window.addEventListener('pointerdown', desbloquear, { once: true });
      this.destroyRef.onDestroy(() => window.removeEventListener('pointerdown', desbloquear));
    }
  }

  // ====== Áudio e Carga ======
  alternarSom(): void {
    const novoEstado = !this.somAtivado();
    this.somAtivado.set(novoEstado);
    localStorage.setItem(CHAVE_SOM_COZINHA, String(novoEstado));
    if (novoEstado) {
      void this.audioService.desbloquear();
    }
  }

  carregarFila(): void {
    this.cozinhaService
      .listarFila()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pedidos) => this.processarFila(pedidos),
        error: () =>
          this.notificationService.erro('Conexão', 'Não foi possível atualizar a fila da cozinha.'),
      });
  }

  // ====== Ações da Chapa ======
  marcarItem(evento: EventoMarcarItem): void {
    const proximo = this.proximoStatus(evento.statusAtual);
    if (!proximo) return;

    this.atualizarItemLocal(evento.pedidoId, evento.itemId, proximo);

    if (proximo === 'PREPARANDO' && this.abaAtiva() === 'RECEBIDOS') {
      this.abaAtiva.set('PREPARANDO');
    }

    this.cozinhaService
      .atualizarStatusItem(evento.pedidoId, evento.itemId, proximo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: (err) => {
          this.notificationService.erro('Ação Bloqueada', this.extrairMensagemErro(err));
          this.carregarFila();
        },
      });
  }

  cancelarItem(evento: EventoCancelarItem): void {
    this.modalService.abrir({
      titulo: 'Cancelar este Lanche?',
      mensagem: `Tem certeza que deseja remover "${evento.item.quantidade}x ${evento.item.nomeProduto}"? O valor será descontado da conta do cliente e o estoque devolvido.`,
      tipo: 'perigo',
      textoConfirmar: 'Sim, remover',
      textoCancelar: 'Voltar',
      onConfirm: () => this.executarCancelamentoItem(evento.pedidoId, evento.item.itemId),
    });
  }

  cancelarPedido(pedidoId: number): void {
    this.modalService.abrir({
      titulo: 'Cancelar pedido?',
      mensagem: 'Ele irá para o arquivo morto e não será cobrado.',
      tipo: 'perigo',
      textoConfirmar: 'Sim, cancelar',
      textoCancelar: 'Voltar',
      onConfirm: () => this.executarCancelamentoPedido(pedidoId),
    });
  }

  // ====== Helpers privados ======
  private processarFila(pedidos: FilaCozinhaResponse[]): void {
    const pedidosLimpos = (pedidos ?? [])
      .map((pedido) => ({
        ...pedido,
        itens: (pedido.itens ?? []).filter((i) => i.status !== 'CANCELADO'),
      }))
      .filter((pedido) => pedido.itens.length > 0);

    const novaQtd = pedidosLimpos.length;
    if (this.cargaInicialConcluida && novaQtd > this.quantidadeAnterior && this.somAtivado()) {
      this.audioService.tocarSino();
    }

    this.cargaInicialConcluida = true;
    this.quantidadeAnterior = novaQtd;
    this.filaPedidos.set(pedidosLimpos);
  }

  private proximoStatus(atual: string): StatusItemCozinha | null {
    if (atual === 'PENDENTE') return 'PREPARANDO';
    if (atual === 'PREPARANDO') return 'PRONTO';
    return null;
  }

  private atualizarItemLocal(pedidoId: number, itemId: number, novoStatus: StatusItemCozinha): void {
    this.filaPedidos.update((fila) =>
      fila.map((pedido) => {
        if (obterPedidoId(pedido) !== pedidoId) return pedido;

        const itensAtualizados = pedido.itens.map((item) =>
          item.itemId === itemId ? { ...item, status: novoStatus } : item,
        );
        const todosProntos = itensAtualizados.every((i) => i.status === 'PRONTO');

        return {
          ...pedido,
          itens: itensAtualizados,
          status: todosProntos ? 'PRONTO' : 'PREPARANDO',
        };
      }),
    );
  }

  private executarCancelamentoItem(pedidoId: number, itemId: number): void {
    this.cozinhaService
      .atualizarStatusItem(pedidoId, itemId, 'CANCELADO')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.notificationService.sucesso('Item Removido', 'Lanche cancelado com sucesso.');
          this.filaPedidos.update((fila) =>
            fila
              .map((pedido) => {
                if (obterPedidoId(pedido) !== pedidoId) return pedido;
                return {
                  ...pedido,
                  itens: pedido.itens.filter((i) => i.itemId !== itemId),
                };
              })
              .filter((pedido) => pedido.itens.length > 0),
          );
        },
        error: () => this.notificationService.erro('Erro', 'Não foi possível cancelar o item.'),
      });
  }

  private executarCancelamentoPedido(pedidoId: number): void {
    this.pedidoService
      .cancelarPedido(pedidoId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.notificationService.sucesso('Cancelado', 'Pedido enviado para o arquivo morto.');
          this.filaPedidos.update((fila) => fila.filter((p) => obterPedidoId(p) !== pedidoId));
        },
        error: () => this.notificationService.erro('Erro', 'Não foi possível cancelar o pedido.'),
      });
  }

  private extrairMensagemErro(err: unknown): string {
    const padrao = 'Não foi possível atualizar o status. Tente novamente.';
    const payload = (err as { error?: unknown })?.error;
    if (!payload) return padrao;

    try {
      const parsed = (typeof payload === 'string' ? JSON.parse(payload) : payload) as {
        mensagem?: string;
        message?: string;
      };
      return parsed?.mensagem || parsed?.message || (typeof payload === 'string' ? payload : padrao);
    } catch {
      return typeof payload === 'string' ? payload : padrao;
    }
  }
}
