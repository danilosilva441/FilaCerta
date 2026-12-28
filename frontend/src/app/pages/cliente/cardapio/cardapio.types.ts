import { Produto } from '../../../core/models/produto.model';

export type TipoPedidoCliente = 'COMER_AQUI' | 'LEVAR';
export type FormaPagamentoCliente = 'PIX' | 'CARTAO' | 'DINHEIRO';

export interface CategoriaFiltro {
  id?: number;
  nome: string;
}

export interface ItemCarrinho {
  produto: Produto;
  quantidade: number;
  observacao: string;
}
