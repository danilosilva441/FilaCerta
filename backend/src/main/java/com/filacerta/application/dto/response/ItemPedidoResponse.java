package com.filacerta.application.dto.response;

import java.math.BigDecimal;

import com.filacerta.domain.enums.DestinoPreparo;
import com.filacerta.domain.enums.StatusItemPedido;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class ItemPedidoResponse {
    private Long id;
    private Long produtoId;
    private String nomeProduto;
    private Integer quantidade;
    private BigDecimal precoUnitario;
    private StatusItemPedido status;
    private String observacaoItem;
    private DestinoPreparo destinoPreparo;
}