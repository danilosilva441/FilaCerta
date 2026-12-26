import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';

import {
  CaixaHistoricoItem,
  HistoricoCaixaResponse,
  ResumoCaixa,
} from '../../../../core/models/caixa-diario.model';
import { CaixaService } from '../../../../core/services/caixa.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { ModalFechamentoComponent } from '../modal-fechamento/modal-fechamento';

type PresetPeriodo = 7 | 30 | 90 | 'CUSTOM';

@Component({
  selector: 'app-caixa-historico',
  standalone: true,
  imports: [DecimalPipe, DatePipe, FormsModule, ModalFechamentoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './caixa-historico.html'

})
export class CaixaHistoricoComponent implements OnInit {
  private readonly caixaService = inject(CaixaService);
  private readonly notificationService = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly presetAtivo = signal<PresetPeriodo>(30);
  readonly dataInicio = signal<string>('');
  readonly dataFim = signal<string>('');
  readonly carregando = signal<boolean>(false);
  readonly carregandoDetalheId = signal<number | null>(null);
  readonly historico = signal<HistoricoCaixaResponse | null>(null);

  readonly resumoSelecionado = signal<ResumoCaixa | null>(null);
  readonly tituloModal = signal<string>('Resumo do Turno');
  readonly subtituloModal = signal<string>('');

  ngOnInit(): void {
    this.aplicarPreset(30);
  }

  aplicarPreset(dias: 7 | 30 | 90): void {
    this.presetAtivo.set(dias);
    const hoje = new Date();
    const inicio = new Date(hoje);
    inicio.setDate(hoje.getDate() - dias);

    this.dataFim.set(this.formatarDataLocal(hoje));
    this.dataInicio.set(this.formatarDataLocal(inicio));
    this.buscarHistorico();
  }

  buscarHistorico(): void {
    this.carregando.set(true);
    this.caixaService
      .listarHistorico(this.dataInicio(), this.dataFim())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.carregando.set(false)),
      )
      .subscribe({
        next: (resp) => this.historico.set(resp),
        error: () =>
          this.notificationService.erro('Erro', 'Não foi possível carregar o histórico de caixas.'),
      });
  }

  abrirDetalheTurno(turno: CaixaHistoricoItem): void {
    if (this.carregandoDetalheId() !== null) return;

    this.carregandoDetalheId.set(turno.caixaId);
    this.caixaService
      .obterResumoAtual(turno.caixaId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.carregandoDetalheId.set(null)),
      )
      .subscribe({
        next: (resumo) => {
          const [ano, mes, dia] = turno.data.split('-');
          this.tituloModal.set(`Turno de ${dia}/${mes}/${ano}`);
          this.subtituloModal.set(`Caixa #${turno.caixaId} • Encerrado`);
          this.resumoSelecionado.set(resumo);
        },
        error: () =>
          this.notificationService.erro('Erro', 'Não foi possível carregar o resumo deste turno.'),
      });
  }

  private formatarDataLocal(d: Date): string {
    const ano = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
  }
}
