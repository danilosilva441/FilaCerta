import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { ItemPedidoResponse } from '../../../../../core/models/pedido.model';

@Component({
  selector: 'app-acompanhamento-itens-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './acompanhamento-itens-card.html',
  styleUrl: './acompanhamento-itens-card.css'
})
export class AcompanhamentoItensCardComponent {
  readonly itens = input.required<ItemPedidoResponse[]>();
  readonly expandido = signal(true);

  toggle(): void {
    this.expandido.update((aberto) => !aberto);
  }
}
