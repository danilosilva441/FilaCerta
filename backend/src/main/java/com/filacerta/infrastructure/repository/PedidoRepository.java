package com.filacerta.infrastructure.repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.filacerta.domain.entity.Pedido;
import com.filacerta.domain.enums.StatusPedido;

public interface PedidoRepository extends JpaRepository<Pedido, Long> {

	// Busca o último número de pedido do dia para gerarmos o próximo (+1)
	@Query("SELECT MAX(p.numero) FROM Pedido p " + "WHERE p.dataHoraPedido >= :inicioDoDia "
			+ "AND p.dataHoraPedido < :fimDoDia")
	Optional<Integer> findMaxNumeroByData(@Param("inicioDoDia") LocalDateTime inicioDoDia,
			@Param("fimDoDia") LocalDateTime fimDoDia);

	List<Pedido> findByCaixaDiarioId(Long caixaId);

	Optional<Pedido> findByCodigoAcompanhamento(String codigoAcompanhamento);

	@Query("""
			    SELECT COUNT(p) FROM Pedido p
			    WHERE p.caixaDiario.id = :caixaId
			      AND p.status <> com.filacerta.domain.enums.StatusPedido.CANCELADO
			      AND (
			          p.status <> com.filacerta.domain.enums.StatusPedido.ENTREGUE
			          OR p.statusPagamento <> com.filacerta.domain.enums.StatusPagamento.PAGO
			      )
			""")
	long contarPedidosPendentesNoCaixa(@Param("caixaId") Long caixaId);

	interface TopProdutoProjection {
		String getNomeProduto();

		Long getQuantidadeVendida();

		BigDecimal getValorTotal();
	}

	interface ResumoPedidosPorCaixa {
		Long getCaixaId();

		Long getTotalPedidos();

		Long getTotalConcluidos();

		Long getTotalCancelados();
	}

	@Query("""
			    SELECT i.produto.nome AS nomeProduto,
			           SUM(i.quantidade) AS quantidadeVendida,
			           COALESCE(SUM(i.precoUnitario * i.quantidade), 0) AS valorTotal
			    FROM ItemPedido i
			    JOIN i.pedido p
			    WHERE p.caixaDiario.id = :caixaId
			      AND p.status <> com.filacerta.domain.enums.StatusPedido.CANCELADO
			      AND i.status <> com.filacerta.domain.enums.StatusItemPedido.CANCELADO
			    GROUP BY i.produto.id, i.produto.nome
			    ORDER BY SUM(i.quantidade) DESC, SUM(i.precoUnitario * i.quantidade) DESC
			""")
	List<TopProdutoProjection> buscarTopProdutosDoCaixa(@Param("caixaId") Long caixaId, Pageable pageable);

	@Query("""
			    SELECT p.caixaDiario.id AS caixaId,
			           COUNT(p.id) AS totalPedidos,
			           SUM(CASE WHEN p.status = com.filacerta.domain.enums.StatusPedido.ENTREGUE
			                     OR p.status = com.filacerta.domain.enums.StatusPedido.SERVIDO THEN 1 ELSE 0 END) AS totalConcluidos,
			           SUM(CASE WHEN p.status = com.filacerta.domain.enums.StatusPedido.CANCELADO THEN 1 ELSE 0 END) AS totalCancelados
			    FROM Pedido p
			    WHERE p.caixaDiario.id IN :caixaIds
			    GROUP BY p.caixaDiario.id
			""")
	List<ResumoPedidosPorCaixa> resumirPedidosPorCaixa(@Param("caixaIds") List<Long> caixaIds);

	@Query("""
			    SELECT DISTINCT p FROM Pedido p
			    LEFT JOIN FETCH p.itens i
			    LEFT JOIN FETCH i.produto prod
			    LEFT JOIN FETCH prod.categoria
			    WHERE p.status IN :statuses
			    ORDER BY p.dataHoraPedido ASC
			""")
	List<Pedido> buscarPedidosAtivosComItens(@Param("statuses") List<StatusPedido> statuses);

}