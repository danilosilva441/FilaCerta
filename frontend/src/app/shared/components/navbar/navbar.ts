import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { ModalService } from '../../../core/services/modal.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './navbar.html',
  styleUrls: ['./navbar.css'],
})
export class NavbarComponent implements AfterViewInit, OnDestroy {
  private readonly modalService = inject(ModalService);
  public readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly elementRef: ElementRef<HTMLElement> = inject(ElementRef);

  @ViewChild('navContainer') private navContainerRef?: ElementRef<HTMLDivElement>;
  @ViewChild('namePill') private namePillRef?: ElementRef<HTMLDivElement>;

  readonly menuAberto = signal(false);
  readonly activeIndex = signal(0);

  private lastItemsCount = 0;
  private lastContainerWidth = 0;
  private resizeObserver?: ResizeObserver;

  constructor() {
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.menuAberto.set(false);
        requestAnimationFrame(() => this.sincronizarComRota(true));
      });
  }

  ngAfterViewInit(): void {
    const container = this.navContainerRef?.nativeElement;
    if (container && typeof ResizeObserver !== 'undefined') {
      this.lastContainerWidth = container.clientWidth;

      this.resizeObserver = new ResizeObserver(() => {
        if (this.isDesktop()) return;

        const novaLargura = container.clientWidth;
        if (Math.abs(novaLargura - this.lastContainerWidth) > 1) {
          this.lastContainerWidth = novaLargura;
          requestAnimationFrame(() => this.posicionarPill(this.activeIndex()));
        }
      });
      this.resizeObserver.observe(container);
    }

    requestAnimationFrame(() => this.sincronizarComRota(true));
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  // ====== Ações de navegação ======
  selecionarItem(index: number): void {
    this.menuAberto.set(false);
    this.setActive(index, false);
  }

  toggleMenu(): void {
    const abrindo = !this.menuAberto();
    this.menuAberto.set(abrindo);

    if (abrindo) {
      this.setActive(3, false);
    } else {
      this.sincronizarComRota(false);
    }
  }

  fecharMenu(sincronizarRota = true): void {
    if (!this.menuAberto()) return;
    this.menuAberto.set(false);
    if (sincronizarRota) {
      this.sincronizarComRota(false);
    }
  }

  @HostListener('document:click', ['$event'])
  aoClicarFora(event: MouseEvent): void {
    if (!this.menuAberto()) return;

    const dropdown = this.elementRef.nativeElement.querySelector('.bottom-nav-item-dropdown');
    if (dropdown && !dropdown.contains(event.target as Node)) {
      this.fecharMenu(true);
    }
  }

  @HostListener('document:keydown.escape')
  aoApertarEsc(): void {
    this.fecharMenu(true);
  }

  confirmarLogout(): void {
    this.menuAberto.set(false);
    this.modalService.confirmar({
      titulo: 'Sair do sistema?',
      mensagem: 'Você precisará fazer login novamente...',
      tipo: 'perigo',
      textoConfirmar: 'Sim, sair',
      textoCancelar: 'Cancelar',
      onConfirm: () => {
        this.authService.logout();
        void this.router.navigate(['/login']);
      },
    });
  }

  // ====== Motor do Name Pill (mobile) ======
  private isDesktop(): boolean {
    return typeof window !== 'undefined' && window.innerWidth >= 768;
  }

  private getNavItems(): HTMLElement[] {
    return Array.from(this.elementRef.nativeElement.querySelectorAll<HTMLElement>('.nav-item'));
  }

  private calcularIndexDaRota(): number {
    if (!this.authService.isDono()) return 0;

    const url = this.router.url;
    if (url.startsWith('/cozinha')) return 1;
    if (url.startsWith('/caixa')) return 2;
    if (url.startsWith('/estoque') || url.startsWith('/configuracoes')) return 3;
    return 0;
  }

  private sincronizarComRota(instant: boolean): void {
    const idx = this.calcularIndexDaRota();
    this.setActive(idx, instant);
  }

  private setActive(index: number, instant = false): void {
    const items = this.getNavItems();
    if (items.length === 0) return;

    const safeIndex = Math.min(Math.max(index, 0), items.length - 1);
    const layoutMudou = items.length !== this.lastItemsCount;

    this.activeIndex.set(safeIndex);
    this.lastItemsCount = items.length;

    if (this.isDesktop()) return;

    // Aguarda o Angular renderizar a classe .active e recalcula a pílula
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        this.posicionarPill(safeIndex, instant);
      });
    });
  }

  /**
   * Mede o item ativo (já com texto visível) e encaixa a pílula exatamente
   * sobre ele (left + width), sem vazamento.
   */
  private posicionarPill(index: number, instant = false): void {
    const container = this.navContainerRef?.nativeElement;
    const pill = this.namePillRef?.nativeElement;
    const items = this.getNavItems();
    const item = items[index];

    if (!container || !pill || !item || this.isDesktop()) return;

    // Força a visibilidade total do label para medir a largura real
    const label = item.querySelector<HTMLElement>('.item-label');
    const prevWidth = label?.style.width ?? '';
    const prevOpacity = label?.style.opacity ?? '';
    const prevTransform = label?.style.transform ?? '';

    if (label) {
      label.style.width = 'auto';
      label.style.opacity = '1';
      label.style.transform = 'translateX(0)';
    }

    // Força reflow
    void item.offsetWidth;

    const itemRect = item.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();

    const left = itemRect.left - containerRect.left;
    const width = itemRect.width;

    // Restaura estilos do label
    if (label) {
      label.style.width = prevWidth;
      label.style.opacity = prevOpacity;
      label.style.transform = prevTransform;
    }

    if (instant) {
      pill.style.transition = 'none';
    }

    pill.style.left = `${left}px`;
    pill.style.width = `${width}px`;

    if (instant) {
      // Garante que o "sem transição" seja aplicado apenas neste frame
      requestAnimationFrame(() => {
        pill.style.transition = '';
      });
    }
  }
}
