package com.filacerta.infrastructure.repository;

import java.math.BigDecimal;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.filacerta.domain.entity.PagamentoPedido;
import com.filacerta.domain.enums.FormaPagamento;

public interface PagamentoPedidoRepository extends JpaRepository<PagamentoPedido, Long> {

	interface TotalPorFormaPagamento {
		FormaPagamento getFormaPagamento();

		BigDecimal getTotal();

		Long getQuantidade();
	}

	interface TotalPorCaixaEForma {
		Long getCaixaId();

		FormaPagamento getFormaPagamento();

		BigDecimal getTotal();
	}

	@Query("""
			    SELECT pag.formaPagamento AS formaPagamento,
			           COALESCE(SUM(pag.valor), 0) AS total,
			           COUNT(pag.id) AS quantidade
			    FROM PagamentoPedido pag
			    JOIN pag.pedido p
			    WHERE p.caixaDiario.id = :caixaId
			      AND p.status <> com.filacerta.domain.enums.StatusPedido.CANCELADO
			    GROUP BY pag.formaPagamento
			""")
	List<TotalPorFormaPagamento> somarPagamentosPorForma(@Param("caixaId") Long caixaId);

	@Query("""
			    SELECT p.caixaDiario.id AS caixaId,
			           pag.formaPagamento AS formaPagamento,
			           COALESCE(SUM(pag.valor), 0) AS total
			    FROM PagamentoPedido pag
			    JOIN pag.pedido p
			    WHERE p.caixaDiario.id IN :caixaIds
			      AND p.status <> com.filacerta.domain.enums.StatusPedido.CANCELADO
			    GROUP BY p.caixaDiario.id, pag.formaPagamento
			""")
	List<TotalPorCaixaEForma> somarPagamentosPorCaixaEForma(@Param("caixaIds") List<Long> caixaIds);
}
