import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Produto } from '../../../../../core/models/produto.model';
import {
  FormaPagamentoCliente,
  ItemCarrinho,
  TipoPedidoCliente,
} from '../../cardapio.types';

const CATEGORIAS_SEM_OBSERVACAO = new Set(['Bebidas', 'Acompanhamentos', 'Sobremesas']);

@Component({
  selector: 'app-cardapio-carrinho-modal',
  standalone: true,
  imports: [DecimalPipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './cardapio-carrinho-modal.css',
  templateUrl: './cardapio-carrinho-modal.html',
})
export class CardapioCarrinhoModalComponent {
  readonly carrinho = input.required<ItemCarrinho[]>();
  readonly totalItens = input.required<number>();
  readonly total = input.required<number>();
  readonly nomeCliente = input.required<string>();
  readonly tipoPedido = input.required<TipoPedidoCliente>();
  readonly formaPagamento = input.required<FormaPagamentoCliente>();
  readonly isDono = input<boolean>(false);
  readonly jaPago = input<boolean>(false);
  readonly isModoEdicao = input<boolean>(false);
  readonly isModoAcrescimo = input<boolean>(false);
  readonly isProcessando = input<boolean>(false);

  readonly fechar = output<void>();
  readonly adicionarItem = output<Produto>();
  readonly removerItem = output<Produto>();
  readonly observacaoChange = output<{ produtoId: number; observacao: string }>();
  readonly nomeClienteChange = output<string>();
  readonly tipoPedidoChange = output<TipoPedidoCliente>();
  readonly formaPagamentoChange = output<FormaPagamentoCliente>();
  readonly jaPagoChange = output<boolean>();
  readonly confirmar = output<void>();

  readonly etapaAtual = signal<1 | 2>(1);
  readonly tentouEnviar = signal(false);

  private readonly campoNome = viewChild<ElementRef<HTMLInputElement>>('campoNome');

  readonly nomeInvalidoVisivel = computed(
    () => this.tentouEnviar() && this.nomeCliente().trim().length < 2,
  );

  permiteObservacao(produto: Produto): boolean {
    if (produto.destinoPreparo === 'BALCAO') return false;
    const nomeCategoria =
      typeof produto.categoria === 'string' ? produto.categoria : produto.categoria?.nome;
    return !nomeCategoria || !CATEGORIAS_SEM_OBSERVACAO.has(nomeCategoria);
  }

  proximaEtapa(): void {
    if (this.etapaAtual() !== 1) return;
    this.etapaAtual.set(2);

    if (!this.nomeCliente().trim()) {
      setTimeout(() => this.campoNome()?.nativeElement.focus(), 50);
    }
  }

  voltarEtapa(): void {
    if (this.etapaAtual() === 2) {
      this.etapaAtual.set(1);
    }
  }

  aoAlterarNome(valor: string): void {
    this.tentouEnviar.set(false);
    this.nomeClienteChange.emit(valor);
  }

  aoConfirmar(): void {
    if (this.nomeCliente().trim().length < 2) {
      this.tentouEnviar.set(true);
      this.campoNome()?.nativeElement.focus();
      return;
    }
    this.tentouEnviar.set(false);
    this.confirmar.emit();
  }
}
