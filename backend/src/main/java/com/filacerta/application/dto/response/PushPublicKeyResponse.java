package com.filacerta.application.dto.response;

public record PushPublicKeyResponse(
        boolean enabled,
        String publicKey) {
}