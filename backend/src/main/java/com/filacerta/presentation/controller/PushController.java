package com.filacerta.presentation.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.filacerta.application.dto.request.PushSubscriptionRequest;
import com.filacerta.application.dto.response.PushPublicKeyResponse;
import com.filacerta.application.service.WebPushService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/push")
@Tag(name = "Web Push", description = "Notificações em segundo plano para acompanhamento de pedidos")
@RequiredArgsConstructor
public class PushController {

    private final WebPushService webPushService;

    @GetMapping("/public-key")
    @Operation(summary = "Retorna a chave pública VAPID e se o Web Push está habilitado")
    public ResponseEntity<PushPublicKeyResponse> obterChavePublica() {
        return ResponseEntity.ok(webPushService.obterChavePublica());
    }

    @PostMapping("/subscriptions")
    @Operation(summary = "Registra a inscrição Web Push vinculada ao código de acompanhamento")
    public ResponseEntity<Void> registrar(@RequestBody @Valid PushSubscriptionRequest request) {
        webPushService.registrarInscricao(request);
        return ResponseEntity.ok().build();
    }

    @DeleteMapping("/subscriptions")
    @Operation(summary = "Remove a inscrição Web Push de um pedido")
    public ResponseEntity<Void> remover(
            @RequestParam String codigo,
            @RequestParam String endpoint) {
        webPushService.removerInscricao(codigo, endpoint);
        return ResponseEntity.noContent().build();
    }
}