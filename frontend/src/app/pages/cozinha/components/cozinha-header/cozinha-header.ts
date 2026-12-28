import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { StatusConexaoComponent } from '../../../../shared/components/status-conexao/status-conexao';
import { AbaCozinha } from '../../fila-cozinha.types';

@Component({
  selector: 'app-cozinha-header',
  standalone: true,
  imports: [StatusConexaoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './cozinha-header.css',
  templateUrl: './cozinha-header.html',
})
export class CozinhaHeaderComponent {
  readonly abaAtiva = input.required<AbaCozinha>();
  readonly somAtivado = input.required<boolean>();
  readonly qtdRecebidos = input.required<number>();
  readonly qtdEmPreparo = input.required<number>();
  readonly qtdProntos = input.required<number>();

  readonly abaChange = output<AbaCozinha>();
  readonly alternarSom = output<void>();
  readonly abrirQrCode = output<void>();
  readonly atualizarFila = output<void>();
}
