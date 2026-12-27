package com.filacerta.domain.enums;

public enum MarcoFila {
    AGUARDANDO,      // Mais de 2 pedidos na frente
    CHEGANDO_PERTO,  // 2 pedidos na frente
    PROXIMO,         // 0 ou 1 pedido na frente (próximo a ir pra chapa)
    NA_CHAPA,        // Em preparo na cozinha
    PRONTO,          // Pronto para retirada
    SO_BALCAO,       // Somente bebidas/itens de balcão (não entra na fila da chapa)
    FINALIZADO       // Servido, entregue ou cancelado
}