import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { TIPOS_DADOS_SENSIVEIS, type TipoDadoSensivel } from '../mascaramento.types';

export const STATUS_DECISAO_HUMANA = ['APROVADO', 'CORRIGIDO', 'REJEITADO'] as const;
export type StatusDecisaoHumana = (typeof STATUS_DECISAO_HUMANA)[number];

export class SalvarRevisaoDto {
  @IsString()
  @IsNotEmpty({ message: 'O texto mascarado gerado pela IA é obrigatório.' })
  @MaxLength(4000)
  textoMascaradoIa!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  textoMascaradoFinal?: string | null;

  @IsArray()
  @IsIn(TIPOS_DADOS_SENSIVEIS, {
    each: true,
    message: 'tiposDetectados deve conter apenas categorias permitidas.',
  })
  tiposDetectados!: TipoDadoSensivel[];

  @IsInt()
  @Min(0)
  quantidadeOcorrencias!: number;

  @IsBoolean()
  possuiAmbiguidade!: boolean;

  @IsBoolean()
  requerRevisaoHumana!: boolean;

  @IsOptional()
  @IsBoolean()
  possuiAnexoSensivel?: boolean;

  @IsIn(STATUS_DECISAO_HUMANA, {
    message: 'statusFluxo deve ser APROVADO, CORRIGIDO ou REJEITADO.',
  })
  statusFluxo!: StatusDecisaoHumana;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  revisadoPor?: string;
}

export class AtualizarRevisaoDto {
  @IsIn(STATUS_DECISAO_HUMANA, {
    message: 'statusFluxo deve ser APROVADO, CORRIGIDO ou REJEITADO.',
  })
  statusFluxo!: StatusDecisaoHumana;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  textoMascaradoFinal?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  revisadoPor?: string;
}
