import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export type StatusLoja = 'CARREGANDO' | 'ABERTO' | 'PAUSADO' | 'FECHADO';

@Component({
  selector: 'app-home-status-card',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './home-status-card.css',
  templateUrl: './home-status-card.html',
})
export class HomeStatusCardComponent {
  readonly status = input.required<StatusLoja>();
  readonly diasFuncionamento = input<string>('Quinta a Domingo');
  readonly horarioFuncionamento = input<string>('15:00 às 23:30');
}
