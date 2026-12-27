import { Injectable, OnDestroy, signal } from '@angular/core';
import { Client, IFrame } from '@stomp/stompjs';
import { Subject } from 'rxjs';
import { environment } from '../../../environments/environment';

export type StatusConexaoWs = 'CONECTANDO' | 'CONECTADO' | 'RECONECTANDO' | 'DESCONECTADO';

@Injectable({
  providedIn: 'root',
})
export class WebsocketService implements OnDestroy {
  private readonly stompClient: Client;

  private readonly caixaSubject = new Subject<void>();
  private readonly pedidosSubject = new Subject<void>();
  private readonly statusSignal = signal<StatusConexaoWs>('CONECTANDO');

  readonly caixa$ = this.caixaSubject.asObservable();
  readonly pedidos$ = this.pedidosSubject.asObservable();
  readonly statusConexao = this.statusSignal.asReadonly();

  private jaConectouAntes = false;

  private readonly aoMudarVisibilidade = (): void => {
    if (document.visibilityState !== 'visible') return;

    if (!this.stompClient.connected) {
      this.reconectarManual();
    } else {
      // Garante sincronia caso o navegador tenha pausado eventos em segundo plano
      this.emitirRessincronizacao();
    }
  };

  private readonly aoFicarOnline = (): void => {
    this.reconectarManual();
  };

  private readonly aoFicarOffline = (): void => {
    this.statusSignal.set('DESCONECTADO');
  };

  constructor() {
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsHost =
      window.location.hostname === 'localhost' ? 'localhost:8080' : window.location.host;
    const wsUrl = `${wsProtocol}//${wsHost}/api/ws-filacerta`;

    this.stompClient = new Client({
      brokerURL: wsUrl,
      reconnectDelay: 4000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      debug: environment.production ? () => {} : (msg: string) => console.debug('[WS]', msg),

      onConnect: () => {
        this.statusSignal.set('CONECTADO');
        this.logDev('🟢 Conectado ao WebSocket com sucesso!');

        this.stompClient.subscribe('/topic/caixa', () => {
          this.logDev('📢 Aviso do Caixa recebido!');
          this.caixaSubject.next();
        });

        this.stompClient.subscribe('/topic/pedidos', () => {
          this.logDev('🍔 Aviso de Pedido recebido!');
          this.pedidosSubject.next();
        });

        // Se reconectou após uma queda, força atualização das telas abertas
        if (this.jaConectouAntes) {
          this.emitirRessincronizacao();
        }
        this.jaConectouAntes = true;
      },

      onDisconnect: () => {
        this.statusSignal.set(navigator.onLine ? 'RECONECTANDO' : 'DESCONECTADO');
        this.logDev('🔴 Desconectado do WebSocket.');
      },

      onWebSocketClose: () => {
        this.statusSignal.set(navigator.onLine ? 'RECONECTANDO' : 'DESCONECTADO');
      },

      onWebSocketError: () => {
        this.statusSignal.set(navigator.onLine ? 'RECONECTANDO' : 'DESCONECTADO');
      },

      onStompError: (frame: IFrame) => {
        this.statusSignal.set('RECONECTANDO');
        if (!environment.production) {
          console.error('❌ Erro no WebSocket:', frame.headers['message']);
        }
      },
    });

    if (typeof window !== 'undefined') {
      document.addEventListener('visibilitychange', this.aoMudarVisibilidade);
      window.addEventListener('online', this.aoFicarOnline);
      window.addEventListener('offline', this.aoFicarOffline);
    }

    this.stompClient.activate();
  }

  reconectarManual(): void {
    if (!navigator.onLine) {
      this.statusSignal.set('DESCONECTADO');
      return;
    }

    if (this.stompClient.connected) {
      this.statusSignal.set('CONECTADO');
      this.emitirRessincronizacao();
      return;
    }

    this.statusSignal.set('RECONECTANDO');
    void this.stompClient.deactivate().then(() => {
      this.stompClient.activate();
    });
  }

  private emitirRessincronizacao(): void {
    this.caixaSubject.next();
    this.pedidosSubject.next();
  }

  private logDev(mensagem: string): void {
    if (!environment.production) {
      console.log(mensagem);
    }
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined') {
      document.removeEventListener('visibilitychange', this.aoMudarVisibilidade);
      window.removeEventListener('online', this.aoFicarOnline);
      window.removeEventListener('offline', this.aoFicarOffline);
    }
    void this.stompClient.deactivate();
  }
}
