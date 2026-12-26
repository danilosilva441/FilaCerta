package com.filacerta.application.dto.response;

import java.math.BigDecimal;

public record ProdutoMaisVendidoResponse(
        String nomeProduto,
        long quantidadeVendida,
        BigDecimal valorTotal) {
}