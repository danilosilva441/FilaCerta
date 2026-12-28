import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-acompanhamento-status-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './acompanhamento-status-header.html',
  styleUrl: './acompanhamento-status-header.css'
})
export class AcompanhamentoStatusHeaderComponent {
  readonly numero = input.required<number>();
  readonly status = input.required<string>();
  readonly mensagem = input.required<string>();

  readonly classeCirculo = computed(() => {
    switch (this.status()) {
      case 'RECEBIDO':
        return 'bg-info-light text-info';
      case 'PREPARANDO':
        return 'bg-warning-light text-warning circle-pulse';
      case 'PRONTO':
        return 'bg-success-light text-success circle-bounce';
      case 'SERVIDO':
        return 'bg-success text-white';
      case 'ENTREGUE':
        return 'bg-success-light text-success ring-2 ring-success/30 circle-bounce';
      case 'CANCELADO':
        return 'bg-danger-light text-danger';
      default:
        return 'bg-gray-100 text-gray-500';
    }
  });

  readonly classeMensagem = computed(() => {
    const status = this.status();
    if (status === 'PRONTO' || status === 'SERVIDO') return 'text-success';
    if (status === 'CANCELADO') return 'text-danger';
    return 'text-gray-600';
  });
}
