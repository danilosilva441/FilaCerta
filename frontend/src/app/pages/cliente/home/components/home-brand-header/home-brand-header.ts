import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-home-brand-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-brand-header.html',
  styleUrl: './home-brand-header.css'
})
export class HomeBrandHeaderComponent {
  readonly nomeLoja = input<string>('Mikael Lanches');
  readonly slogan = input<string>('"Bora rochedo(a)!"');
}
