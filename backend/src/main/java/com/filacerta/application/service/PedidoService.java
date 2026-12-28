package com.filacerta.application.service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.retry.annotation.Backoff;
import org.springframework.retry.annotation.Retryable;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.filacerta.application.dto.request.AtualizarPedidoRequest;
import com.filacerta.application.dto.request.CriarPedidoRequest;
import com.filacerta.application.dto.request.ItemPedidoRequest;
import com.filacerta.application.dto.request.RegistrarPagamentoRequest;
import com.filacerta.application.dto.response.FilaCozinhaResponse;
import com.filacerta.application.dto.response.PedidoResponse;
import com.filacerta.application.mapper.PedidoMapper;
import com.filacerta.domain.entity.CaixaDiario;
import com.filacerta.domain.entity.ItemPedido;
import com.filacerta.domain.entity.PagamentoPedido;
import com.filacerta.domain.entity.Pedido;
import com.filacerta.domain.entity.Produto;
import com.filacerta.domain.enums.FormaPagamento;
import com.filacerta.domain.enums.StatusCaixa;
import com.filacerta.domain.enums.StatusItemPedido;
import com.filacerta.domain.enums.StatusPagamento;
import com.filacerta.domain.enums.StatusPedido;
import com.filacerta.domain.exception.NegocioException;
import com.filacerta.infrastructure.repository.CaixaDiarioRepository;
import com.filacerta.infrastructure.repository.ItemPedidoRepository;
import com.filacerta.infrastructure.repository.PedidoRepository;
import com.filacerta.infrastructure.repository.ProdutoRepository;

