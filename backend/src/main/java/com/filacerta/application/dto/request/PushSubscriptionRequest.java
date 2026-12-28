package com.filacerta.application.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PushSubscriptionRequest(
        @NotBlank(message = "Código de acompanhamento é obrigatório")
        @Size(max = 20)
        String codigoAcompanhamento,

        @NotBlank(message = "Endpoint é obrigatório")
        @Size(max = 1000)
        String endpoint,

        @NotBlank(message = "Chave p256dh é obrigatória")
        @Size(max = 255)
        String p256dh,

        @NotBlank(message = "Chave auth é obrigatória")
        @Size(max = 255)
        String auth) {
}