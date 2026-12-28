import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-navbar-dropdown',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './navbar-dropdown.css',
  templateUrl: './navbar-dropdown.html',
})
export class NavbarDropdownComponent {
  readonly navegar = output<void>();
  readonly sair = output<void>();
}
