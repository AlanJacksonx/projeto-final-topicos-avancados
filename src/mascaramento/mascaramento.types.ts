export const TIPOS_DADOS_SENSIVEIS = [
  'EMAIL',
  'TELEFONE',
  'CPF',
  'CARTAO_PAGAMENTO',
  'SENHA_OU_TOKEN',
] as const;

export type TipoDadoSensivel = (typeof TIPOS_DADOS_SENSIVEIS)[number];

export const SET_TIPOS_DADOS_SENSIVEIS = new Set<string>(TIPOS_DADOS_SENSIVEIS);

export const AVISO_SEGURANCA_PADRAO =
  'A ausência de detecção automática não garante inexistência de dados sensíveis.';

export const MARCADORES_MASCARAMENTO: Record<TipoDadoSensivel, string> = {
  EMAIL: '[EMAIL_MASCARADO]',
  TELEFONE: '[TELEFONE_MASCARADO]',
  CPF: '[CPF_MASCARADO]',
  CARTAO_PAGAMENTO: '[CARTAO_MASCARADO]',
  SENHA_OU_TOKEN: '[SENHA_MASCARADA]',
};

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

export interface LogObservabilidadeMascaramento {
  modeloUtilizado: string;
  versaoConfiguracao: string;
  duracaoMs: number;
  tokens?: {
    entrada?: number;
    saida?: number;
  };
  statusValidacao: 'SUCESSO' | 'FALHA';
  categoriaErro?: string;
  etapaFalha?: string;
}
