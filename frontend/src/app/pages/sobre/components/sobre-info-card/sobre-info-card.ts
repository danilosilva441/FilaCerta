import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DadosLoja } from '../../sobre-contato.types';

@Component({
  selector: 'app-sobre-info-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './sobre-info-card.css',
  templateUrl: './sobre-info-card.html',
})
export class SobreInfoCardComponent {
  readonly loja = input.required<DadosLoja>();
}
