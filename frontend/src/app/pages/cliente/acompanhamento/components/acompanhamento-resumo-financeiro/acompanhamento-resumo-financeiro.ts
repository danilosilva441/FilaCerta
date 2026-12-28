import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PedidoResponse } from '../../../../../core/models/pedido.model';

@Component({
  selector: 'app-acompanhamento-resumo-financeiro',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './acompanhamento-resumo-financeiro.html',
  styleUrl: './acompanhamento-resumo-financeiro.css'
})
export class AcompanhamentoResumoFinanceiroComponent {
  readonly pedido = input.required<PedidoResponse>();

  readonly isCancelado = computed(() => this.pedido().status === 'CANCELADO');

  readonly isPagoOuEntregue = computed(() => {
    const p = this.pedido();
    return p.statusPagamento === 'PAGO' || p.status === 'ENTREGUE';
  });

  readonly mostrarParcial = computed(() => {
    const p = this.pedido();
    return !this.isCancelado() && p.status !== 'ENTREGUE' && p.statusPagamento === 'PARCIAL';
  });

  readonly classeContainer = computed(() => {
    if (this.isCancelado()) return 'bg-gray-100 border-gray-300 opacity-70';
    if (this.isPagoOuEntregue()) return 'bg-success-light/40 border-success/40';
    return 'bg-warning-light/40 border-warning/40';
  });
}
