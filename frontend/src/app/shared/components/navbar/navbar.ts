import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { ModalService } from '../../../core/services/modal.service';
import { NavbarDropdownComponent } from './components/navbar-dropdown/navbar-dropdown';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, NavbarDropdownComponent],
  templateUrl: './navbar.html',
  styleUrls: ['./navbar.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavbarComponent implements AfterViewInit, OnDestroy {
  private readonly modalService = inject(ModalService);
  public readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly navContainerRef = viewChild<ElementRef<HTMLDivElement>>('navContainer');
  private readonly namePillRef = viewChild<ElementRef<HTMLDivElement>>('namePill');

  readonly menuAberto = signal(false);
  readonly activeIndex = signal(0);

  private lastContainerWidth = 0;
  private resizeObserver?: ResizeObserver;
  private pillCurrentWidth = 0;
  private pillSettleTimer?: ReturnType<typeof setTimeout>;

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
    const container = this.navContainerRef()?.nativeElement;
    if (container && typeof ResizeObserver !== 'undefined') {
      this.lastContainerWidth = container.clientWidth;

      this.resizeObserver = new ResizeObserver(() => {
        if (this.isDesktop()) return;

        const novaLargura = container.clientWidth;
        if (Math.abs(novaLargura - this.lastContainerWidth) > 1) {
          this.lastContainerWidth = novaLargura;
          requestAnimationFrame(() => this.posicionarPill(this.activeIndex(), true));
        }
      });
      this.resizeObserver.observe(container);
    }

    requestAnimationFrame(() => this.sincronizarComRota(true));
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    if (this.pillSettleTimer) clearTimeout(this.pillSettleTimer);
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
      mensagem: 'Você precisará fazer login novamente para acessar o painel.',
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
    if (
      url.startsWith('/estoque') ||
      url.startsWith('/configuracoes') ||
      url.startsWith('/usuarios')
    ) {
      return 3;
    }
    return 0;
  }

  private sincronizarComRota(instant: boolean): void {
    this.setActive(this.calcularIndexDaRota(), instant);
  }

  private setActive(index: number, instant = false): void {
    const items = this.getNavItems();
    if (items.length === 0) return;

    const safeIndex = Math.min(Math.max(index, 0), items.length - 1);
    this.activeIndex.set(safeIndex);

    if (this.isDesktop()) return;

    requestAnimationFrame(() => this.posicionarPill(safeIndex, instant));
  }

  private posicionarPill(index: number, instant = false): void {
    const container = this.navContainerRef()?.nativeElement;
    const pill = this.namePillRef()?.nativeElement;
    const item = this.getNavItems()[index];

    if (!container || !pill || !item || this.isDesktop()) return;

    if (this.pillSettleTimer) {
      clearTimeout(this.pillSettleTimer);
      this.pillSettleTimer = undefined;
    }

    // Mede no estado final exato (sem interferência de transições em andamento)
    const label = item.querySelector<HTMLElement>('.item-label');
    const prevItem = {
      transition: item.style.transition,
      padding: item.style.padding,
      gap: item.style.gap,
    };
    const prevLabel = {
      transition: label?.style.transition ?? '',
      width: label?.style.width ?? '',
      opacity: label?.style.opacity ?? '',
      transform: label?.style.transform ?? '',
    };

    item.style.transition = 'none';
    item.style.padding = '0 18px 0 14px';
    item.style.gap = '6px';
    if (label) {
      label.style.transition = 'none';
      label.style.width = 'auto';
      label.style.opacity = '1';
      label.style.transform = 'translateX(0)';
    }
    void item.offsetWidth;

    const itemRect = item.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const targetX = itemRect.left - containerRect.left;
    const targetWidth = itemRect.width;

    item.style.padding = prevItem.padding;
    item.style.gap = prevItem.gap;
    if (label) {
      label.style.width = prevLabel.width;
      label.style.opacity = prevLabel.opacity;
      label.style.transform = prevLabel.transform;
    }
    void item.offsetWidth;
    item.style.transition = prevItem.transition;
    if (label) label.style.transition = prevLabel.transition;

    // Respeita movimento reduzido do sistema
    const prefereReduzido =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (instant || prefereReduzido) {
      pill.classList.remove('is-running', 'is-settling');
      pill.style.transition = 'none';
      pill.style.transform = `translateX(${targetX}px)`;
      pill.style.width = `${targetWidth}px`;
      this.pillCurrentWidth = targetWidth;

      requestAnimationFrame(() => {
        pill.style.transition = '';
      });
      return;
    }

    const sameWidth = Math.abs(this.pillCurrentWidth - targetWidth) < 1;
    if (sameWidth) {
      pill.classList.remove('is-settling');
      pill.style.transform = `translateX(${targetX}px)`;
      return;
    }

    pill.classList.add('is-running');
    pill.classList.remove('is-settling');
    pill.style.transform = `translateX(${targetX}px)`;

    this.pillSettleTimer = setTimeout(() => {
      pill.classList.remove('is-running');
      pill.classList.add('is-settling');
      pill.style.width = `${targetWidth}px`;
      this.pillCurrentWidth = targetWidth;

      this.pillSettleTimer = setTimeout(() => {
        pill.classList.remove('is-settling');
      }, 300);
    }, 420);
  }
}
