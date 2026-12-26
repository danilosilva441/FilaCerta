import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-caixa-abertura',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './caixa-abertura.html',
})
export class CaixaAberturaComponent {
  readonly isProcessando = input<boolean>(false);
  readonly abrir = output<number>();

  readonly valorAbertura = signal<number>(0);

  readonly verHistorico = output<void>();

  aoAbrir(): void {
    this.abrir.emit(Number(this.valorAbertura()) || 0);
  }
}
