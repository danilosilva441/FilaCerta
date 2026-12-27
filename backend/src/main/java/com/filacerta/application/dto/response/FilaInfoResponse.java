package com.filacerta.application.dto.response;

import com.filacerta.domain.enums.MarcoFila;

public record FilaInfoResponse(
        int posicaoNaFila,
        int totalNaFila,
        int pedidosNaFrente,
        int itensPreparoNaFrente,
        int tempoEstimadoMin,
        int tempoEstimadoMax,
        MarcoFila marco,
        String mensagemFila) {
}