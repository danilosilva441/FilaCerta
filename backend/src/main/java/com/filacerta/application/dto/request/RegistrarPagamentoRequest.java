package com.filacerta.application.dto.request;

import java.math.BigDecimal;

import com.filacerta.domain.enums.FormaPagamento;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

public record RegistrarPagamentoRequest(
    @NotNull(message = "O valor do pagamento é obrigatório.")
    @DecimalMin(value = "0.01", message = "O valor deve ser maior que zero.")
    BigDecimal valor,

    @NotNull(message = "A forma de pagamento é obrigatória.")
    FormaPagamento formaPagamento
) {}
