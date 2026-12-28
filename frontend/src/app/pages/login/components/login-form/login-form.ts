import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

export interface LoginCredenciais {
  username: string;
  password: string;
}

@Component({
  selector: 'app-login-form',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      .input-mobile-safe {
        font-size: 16px;
      }

      .input-action {
        -webkit-tap-highlight-color: transparent;
      }
    `,
  ],
  template: `
    <form class="space-y-5" (ngSubmit)="aoEnviar()" novalidate>
      <!-- Usuário -->
      <div class="w-full">
        <label for="username" class="block text-sm font-bold text-gray-700 mb-1.5">Usuário</label>
        <div class="group relative flex items-center">
          <span
            class="absolute left-3.5 text-gray-400 group-focus-within:text-primary-600 pointer-events-none flex items-center justify-center transition-colors"
            aria-hidden="true"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="w-5 h-5"
            >
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
              <circle cx="12" cy="7" r="4"></circle>
            </svg>
          </span>

          <input
            id="username"
            type="text"
            name="username"
            autocomplete="username"
            autocapitalize="none"
            spellcheck="false"
            [ngModel]="username()"
            (ngModelChange)="aoAlterarUsername($event)"
            class="input-mobile-safe w-full pl-11 pr-4 py-3.5 bg-gray-50 border border-gray-300 rounded-xl font-medium text-gray-900 placeholder:text-gray-400 focus:bg-white focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-all duration-200 outline-none"
            placeholder="Digite seu usuário"
            aria-required="true"
          />
        </div>
      </div>

      <!-- Senha -->
      <div class="w-full">
        <label for="password" class="block text-sm font-bold text-gray-700 mb-1.5">Senha</label>
        <div class="group relative flex items-center">
          <span
            class="absolute left-3.5 text-gray-400 group-focus-within:text-primary-600 pointer-events-none flex items-center justify-center transition-colors"
            aria-hidden="true"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="w-5 h-5"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
            </svg>
          </span>

          <input
            id="password"
            [type]="mostrarSenha() ? 'text' : 'password'"
            name="password"
            autocomplete="current-password"
            [ngModel]="password()"
            (ngModelChange)="aoAlterarPassword($event)"
            class="input-mobile-safe w-full pl-11 pr-11 py-3.5 bg-gray-50 border border-gray-300 rounded-xl font-medium text-gray-900 placeholder:text-gray-400 focus:bg-white focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-all duration-200 outline-none"
            placeholder="••••••••"
            aria-required="true"
          />

          <button
            type="button"
            class="input-action absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 group-focus-within:text-gray-500 bg-transparent transition-colors touch-manipulation hover:text-primary-600 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            (click)="toggleMostrarSenha()"
            [attr.aria-label]="mostrarSenha() ? 'Ocultar senha' : 'Mostrar senha'"
            [attr.aria-pressed]="mostrarSenha()"
          >
            @if (mostrarSenha()) {
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="w-4 h-4"
                aria-hidden="true"
              >
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                <circle cx="12" cy="12" r="3"></circle>
              </svg>
            } @else {
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="w-4 h-4"
                aria-hidden="true"
              >
                <path
                  d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"
                ></path>
                <line x1="1" y1="1" x2="23" y2="23"></line>
              </svg>
            }
          </button>
        </div>
      </div>

      <!-- Botão Entrar -->
      <button
        type="submit"
        class="w-full py-4 px-6 bg-primary-600 text-white rounded-xl font-black text-base tracking-wide uppercase shadow-lg shadow-primary-600/25 hover:bg-primary-700 active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed transition-all duration-200 flex justify-center items-center gap-2 min-h-[56px] touch-manipulation select-none"
        [disabled]="isLoading()"
        [attr.aria-busy]="isLoading()"
      >
        @if (isLoading()) {
          <svg
            class="w-5 h-5 animate-spin"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle
              class="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              stroke-width="4"
            ></circle>
            <path
              class="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 0 1 8-8V0C5.4 0 0 5.4 0 12h4zm2 5.3A8 8 0 0 1 4 12H0c0 3.0 1.1 5.8 3 7.9l3-2.6z"
            ></path>
          </svg>
          <span>Validando...</span>
        } @else {
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="w-5 h-5"
            aria-hidden="true"
          >
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"></path>
            <polyline points="10 17 15 12 10 7"></polyline>
            <line x1="15" y1="12" x2="3" y2="12"></line>
          </svg>
          <span>ENTRAR</span>
        }
      </button>
    </form>
  `,
})
export class LoginFormComponent {
  readonly isLoading = input<boolean>(false);

  readonly entrar = output<LoginCredenciais>();
  readonly limparErro = output<void>();

  readonly username = signal('');
  readonly password = signal('');
  readonly mostrarSenha = signal(false);

  toggleMostrarSenha(): void {
    this.mostrarSenha.update((visivel) => !visivel);
  }

  aoAlterarUsername(valor: string): void {
    this.username.set(valor);
    this.limparErro.emit();
  }

  aoAlterarPassword(valor: string): void {
    this.password.set(valor);
    this.limparErro.emit();
  }

  aoEnviar(): void {
    if (this.isLoading()) return;
    this.entrar.emit({
      username: this.username().trim(),
      password: this.password(),
    });
  }
}
