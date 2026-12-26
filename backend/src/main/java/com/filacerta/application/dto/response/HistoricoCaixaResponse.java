package com.filacerta.application.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record HistoricoCaixaResponse(
        LocalDate dataInicio,
        LocalDate dataFim,
        int totalTurnos,
        BigDecimal faturamentoPeriodo,
        BigDecimal totalPixPeriodo,
        BigDecimal totalCartaoPeriodo,
        BigDecimal totalDinheiroPeriodo,
        int totalPedidosPeriodo,
        int totalCanceladosPeriodo,
        BigDecimal ticketMedioPeriodo,
        List<CaixaHistoricoItemResponse> turnos) {
}