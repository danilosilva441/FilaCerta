import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';

import { SobreInfoCardComponent } from './components/sobre-info-card/sobre-info-card';
import { DADOS_LOJA } from './sobre-contato.types';

@Component({
  selector: 'app-sobre-contato',
  standalone: true,
  imports: [SobreInfoCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sobre-contato.html',
  styleUrls: ['./sobre-contato.css'],
})
export class SobreContatoComponent {
  private readonly location = inject(Location);
  private readonly router = inject(Router);

  readonly loja = DADOS_LOJA;

  voltar(): void {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      this.location.back();
    } else {
      void this.router.navigate(['/']);
    }
  }
}
