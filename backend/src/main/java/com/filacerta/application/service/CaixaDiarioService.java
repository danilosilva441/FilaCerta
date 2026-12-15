package com.filacerta.application.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.filacerta.application.dto.response.CaixaDiarioResponse;
import com.filacerta.application.dto.response.ResumoFechamentoResponse;
import com.filacerta.application.mapper.CaixaMapper;
import com.filacerta.domain.entity.CaixaDiario;
import com.filacerta.domain.entity.Pedido;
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

		caixa.setStatus(StatusCaixa.FECHADO);
		caixa.setDataFechamento(LocalDateTime.now());
		caixaDiarioRepository.save(caixa);

		List<Pedido> pedidosDoCaixa = pedidoRepository.findByCaixaDiarioId(caixa.getId());

		ResumoFechamentoResponse response = calcularTotais(caixa, pedidosDoCaixa);
		response.setDataFechamento(caixa.getDataFechamento()); // Adiciona o dado extra de fechamento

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

		// 1. Valores e quantidades reais vindos de pagamentos_pedido (suporta PARCIAL e
		// misto)
		for (var linha : pagamentoPedidoRepository.somarPagamentosPorForma(caixa.getId())) {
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
				// Mantido fora dos 3 cartões principais para a soma bater visualmente
			}
			}
		}

		// 2. Cancelamentos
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

		return ResumoFechamentoResponse.builder().caixaId(caixa.getId()).valorInicialTroco(valorInicial)
				.totalPix(totalPix).qtdPix(qtdPix).totalCartao(totalCartao).qtdCartao(qtdCartao)
				.totalDinheiro(totalDinheiro).qtdDinheiro(qtdDinheiro).faturamentoTotal(faturamentoTotal)
				.totalEmGaveta(totalEmGaveta).quantidadeCancelados(qtdCancelados).valorCancelado(valorCancelado)
				.totalPedidos(totalPedidos).totalCancelados(qtdCancelados).totalConcluidos(totalConcluidos).build();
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