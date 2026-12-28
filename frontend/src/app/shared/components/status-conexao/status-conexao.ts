import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { WebsocketService } from '../../../core/services/websocket.service';

@Component({
  selector: 'app-status-conexao',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './status-conexao.html',
})
export class StatusConexaoComponent {
  private readonly websocketService = inject(WebsocketService);

  readonly status = this.websocketService.statusConexao;
  readonly girando = signal(false);

  readonly atualizar = output<void>();

  readonly label = computed(() => {
    switch (this.status()) {
      case 'CONECTADO':
        return 'Online';
      case 'DESCONECTADO':
        return 'Offline';
      default:
        return 'Reconectando...';
    }
  });

  readonly tooltip = computed(() => {
    switch (this.status()) {
      case 'CONECTADO':
        return 'Tempo real conectado — toque para atualizar manualmente';
      case 'DESCONECTADO':
        return 'Sem conexão — toque para tentar reconectar';
      default:
        return 'Reconectando ao servidor — toque para forçar atualização';
    }
  });

  readonly classeBadge = computed(() => {
    switch (this.status()) {
      case 'CONECTADO':
        return 'bg-emerald-100/90 text-emerald-800 border-emerald-300 hover:bg-emerald-200/80 shadow-sm shadow-emerald-600/10';
      case 'DESCONECTADO':
        return 'bg-red-100/90 text-red-800 border-red-300 hover:bg-red-200/80 shadow-sm shadow-red-600/10';
      default:
        return 'bg-amber-100/90 text-amber-900 border-amber-300 hover:bg-amber-200/80 shadow-sm shadow-amber-600/10';
    }
  });

  readonly classeDot = computed(() => {
    switch (this.status()) {
      case 'CONECTADO':
        return 'bg-emerald-500 ring-2 ring-emerald-500/30';
      case 'DESCONECTADO':
        return 'bg-red-600 ring-2 ring-red-500/30 animate-pulse';
      default:
        return 'bg-amber-500 ring-2 ring-amber-500/30 animate-pulse';
    }
  });

  aoAtualizar(): void {
    this.girando.set(true);
    this.websocketService.reconectarManual();
    this.atualizar.emit();
    setTimeout(() => this.girando.set(false), 600);
  }
}
