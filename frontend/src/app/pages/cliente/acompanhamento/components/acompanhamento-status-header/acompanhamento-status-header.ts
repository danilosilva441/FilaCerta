import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-acompanhamento-status-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './acompanhamento-status-header.html',
  styleUrl: './acompanhamento-status-header.css',
})
export class AcompanhamentoStatusHeaderComponent {
  readonly numero = input.required<number>();
  readonly status = input.required<string>();
  readonly mensagem = input.required<string>();

  readonly classeCirculo = computed(() => {
    switch (this.status()) {
      case 'RECEBIDO':
        return 'bg-sky-50 text-sky-600 border border-sky-200/70';
      case 'PREPARANDO':
        return 'bg-amber-50 text-amber-600 border border-amber-200/70';
      case 'PRONTO':
        return 'bg-emerald-50 text-emerald-600 border border-emerald-200/70';
      case 'SERVIDO':
        return 'bg-emerald-600 text-white';
      case 'ENTREGUE':
        return 'bg-emerald-50 text-emerald-600 border border-emerald-200/70 ring-2 ring-emerald-300/50';
      case 'CANCELADO':
        return 'bg-red-50 text-red-600 border border-red-200/70';
      default:
        return 'bg-gray-100 text-gray-500 border border-gray-200/70';
    }
  });

  readonly classeAura = computed(() => {
    switch (this.status()) {
      case 'PREPARANDO':
        return 'aura-preparando';
      case 'PRONTO':
        return 'aura-pronto';
      case 'ENTREGUE':
        return 'aura-entregue';
      default:
        return '';
    }
  });

  readonly classeMensagem = computed(() => {
    const status = this.status();
    if (status === 'PRONTO' || status === 'SERVIDO') return 'text-emerald-600';
    if (status === 'CANCELADO') return 'text-red-600';
    return 'text-gray-600';
  });
}
