package com.filacerta.infrastructure.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.filacerta.domain.entity.PushSubscription;

public interface PushSubscriptionRepository extends JpaRepository<PushSubscription, Long> {

    Optional<PushSubscription> findByCodigoAcompanhamentoAndEndpoint(String codigoAcompanhamento, String endpoint);

    List<PushSubscription> findByCodigoAcompanhamento(String codigoAcompanhamento);

    void deleteByCodigoAcompanhamento(String codigoAcompanhamento);

    void deleteByCodigoAcompanhamentoAndEndpoint(String codigoAcompanhamento, String endpoint);
}