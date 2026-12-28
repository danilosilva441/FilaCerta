import { FilaCozinhaResponse } from '../../core/models/cozinha.model';

export type StatusItemCozinha = 'PENDENTE' | 'PREPARANDO' | 'PRONTO';
export type AbaCozinha = 'RECEBIDOS' | 'PREPARANDO' | 'PRONTOS';
export type ItemCozinha = FilaCozinhaResponse['itens'][number];

export interface EventoMarcarItem {
  pedidoId: number;
  itemId: number;
  statusAtual: string;
}

export interface EventoCancelarItem {
  pedidoId: number;
  item: ItemCozinha;
}

export function obterPedidoId(pedido: FilaCozinhaResponse): number {
  return pedido.pedidoId || (pedido as FilaCozinhaResponse & { id?: number }).id || 0;
}
