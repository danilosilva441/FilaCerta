export interface CaixaDiarioResponse {
  id: number;
  data: string;
  horaAbertura: string;
  horaFechamento?: string | null;
  valorInicial: number;
  totalDinheiro: number;
  totalPedidos: number;
  status: 'ABERTO' | 'FECHADO';
  cozinhaPausada?: boolean;
}

export interface AbrirCaixaRequest {
  valorInicial: number;
}

export interface ProdutoMaisVendido {
  nomeProduto: string;
  quantidadeVendida: number;
  valorTotal: number;
}

export interface ResumoCaixa {
  caixaId?: number;
  dataFechamento?: string;
  faturamentoTotal: number;
  totalPix: number;
  totalCartao: number;
  totalDinheiro: number;
  totalEmGaveta: number;
  valorInicialTroco: number;
  quantidadeCancelados?: number;
  valorCancelado?: number;
  totalPedidos: number;
  totalConcluidos: number;
  totalCancelados: number;
  qtdPix: number;
  qtdCartao: number;
  qtdDinheiro: number;
  ticketMedio?: number;
  topProdutos?: ProdutoMaisVendido[];
}

export type ResumoFechamentoResponse = ResumoCaixa;

export interface CaixaHistoricoItem {
  caixaId: number;
  data: string;
  horaAbertura?: string | null;
  horaFechamento?: string | null;
  valorInicialTroco: number;
  totalPix: number;
  totalCartao: number;
  totalDinheiro: number;
  faturamentoTotal: number;
  totalEmGaveta: number;
  totalPedidos: number;
  totalConcluidos: number;
  totalCancelados: number;
}

export interface HistoricoCaixaResponse {
  dataInicio: string;
  dataFim: string;
  totalTurnos: number;
  faturamentoPeriodo: number;
  totalPixPeriodo: number;
  totalCartaoPeriodo: number;
  totalDinheiroPeriodo: number;
  totalPedidosPeriodo: number;
  totalCanceladosPeriodo: number;
  ticketMedioPeriodo: number;
  turnos: CaixaHistoricoItem[];
}
