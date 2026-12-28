import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { CriarUsuarioPayload, OPCOES_ROLE, RoleUsuario } from '../../usuarios.types';

@Component({
  selector: 'app-usuario-form',
  standalone: true,
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './usuario-form.css',
  templateUrl: './usuario-form.html',
})
export class UsuarioFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly isProcessando = input<boolean>(false);
  readonly salvar = output<CriarUsuarioPayload>();

  readonly mostrarSenha = signal(false);
  readonly opcoesRole = OPCOES_ROLE;

  readonly form = this.fb.group({
    username: ['', [Validators.required, Validators.minLength(4)]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    role: this.fb.control<RoleUsuario>('DONO', [Validators.required]),
  });

  toggleSenha(): void {
    this.mostrarSenha.update((visivel) => !visivel);
  }

  campoInvalido(campo: 'username' | 'password'): boolean {
    const control = this.form.controls[campo];
    return control.invalid && control.touched;
  }

  aoEnviar(): void {
    if (this.isProcessando()) return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { username, password, role } = this.form.getRawValue();
    this.salvar.emit({
      username: username.trim(),
      password,
      role,
    });
  }

  resetar(): void {
    this.form.reset({ username: '', password: '', role: 'DONO' });
    this.mostrarSenha.set(false);
  }
}
