import { ChangeDetectionStrategy, Component, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { DestinoPreparo, Produto } from '../../../../../core/models/produto.model';
import {
  CategoriaItem,
  extrairCategoriaId,
  ProdutoFormPayload,
} from '../../painel-produtos.types';

@Component({
  selector: 'app-modal-produto',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './modal-produto.css',
  templateUrl: './modal-produto.html',
})
export class ModalProdutoComponent implements OnInit {
  readonly produtoEdicao = input<Produto | null>(null);
  readonly categorias = input.required<CategoriaItem[]>();
  readonly isProcessando = input<boolean>(false);

  readonly fechar = output<void>();
  readonly salvar = output<ProdutoFormPayload>();

  readonly form = signal<ProdutoFormPayload>({
    nome: '',
    descricao: '',
    preco: null,
    categoriaId: null,
    tempoPreparoMinutos: 5,
    destinoPreparo: 'COZINHA',
    disponivel: true,
    quantidadeDisponivel: null,
  });

  ngOnInit(): void {
    const prod = this.produtoEdicao();
    if (!prod) return;

    this.form.set({
      nome: prod.nome ?? '',
      descricao: prod.descricao ?? '',
      preco: prod.preco ?? null,
      categoriaId: extrairCategoriaId(prod),
      tempoPreparoMinutos: prod.tempoPreparoMinutos ?? 0,
      destinoPreparo: prod.destinoPreparo ?? 'COZINHA',
      disponivel: prod.disponivel,
      quantidadeDisponivel: prod.quantidadeDisponivel ?? null,
      versao: prod.versao,
    });
  }

  atualizarCampo<K extends keyof ProdutoFormPayload>(campo: K, valor: ProdutoFormPayload[K]): void {
    this.form.update((atual) => ({ ...atual, [campo]: valor }));
  }

  selecionarDestinoPreparo(destino: DestinoPreparo): void {
    this.form.update((atual) => ({
      ...atual,
      destinoPreparo: destino,
      tempoPreparoMinutos: destino === 'BALCAO' ? 0 : atual.tempoPreparoMinutos || 5,
    }));
  }
}
