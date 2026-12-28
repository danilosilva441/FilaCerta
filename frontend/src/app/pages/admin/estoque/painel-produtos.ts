import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import { Produto } from '../../../core/models/produto.model';
import { CategoriaService } from '../../../core/services/categoria.service';
import { ModalService } from '../../../core/services/modal.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ProdutoService } from '../../../core/services/produto.service';

import { EstoqueFiltrosComponent } from './components/estoque-filtros/estoque-filtros';
import { EstoqueHeaderComponent } from './components/estoque-header/estoque-header';
import { EstoqueProdutoCardComponent } from './components/estoque-produto-card/estoque-produto-card';
import { ModalCategoriasComponent } from './components/modal-categorias/modal-categorias';
import { ModalProdutoComponent } from './components/modal-produto/modal-produto';
import {
  CategoriaItem,
  EventoSalvarCategoria,
  extrairCategoriaId,
  extrairNomeCategoria,
  ProdutoFormPayload,
} from './painel-produtos.types';

@Component({
  selector: 'app-painel-produtos',
  standalone: true,
  imports: [
    EstoqueHeaderComponent,
    EstoqueFiltrosComponent,
    EstoqueProdutoCardComponent,
    ModalProdutoComponent,
    ModalCategoriasComponent,
  ],
  templateUrl: './painel-produtos.html',
  styleUrls: ['./painel-produtos.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PainelProdutosComponent implements OnInit {
  private readonly produtoService = inject(ProdutoService);
  private readonly categoriaService = inject(CategoriaService);
  private readonly notificationService = inject(NotificationService);
  private readonly modalService = inject(ModalService);
  private readonly destroyRef = inject(DestroyRef);

  // ====== Estado principal ======
  readonly produtos = signal<Produto[]>([]);
  readonly categorias = signal<CategoriaItem[]>([]);
  readonly isProcessando = signal(false);

  // ====== Filtros ======
  readonly termoPesquisa = signal<string>('');
  readonly categoriaSelecionada = signal<number | null>(null);

  // ====== Modais ======
  readonly isModalProdutoAberto = signal(false);
  readonly produtoEditando = signal<Produto | null>(null);

  readonly isModalCategoriaAberto = signal(false);
  readonly isProcessandoCategoria = signal(false);
  readonly resetCategoriaTrigger = signal(0);

  // ====== Lista filtrada ======
  readonly produtosFiltrados = computed(() => {
    const lista = this.produtos();
    if (!lista.length) return [];

    const termo = this.normalizar(this.termoPesquisa());
    const catId = this.categoriaSelecionada();
    let filtrados = lista;

    if (catId != null) {
      const cat = this.categorias().find((c) => Number(c.id) === Number(catId));
      if (cat) {
        filtrados = filtrados.filter((p) => extrairNomeCategoria(p) === cat.nome);
      }
    }

    if (termo) {
      filtrados = filtrados.filter(
        (p) =>
          this.normalizar(p.nome).includes(termo) ||
          this.normalizar(p.descricao ?? '').includes(termo),
      );
    }

    return filtrados;
  });

  ngOnInit(): void {
    this.carregarCategorias();
    this.carregarProdutos();
  }

  // ====== Carga de dados ======
  carregarCategorias(): void {
    this.categoriaService
      .listarTodas()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (cats) => this.categorias.set(cats as CategoriaItem[]),
        error: () =>
          this.notificationService.erro('Erro', 'Não foi possível carregar as categorias.'),
      });
  }

  carregarProdutos(): void {
    this.produtoService
      .listar()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (prods) => this.produtos.set(prods ?? []),
        error: () =>
          this.notificationService.erro('Erro', 'Não foi possível carregar os produtos.'),
      });
  }

  // ====== Controle do Modal de Produto ======
  abrirModalNovo(): void {
    this.produtoEditando.set(null);
    this.isModalProdutoAberto.set(true);
  }

  abrirModalEdicao(produto: Produto): void {
    this.produtoEditando.set(produto);
    this.isModalProdutoAberto.set(true);
  }

  fecharModalProduto(): void {
    this.isModalProdutoAberto.set(false);
    this.produtoEditando.set(null);
  }

  // ====== CRUD de Produtos ======
  salvarProduto(form: ProdutoFormPayload): void {
    if (!form.nome.trim() || form.preco == null || form.preco <= 0 || !form.categoriaId) {
      this.notificationService.aviso('Campos Inválidos', 'Preencha o Nome, Preço e Categoria.');
      return;
    }

    const editando = this.produtoEditando();
    this.isProcessando.set(true);

    const requisicao$ = editando
      ? this.produtoService.atualizar(editando.id, form)
      : this.produtoService.criar(form);

    requisicao$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isProcessando.set(false)),
      )
      .subscribe({
        next: () => {
          this.notificationService.sucesso(
            'Sucesso!',
            `Produto ${editando ? 'atualizado' : 'cadastrado'} com sucesso.`,
          );
          this.carregarProdutos();
          this.fecharModalProduto();
        },
        error: () => this.notificationService.erro('Erro', 'Falha ao salvar produto.'),
      });
  }

  excluirProduto(produto: Produto): void {
    this.modalService.abrir({
      titulo: 'Inativar Produto?',
      mensagem: `Tem certeza que deseja inativar "${produto.nome}"? Ele sumirá do cardápio para os clientes.`,
      tipo: 'perigo',
      textoConfirmar: 'Sim, inativar',
      textoCancelar: 'Cancelar',
      onConfirm: () => {
        this.produtoService
          .inativar(produto.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.notificationService.sucesso('Excluído', 'Produto inativado com sucesso.');
              this.carregarProdutos();
            },
            error: () =>
              this.notificationService.erro('Erro', 'Não foi possível inativar o produto.'),
          });
      },
    });
  }

  alternarDisponibilidade(produto: Produto): void {
    const formAtualizado: ProdutoFormPayload = {
      nome: produto.nome,
      descricao: produto.descricao ?? '',
      preco: produto.preco,
      categoriaId: extrairCategoriaId(produto) ?? 1,
      tempoPreparoMinutos: produto.tempoPreparoMinutos ?? 0,
      destinoPreparo: produto.destinoPreparo ?? 'COZINHA',
      quantidadeDisponivel: produto.quantidadeDisponivel ?? null,
      disponivel: !produto.disponivel,
      versao: produto.versao ?? 0,
    };

    this.produtoService
      .atualizar(produto.id, formAtualizado)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.notificationService.sucesso(
            'Estoque Atualizado',
            `O produto "${produto.nome}" agora está ${formAtualizado.disponivel ? 'Disponível' : 'Pausado'}.`,
          );
          this.carregarProdutos();
        },
        error: () => {
          this.notificationService.erro('Erro', 'Não foi possível alterar a disponibilidade.');
          this.carregarProdutos();
        },
      });
  }

  // ====== CRUD de Categorias ======
  salvarCategoria(evento: EventoSalvarCategoria): void {
    const nome = evento.nome.trim();
    if (!nome) {
      this.notificationService.aviso('Atenção', 'O nome da categoria não pode ser vazio.');
      return;
    }

    this.isProcessandoCategoria.set(true);
    const requisicao$ = evento.id
      ? this.categoriaService.atualizar(evento.id, { nome })
      : this.categoriaService.criar({ nome });

    requisicao$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isProcessandoCategoria.set(false)),
      )
      .subscribe({
        next: () => {
          this.notificationService.sucesso('Sucesso', 'Categoria salva com sucesso!');
          this.carregarCategorias();
          this.carregarProdutos();
          this.resetCategoriaTrigger.update((n) => n + 1);
        },
        error: () => this.notificationService.erro('Erro', 'Falha ao salvar a categoria.'),
      });
  }

  excluirCategoria(cat: CategoriaItem): void {
    this.modalService.abrir({
      titulo: 'Excluir Categoria?',
      mensagem: `Tem certeza que deseja excluir "${cat.nome}"?`,
      tipo: 'perigo',
      textoConfirmar: 'Sim, excluir',
      textoCancelar: 'Cancelar',
      onConfirm: () => {
        this.categoriaService
          .excluir(cat.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.notificationService.sucesso('Excluída', 'Categoria removida com sucesso.');
              this.carregarCategorias();
            },
            error: () =>
              this.notificationService.erro(
                'Ação Negada',
                'Não é possível excluir uma categoria que possui produtos.',
              ),
          });
      },
    });
  }

  private normalizar(texto: string): string {
    return (texto ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }
}
