import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, debounceTime, merge, of, switchMap, timer } from 'rxjs';

import { CaixaService } from '../../../core/services/caixa.service';
import { WebsocketService } from '../../../core/services/websocket.service';

import { HomeBrandHeaderComponent } from './components/home-brand-header/home-brand-header';
import {
  HomeStatusCardComponent,
  StatusLoja,
} from './components/home-status-card/home-status-card';

const INTERVALO_FALLBACK_MS = 15_000;

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, HomeBrandHeaderComponent, HomeStatusCardComponent],
  templateUrl: './home.html',
  styleUrls: ['./home.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent implements OnInit {
  private readonly caixaService = inject(CaixaService);
  private readonly websocketService = inject(WebsocketService);
  private readonly destroyRef = inject(DestroyRef);

  readonly statusLoja = signal<StatusLoja>('CARREGANDO');

  ngOnInit(): void {
    // Reage instantaneamente a eventos de caixa via WebSocket,
    // mantendo carga inicial + fallback periódico caso o WS oscile.
    merge(
      timer(0, INTERVALO_FALLBACK_MS),
      this.websocketService.caixa$.pipe(debounceTime(150)),
    )
      .pipe(
        switchMap(() =>
          this.caixaService.buscarCaixaAtual().pipe(
            catchError(() => of(null)),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((caixa) => {
        if (caixa?.status === 'ABERTO') {
          this.statusLoja.set(caixa.cozinhaPausada === true ? 'PAUSADO' : 'ABERTO');
        } else {
          this.statusLoja.set('FECHADO');
        }
      });
  }
}
