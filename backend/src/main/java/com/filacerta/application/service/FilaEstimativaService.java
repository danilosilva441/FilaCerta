package com.filacerta.application.service;

import java.util.Comparator;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.filacerta.application.dto.response.FilaInfoResponse;
import com.filacerta.domain.entity.ItemPedido;
import com.filacerta.domain.entity.Pedido;
import com.filacerta.domain.enums.MarcoFila;
import com.filacerta.domain.enums.StatusItemPedido;
import com.filacerta.domain.enums.StatusPedido;
import com.filacerta.infrastructure.repository.PedidoRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class FilaEstimativaService {

    private final PedidoRepository pedidoRepository;

    @Value("${filacerta.cozinha.capacidade-chapa:4}")
    private int capacidadeChapa;

    @Value("${filacerta.cozinha.tempo-padrao-item-minutos:6}")
    private int tempoPadraoItemMinutos;

    @Transactional(readOnly = true)
    public FilaInfoResponse calcularParaPedido(Pedido pedido) {
        if (pedido == null) {
            return null;
        }

        StatusPedido status = pedido.getStatus();

        if (status == StatusPedido.SERVIDO || status == StatusPedido.ENTREGUE || status == StatusPedido.CANCELADO) {
            return new FilaInfoResponse(0, 0, 0, 0, 0, 0, MarcoFila.FINALIZADO, "");
        }

        // Pedido composto somente por itens de balcão (ex: bebidas prontas)
        if (!pedido.temItensAtivosCozinha()) {
            return new FilaInfoResponse(
                    0, 0, 0, 0, 0, 0,
                    MarcoFila.SO_BALCAO,
                    "Pedido de balcão! Retire ou aguarde entrega imediata.");
        }

        if (status == StatusPedido.PRONTO) {
            return new FilaInfoResponse(
                    0, 0, 0, 0, 0, 0,
                    MarcoFila.PRONTO,
                    "Seu pedido está PRONTO! Pode retirar no balcão.");
        }

        List<Pedido> filaAtiva = pedidoRepository
                .buscarPedidosAtivosComItens(List.of(StatusPedido.RECEBIDO, StatusPedido.PREPARANDO))
                .stream()
                .filter(this::temItensCozinhaPendentes)
                .sorted(Comparator
                        .comparing((Pedido p) -> p.getStatus() == StatusPedido.PREPARANDO, Comparator.reverseOrder())
                        .thenComparing(this::temHamburguer, Comparator.reverseOrder())
                        .thenComparing(Pedido::getDataHoraPedido)
                        .thenComparing(Pedido::getId))
                .toList();

        int totalNaFila = filaAtiva.size();
        int indice = -1;
        for (int i = 0; i < totalNaFila; i++) {
            if (filaAtiva.get(i).getId().equals(pedido.getId())) {
                indice = i;
                break;
            }
        }

        if (indice == -1) {
            // Pedido com todos os itens da cozinha já prontos aguardando transição
            return new FilaInfoResponse(0, totalNaFila, 0, 0, 1, 3, MarcoFila.NA_CHAPA, "Finalizando seu pedido!");
        }

        int capacidade = Math.max(1, capacidadeChapa);

        // Pedido já está na chapa (PREPARANDO)
        if (status == StatusPedido.PREPARANDO) {
            int tempoProprio = calcularMinutosPedido(pedido, capacidade);
            int min = Math.max(1, (int) Math.floor(tempoProprio * 0.75));
            int max = Math.max(min + 2, (int) Math.ceil(tempoProprio * 1.25));
            return new FilaInfoResponse(
                    indice + 1,
                    totalNaFila,
                    0,
                    0,
                    min,
                    max,
                    MarcoFila.NA_CHAPA,
                    "Seu lanche está na chapa agora!");
        }

        // Pedido aguardando (RECEBIDO): soma carga de todos os pedidos na frente
        int pedidosNaFrente = indice;
        int itensPreparoNaFrente = 0;
        int minutosTrabalhoFrente = 0;

        for (int i = 0; i < indice; i++) {
            Pedido naFrente = filaAtiva.get(i);
            for (ItemPedido item : itensCozinhaEmAberto(naFrente)) {
                int qtd = item.getQuantidade() != null ? item.getQuantidade() : 1;
                itensPreparoNaFrente += qtd;
                minutosTrabalhoFrente += qtd * tempoEfetivoItem(item);
            }
        }

        int tempoFrente = (int) Math.ceil(minutosTrabalhoFrente / (double) capacidade);
        int tempoProprio = calcularMinutosPedido(pedido, capacidade);
        int estimadoBase = tempoFrente + tempoProprio;

        int tempoMin = Math.max(2, (int) Math.floor(estimadoBase * 0.85));
        int tempoMax = Math.max(tempoMin + 3, (int) Math.ceil(estimadoBase * 1.20) + pedidosNaFrente);

        MarcoFila marco;
        String mensagem;

        if (pedidosNaFrente == 0) {
            marco = MarcoFila.PROXIMO;
            mensagem = "Você é o próximo! Seu pedido vai para a chapa em instantes.";
        } else if (pedidosNaFrente == 1) {
            marco = MarcoFila.PROXIMO;
            mensagem = "Prepare-se! Falta apenas 1 pedido na sua frente.";
        } else if (pedidosNaFrente == 2) {
            marco = MarcoFila.CHEGANDO_PERTO;
            mensagem = "Quase lá! Faltam só 2 pedidos na sua frente.";
        } else {
            marco = MarcoFila.AGUARDANDO;
            mensagem = "Seu pedido está na fila da cozinha.";
        }

        return new FilaInfoResponse(
                indice + 1,
                totalNaFila,
                pedidosNaFrente,
                itensPreparoNaFrente,
                tempoMin,
                tempoMax,
                marco,
                mensagem);
    }

    private int calcularMinutosPedido(Pedido pedido, int capacidade) {
        List<ItemPedido> abertos = itensCozinhaEmAberto(pedido);
        if (abertos.isEmpty()) {
            return 2;
        }

        int maiorTempoIndividual = 0;
        int minutosTrabalhoTotal = 0;

        for (ItemPedido item : abertos) {
            int qtd = item.getQuantidade() != null ? item.getQuantidade() : 1;
            int tempoUnitario = tempoEfetivoItem(item);
            if (tempoUnitario > maiorTempoIndividual) {
                maiorTempoIndividual = tempoUnitario;
            }
            minutosTrabalhoTotal += qtd * tempoUnitario;
        }

        int porLote = (int) Math.ceil(minutosTrabalhoTotal / (double) capacidade);
        return Math.max(maiorTempoIndividual, porLote);
    }

    private int tempoEfetivoItem(ItemPedido item) {
        int base = (item.getProduto() != null
                && item.getProduto().getTempoPreparoMinutos() != null
                && item.getProduto().getTempoPreparoMinutos() > 0)
                        ? item.getProduto().getTempoPreparoMinutos()
                        : tempoPadraoItemMinutos;

        // Item já na chapa conta metade do tempo restante (mínimo 2 min)
        if (item.getStatus() == StatusItemPedido.PREPARANDO) {
            return Math.max(2, (int) Math.ceil(base / 2.0));
        }
        return base;
    }

    private List<ItemPedido> itensCozinhaEmAberto(Pedido pedido) {
        if (pedido.getItens() == null) {
            return List.of();
        }
        return pedido.getItens().stream()
                .filter(ItemPedido::isCozinha)
                .filter(i -> i.getStatus() == StatusItemPedido.PENDENTE
                        || i.getStatus() == StatusItemPedido.PREPARANDO)
                .toList();
    }

    private boolean temItensCozinhaPendentes(Pedido pedido) {
        return !itensCozinhaEmAberto(pedido).isEmpty();
    }

    private boolean temHamburguer(Pedido pedido) {
        if (pedido.getItens() == null) {
            return false;
        }
        return pedido.getItens().stream()
                .filter(item -> item.getStatus() != StatusItemPedido.CANCELADO)
                .anyMatch(item -> item.getProduto() != null
                        && item.getProduto().getCategoria() != null
                        && "Hamburguer".equalsIgnoreCase(item.getProduto().getCategoria().getNome()));
    }
}