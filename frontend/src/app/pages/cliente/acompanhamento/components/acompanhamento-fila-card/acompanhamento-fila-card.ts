import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FilaInfoResponse } from '../../../../../core/models/pedido.model';

@Component({
  selector: 'app-acompanhamento-fila-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './acompanhamento-fila-card.html',
  styleUrl: './acompanhamento-fila-card.css'
})
export class AcompanhamentoFilaCardComponent {
  readonly fila = input.required<FilaInfoResponse>();

  readonly classeContainer = computed(() => {
    switch (this.fila().marco) {
      case 'CHEGANDO_PERTO':
        return 'bg-amber-50/70 border-amber-300';
      case 'PROXIMO':
      case 'NA_CHAPA':
        return 'bg-orange-50 border-orange-400';
      default:
        return 'bg-white border-gray-200';
    }
  });

  readonly classeBadge = computed(() => {
    switch (this.fila().marco) {
      case 'CHEGANDO_PERTO':
        return 'bg-amber-200 text-amber-900';
      case 'PROXIMO':
      case 'NA_CHAPA':
        return 'bg-orange-500 text-white animate-pulse';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  });
}
