import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-cardapio-carrinho-bar',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cardapio-carrinho-bar.html',
  styleUrl: './cardapio-carrinho-bar.css',
})
export class CardapioCarrinhoBarComponent {
  readonly totalItens = input.required<number>();
  readonly total = input.required<number>();
  readonly comNavbar = input<boolean>(false);

  readonly abrir = output<void>();
}
