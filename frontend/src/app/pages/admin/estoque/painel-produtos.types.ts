import { DestinoPreparo, Produto } from '../../../core/models/produto.model';

export interface CategoriaItem {
  id: number;
  nome: string;
}

export interface ProdutoFormPayload {
  nome: string;
  descricao: string;
  preco: number | null;
  categoriaId: number | null;
  tempoPreparoMinutos: number;
  destinoPreparo: DestinoPreparo;
  disponivel: boolean;
  quantidadeDisponivel: number | null;
  versao?: number;
}

export interface EventoSalvarCategoria {
  id: number | null;
  nome: string;
}

export function extrairCategoriaId(produto: Produto): number | null {
  if (typeof produto.categoria === 'object' && produto.categoria?.id != null) {
    return Number(produto.categoria.id);
  }
  if (produto.categoriaId != null) {
    return Number(produto.categoriaId);
  }
  return null;
}

export function extrairNomeCategoria(produto: Produto): string {
  if (typeof produto.categoria === 'string') {
    return produto.categoria;
  }
  return produto.categoria?.nome ?? '';
}
