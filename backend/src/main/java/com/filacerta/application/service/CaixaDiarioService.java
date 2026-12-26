package com.filacerta.application.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.filacerta.application.dto.response.CaixaDiarioResponse;
import com.filacerta.application.dto.response.CaixaHistoricoItemResponse;
import com.filacerta.application.dto.response.HistoricoCaixaResponse;
import com.filacerta.application.dto.response.ProdutoMaisVendidoResponse;
import com.filacerta.application.dto.response.ResumoFechamentoResponse;
import com.filacerta.application.mapper.CaixaMapper;
import com.filacerta.domain.entity.CaixaDiario;
import com.filacerta.domain.entity.Pedido;
import com.filacerta.domain.enums.FormaPagamento;
import com.filacerta.domain.enums.StatusCaixa;
import com.filacerta.domain.enums.StatusPedido;
import com.filacerta.domain.exception.NegocioException;
import com.filacerta.infrastructure.repository.CaixaDiarioRepository;
import com.filacerta.infrastructure.repository.PagamentoPedidoRepository;
import com.filacerta.infrastructure.repository.PedidoRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class CaixaDiarioService {

	private final CaixaDiarioRepository caixaDiarioRepository;
	private final PedidoRepository pedidoRepository;
	private final SimpMessagingTemplate messagingTemplate;
	private final PagamentoPedidoRepository pagamentoPedidoRepository;

	@Transactional(readOnly = true)
	public CaixaDiario buscarCaixaAberto() {
		return caixaDiarioRepository.findByStatus(StatusCaixa.ABERTO).orElseThrow(
				() -> new NegocioException("Não é possível realizar pedidos: Nenhum caixa aberto no momento."));
	}

	@Transactional(readOnly = true)
	public CaixaDiarioResponse buscarCaixaAtual() {
		return caixaDiarioRepository.findByStatus(StatusCaixa.ABERTO).map(CaixaMapper::toResponse).orElse(null);
	}

	@Transactional
	public CaixaDiarioResponse abrirCaixa(BigDecimal valorInicial) {
		LocalDate hoje = LocalDate.now();

		CaixaDiario caixaExistente = caixaDiarioRepository.findAll().stream().filter(c -> c.getData().equals(hoje))
				.findFirst().orElse(null);

		if (caixaExistente != null) {
			if (StatusCaixa.ABERTO.equals(caixaExistente.getStatus())) {
				throw new NegocioException("Já existe um caixa aberto para hoje.");
			}
			caixaExistente.setStatus(StatusCaixa.ABERTO);
			caixaExistente.setHoraAbertura(LocalDateTime.now());
			caixaExistente.setHoraFechamento(null);
			caixaExistente.setValorInicial(valorInicial);
			return CaixaMapper.toResponse(caixaDiarioRepository.save(caixaExistente));
		}

		CaixaDiario novoCaixa = new CaixaDiario();
		novoCaixa.setData(hoje);
		novoCaixa.setHoraAbertura(LocalDateTime.now());
		novoCaixa.setValorInicial(valorInicial);
		novoCaixa.setTotalDinheiro(BigDecimal.ZERO);
		novoCaixa.setTotalPedidos(0);
		novoCaixa.setStatus(StatusCaixa.ABERTO);
		novoCaixa.setCozinhaPausada(false);

		CaixaDiarioResponse response = CaixaMapper.toResponse(caixaDiarioRepository.save(novoCaixa));
		messagingTemplate.convertAndSend("/topic/caixa", "ATUALIZOU");
		return response;
	}

	@Transactional
	public ResumoFechamentoResponse fecharCaixa(Long caixaId) {
		CaixaDiario caixa = caixaDiarioRepository.findById(caixaId)
				.orElseThrow(() -> new NegocioException("Caixa não encontrado."));

		if (caixa.getStatus() == StatusCaixa.FECHADO) {
			throw new NegocioException("Este caixa já está fechado.");
		}

		long pedidosPendentes = pedidoRepository.contarPedidosPendentesNoCaixa(caixa.getId());
		if (pedidosPendentes > 0) {
			throw new NegocioException("Não é possível fechar o caixa: existem " + pedidosPendentes
					+ " pedido(s) em andamento ou com pagamento pendente.");
		}

		LocalDateTime agora = LocalDateTime.now();
		caixa.setStatus(StatusCaixa.FECHADO);
		caixa.setDataFechamento(agora);
		caixa.setHoraFechamento(agora);

		List<Pedido> pedidosDoCaixa = pedidoRepository.findByCaixaDiarioId(caixa.getId());
		ResumoFechamentoResponse response = calcularTotais(caixa, pedidosDoCaixa);

		caixa.setTotalDinheiro(response.getTotalDinheiro());
		caixa.setTotalPedidos(response.getTotalPedidos());
		caixaDiarioRepository.save(caixa);

		messagingTemplate.convertAndSend("/topic/caixa", "ATUALIZOU");

		return response;
	}

	@Transactional(readOnly = true)
	public ResumoFechamentoResponse obterResumoAtual(Long caixaId) {
		CaixaDiario caixa = caixaDiarioRepository.findById(caixaId)
				.orElseThrow(() -> new NegocioException("Caixa não encontrado."));

		List<Pedido> pedidosDoCaixa = pedidoRepository.findByCaixaDiarioId(caixa.getId());

		return calcularTotais(caixa, pedidosDoCaixa);
	}

	@Transactional(readOnly = true)
	public HistoricoCaixaResponse listarHistorico(LocalDate dataInicio, LocalDate dataFim) {
		LocalDate fim = dataFim != null ? dataFim : LocalDate.now();
		LocalDate inicio = dataInicio != null ? dataInicio : fim.minusDays(30);

		if (inicio.isAfter(fim)) {
			throw new NegocioException("A data inicial não pode ser maior que a data final.");
		}

		List<CaixaDiario> caixasFechados = caixaDiarioRepository
				.findByStatusAndDataBetweenOrderByDataDescHoraAberturaDesc(StatusCaixa.FECHADO, inicio, fim);

		if (caixasFechados.isEmpty()) {
			return new HistoricoCaixaResponse(inicio, fim, 0, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
					BigDecimal.ZERO, 0, 0, BigDecimal.ZERO, List.of());
		}

		List<Long> caixaIds = caixasFechados.stream().map(CaixaDiario::getId).toList();

		// 1. Pagamentos agrupados por caixa e forma em 1 consulta SQL
		Map<Long, Map<FormaPagamento, BigDecimal>> pagamentosPorCaixa = new HashMap<>();
		for (var row : pagamentoPedidoRepository.somarPagamentosPorCaixaEForma(caixaIds)) {
			if (row.getCaixaId() == null || row.getFormaPagamento() == null || row.getTotal() == null) {
				continue;
			}
			pagamentosPorCaixa.computeIfAbsent(row.getCaixaId(), k -> new EnumMap<>(FormaPagamento.class))
					.put(row.getFormaPagamento(), row.getTotal());
		}

		// 2. Contadores de pedidos por caixa em 1 consulta SQL
		Map<Long, PedidoRepository.ResumoPedidosPorCaixa> pedidosPorCaixa = new HashMap<>();
		for (var row : pedidoRepository.resumirPedidosPorCaixa(caixaIds)) {
			if (row.getCaixaId() != null) {
				pedidosPorCaixa.put(row.getCaixaId(), row);
			}
		}

		BigDecimal faturamentoPeriodo = BigDecimal.ZERO;
		BigDecimal totalPixPeriodo = BigDecimal.ZERO;
		BigDecimal totalCartaoPeriodo = BigDecimal.ZERO;
		BigDecimal totalDinheiroPeriodo = BigDecimal.ZERO;
		int totalPedidosPeriodo = 0;
		int totalCanceladosPeriodo = 0;

		List<CaixaHistoricoItemResponse> turnos = new ArrayList<>();

		for (CaixaDiario caixa : caixasFechados) {
			Map<FormaPagamento, BigDecimal> formas = pagamentosPorCaixa.getOrDefault(caixa.getId(), Map.of());
			BigDecimal pix = formas.getOrDefault(FormaPagamento.PIX, BigDecimal.ZERO);
			BigDecimal cartao = formas.getOrDefault(FormaPagamento.CARTAO, BigDecimal.ZERO);
			BigDecimal dinheiro = formas.getOrDefault(FormaPagamento.DINHEIRO, BigDecimal.ZERO);
			BigDecimal valorInicial = caixa.getValorInicial() != null ? caixa.getValorInicial() : BigDecimal.ZERO;

			BigDecimal faturamento = pix.add(cartao).add(dinheiro);
			BigDecimal emGaveta = valorInicial.add(dinheiro);

			var contagem = pedidosPorCaixa.get(caixa.getId());
			int totalPedidos = (contagem != null && contagem.getTotalPedidos() != null)
					? contagem.getTotalPedidos().intValue()
					: 0;
			int totalConcluidos = (contagem != null && contagem.getTotalConcluidos() != null)
					? contagem.getTotalConcluidos().intValue()
					: 0;
			int totalCancelados = (contagem != null && contagem.getTotalCancelados() != null)
					? contagem.getTotalCancelados().intValue()
					: 0;

			LocalDateTime fechamento = caixa.getDataFechamento() != null ? caixa.getDataFechamento()
					: caixa.getHoraFechamento();

			turnos.add(new CaixaHistoricoItemResponse(caixa.getId(), caixa.getData(), caixa.getHoraAbertura(),
					fechamento, valorInicial, pix, cartao, dinheiro, faturamento, emGaveta, totalPedidos,
					totalConcluidos, totalCancelados));

			faturamentoPeriodo = faturamentoPeriodo.add(faturamento);
			totalPixPeriodo = totalPixPeriodo.add(pix);
			totalCartaoPeriodo = totalCartaoPeriodo.add(cartao);
			totalDinheiroPeriodo = totalDinheiroPeriodo.add(dinheiro);
			totalPedidosPeriodo += totalPedidos;
			totalCanceladosPeriodo += totalCancelados;
		}

		int pedidosValidosPeriodo = totalPedidosPeriodo - totalCanceladosPeriodo;
		BigDecimal ticketMedioPeriodo = (pedidosValidosPeriodo > 0 && faturamentoPeriodo.compareTo(BigDecimal.ZERO) > 0)
				? faturamentoPeriodo.divide(BigDecimal.valueOf(pedidosValidosPeriodo), 2, RoundingMode.HALF_UP)
				: BigDecimal.ZERO;

		return new HistoricoCaixaResponse(inicio, fim, turnos.size(), faturamentoPeriodo, totalPixPeriodo,
				totalCartaoPeriodo, totalDinheiroPeriodo, totalPedidosPeriodo, totalCanceladosPeriodo,
				ticketMedioPeriodo, turnos);
	}

	// --- MÉTODO PRIVADO PARA EVITAR CÓDIGO REPETIDO (USADO NO FECHAR E NO RESUMO
	// ATUAL) ---
	private ResumoFechamentoResponse calcularTotais(CaixaDiario caixa, List<Pedido> pedidosDoCaixa) {
		BigDecimal totalPix = BigDecimal.ZERO;
		BigDecimal totalCartao = BigDecimal.ZERO;
		BigDecimal totalDinheiro = BigDecimal.ZERO;
		BigDecimal valorCancelado = BigDecimal.ZERO;

		int qtdPix = 0;
		int qtdCartao = 0;
		int qtdDinheiro = 0;
		int qtdCancelados = 0;

		for (var linha : pagamentoPedidoRepository.somarPagamentosPorForma(caixa.getId())) { // somarPagamentosPorForma(caixa.getId()))
																									// {
			if (linha.getFormaPagamento() == null || linha.getTotal() == null) {
				continue;
			}
			int qtd = linha.getQuantidade() != null ? linha.getQuantidade().intValue() : 0;

			switch (linha.getFormaPagamento()) {
			case PIX -> {
				totalPix = linha.getTotal();
				qtdPix = qtd;
			}
			case CARTAO -> {
				totalCartao = linha.getTotal();
				qtdCartao = qtd;
			}
			case DINHEIRO -> {
				totalDinheiro = linha.getTotal();
				qtdDinheiro = qtd;
			}
			case NAO_INFORMADO -> {
			}
			}
		}

		for (Pedido p : pedidosDoCaixa) {
			if (p.getStatus() == StatusPedido.CANCELADO) {
				qtdCancelados++;
				if (p.getValorTotal() != null) {
					valorCancelado = valorCancelado.add(p.getValorTotal());
				}
			}
		}

		BigDecimal valorInicial = caixa.getValorInicial() != null ? caixa.getValorInicial() : BigDecimal.ZERO;
		BigDecimal faturamentoTotal = totalPix.add(totalCartao).add(totalDinheiro);
		BigDecimal totalEmGaveta = valorInicial.add(totalDinheiro);

		int totalPedidos = pedidosDoCaixa.size();
		int totalConcluidos = (int) pedidosDoCaixa.stream()
				.filter(p -> p.getStatus() == StatusPedido.ENTREGUE || p.getStatus() == StatusPedido.SERVIDO).count();

		int pedidosValidos = totalPedidos - qtdCancelados;
		BigDecimal ticketMedio = (pedidosValidos > 0 && faturamentoTotal.compareTo(BigDecimal.ZERO) > 0)
				? faturamentoTotal.divide(BigDecimal.valueOf(pedidosValidos), 2, RoundingMode.HALF_UP)
				: BigDecimal.ZERO;

		List<ProdutoMaisVendidoResponse> topProdutos = pedidoRepository
				.buscarTopProdutosDoCaixa(caixa.getId(), PageRequest.of(0, 5)).stream()
				.map(item -> new ProdutoMaisVendidoResponse(item.getNomeProduto(),
						item.getQuantidadeVendida() != null ? item.getQuantidadeVendida() : 0L,
						item.getValorTotal() != null ? item.getValorTotal() : BigDecimal.ZERO))
				.toList();

		LocalDateTime fechamento = caixa.getDataFechamento() != null ? caixa.getDataFechamento()
				: caixa.getHoraFechamento();

		return ResumoFechamentoResponse.builder().caixaId(caixa.getId()).dataFechamento(fechamento)
				.valorInicialTroco(valorInicial).totalPix(totalPix).qtdPix(qtdPix).totalCartao(totalCartao)
				.qtdCartao(qtdCartao).totalDinheiro(totalDinheiro).qtdDinheiro(qtdDinheiro)
				.faturamentoTotal(faturamentoTotal).totalEmGaveta(totalEmGaveta).quantidadeCancelados(qtdCancelados)
				.valorCancelado(valorCancelado).totalPedidos(totalPedidos).totalCancelados(qtdCancelados)
				.totalConcluidos(totalConcluidos).ticketMedio(ticketMedio).topProdutos(topProdutos).build();
	}

	@Transactional
	public CaixaDiarioResponse alternarPausaCozinha(Long caixaId) {
		CaixaDiario caixa = caixaDiarioRepository.findById(caixaId)
				.orElseThrow(() -> new NegocioException("Caixa não encontrado"));

		boolean novoStatus = caixa.getCozinhaPausada() == null ? true : !caixa.getCozinhaPausada();
		caixa.setCozinhaPausada(novoStatus);

		if (!novoStatus) {
			caixa.setMotivoPausa(null);
		}

		caixa = caixaDiarioRepository.save(caixa);
		messagingTemplate.convertAndSend("/topic/caixa", "ATUALIZOU");
		return CaixaMapper.toResponse(caixa);
	}

}