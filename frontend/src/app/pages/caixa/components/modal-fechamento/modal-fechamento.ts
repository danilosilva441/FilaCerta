import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { ResumoCaixa } from '../../../../core/models/caixa-diario.model';

@Component({
  selector: 'app-modal-fechamento',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './modal-fechamento.html',
})
export class ModalFechamentoComponent {
  readonly resumo = input.required<ResumoCaixa>();
  readonly titulo = input<string>('Fechamento de Caixa');
  readonly subtitulo = input<string>('Turno encerrado com sucesso!');
  readonly textoBotao = input<string>('OK, ENTENDIDO');

  readonly confirmar = output<void>();

  readonly copiado = signal(false);

  async copiarResumoWhatsApp(): Promise<void> {
    const r = this.resumo();
    const fmt = (v: number | undefined) =>
      (v ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const linhas = [
      `*${this.titulo()}*`,
      this.subtitulo(),
      '--------------------------',
      `Troco Inicial: R$ ${fmt(r.valorInicialTroco)}`,
      `PIX (${r.qtdPix}x): R$ ${fmt(r.totalPix)}`,
      `Cartão (${r.qtdCartao}x): R$ ${fmt(r.totalCartao)}`,
      `Dinheiro (${r.qtdDinheiro}x): R$ ${fmt(r.totalDinheiro)}`,
      '--------------------------',
      `*Faturamento Total: R$ ${fmt(r.faturamentoTotal)}*`,
      `*Dinheiro em Gaveta: R$ ${fmt(r.totalEmGaveta)}*`,
      `Pedidos: ${r.totalPedidos} | Cancelados: ${r.totalCancelados} | Ticket Médio: R$ ${fmt(r.ticketMedio)}`,
    ];

    if (r.topProdutos?.length) {
      linhas.push('', '*Mais vendidos:*');
      for (const p of r.topProdutos) {
        linhas.push(`- ${p.quantidadeVendida}x ${p.nomeProduto} (R$ ${fmt(p.valorTotal)})`);
      }
    }

    try {
      await navigator.clipboard.writeText(linhas.join('\n'));
      this.copiado.set(true);
      setTimeout(() => this.copiado.set(false), 2500);
    } catch (err) {
      console.error('Erro ao copiar resumo', err);
    }
  }
}
