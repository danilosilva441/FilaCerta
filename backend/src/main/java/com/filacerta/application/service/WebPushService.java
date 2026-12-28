package com.filacerta.application.service;

import java.nio.charset.StandardCharsets;
import java.security.Security;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.apache.http.HttpResponse;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.filacerta.application.dto.request.PushSubscriptionRequest;
import com.filacerta.application.dto.response.FilaInfoResponse;
import com.filacerta.application.dto.response.PushPublicKeyResponse;
import com.filacerta.domain.entity.Pedido;
import com.filacerta.domain.entity.PushSubscription;
import com.filacerta.domain.enums.MarcoFila;
import com.filacerta.domain.enums.StatusPedido;
import com.filacerta.domain.exception.NegocioException;
import com.filacerta.infrastructure.repository.PedidoRepository;
import com.filacerta.infrastructure.repository.PushSubscriptionRepository;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.PushService;
import nl.martijndwars.webpush.Urgency;

@Slf4j
@Service
@RequiredArgsConstructor
public class WebPushService {

    private final PushSubscriptionRepository pushSubscriptionRepository;
    private final PedidoRepository pedidoRepository;
    private final FilaEstimativaService filaEstimativaService;
    private final ObjectMapper objectMapper;

    @Value("${filacerta.push.enabled:true}")
    private boolean pushEnabled;

    @Value("${filacerta.push.public-key:}")
    private String publicKey;

    @Value("${filacerta.push.private-key:}")
    private String privateKey;

    @Value("${filacerta.push.subject:mailto:contato@dssystech.com}")
    private String subject;

    private PushService pushService;
    private boolean ativo = false;

