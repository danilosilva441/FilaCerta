import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CategoriaItem } from '../../painel-produtos.types';

@Component({
  selector: 'app-estoque-filtros',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './estoque-filtros.css',
  templateUrl: './estoque-filtros.html',
})
export class EstoqueFiltrosComponent {
  readonly termoPesquisa = input.required<string>();
  readonly categoriaSelecionada = input<number | null>(null);
  readonly categorias = input.required<CategoriaItem[]>();

  readonly termoPesquisaChange = output<string>();
  readonly categoriaSelecionadaChange = output<number | null>();
}
