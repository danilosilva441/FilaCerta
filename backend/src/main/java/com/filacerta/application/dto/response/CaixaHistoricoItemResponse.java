package com.filacerta.application.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record CaixaHistoricoItemResponse(
        Long caixaId,
        LocalDate data,
        LocalDateTime horaAbertura,
        LocalDateTime horaFechamento,
        BigDecimal valorInicialTroco,
        BigDecimal totalPix,
        BigDecimal totalCartao,
        BigDecimal totalDinheiro,
        BigDecimal faturamentoTotal,
        BigDecimal totalEmGaveta,
        int totalPedidos,
        int totalConcluidos,
        int totalCancelados) {
}