import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OrigemAlteracao, StatusFluxo } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AtualizarRevisaoDto, SalvarRevisaoDto } from './dto/salvar-revisao.dto';
import { contemPadraoEstruturadoVazado } from './pre-filtro-deterministico';

@Injectable()
export class ChamadosSanitizadosService {
  private readonly logger = new Logger(ChamadosSanitizadosService.name);

  constructor(private readonly prisma: PrismaService) {}

  async registrarDecisaoHumana(dto: SalvarRevisaoDto) {
    const textoIa = dto.textoMascaradoIa.trim();
    const textoFinalInformado = dto.textoMascaradoFinal?.trim() ?? null;

    if (dto.statusFluxo === 'CORRIGIDO' && !textoFinalInformado) {
      throw new BadRequestException(
        'Para salvar com status CORRIGIDO, informe o textoMascaradoFinal corrigido.',
      );
    }

    if (contemPadraoEstruturadoVazado(textoIa)) {
      throw new BadRequestException(
        'Não é permitido persistir texto contendo dados sensíveis não mascarados.',
      );
    }

    const textoMascaradoFinal =
      dto.statusFluxo === 'REJEITADO'
        ? null
        : dto.statusFluxo === 'CORRIGIDO'
          ? textoFinalInformado
          : (textoFinalInformado ?? textoIa);

    if (textoMascaradoFinal && contemPadraoEstruturadoVazado(textoMascaradoFinal)) {
      throw new BadRequestException(
        'O texto final revisado ainda contém dados sensíveis estruturados. Mascare-os antes de salvar.',
      );
    }

    const houveEdicaoManual =
      dto.statusFluxo === 'CORRIGIDO' ||
      (textoMascaradoFinal !== null && textoMascaradoFinal !== textoIa);

    const origemAlteracao: OrigemAlteracao =
      dto.statusFluxo === 'REJEITADO' || houveEdicaoManual
        ? OrigemAlteracao.HUMANO
        : OrigemAlteracao.IA;

    const inicio = performance.now();

    try {
      return await this.prisma.chamadoSanitizado.create({
        data: {
          textoMascaradoIa: textoIa,
          textoMascaradoFinal,
          tiposDetectados: dto.tiposDetectados,
          quantidadeOcorrencias: dto.quantidadeOcorrencias,
          possuiAmbiguidade: dto.possuiAmbiguidade,
          requerRevisaoHumana: dto.requerRevisaoHumana,
          statusFluxo: dto.statusFluxo as StatusFluxo,
          possuiAnexoSensivel: dto.possuiAnexoSensivel ?? false,
          revisadoPor: dto.revisadoPor?.trim() || null,
          origemAlteracao,
        },
      });
    } catch (error: unknown) {
      this.logErroPersistencia('PERSISTENCIA_CRIAR', inicio, error);
      throw new InternalServerErrorException(
        'Erro ao salvar a revisão no PostgreSQL. Tente novamente mais tarde.',
      );
    }
  }

  async atualizarRevisao(id: string, dto: AtualizarRevisaoDto) {
    const inicio = performance.now();

    let existente;
    try {
      existente = await this.prisma.chamadoSanitizado.findUnique({ where: { id } });
    } catch (error: unknown) {
      this.logErroPersistencia('PERSISTENCIA_BUSCAR', inicio, error);
      throw new InternalServerErrorException('Erro ao consultar registro no PostgreSQL.');
    }

    if (!existente) {
      throw new NotFoundException('Chamado sanitizado não encontrado.');
    }

    const textoFinalInformado = dto.textoMascaradoFinal?.trim() ?? null;
    if (dto.statusFluxo === 'CORRIGIDO' && !textoFinalInformado) {
      throw new BadRequestException(
        'Para atualizar com status CORRIGIDO, informe o textoMascaradoFinal.',
      );
    }

    const textoMascaradoFinal =
      dto.statusFluxo === 'REJEITADO'
        ? null
        : dto.statusFluxo === 'CORRIGIDO'
          ? textoFinalInformado
          : (textoFinalInformado ?? existente.textoMascaradoIa);

    if (textoMascaradoFinal && contemPadraoEstruturadoVazado(textoMascaradoFinal)) {
      throw new BadRequestException(
        'O texto final revisado ainda contém dados sensíveis estruturados.',
      );
    }

    try {
      return await this.prisma.chamadoSanitizado.update({
        where: { id },
        data: {
          statusFluxo: dto.statusFluxo as StatusFluxo,
          textoMascaradoFinal,
          revisadoPor: dto.revisadoPor?.trim() ?? existente.revisadoPor,
          origemAlteracao: OrigemAlteracao.HUMANO,
        },
      });
    } catch (error: unknown) {
      this.logErroPersistencia('PERSISTENCIA_ATUALIZAR', inicio, error);
      throw new InternalServerErrorException('Erro ao atualizar revisão no PostgreSQL.');
    }
  }

  async listarHistorico(status?: string, limit = 50) {
    const inicio = performance.now();
    const limiteSeguro = Math.min(Math.max(Number(limit) || 50, 1), 100);

    const statusValido =
      status && Object.values(StatusFluxo).includes(status as StatusFluxo)
        ? (status as StatusFluxo)
        : undefined;

    if (status && !statusValido) {
      throw new BadRequestException(
        'Filtro de status inválido. Use PENDENTE_REVISAO, APROVADO, CORRIGIDO ou REJEITADO.',
      );
    }

    try {
      return await this.prisma.chamadoSanitizado.findMany({
        where: statusValido ? { statusFluxo: statusValido } : undefined,
        orderBy: { criadoEm: 'desc' },
        take: limiteSeguro,
      });
    } catch (error: unknown) {
      this.logErroPersistencia('PERSISTENCIA_LISTAR', inicio, error);
      throw new InternalServerErrorException('Erro ao listar histórico no PostgreSQL.');
    }
  }

  async buscarPorId(id: string) {
    const inicio = performance.now();
    let registro;
    try {
      registro = await this.prisma.chamadoSanitizado.findUnique({ where: { id } });
    } catch (error: unknown) {
      this.logErroPersistencia('PERSISTENCIA_BUSCAR', inicio, error);
      throw new InternalServerErrorException('Erro ao consultar histórico no PostgreSQL.');
    }

    if (!registro) {
      throw new NotFoundException('Chamado sanitizado não encontrado.');
    }

    return registro;
  }

  private logErroPersistencia(etapaFalha: string, inicio: number, error: unknown): void {
    this.logger.error(
      JSON.stringify({
        duracaoMs: Math.round(performance.now() - inicio),
        statusValidacao: 'FALHA',
        categoriaErro: 'ERRO_POSTGRES',
        etapaFalha,
        detalhe: error instanceof Error ? error.name : 'UnknownError',
      }),
    );
  }
}
