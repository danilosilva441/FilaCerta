import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FilaCozinhaResponse } from '../../../../core/models/cozinha.model';
import {
  EventoCancelarItem,
  EventoMarcarItem,
  ItemCozinha,
  obterPedidoId,
} from '../../fila-cozinha.types';

@Component({
  selector: 'app-cozinha-pedido-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cozinha-pedido-card.html',
  styleUrl: './cozinha-pedido-card.css'
})
export class CozinhaPedidoCardComponent {
  readonly pedido = input.required<FilaCozinhaResponse>();
  readonly variante = input<'PREPARANDO' | 'PRONTO'>('PREPARANDO');

  readonly marcarItem = output<EventoMarcarItem>();
  readonly cancelarItem = output<EventoCancelarItem>();
  readonly cancelarPedido = output<number>();

  pedidoId(): number {
    return obterPedidoId(this.pedido());
  }

  aoMarcarItem(item: ItemCozinha): void {
    if (item.status === 'PRONTO') return;
    this.marcarItem.emit({
      pedidoId: this.pedidoId(),
      itemId: item.itemId,
      statusAtual: item.status,
    });
  }

  aoCancelarItem(item: ItemCozinha): void {
    this.cancelarItem.emit({
      pedidoId: this.pedidoId(),
      item,
    });
  }

  classeItem(status: string): string {
    if (status === 'PRONTO') {
      return 'bg-success-light border-success/40 opacity-75 cursor-default';
    }
    if (status === 'PREPARANDO') {
      return 'bg-warning-light border-warning/40 active:scale-[0.98]';
    }
    return 'bg-white border-gray-200 hover:bg-gray-50 active:scale-[0.98]';
  }

  classeCheck(status: string): string {
    if (status === 'PRONTO') return 'border-success bg-success text-white';
    if (status === 'PREPARANDO') return 'border-warning bg-warning/15 text-warning animate-pulse';
    return 'border-gray-300';
  }
}
