import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { DecimalPipe, NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  CriarPedidoRequest,
  FormaPagamento,
  ItemPedidoRequest,
  PedidoResponse,
} from '../../../../core/models/pedido.model';
import { Produto } from '../../../../core/models/produto.model';

export interface ItemSelecionadoBalcao {
  produto: Produto;
  quantidade: number;
  observacao: string;
}

@Component({
  selector: 'app-modal-lancamento-balcao',
  standalone: true,
  imports: [DecimalPipe, NgClass, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './modal-lancamento-balcao.html'
})

export class ModalLancamentoBalcaoComponent {
  readonly produtos = input.required<Produto[]>();
  readonly carregandoProdutos = input<boolean>(false);
  readonly isProcessando = input<boolean>(false);
  readonly pedidoAlvo = input<PedidoResponse | null>(null);

  readonly fechar = output<void>();
  readonly confirmarNovoPedido = output<CriarPedidoRequest>();
  readonly confirmarAcrescimo = output<ItemPedidoRequest[]>();

  readonly busca = signal<string>('');
  readonly nomeCliente = signal<string>('');
  readonly tipoPedido = signal<'COMER_AQUI' | 'LEVAR'>('COMER_AQUI');
  readonly formaPagamento = signal<FormaPagamento>('NAO_INFORMADO');
  readonly jaPago = signal<boolean>(false);
  readonly itensSelecionados = signal<ItemSelecionadoBalcao[]>([]);

  readonly produtosFiltrados = computed(() => {
    const termo = this.busca().trim().toLowerCase();
    return this.produtos().filter((p) => {
      if (p.disponivel === false || p.ativo === false) return false;
      if (p.quantidadeDisponivel != null && p.quantidadeDisponivel <= 0) return false;
      if (!termo) return true;
      return p.nome.toLowerCase().includes(termo);
    });
  });

  readonly totalUnidades = computed(() =>
    this.itensSelecionados().reduce((acc, i) => acc + i.quantidade, 0),
  );

  // Prévia visual de exibição (o valor oficial é sempre calculado no backend)
  readonly totalEstimado = computed(() =>
    this.itensSelecionados().reduce((acc, i) => acc + i.produto.preco * i.quantidade, 0),
  );

  readonly podeConfirmar = computed(() => {
    if (this.itensSelecionados().length === 0) return false;
    if (!this.pedidoAlvo() && !this.nomeCliente().trim()) return false;
    return true;
  });

  quantidadeDoProduto(produtoId: number): number {
    return this.itensSelecionados().find((i) => i.produto.id === produtoId)?.quantidade ?? 0;
  }

  alterarQuantidade(produto: Produto, delta: number): void {
    this.itensSelecionados.update((lista) => {
      const idx = lista.findIndex((i) => i.produto.id === produto.id);
      if (idx === -1) {
        if (delta <= 0) return lista;
        return [...lista, { produto, quantidade: delta, observacao: '' }];
      }

      const novaQtd = lista[idx].quantidade + delta;
      if (novaQtd <= 0) {
        return lista.filter((i) => i.produto.id !== produto.id);
      }

      const copia = [...lista];
      copia[idx] = { ...copia[idx], quantidade: novaQtd };
      return copia;
    });
  }

  atualizarObservacao(produtoId: number, observacao: string): void {
    this.itensSelecionados.update((lista) =>
      lista.map((i) => (i.produto.id === produtoId ? { ...i, observacao } : i)),
    );
  }

  selecionarFormaPagamento(forma: FormaPagamento): void {
    this.formaPagamento.set(forma);
    if (forma === 'NAO_INFORMADO') {
      this.jaPago.set(false);
    }
  }

  aoConfirmar(): void {
    if (!this.podeConfirmar()) return;

    const itens: ItemPedidoRequest[] = this.itensSelecionados().map((i) => ({
      produtoId: i.produto.id,
      quantidade: i.quantidade,
      observacaoItem: i.observacao.trim() || undefined,
    }));

    if (this.pedidoAlvo()) {
      this.confirmarAcrescimo.emit(itens);
      return;
    }

    const forma = this.formaPagamento();
    this.confirmarNovoPedido.emit({
      nomeCliente: this.nomeCliente().trim(),
      tipo: this.tipoPedido(),
      origem: 'MANUAL',
      formaPagamento: forma,
      statusPagamento: forma !== 'NAO_INFORMADO' && this.jaPago() ? 'PAGO' : 'AGUARDANDO',
      itens,
    });
  }
}
