import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FilaCozinhaResponse } from '../../../../core/models/cozinha.model';
import { EventoMarcarItem, obterPedidoId } from '../../fila-cozinha.types';

@Component({
  selector: 'app-cozinha-pedido-compacto-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cozinha-pedido-compacto-card.html',
  styleUrl: './cozinha-pedido-compacto-card.css'
})
export class CozinhaPedidoCompactoCardComponent {
  readonly pedido = input.required<FilaCozinhaResponse>();
  readonly iniciarPreparo = output<EventoMarcarItem>();

  aoIniciar(): void {
    const p = this.pedido();
    if (!p.itens.length) return;

    this.iniciarPreparo.emit({
      pedidoId: obterPedidoId(p),
      itemId: p.itens[0].itemId,
      statusAtual: 'PENDENTE',
    });
  }
}
