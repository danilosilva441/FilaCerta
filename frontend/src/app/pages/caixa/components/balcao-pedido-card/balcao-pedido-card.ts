import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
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
  readonly agoraMs = input.required<number>();

  readonly receberPagamento = output<PedidoResponse>();
  readonly adicionarItens = output<PedidoResponse>();
  readonly avancarFluxo = output<number>();
  readonly cancelar = output<number>();

  readonly itensExpandidos = signal<boolean>(false);

  readonly entregandoItemId = input<number | null>(null);
  readonly entregarItemBalcao = output<{ pedidoId: number; itemId: number }>();

  readonly itensBalcaoPendentes = computed(() =>
    (this.pedido().itens ?? []).filter(
      (i) => i.destinoPreparo === 'BALCAO' && i.status !== 'CANCELADO' && i.status !== 'ENTREGUE',
    ),
  );

  readonly totalUnidades = computed(() =>
    (this.pedido().itens ?? [])
      .filter((i) => i.status !== 'CANCELADO')
      .reduce((acc, i) => acc + i.quantidade, 0),
  );

  readonly tempoEspera = computed<{
    texto: string;
    nivel: 'NORMAL' | 'ATENCAO' | 'ALERTA';
  } | null>(() => {
    const raw = this.pedido().dataHoraPedido;
    if (!raw) return null;

    const inicio = new Date(raw).getTime();
    if (Number.isNaN(inicio)) return null;

    const min = Math.max(0, Math.floor((this.agoraMs() - inicio) / 60_000));
    const texto = min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min} min`;
    const nivel = min >= 25 ? 'ALERTA' : min >= 15 ? 'ATENCAO' : 'NORMAL';

    return { texto, nivel };
  });

  readonly formaPagamento = computed<FormaPagamento>(() => {
    const p = this.pedido();
    const bruto = (p.formaPagamento || p.metodoPagamento || 'NAO_INFORMADO').toUpperCase();
    if (bruto === 'PIX') return 'PIX';
    if (bruto.includes('CARTAO')) return 'CARTAO';
    if (bruto === 'DINHEIRO') return 'DINHEIRO';
    return 'NAO_INFORMADO';
  });
}
