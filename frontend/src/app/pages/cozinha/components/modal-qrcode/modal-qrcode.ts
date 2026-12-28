import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'app-modal-qrcode',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './modal-qrcode.css',
  templateUrl: './modal-qrcode.html',
})
export class ModalQrCodeComponent {
  readonly linkCardapio = input.required<string>();
  readonly fechar = output<void>();

  readonly urlQrCodeApi = computed(
    () =>
      `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(this.linkCardapio())}`,
  );
}
