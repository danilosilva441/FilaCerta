import { Injectable, signal } from '@angular/core';

export type TipoAlertaFila = 'CHEGANDO_PERTO' | 'PROXIMO' | 'NA_CHAPA' | 'PRONTO' | 'TESTE';

@Injectable({
  providedIn: 'root',
})
export class AudioService {
  private readonly audio: HTMLAudioElement;
  private audioCtx: AudioContext | null = null;
  private readonly desbloqueadoSignal = signal(false);

  readonly audioDesbloqueado = this.desbloqueadoSignal.asReadonly();

  constructor() {
    this.audio = new Audio('assets/audios/sino.mp3');
    this.audio.preload = 'auto';
    this.audio.volume = 0.85;
  }

  /**
   * Desbloqueia áudio HTML5 e Web Audio API dentro de um gesto do usuário.
   */
  async desbloquear(tocarConfirmacao = false): Promise<boolean> {
    this.inicializarAudioContext();

    try {
      if (this.audioCtx?.state === 'suspended') {
        await this.audioCtx.resume();
      }
    } catch {
      /* ignore */
    }

    if (!this.desbloqueadoSignal()) {
      try {
        await this.audio.play();
        this.audio.pause();
        this.audio.currentTime = 0;
        this.desbloqueadoSignal.set(true);
      } catch {
        // Fallback: se o AudioContext liberou, ainda conseguimos tocar os bips da fila
        if (this.audioCtx?.state === 'running') {
          this.desbloqueadoSignal.set(true);
        }
      }
    }

    if (tocarConfirmacao && this.desbloqueadoSignal()) {
      this.tocarAlertaFila('TESTE');
    }

    return this.desbloqueadoSignal();
  }

  tocarSino(): void {
    if (!this.desbloqueadoSignal()) return;

    try {
      this.audio.volume = 0.85;
      this.audio.currentTime = 0;
      this.audio.play().catch(() => {});
    } catch {
      /* ignore */
    }

    this.vibrar([200, 100, 200]);
  }

  /**
   * Toca alertas progressivos distintos conforme o marco da fila.
   */
  tocarAlertaFila(tipo: TipoAlertaFila): void {
    if (!this.desbloqueadoSignal()) return;

    this.inicializarAudioContext();
    if (this.audioCtx?.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }

    switch (tipo) {
      case 'TESTE':
        this.tocarSequenciaBips([{ freq: 660, inicio: 0, duracao: 0.14, ganho: 0.25 }]);
        this.vibrar([80]);
        break;

      case 'CHEGANDO_PERTO':
        // 1 toque suave ascendente (2 pedidos na frente)
        this.tocarSequenciaBips([
          { freq: 587, inicio: 0, duracao: 0.16, ganho: 0.3 },
          { freq: 784, inicio: 0.18, duracao: 0.22, ganho: 0.3 },
        ]);
        this.vibrar([150]);
        break;

      case 'PROXIMO':
        // 2 bips firmes (você é o próximo!)
        this.tocarSequenciaBips([
          { freq: 784, inicio: 0, duracao: 0.16, ganho: 0.35 },
          { freq: 784, inicio: 0.24, duracao: 0.16, ganho: 0.35 },
          { freq: 988, inicio: 0.46, duracao: 0.24, ganho: 0.35 },
        ]);
        this.vibrar([180, 100, 180]);
        break;

      case 'NA_CHAPA':
        // Sinal de início na chapa
        this.tocarSequenciaBips([
          { freq: 659, inicio: 0, duracao: 0.15, ganho: 0.35 },
          { freq: 880, inicio: 0.18, duracao: 0.28, ganho: 0.38 },
        ]);
        this.vibrar([200, 80, 200]);
        break;

      case 'PRONTO':
        // Sino em volume máximo + reforço de buzina tripla + vibração longa
        try {
          this.audio.volume = 1.0;
          this.audio.currentTime = 0;
          this.audio.play().catch(() => {});
        } catch {
          /* ignore */
        }
        this.tocarSequenciaBips([
          { freq: 880, inicio: 0.05, duracao: 0.18, ganho: 0.45 },
          { freq: 1046, inicio: 0.28, duracao: 0.18, ganho: 0.45 },
          { freq: 1318, inicio: 0.52, duracao: 0.38, ganho: 0.5 },
        ]);
        this.vibrar([350, 120, 350, 120, 450]);
        break;
    }
  }

  estaDesbloqueado(): boolean {
    return this.desbloqueadoSignal();
  }

  private inicializarAudioContext(): void {
    if (this.audioCtx || typeof window === 'undefined') return;
    const AudioContextCtor =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextCtor) {
      this.audioCtx = new AudioContextCtor();
    }
  }

  private tocarSequenciaBips(
    notas: Array<{ freq: number; inicio: number; duracao: number; ganho: number }>,
  ): void {
    const ctx = this.audioCtx;
    if (!ctx) return;

    try {
      const agora = ctx.currentTime;
      for (const n of notas) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, agora + n.inicio);

        gain.gain.setValueAtTime(0.001, agora + n.inicio);
        gain.gain.exponentialRampToValueAtTime(n.ganho, agora + n.inicio + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, agora + n.inicio + n.duracao);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(agora + n.inicio);
        osc.stop(agora + n.inicio + n.duracao + 0.02);
      }
    } catch {
      /* ignore */
    }
  }

  private vibrar(padrao: number[]): void {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(padrao);
      } catch {
        /* ignore */
      }
    }
  }
}
