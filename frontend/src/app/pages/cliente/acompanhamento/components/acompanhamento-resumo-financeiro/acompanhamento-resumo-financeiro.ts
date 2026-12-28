import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PedidoResponse } from '../../../../../core/models/pedido.model';

type EstadoPagamentoVisual = 'CANCELADO' | 'PAGO' | 'PARCIAL' | 'PENDENTE';

@Component({
  selector: 'app-acompanhamento-resumo-financeiro',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './acompanhamento-resumo-financeiro.html',
  styleUrl: './acompanhamento-resumo-financeiro.css',
})
export class AcompanhamentoResumoFinanceiroComponent {
  readonly pedido = input.required<PedidoResponse>();

  readonly isCancelado = computed(() => this.pedido().status === 'CANCELADO');

  readonly isPagoOuEntregue = computed(() => {
    const p = this.pedido();
    return p.statusPagamento === 'PAGO' || p.status === 'ENTREGUE';
  });

  readonly estadoPagamento = computed<EstadoPagamentoVisual>(() => {
    if (this.isCancelado()) return 'CANCELADO';
    if (this.isPagoOuEntregue()) return 'PAGO';
    if (this.pedido().statusPagamento === 'PARCIAL') return 'PARCIAL';
    return 'PENDENTE';
  });

  readonly mostrarParcial = computed(() => {
    const p = this.pedido();
    return !this.isCancelado() && p.status !== 'ENTREGUE' && p.statusPagamento === 'PARCIAL';
  });

  readonly classeContainer = computed(() => {
    switch (this.estadoPagamento()) {
      case 'CANCELADO':
        return 'bg-gray-50 border-black/[0.08] opacity-70';
      case 'PAGO':
        return 'bg-emerald-50/70 border-emerald-200/80 card-pago-flash';
      default:
        return 'bg-amber-50/60 border-amber-200/70';
    }
  });
}
