import { ChangeDetectionStrategy, Component, output } from '@angular/core';

@Component({
  selector: 'app-estoque-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './estoque-header.html',
  styleUrl: './estoque-header.css'
})
export class EstoqueHeaderComponent {
  readonly abrirCategorias = output<void>();
  readonly novoProduto = output<void>();
}
