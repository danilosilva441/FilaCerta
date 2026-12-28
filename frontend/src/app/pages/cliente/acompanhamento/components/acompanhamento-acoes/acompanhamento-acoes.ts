import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'app-acompanhamento-acoes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './acompanhamento-acoes.html',
  styleUrl: './acompanhamento-acoes.css'
})
export class AcompanhamentoAcoesComponent {
  readonly status = input.required<string>();

  readonly editar = output<void>();
  readonly adicionarMais = output<void>();
  readonly cancelar = output<void>();
  readonly novoPedido = output<void>();

  readonly podeEditar = computed(() => this.status() === 'RECEBIDO');

  readonly podePedirMais = computed(() => {
    const s = this.status();
    return s === 'PRONTO' || s === 'SERVIDO';
  });

  readonly podeCancelar = computed(() => {
    const s = this.status();
    return s === 'AGUARDANDO' || s === 'RECEBIDO';
  });

  readonly isCancelado = computed(() => this.status() === 'CANCELADO');

  readonly mostrarNovoPedido = computed(() => {
    const s = this.status();
    return s === 'ENTREGUE' || s === 'CANCELADO';
  });
}
