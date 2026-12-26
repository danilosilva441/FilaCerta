import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ResumoCaixa } from '../../../../core/models/caixa-diario.model';

@Component({
  selector: 'app-caixa-financeiro',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './caixa-financeiro.html',
})
export class CaixaFinanceiroComponent {
  readonly resumo = input<ResumoCaixa | null>(null);
  readonly isProcessando = input<boolean>(false);

  readonly fechar = output<void>();

  readonly valoresVisiveis = signal<boolean>(
    localStorage.getItem('filacerta_valores_visiveis') !== 'false',
  );

  toggleVisibilidadeValores(): void {
    const novo = !this.valoresVisiveis();
    this.valoresVisiveis.set(novo);
    localStorage.setItem('filacerta_valores_visiveis', String(novo));
  }
}
