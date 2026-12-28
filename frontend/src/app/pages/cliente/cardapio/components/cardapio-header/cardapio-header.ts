import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-cardapio-header',
  standalone: true,
  imports: [RouterModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './cardapio-header.css',
  templateUrl: './cardapio-header.html',
})
export class CardapioHeaderComponent {
  readonly isModoEdicao = input<boolean>(false);
  readonly isModoAcrescimo = input<boolean>(false);
  readonly comNavbar = input<boolean>(false);
}
