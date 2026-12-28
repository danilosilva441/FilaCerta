import { TitleCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CategoriaFiltro } from '../../cardapio.types';

@Component({
  selector: 'app-cardapio-filtros',
  standalone: true,
  imports: [FormsModule, TitleCasePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './cardapio-filtros.css',
  templateUrl: './cardapio-filtros.html',
})
export class CardapioFiltrosComponent {
  readonly termoBusca = input.required<string>();
  readonly categorias = input.required<CategoriaFiltro[]>();
  readonly categoriaSelecionada = input<number | undefined>(undefined);

  readonly termoBuscaChange = output<string>();
  readonly categoriaChange = output<number | undefined>();
}
