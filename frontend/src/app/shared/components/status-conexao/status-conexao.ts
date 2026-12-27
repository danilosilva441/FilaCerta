import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { WebsocketService } from '../../../core/services/websocket.service';

@Component({
  selector: 'app-status-conexao',
  standalone: true,
  imports: [NgClass],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './status-conexao.html'
})

export class StatusConexaoComponent {
  private readonly websocketService = inject(WebsocketService);

  readonly status = this.websocketService.statusConexao;
  readonly girando = signal(false);

  readonly atualizar = output<void>();

  tooltip(): string {
    switch (this.status()) {
      case 'CONECTADO':
        return 'Tempo real conectado — toque para atualizar manualmente';
      case 'DESCONECTADO':
        return 'Sem conexão — toque para tentar reconectar';
      default:
        return 'Reconectando ao servidor — toque para forçar atualização';
    }
  }

  aoAtualizar(): void {
    this.girando.set(true);
    this.websocketService.reconectarManual();
    this.atualizar.emit();
    setTimeout(() => this.girando.set(false), 600);
  }
}
