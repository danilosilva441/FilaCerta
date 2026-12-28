import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export type ResultadoAtivacaoPush = 'ATIVADO' | 'NEGADO' | 'NAO_SUPORTADO' | 'INDISPONIVEL' | 'ERRO';

interface PushPublicKeyResponse {
  enabled: boolean;
  publicKey: string;
}

@Injectable({
  providedIn: 'root',
})
export class PushNotificationService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/push`;

  readonly pushAtivo = signal<boolean>(false);

  suportaPush(): boolean {
    return (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window &&
      window.isSecureContext
    );
  }

  isIosSemPwa(): boolean {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    return isIos && !standalone;
  }

  permissaoAtual(): NotificationPermission | 'unsupported' {
    if (!this.suportaPush()) return 'unsupported';
    return Notification.permission;
  }

  async ativarPushParaPedido(
    codigoAcompanhamento: string,
    apenasSeJaPermitido = false,
  ): Promise<ResultadoAtivacaoPush> {
    if (!this.suportaPush()) {
      this.pushAtivo.set(false);
      return 'NAO_SUPORTADO';
    }

    try {
      const config = await firstValueFrom(
        this.http.get<PushPublicKeyResponse>(`${this.apiUrl}/public-key`),
      );

      if (!config?.enabled || !config.publicKey) {
        this.pushAtivo.set(false);
        return 'INDISPONIVEL';
      }

      let permissao = Notification.permission;
      if (permissao === 'default') {
        if (apenasSeJaPermitido) {
          return 'NEGADO';
        }
        permissao = await Notification.requestPermission();
      }

      if (permissao !== 'granted') {
        this.pushAtivo.set(false);
        return 'NEGADO';
      }

      const registration = await navigator.serviceWorker.register('/sw-push.js', { scope: '/' });
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: this.urlBase64ToUint8Array(config.publicKey),
        });
      }

      const json = subscription.toJSON();
      const p256dh = json.keys?.['p256dh'];
      const auth = json.keys?.['auth'];

      if (!subscription.endpoint || !p256dh || !auth) {
        this.pushAtivo.set(false);
        return 'ERRO';
      }

      await firstValueFrom(
        this.http.post<void>(`${this.apiUrl}/subscriptions`, {
          codigoAcompanhamento,
          endpoint: subscription.endpoint,
          p256dh,
          auth,
        }),
      );

      this.pushAtivo.set(true);
      return 'ATIVADO';
    } catch (err) {
      console.warn('Falha ao ativar Web Push:', err);
      this.pushAtivo.set(false);
      return 'ERRO';
    }
  }

  private urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const output = new Uint8Array(new ArrayBuffer(rawData.length));
    for (let i = 0; i < rawData.length; i++) {
      output[i] = rawData.charCodeAt(i);
    }
    return output;
  }
}
