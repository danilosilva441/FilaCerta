import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { CategoriaItem, EventoSalvarCategoria } from '../../painel-produtos.types';

@Component({
  selector: 'app-modal-categorias',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './modal-categorias.css',
  templateUrl: './modal-categorias.html',
})
export class ModalCategoriasComponent {
  readonly categorias = input.required<CategoriaItem[]>();
  readonly isProcessando = input<boolean>(false);
  readonly resetTrigger = input<number>(0);

  readonly fechar = output<void>();
  readonly salvar = output<EventoSalvarCategoria>();
  readonly excluir = output<CategoriaItem>();

  readonly categoriaIdEditando = signal<number | null>(null);
  readonly nomeCategoria = signal<string>('');

  constructor() {
    effect(() => {
      if (this.resetTrigger() > 0) {
        this.limparFormulario();
      }
    });
  }

  editar(cat: CategoriaItem): void {
    this.categoriaIdEditando.set(cat.id);
    this.nomeCategoria.set(cat.nome);
  }

  limparFormulario(): void {
    this.categoriaIdEditando.set(null);
    this.nomeCategoria.set('');
  }

  aoSalvar(): void {
    this.salvar.emit({
      id: this.categoriaIdEditando(),
      nome: this.nomeCategoria(),
    });
  }
}