    @PostConstruct
    public void init() {
        if (!pushEnabled || publicKey.isBlank() || privateKey.isBlank()) {
            log.info("Web Push desabilitado (chaves VAPID não configuradas).");
            return;
        }

        try {
            if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) {
                Security.addProvider(new BouncyCastleProvider());
            }
            this.pushService = new PushService(publicKey.trim(), privateKey.trim(), subject.trim());
            this.ativo = true;
            log.info("Web Push (VAPID) inicializado com sucesso.");
        } catch (Exception e) {
            log.error("Falha ao inicializar Web Push (VAPID): {}", e.getMessage());
            this.ativo = false;
        }
    }

    public PushPublicKeyResponse obterChavePublica() {
        return new PushPublicKeyResponse(this.ativo, this.ativo ? this.publicKey.trim() : "");
    }

    @Transactional
    public void registrarInscricao(PushSubscriptionRequest request) {
        if (!this.ativo) {
            return;
        }

        String codigo = request.codigoAcompanhamento().trim().toUpperCase();
        Pedido pedido = pedidoRepository.findByCodigoAcompanhamento(codigo)
                .orElseThrow(() -> new NegocioException("Pedido não encontrado para ativar notificações."));

        if (pedido.getStatus() == StatusPedido.ENTREGUE || pedido.getStatus() == StatusPedido.CANCELADO) {
            return;
        }

        FilaInfoResponse filaAtual = filaEstimativaService.calcularParaPedido(pedido);
        MarcoFila marcoInicial = (filaAtual != null && isMarcoNotificavel(filaAtual.marco()))
                ? filaAtual.marco()
                : null;

        PushSubscription subscription = pushSubscriptionRepository
                .findByCodigoAcompanhamentoAndEndpoint(codigo, request.endpoint())
                .orElseGet(() -> PushSubscription.builder()
                        .codigoAcompanhamento(codigo)
                        .endpoint(request.endpoint())
                        .ultimoMarcoNotificado(marcoInicial)
                        .build());

        subscription.setP256dh(request.p256dh());
        subscription.setAuth(request.auth());
        pushSubscriptionRepository.save(subscription);
    }

    @Transactional
    public void removerInscricao(String codigoAcompanhamento, String endpoint) {
        if (codigoAcompanhamento == null || endpoint == null) {
            return;
        }
        pushSubscriptionRepository.deleteByCodigoAcompanhamentoAndEndpoint(
                codigoAcompanhamento.trim().toUpperCase(), endpoint);
    }

    @Async("pushTaskExecutor")
    @Transactional
    public void notificarMudancasNaFilaAsync() {
        if (!this.ativo) {
            return;
        }

        List<PushSubscription> inscricoes = pushSubscriptionRepository.findAll();
        if (inscricoes.isEmpty()) {
            return;
        }

        Map<String, List<PushSubscription>> porCodigo = inscricoes.stream()
                .collect(Collectors.groupingBy(PushSubscription::getCodigoAcompanhamento));

        for (var entry : porCodigo.entrySet()) {
            String codigo = entry.getKey();
            List<PushSubscription> subsDoPedido = entry.getValue();

            Pedido pedido = pedidoRepository.findByCodigoAcompanhamento(codigo).orElse(null);

            // Limpa inscrições de pedidos já encerrados
            if (pedido == null
                    || pedido.getStatus() == StatusPedido.ENTREGUE
                    || pedido.getStatus() == StatusPedido.CANCELADO) {
                pushSubscriptionRepository.deleteAll(subsDoPedido);
                continue;
            }

            FilaInfoResponse fila = filaEstimativaService.calcularParaPedido(pedido);
            if (fila == null || !isMarcoNotificavel(fila.marco())) {
                continue;
            }

            MarcoFila marcoAtual = fila.marco();

            for (PushSubscription sub : subsDoPedido) {
                if (!deveNotificar(sub.getUltimoMarcoNotificado(), marcoAtual)) {
                    continue;
                }

                boolean enviadoOuValido = enviarNotificacao(sub, pedido, fila);
                if (enviadoOuValido) {
                    sub.setUltimoMarcoNotificado(marcoAtual);
                    pushSubscriptionRepository.save(sub);
                }
            }
        }
    }

    private boolean enviarNotificacao(PushSubscription sub, Pedido pedido, FilaInfoResponse fila) {
        try {
            String titulo = tituloPorMarco(pedido.getNumero(), fila.marco());
            String corpo = corpoPorMarco(fila);

            Map<String, Object> payloadMap = Map.of(
                    "title", titulo,
                    "body", corpo,
                    "tag", "filacerta-pedido-" + sub.getCodigoAcompanhamento(),
                    "url", "/cliente/acompanhamento/" + sub.getCodigoAcompanhamento(),
                    "marco", fila.marco().name());

            byte[] payloadBytes = objectMapper.writeValueAsString(payloadMap).getBytes(StandardCharsets.UTF_8);

            Notification notification = Notification.builder()
                    .endpoint(sub.getEndpoint())
                    .userPublicKey(sub.getP256dh())
                    .userAuth(sub.getAuth())
                    .payload(payloadBytes)
                    .ttl(300) // Expira em 5 min (evita entregar aviso velho se o cliente ficar offline)
                    .urgency(Urgency.HIGH) // Pede entrega imediata ao FCM mesmo com tela apagada
                    .build();

            HttpResponse response = pushService.send(notification);
            int status = response.getStatusLine().getStatusCode();

            if (status == 404 || status == 410) {
                // Assinatura expirada ou revogada pelo navegador
                pushSubscriptionRepository.delete(sub);
                return false;
            }

            if (status >= 200 && status < 300) {
                return true;
            }

            log.warn("Push retornou status HTTP {} para pedido #{}", status, pedido.getNumero());
            return false;
        } catch (Exception e) {
            log.warn("Erro ao enviar Web Push para pedido #{}: {}", pedido.getNumero(), e.getMessage());
            return false;
        }
    }

    private boolean isMarcoNotificavel(MarcoFila marco) {
        return marco == MarcoFila.CHEGANDO_PERTO
                || marco == MarcoFila.PROXIMO
                || marco == MarcoFila.NA_CHAPA
                || marco == MarcoFila.PRONTO;
    }

    private boolean deveNotificar(MarcoFila anterior, MarcoFila atual) {
        if (anterior == null) {
            return true;
        }
        if (anterior == atual) {
            return false;
        }
        // Permite notificar novamente se um pedido PRONTO recebeu acréscimo (voltou pra
        // NA_CHAPA) e ficou PRONTO de novo
        if (anterior == MarcoFila.PRONTO && atual == MarcoFila.NA_CHAPA) {
            return true;
        }
        return ordemMarco(atual) > ordemMarco(anterior);
    }

    private int ordemMarco(MarcoFila marco) {
        return switch (marco) {
            case CHEGANDO_PERTO -> 1;
            case PROXIMO -> 2;
            case NA_CHAPA -> 3;
            case PRONTO -> 4;
            default -> 0;
        };
    }

    private String tituloPorMarco(Integer numero, MarcoFila marco) {
        return switch (marco) {
            case CHEGANDO_PERTO -> "#" + numero + " • Quase sua vez!";
            case PROXIMO -> "#" + numero + " • Você é o próximo!";
            case NA_CHAPA -> "#" + numero + " • Na chapa!";
            case PRONTO -> "#" + numero + " • PRONTO!";
            default -> "Fila Certa • #" + numero;
        };
    }

    private String corpoPorMarco(FilaInfoResponse fila) {
        return switch (fila.marco()) {
            case CHEGANDO_PERTO -> "Faltam só 2 pedidos na sua frente (~"
                    + fila.tempoEstimadoMin() + "–" + fila.tempoEstimadoMax() + " min).";
            case PROXIMO -> "Prepare-se! Seu pedido vai para a chapa em instantes.";
            case NA_CHAPA -> "Seu lanche está sendo preparado agora (~"
                    + fila.tempoEstimadoMin() + "–" + fila.tempoEstimadoMax() + " min).";
            case PRONTO -> "Pode retirar seu pedido no balcão!";
            default -> fila.mensagemFila();
        };
    }
}