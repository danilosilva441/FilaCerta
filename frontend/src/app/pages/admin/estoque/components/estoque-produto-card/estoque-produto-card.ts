import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { Produto } from '../../../../../core/models/produto.model';
import { extrairNomeCategoria } from '../../painel-produtos.types';

@Component({
  selector: 'app-estoque-produto-card',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './estoque-produto-card.html',
  styleUrl: './estoque-produto-card.css'
})
export class EstoqueProdutoCardComponent {
  readonly produto = input.required<Produto>();

  readonly editar = output<Produto>();
  readonly excluir = output<Produto>();
  readonly alternarDisponibilidade = output<Produto>();

  readonly nomeCategoria = computed(() => extrairNomeCategoria(this.produto()));

  readonly indisponivel = computed(() => {
    const p = this.produto();
    return !p.disponivel || p.quantidadeDisponivel === 0;
  });
}
