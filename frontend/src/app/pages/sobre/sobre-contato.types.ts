export interface HorarioFuncionamento {
  dias: string;
  horario: string;
  fechado?: boolean;
}

export interface DadosLoja {
  nome: string;
  slogan: string;
  horarios: HorarioFuncionamento[];
  enderecoLinha1: string;
  enderecoLinha2: string;
  whatsappUrl: string;
  instagramUrl: string;
}

export const DADOS_LOJA: DadosLoja = {
  nome: 'Mikael Lanches',
  slogan: 'Sua fome não precisa de fila.',
  horarios: [
    { dias: 'Quinta-feira a Domingo', horario: '15:00 - 00:00' },
    { dias: 'Segunda-feira a Quarta-feira', horario: 'Fechado', fechado: true },
  ],
  enderecoLinha1: 'Estrada do Barbalho - Iputinga',
  enderecoLinha2: 'Recife - PE',
  whatsappUrl: 'https://wa.me/5581999999999',
  instagramUrl: 'https://instagram.com/',
};
