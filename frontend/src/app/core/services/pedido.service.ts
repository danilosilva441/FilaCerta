import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AtualizarPedidoRequest,
  CriarPedidoRequest,
  PedidoResponse,
  RegistrarPagamentoRequest,
} from '../models/pedido.model';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class PedidoService {
  private readonly apiUrl = environment.apiUrl + '/pedidos';

  constructor(private http: HttpClient) { }

  criarPedido(request: CriarPedidoRequest): Observable<PedidoResponse> {
    return this.http.post<PedidoResponse>(this.apiUrl, request);
  }

  // Em vez de buscarPorId, mude para:
  acompanharPedido(codigo: string): Observable<PedidoResponse> {
    return this.http.get<PedidoResponse>(`${this.apiUrl}/rastreio/${codigo}`);
  }

  // Adicione este método junto com os outros (criarPedido, buscarPorId, etc)
  cancelarPedido(pedidoId: number): Observable<void> {
    return this.http.patch<void>(`${this.apiUrl}/${pedidoId}/cancelar`, {});
  }

  atualizarPedido(codigo: string, request: AtualizarPedidoRequest): Observable<PedidoResponse> {
    return this.http.put<PedidoResponse>(`${this.apiUrl}/rastreio/${codigo}`, request);
  }

  adicionarItensAoPedido(
    codigo: string,
    request: AtualizarPedidoRequest,
  ): Observable<PedidoResponse> {
    return this.http.post<PedidoResponse>(`${this.apiUrl}/rastreio/${codigo}/adicionar`, request);
  }

  atualizarStatusItem(pedidoId: number, itemId: number, status: string): Observable<any> {
    return this.http.patch(`${this.apiUrl}/${pedidoId}/itens/${itemId}/status`, { status });
  }

  registrarPagamento(
    pedidoId: number,
    request: RegistrarPagamentoRequest,
  ): Observable<PedidoResponse> {
    return this.http.post<PedidoResponse>(`${this.apiUrl}/${pedidoId}/pagamentos`, request);
  }

  adicionarItensInterno(
    pedidoId: number,
    request: AtualizarPedidoRequest,
  ): Observable<PedidoResponse> {
    return this.http.post<PedidoResponse>(`${this.apiUrl}/${pedidoId}/itens`, request);
  }
}
