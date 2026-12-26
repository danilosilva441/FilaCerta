import { ChangeDetectionStrategy, Component, OnInit, input, output, signal } from '@angular/core';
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

  aoConfirmar(): void {
    this.confirmar.emit({
      valor: Number(this.valor()),
      formaPagamento: this.formaPagamento(),
    });
  }
}