import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class PedidoService {

	private final PedidoRepository pedidoRepository;
	private final ProdutoService produtoService;
	private final ProdutoRepository produtoRepository;
	private final ItemPedidoRepository itemPedidoRepository;
	private final SimpMessagingTemplate messagingTemplate;
	private final CaixaDiarioRepository caixaDiarioRepository;
	private final FilaEstimativaService filaEstimativaService;
	private final WebPushService webPushService;

	@Retryable(retryFor = ObjectOptimisticLockingFailureException.class, maxAttempts = 3, backoff = @Backoff(delay = 200))
	@Transactional
	public PedidoResponse criarPedido(CriarPedidoRequest request) {
		CaixaDiario caixa = caixaDiarioRepository.findByStatus(StatusCaixa.ABERTO)
				.orElseThrow(() -> new NegocioException("Não há caixa aberto."));

		Integer novoNumero = caixa.getUltimoNumeroPedido() + 1;
		caixa.setUltimoNumeroPedido(novoNumero);
		caixaDiarioRepository.save(caixa);

		if (Boolean.TRUE.equals(caixa.getCozinhaPausada())) {
			if (request.getOrigem() == null || !request.getOrigem().name().equals("MANUAL")) {
				throw new NegocioException("A cozinha está Pausada no momento. Não é possível aceitar novos pedidos.");
			}
		}

		Pedido pedido = new Pedido();
		pedido.setNumero(novoNumero);
		pedido.setNomeCliente(request.getNomeCliente());
		pedido.setTipo(request.getTipo());
		pedido.setOrigem(request.getOrigem());
		pedido.setStatus(StatusPedido.RECEBIDO);
		pedido.setDataHoraPedido(LocalDateTime.now());
		pedido.setCaixaDiario(caixa);

		pedido.setFormaPagamento(
				request.getFormaPagamento() != null ? request.getFormaPagamento() : FormaPagamento.NAO_INFORMADO);

		StatusPagamento statusInicial = (request.getFormaPagamento() != null && request.getStatusPagamento() != null)
				? request.getStatusPagamento()
				: StatusPagamento.AGUARDANDO;
		pedido.setStatusPagamento(statusInicial);

		String codigo = UUID.randomUUID().toString().substring(0, 8).toUpperCase();
		pedido.setCodigoAcompanhamento(codigo);

		for (ItemPedidoRequest itemReq : request.getItens()) {
			Produto produto = produtoService.buscarPorId(itemReq.getProdutoId());

			if (produto.getQuantidadeDisponivel() != null) {
				if (produto.getQuantidadeDisponivel() < itemReq.getQuantidade()) {
					throw new NegocioException("Estoque insuficiente para o produto: " + produto.getNome());
				}
				produto.setQuantidadeDisponivel(produto.getQuantidadeDisponivel() - itemReq.getQuantidade());
			}

			ItemPedido item = ItemPedido.builder().pedido(pedido).produto(produto).quantidade(itemReq.getQuantidade())
					.precoUnitario(produto.getPreco()).observacaoItem(itemReq.getObservacaoItem())
					.status(StatusItemPedido.PENDENTE).build();

			pedido.getItens().add(item);
		}

		pedido.calcularValorTotal();

		if (!pedido.temItensAtivosCozinha() && pedido.temAlgumItemAtivo()) {
			pedido.setStatus(StatusPedido.PRONTO);
			pedido.setDataHoraPronto(LocalDateTime.now());
		}

		if (pedido.getStatusPagamento() == StatusPagamento.PAGO) {
			quitarSaldoPendente(pedido);
		}

		Pedido pedidoSalvo = pedidoRepository.save(pedido);
		notificarAtualizacao();

		return PedidoMapper.toResponse(pedidoSalvo);
	}

	@Transactional
	public PedidoResponse registrarPagamento(Long pedidoId, RegistrarPagamentoRequest request) {
		Pedido pedido = pedidoRepository.findById(pedidoId)
				.orElseThrow(() -> new NegocioException("Pedido não encontrado: " + pedidoId));

		if (pedido.getStatus() == StatusPedido.CANCELADO) {
			throw new NegocioException("Não é possível registrar pagamento em pedido cancelado.");
		}

		BigDecimal pendente = pedido.getValorPendente();
		if (pendente.compareTo(BigDecimal.ZERO) <= 0) {
			throw new NegocioException("Este pedido já está totalmente pago.");
		}

		if (request.valor().compareTo(pendente) > 0) {
			throw new NegocioException("O valor informado (R$ " + request.valor()
					+ ") é maior que o saldo pendente (R$ " + pendente + ").");
		}

		PagamentoPedido pagamento = PagamentoPedido.builder().pedido(pedido).valor(request.valor())
				.formaPagamento(request.formaPagamento()).build();

		pedido.getPagamentos().add(pagamento);
		pedido.setFormaPagamento(request.formaPagamento());
		pedido.recalcularStatusPagamento();

		Pedido salvo = pedidoRepository.save(pedido);
		notificarAtualizacao();

		return PedidoMapper.toResponse(salvo);
	}

	@Transactional(readOnly = true)
	public PedidoResponse buscarPorCodigo(String codigo) {
		Pedido pedido = pedidoRepository.findByCodigoAcompanhamento(codigo)
				.orElseThrow(() -> new NegocioException("Pedido não encontrado."));
		PedidoResponse response = PedidoMapper.toResponse(pedido);
		response.setFilaInfo(filaEstimativaService.calcularParaPedido(pedido));
		return response;
	}

	@Transactional(readOnly = true)
	public List<FilaCozinhaResponse> buscarFilaCozinha() {
		List<Pedido> pedidosAtivos = pedidoRepository.findAll().stream()
				.filter(p -> p.getStatus() == StatusPedido.RECEBIDO || p.getStatus() == StatusPedido.PREPARANDO
						|| p.getStatus() == StatusPedido.PRONTO)
				.filter(Pedido::temItensAtivosCozinha).collect(Collectors.toList());

		return pedidosAtivos.stream()
				.sorted(Comparator.comparing(this::temHamburguer, Comparator.reverseOrder())
						.thenComparing(Pedido::getDataHoraPedido))
				.map(PedidoMapper::toFilaCozinhaResponse).collect(Collectors.toList());
	}

	private boolean temHamburguer(Pedido pedido) {
		return pedido.getItens().stream().filter(item -> item.getStatus() != StatusItemPedido.CANCELADO)
				.anyMatch(item -> item.getProduto() != null && item.getProduto().getCategoria() != null
						&& "Hamburguer".equalsIgnoreCase(item.getProduto().getCategoria().getNome()));
	}

	@Transactional
	public void atualizarStatusItem(Long pedidoId, Long itemId, StatusItemPedido novoStatus) {
		Pedido pedido = pedidoRepository.findById(pedidoId)
				.orElseThrow(() -> new NegocioException("Pedido não encontrado: " + pedidoId));

		ItemPedido item = pedido.getItens().stream().filter(i -> i.getId().equals(itemId)).findFirst()
				.orElseThrow(() -> new NegocioException("Item não encontrado: " + itemId));

		if (novoStatus != StatusItemPedido.CANCELADO && novoStatus.ordinal() < item.getStatus().ordinal()) {
			throw new NegocioException("Não é permitido retroceder o status na cozinha.");
		}

		boolean cancelandoAgora = novoStatus == StatusItemPedido.CANCELADO
				&& item.getStatus() != StatusItemPedido.CANCELADO;

		item.setStatus(novoStatus);

		if (cancelandoAgora) {
			Produto produto = item.getProduto();
			if (produto.getQuantidadeDisponivel() != null) {
				produto.setQuantidadeDisponivel(produto.getQuantidadeDisponivel() + item.getQuantidade());
			}
			pedido.calcularValorTotal();
			pedido.recalcularStatusPagamento();
		}

		if (pedido.getStatus() == StatusPedido.RECEBIDO && novoStatus == StatusItemPedido.PREPARANDO) {
			pedido.setStatus(StatusPedido.PREPARANDO);
		}

		if (!pedido.temAlgumItemAtivo()) {
			pedido.setStatus(StatusPedido.CANCELADO);
		} else if (pedido.todosItensProntos()) {
			pedido.setStatus(StatusPedido.PRONTO);
			if (pedido.getDataHoraPronto() == null) {
				pedido.setDataHoraPronto(LocalDateTime.now());
			}
		}

		pedidoRepository.save(pedido);
		notificarAtualizacao();
	}

	@Transactional(readOnly = true)
	public PedidoResponse buscarPorId(Long id) {
		Pedido pedido = pedidoRepository.findById(id)
				.orElseThrow(() -> new NegocioException("Pedido não encontrado: " + id));
		return PedidoMapper.toResponse(pedido);
	}

	@Transactional(readOnly = true)
	public List<PedidoResponse> listarPedidoPagamentoPendente() {
		return pedidoRepository.findAll().stream()
				.filter(p -> p.getStatus() != StatusPedido.CANCELADO && p.getStatus() != StatusPedido.ENTREGUE)
				.filter(p -> p.getStatusPagamento() == StatusPagamento.AGUARDANDO
						|| p.getStatusPagamento() == StatusPagamento.PARCIAL || p.getStatus() == StatusPedido.PRONTO
						|| p.getStatus() == StatusPedido.SERVIDO || p.temItensBalcaoPendentes())
				.sorted(Comparator.comparing(Pedido::getDataHoraPedido).reversed()).map(PedidoMapper::toResponse)
				.collect(Collectors.toList());
	}

	@Transactional
	public void atualizarStatusPagamento(Long pedidoId, StatusPagamento novoStatus) {
		Pedido pedido = pedidoRepository.findById(pedidoId)
				.orElseThrow(() -> new NegocioException("Pedido não encontrado: " + pedidoId));

		if (novoStatus.ordinal() < pedido.getStatusPagamento().ordinal()) {
			throw new NegocioException("Não é permitido desfazer um pagamento já confirmado.");
		}

		if (novoStatus == StatusPagamento.PAGO) {
			quitarSaldoPendente(pedido);
		} else {
			pedido.setStatusPagamento(novoStatus);
		}

		pedidoRepository.save(pedido);
		notificarAtualizacao();
	}

	@Transactional
	public void avancarStatusPedido(Long pedidoId) {
		Pedido pedido = pedidoRepository.findById(pedidoId)
				.orElseThrow(() -> new NegocioException("Pedido não encontrado: " + pedidoId));

		if (pedido.getStatus() == StatusPedido.PRONTO) {
			if (String.valueOf(pedido.getTipo()).equals("COMER_AQUI")) {
				pedido.setStatus(StatusPedido.SERVIDO);
			} else {
				pedido.setStatus(StatusPedido.ENTREGUE);
				marcarItensBalcaoComoEntregues(pedido);
				quitarSaldoPendente(pedido);
			}
		} else if (pedido.getStatus() == StatusPedido.SERVIDO) {
			pedido.setStatus(StatusPedido.ENTREGUE);
			marcarItensBalcaoComoEntregues(pedido);
			quitarSaldoPendente(pedido);
		}

		pedidoRepository.save(pedido);
		notificarAtualizacao();
	}

	@Transactional
	public PedidoResponse entregarItemBalcao(Long pedidoId, Long itemId) {
		Pedido pedido = pedidoRepository.findById(pedidoId)
				.orElseThrow(() -> new NegocioException("Pedido não encontrado: " + pedidoId));

		if (pedido.getStatus() == StatusPedido.CANCELADO || pedido.getStatus() == StatusPedido.ENTREGUE) {
			throw new NegocioException("Este pedido já foi finalizado ou cancelado.");
		}

		ItemPedido item = pedido.getItens().stream().filter(i -> i.getId().equals(itemId)).findFirst()
				.orElseThrow(() -> new NegocioException("Item não encontrado: " + itemId));

		if (!item.isBalcao()) {
			throw new NegocioException("Apenas itens de balcão podem ser entregues diretamente por esta ação.");
		}
		if (item.getStatus() == StatusItemPedido.CANCELADO) {
			throw new NegocioException("Este item foi cancelado.");
		}

		item.setStatus(StatusItemPedido.ENTREGUE);

		// Se o pedido só tinha itens de balcão e todas as bebidas já foram entregues:
		if (!pedido.temItensAtivosCozinha() && !pedido.temItensBalcaoPendentes()) {
			if (String.valueOf(pedido.getTipo()).equals("COMER_AQUI")) {
				if (pedido.getStatus() == StatusPedido.PRONTO) {
					pedido.setStatus(StatusPedido.SERVIDO);
				}
			} else if (pedido.getStatusPagamento() == StatusPagamento.PAGO) {
				pedido.setStatus(StatusPedido.ENTREGUE);
			}
		}

		Pedido salvo = pedidoRepository.save(pedido);
		notificarAtualizacao();
		return PedidoMapper.toResponse(salvo);
	}

	private void marcarItensBalcaoComoEntregues(Pedido pedido) {
		for (ItemPedido item : pedido.getItens()) {
			if (item.isBalcao() && item.getStatus() != StatusItemPedido.CANCELADO) {
				item.setStatus(StatusItemPedido.ENTREGUE);
			}
		}
	}

	@Transactional
	public void cancelarPedido(Long pedidoId) {
		Pedido pedido = pedidoRepository.findById(pedidoId)
				.orElseThrow(() -> new NegocioException("Pedido não encontrado: " + pedidoId));

		Authentication auth = SecurityContextHolder.getContext().getAuthentication();
		boolean isDono = auth != null && auth.isAuthenticated() && !(auth instanceof AnonymousAuthenticationToken);

		if (!isDono && pedido.getStatus() != StatusPedido.RECEBIDO) {
			throw new NegocioException(
					"O seu pedido já está a ser preparado. Por favor, dirija-se ao balcão para cancelar.");
		}

		if (pedido.getStatus() == StatusPedido.ENTREGUE || pedido.getStatus() == StatusPedido.CANCELADO) {
			throw new NegocioException("Este pedido já foi finalizado ou cancelado e não pode ser alterado.");
		}

		for (ItemPedido item : pedido.getItens()) {
			if (item.getStatus() == StatusItemPedido.CANCELADO) {
				continue;
			}
			Produto produto = item.getProduto();
			if (produto.getQuantidadeDisponivel() != null) {
				produto.setQuantidadeDisponivel(produto.getQuantidadeDisponivel() + item.getQuantidade());
			}
			item.setStatus(StatusItemPedido.CANCELADO);
		}

		pedido.setStatus(StatusPedido.CANCELADO);
		pedidoRepository.save(pedido);
		notificarAtualizacao();
	}

	@Transactional
	public PedidoResponse atualizarPedido(String codigo, AtualizarPedidoRequest request) {
		Pedido pedido = pedidoRepository.findByCodigoAcompanhamento(codigo)
				.orElseThrow(() -> new NegocioException("Pedido não encontrado."));

		if (pedido.getStatus() != StatusPedido.RECEBIDO) {
			throw new NegocioException("O pedido já está em preparo e não pode ser alterado.");
		}

		for (ItemPedido item : pedido.getItens()) {
			if (item.getStatus() == StatusItemPedido.CANCELADO) {
				continue;
			}
			Produto produto = item.getProduto();
			if (produto.getQuantidadeDisponivel() != null) {
				produto.setQuantidadeDisponivel(produto.getQuantidadeDisponivel() + item.getQuantidade());
			}
		}

		pedido.getItens().clear();

		for (var itemReq : request.itens()) {
			Produto produto = produtoRepository.findById(itemReq.getProdutoId())
					.orElseThrow(() -> new NegocioException("Produto não encontrado."));

			if (produto.getQuantidadeDisponivel() != null) {
				if (produto.getQuantidadeDisponivel() < itemReq.getQuantidade()) {
					throw new NegocioException("Estoque insuficiente para o produto: " + produto.getNome());
				}
				produto.setQuantidadeDisponivel(produto.getQuantidadeDisponivel() - itemReq.getQuantidade());
			}

			ItemPedido novoItem = new ItemPedido();
			novoItem.setPedido(pedido);
			novoItem.setProduto(produto);
			novoItem.setQuantidade(itemReq.getQuantidade());
			novoItem.setPrecoUnitario(produto.getPreco());
			novoItem.setObservacaoItem(itemReq.getObservacaoItem());
			novoItem.setStatus(StatusItemPedido.PENDENTE);

			pedido.getItens().add(novoItem);
		}

		pedido.calcularValorTotal();
		pedido.recalcularStatusPagamento();

		if (!pedido.temItensAtivosCozinha() && pedido.temAlgumItemAtivo()) {
			pedido.setStatus(StatusPedido.PRONTO);
			if (pedido.getDataHoraPronto() == null) {
				pedido.setDataHoraPronto(LocalDateTime.now());
			}
		}

		pedidoRepository.save(pedido);
		notificarAtualizacao();

		return PedidoMapper.toResponse(pedido);
	}

	@Transactional
	public PedidoResponse adicionarItensAoPedido(String codigo, AtualizarPedidoRequest request) {
		Pedido pedido = pedidoRepository.findByCodigoAcompanhamento(codigo)
				.orElseThrow(() -> new NegocioException("Pedido não encontrado."));
		return processarAcrescimoItens(pedido, request);
	}

	@Transactional
	public PedidoResponse adicionarItensAoPedidoInterno(Long pedidoId, AtualizarPedidoRequest request) {
		Pedido pedido = pedidoRepository.findById(pedidoId)
				.orElseThrow(() -> new NegocioException("Pedido não encontrado: " + pedidoId));
		return processarAcrescimoItens(pedido, request);
	}

	// ====== Helpers privados ======

	private PedidoResponse processarAcrescimoItens(Pedido pedido, AtualizarPedidoRequest request) {
		if (pedido.getStatus() == StatusPedido.ENTREGUE || pedido.getStatus() == StatusPedido.CANCELADO) {
			throw new NegocioException("Este pedido já foi finalizado. Por favor, inicie um novo pedido.");
		}

		boolean entrouItemCozinha = false;

		for (var itemReq : request.itens()) {
			Produto produto = produtoRepository.findById(itemReq.getProdutoId())
					.orElseThrow(() -> new NegocioException("Produto não encontrado."));

			if (produto.getQuantidadeDisponivel() != null) {
				if (produto.getQuantidadeDisponivel() < itemReq.getQuantidade()) {
					throw new NegocioException("Estoque insuficiente para o produto: " + produto.getNome());
				}
				produto.setQuantidadeDisponivel(produto.getQuantidadeDisponivel() - itemReq.getQuantidade());
			}

			ItemPedido novoItem = new ItemPedido();
			novoItem.setPedido(pedido);
			novoItem.setProduto(produto);
			novoItem.setQuantidade(itemReq.getQuantidade());
			novoItem.setPrecoUnitario(produto.getPreco());
			novoItem.setObservacaoItem(itemReq.getObservacaoItem());
			novoItem.setStatus(StatusItemPedido.PENDENTE);

			if (novoItem.isCozinha()) {
				entrouItemCozinha = true;
			}

			itemPedidoRepository.save(novoItem);
			pedido.getItens().add(novoItem);
		}

		pedido.calcularValorTotal();
		pedido.recalcularStatusPagamento();

		if (entrouItemCozinha
				&& (pedido.getStatus() == StatusPedido.PRONTO || pedido.getStatus() == StatusPedido.SERVIDO)) {
			pedido.setStatus(StatusPedido.PREPARANDO);
			pedido.setDataHoraPronto(null);
		}

		Pedido pedidoSalvo = pedidoRepository.save(pedido);
		notificarAtualizacao();

		return PedidoMapper.toResponse(pedidoSalvo);
	}

	private void quitarSaldoPendente(Pedido pedido) {
		BigDecimal pendente = pedido.getValorPendente();
		if (pendente.compareTo(BigDecimal.ZERO) > 0) {
			PagamentoPedido pagamento = PagamentoPedido.builder().pedido(pedido).valor(pendente).formaPagamento(
					pedido.getFormaPagamento() != null ? pedido.getFormaPagamento() : FormaPagamento.NAO_INFORMADO)
					.build();
			pedido.getPagamentos().add(pagamento);
		}
		pedido.recalcularStatusPagamento();
	}

	private void notificarAtualizacao() {
		messagingTemplate.convertAndSend("/topic/pedidos", "ATUALIZOU");
		messagingTemplate.convertAndSend("/topic/caixa", "ATUALIZOU");

		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					webPushService.notificarMudancasNaFilaAsync();
				}
			});
		} else {
			webPushService.notificarMudancasNaFilaAsync();
		}
	}
}