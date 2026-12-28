import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Produto } from '../../../../../core/models/produto.model';

@Component({
  selector: 'app-cardapio-produto-card',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './cardapio-produto-card.css',
  templateUrl: './cardapio-produto-card.html',
})

export class CardapioProdutoCardComponent {
  readonly produto = input.required<Produto>();
  readonly quantidade = input<number>(0);

  readonly adicionar = output<Produto>();
  readonly remover = output<Produto>();

  readonly indisponivel = computed(() => {
    const p = this.produto();
    return !p.disponivel || p.quantidadeDisponivel === 0;
  });
}
