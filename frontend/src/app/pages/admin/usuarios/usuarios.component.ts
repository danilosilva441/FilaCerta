import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { NotificationService } from '../../../core/services/notification.service';
import { UsuarioService } from '../../../core/services/usuario.service';
import { UsuarioFormComponent } from './components/usuario-form/usuario-form';
import { CriarUsuarioPayload } from './usuarios.types';

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [UsuarioFormComponent],
  templateUrl: './usuarios.component.html',
  styleUrls: ['./usuarios.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsuariosComponent {
  private readonly usuarioService = inject(UsuarioService);
  private readonly notificationService = inject(NotificationService);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly formComponent = viewChild(UsuarioFormComponent);

  readonly isProcessando = signal(false);

  voltar(): void {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      this.location.back();
    } else {
      void this.router.navigate(['/caixa/painel']);
    }
  }

  salvarUsuario(payload: CriarUsuarioPayload): void {
    if (this.isProcessando()) return;

    this.isProcessando.set(true);

    this.usuarioService
      .criarUsuario(payload)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.isProcessando.set(false)),
      )
      .subscribe({
        next: () => {
          this.notificationService.sucesso(
            'Usuário criado',
            'O novo acesso foi criado com sucesso.',
          );
          this.formComponent()?.resetar();
        },
        error: (err: unknown) => {
          this.notificationService.erro('Erro', this.extrairMensagemErro(err));
        },
      });
  }

  private extrairMensagemErro(err: unknown): string {
    const padrao = 'Erro ao criar usuário. Verifique as permissões.';
    const payload = (err as { error?: unknown })?.error;
    if (!payload) return padrao;

    try {
      const parsed = (typeof payload === 'string' ? JSON.parse(payload) : payload) as {
        mensagem?: string;
        message?: string;
      };
      return parsed?.mensagem || parsed?.message || padrao;
    } catch {
      return padrao;
    }
  }
}
