import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AbrirCaixaRequest,
  CaixaDiarioResponse,
  HistoricoCaixaResponse,
  ResumoFechamentoResponse,
} from '../models/caixa-diario.model';
import { PedidoResponse } from '../models/pedido.model';

@Injectable({
  providedIn: 'root',
})
export class CaixaService {
  // Use the unified endpoint from the backend
  private apiUrl = '/api/caixa';

  constructor(private http: HttpClient) { }

  // ==========================================
  // OPERAÇÕES DO CAIXA DIÁRIO (Abertura/Fechamento/Dashboard)
  // ==========================================

  buscarCaixaAtual(): Observable<CaixaDiarioResponse | null> {
    return this.http.get<CaixaDiarioResponse | null>(`${this.apiUrl}/atual`);
  }

  abrirCaixa(request: AbrirCaixaRequest): Observable<CaixaDiarioResponse> {
    return this.http.post<CaixaDiarioResponse>(`${this.apiUrl}/abrir`, request);
  }

  fecharCaixa(id: number): Observable<ResumoFechamentoResponse> {
    return this.http.post<ResumoFechamentoResponse>(`${this.apiUrl}/${id}/fechar`, {});
  }

  obterResumoAtual(id: number): Observable<ResumoFechamentoResponse> {
    return this.http.get<ResumoFechamentoResponse>(`${this.apiUrl}/${id}/resumo-atual`);
  }

  listarHistorico(inicio?: string, fim?: string): Observable<HistoricoCaixaResponse> {
    let params = new HttpParams();
    if (inicio) params = params.set('inicio', inicio);
    if (fim) params = params.set('fim', fim);
    return this.http.get<HistoricoCaixaResponse>(`${this.apiUrl}/historico`, { params });
  }

  // ==========================================
  // OPERAÇÕES DE PEDIDOS E PAGAMENTOS NO BALCÃO
  // ==========================================

  listarPagamentosPendentes(): Observable<PedidoResponse[]> {
    return this.http.get<PedidoResponse[]>(`${this.apiUrl}/pagamentos-pendentes`);
  }

  atualizarPagamento(pedidoId: number, statusPagamento: 'AGUARDANDO' | 'PAGO'): Observable<void> {
    return this.http.patch<void>(`${this.apiUrl}/pedidos/${pedidoId}/pagamento`, {
      statusPagamento,
    });
  }

  finalizarEntrega(pedidoId: number): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/pedidos/${pedidoId}/entregar`, {});
  }

  alternarPausaCozinha(caixaId: number): Observable<CaixaDiarioResponse> {
    return this.http.patch<CaixaDiarioResponse>(`${this.apiUrl}/${caixaId}/pausar-cozinha`, {});
  }

  cancelarPedido(pedidoId: number): Observable<void> {
    return this.http.patch<void>(`${this.apiUrl}/pedidos/${pedidoId}/cancelar`, {});
  }

  listarPedidosBalcao() {
    return this.http.get<PedidoResponse[]>(`${this.apiUrl}/pagamentos-pendentes`);
  }

  confirmarPagamento(pedidoId: number) {
    return this.http.patch(`${this.apiUrl}/pedidos/${pedidoId}/pagamento`, {
      statusPagamento: 'PAGO',
    });
  }

  avancarPedido(pedidoId: number) {
    return this.http.post(`${this.apiUrl}/pedidos/${pedidoId}/entregar`, {});
  }

  cancelarPedidoBalcao(pedidoId: number) {
    return this.http.patch(`${this.apiUrl}/pedidos/${pedidoId}/cancelar`, {});
  }

  entregarItemBalcao(pedidoId: number, itemId: number): Observable<PedidoResponse> {
    return this.http.post<PedidoResponse>(
      `${this.apiUrl}/pedidos/${pedidoId}/itens/${itemId}/entregar`,
      {},
    );
  }
}
