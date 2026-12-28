import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-acompanhamento-alertas-banner',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './acompanhamento-alertas-banner.html',
  styleUrl: './acompanhamento-alertas-banner.css'
})
export class AcompanhamentoAlertasBannerComponent {
  readonly alertasAtivos = input.required<boolean>();
  readonly pushAtivo = input.required<boolean>();
  readonly telaMantidaAcesa = input.required<boolean>();
  readonly isIosSemPwa = input<boolean>(false);

  readonly ativar = output<void>();
  readonly testarSom = output<void>();
}
