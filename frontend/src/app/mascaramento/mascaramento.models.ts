/**
 * Contratos da Feature 5 — Mascaramento de Dados Sensíveis.
 * Espelham os tipos do backend NestJS (src/mascaramento/mascaramento.types.ts
 * e src/mascaramento/dto/salvar-revisao.dto.ts). Não inventar campos novos:
 * o backend valida os DTOs com class-validator e rejeita campos fora do contrato.
 */

export type TipoDadoSensivel =
  | 'EMAIL'
  | 'TELEFONE'
  | 'CPF'
  | 'CARTAO_PAGAMENTO'
  | 'SENHA_OU_TOKEN';

export type StatusFluxo = 'PENDENTE_REVISAO' | 'APROVADO' | 'CORRIGIDO' | 'REJEITADO';

export type StatusDecisaoHumana = 'APROVADO' | 'CORRIGIDO' | 'REJEITADO';

export type OrigemAlteracao = 'IA' | 'HUMANO';

export interface ResultadoAnexoMascaramento {
  nome: string;
  mimeType: string;
  possuiDadosSensiveis: boolean;
  tiposDetectados: TipoDadoSensivel[];
}

export interface MascaramentoResultado {
  textoMascarado: string;
  tiposDetectados: TipoDadoSensivel[];
  quantidadeOcorrencias: number;
  casosAmbiguos: string[];
  possuiAmbiguidade: boolean;
  requerRevisaoHumana: boolean;
  avisoSeguranca: string;
  possuiAnexoSensivel?: boolean;
  anexo?: ResultadoAnexoMascaramento;
}

/** Payload de POST /mascaramento/revisoes (SalvarRevisaoDto). */
export interface SalvarRevisaoPayload {
  textoMascaradoIa: string;
  textoMascaradoFinal?: string | null;
  tiposDetectados: TipoDadoSensivel[];
  quantidadeOcorrencias: number;
  possuiAmbiguidade: boolean;
  requerRevisaoHumana: boolean;
  possuiAnexoSensivel?: boolean;
  statusFluxo: StatusDecisaoHumana;
  revisadoPor?: string;
}

/** Payload de PATCH /mascaramento/revisoes/:id (AtualizarRevisaoDto). */
export interface AtualizarRevisaoPayload {
  statusFluxo: StatusDecisaoHumana;
  textoMascaradoFinal?: string | null;
  revisadoPor?: string;
}

export interface ChamadoSanitizado {
  id: string;
  textoMascaradoIa: string;
  textoMascaradoFinal: string | null;
  tiposDetectados: TipoDadoSensivel[];
  quantidadeOcorrencias: number;
  possuiAmbiguidade: boolean;
  requerRevisaoHumana: boolean;
  statusFluxo: StatusFluxo;
  possuiAnexoSensivel: boolean;
  revisadoPor: string | null;
  origemAlteracao: OrigemAlteracao;
  criadoEm: string;
  atualizadoEm: string;
}

export const TIPOS_LABEL: Record<TipoDadoSensivel, string> = {
  EMAIL: 'E-mail',
  TELEFONE: 'Telefone',
  CPF: 'CPF',
  CARTAO_PAGAMENTO: 'Cartão de pagamento',
  SENHA_OU_TOKEN: 'Senha ou token',
};

export const STATUS_LABEL: Record<StatusFluxo, string> = {
  PENDENTE_REVISAO: 'Pendente de revisão',
  APROVADO: 'Aprovado',
  CORRIGIDO: 'Corrigido',
  REJEITADO: 'Rejeitado',
};

/** Tipos de anexo aceites pelo backend (multer) — PNG, JPEG, WEBP e TXT. */
export const ANEXO_TIPOS_ACEITES = ['image/png', 'image/jpeg', 'image/webp', 'text/plain'];
export const ANEXO_EXTENSOES_ACEITES = '.png,.jpg,.jpeg,.webp,.txt';
export const ANEXO_TAMANHO_MAXIMO = 5 * 1024 * 1024; // 5 MB
export const TEXTO_MAXIMO = 2000;

export function formatarDataPtBr(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return iso;
  return data.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatarTamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
