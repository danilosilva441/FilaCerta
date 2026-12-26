import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DecimalPipe, NgClass } from '@angular/common';
import { FormaPagamento, PedidoResponse } from '../../../../core/models/pedido.model';

@Component({
  selector: 'app-balcao-pedido-card',
  standalone: true,
  imports: [DecimalPipe, NgClass],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './balcao-pedido-card.html',
})
export class BalcaoPedidoCardComponent {
  readonly pedido = input.required<PedidoResponse>();

  readonly receberPagamento = output<PedidoResponse>();
  readonly avancarFluxo = output<number>();
  readonly cancelar = output<number>();

  readonly formaPagamento = computed<FormaPagamento>(() => {
    const p = this.pedido();
    const bruto = (p.formaPagamento || p.metodoPagamento || 'NAO_INFORMADO').toUpperCase();
    if (bruto === 'PIX') return 'PIX';
    if (bruto.includes('CARTAO')) return 'CARTAO';
    if (bruto === 'DINHEIRO') return 'DINHEIRO';
    return 'NAO_INFORMADO';
  });
}
