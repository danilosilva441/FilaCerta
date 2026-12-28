import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { LoginCredenciais, LoginFormComponent } from './components/login-form/login-form';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [RouterLink, LoginFormComponent],
  templateUrl: './login.html',
  styleUrls: ['./login.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notificationService = inject(NotificationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly isLoading = signal(false);
  readonly mensagemErro = signal('');

  ngOnInit(): void {
    if (this.authService.isLogado()) {
      void this.router.navigate(['/caixa/painel']);
    }
  }

  fazerLogin(credenciais: LoginCredenciais): void {
    if (this.isLoading()) return;

    if (!credenciais.username || !credenciais.password) {
      this.mensagemErro.set('Preencha usuário e senha!');
      return;
    }

    this.isLoading.set(true);
    this.mensagemErro.set('');

    this.authService
      .login(credenciais.username, credenciais.password)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isLoading.set(false)),
      )
      .subscribe({
        next: () => {
          this.notificationService.sucesso('Bem-vindo!', 'Login realizado com sucesso.');
          void this.router.navigate(['/caixa/painel']);
        },
        error: (err: { status?: number }) => {
          if (err.status === 429) {
            const msg = 'Muitas tentativas incorretas. Por segurança, aguarde 5 minutos.';
            this.mensagemErro.set(msg);
            this.notificationService.erro('Bloqueado', msg);
          } else if (err.status === 401) {
            const msg = 'Usuário ou senha incorretos.';
            this.mensagemErro.set(msg);
            this.notificationService.erro('Acesso Negado', msg);
          } else {
            const msg = 'Ocorreu um erro ao tentar fazer login. Verifique sua conexão.';
            this.mensagemErro.set(msg);
            this.notificationService.erro('Erro', msg);
          }
        },
      });
  }
}
