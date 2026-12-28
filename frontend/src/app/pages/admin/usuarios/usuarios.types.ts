export type RoleUsuario = 'DONO' | 'ADMIN';

export interface CriarUsuarioPayload {
  username: string;
  password: string;
  role: RoleUsuario;
}

export interface OpcaoRole {
  valor: RoleUsuario;
  label: string;
}

export const OPCOES_ROLE: readonly OpcaoRole[] = [
  { valor: 'DONO', label: 'Dono (Operação Completa)' },
  { valor: 'ADMIN', label: 'Administrador (Suporte Técnico)' },
];
