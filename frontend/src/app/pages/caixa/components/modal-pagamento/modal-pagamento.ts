import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { DecimalPipe, NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  FormaPagamento,
  PedidoResponse,
  RegistrarPagamentoRequest,
} from '../../../../core/models/pedido.model';

@Component({
  selector: 'app-modal-pagamento',
  standalone: true,
  imports: [DecimalPipe, NgClass, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './modal-pagamento.html',
})
export class ModalPagamentoComponent implements OnInit {
  readonly pedido = input.required<PedidoResponse>();
  readonly isProcessando = input<boolean>(false);

  readonly fechar = output<void>();
  readonly confirmar = output<RegistrarPagamentoRequest>();

  readonly valor = signal<number>(0);
  readonly formaPagamento = signal<FormaPagamento>('PIX');
  readonly valorEntregue = signal<number | null>(null);
  readonly cedulas = [20, 50, 100, 200] as const;

  readonly valorNumerico = computed(() => Number(this.valor()) || 0);

  readonly troco = computed<{ valor: number } | null>(() => {
    const entregue = this.valorEntregue();
    if (entregue === null || Number.isNaN(entregue) || entregue <= 0) return null;
    return { valor: entregue - this.valorNumerico() };
  });

  ngOnInit(): void {
    const p = this.pedido();
    this.valor.set(p.valorPendente);

    const bruto = (p.formaPagamento || p.metodoPagamento || 'NAO_INFORMADO').toUpperCase();
    if (bruto.includes('CARTAO')) {
      this.formaPagamento.set('CARTAO');
    } else if (bruto === 'DINHEIRO') {
      this.formaPagamento.set('DINHEIRO');
    } else {
      this.formaPagamento.set('PIX');
    }
  }

  selecionarForma(forma: FormaPagamento): void {
    this.formaPagamento.set(forma);
    if (forma !== 'DINHEIRO') {
      this.valorEntregue.set(null);
    }
  }

  aoConfirmar(): void {
    this.confirmar.emit({
      valor: this.valorNumerico(),
      formaPagamento: this.formaPagamento(),
    });
  }
}
