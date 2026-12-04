import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { OrigemAlteracao, StatusFluxo } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ChamadosSanitizadosService } from './chamados-sanitizados.service';

describe('ChamadosSanitizadosService (Persistência Segura e Revisão Humana)', () => {
  let service: ChamadosSanitizadosService;
  let prismaMock: {
    chamadoSanitizado: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      findMany: jest.Mock;
    };
  };

  beforeEach(async () => {
    prismaMock = {
      chamadoSanitizado: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChamadosSanitizadosService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<ChamadosSanitizadosService>(ChamadosSanitizadosService);
  });

  it('deve persistir revisão APROVADA apenas com texto mascarado e nunca texto original', async () => {
    const registroCriado = {
      id: '11111111-1111-4111-8111-111111111111',
      textoMascaradoIa: 'Meu CPF é [CPF_MASCARADO].',
      textoMascaradoFinal: 'Meu CPF é [CPF_MASCARADO].',
      tiposDetectados: ['CPF'],
      quantidadeOcorrencias: 1,
      possuiAmbiguidade: false,
      requerRevisaoHumana: false,
      statusFluxo: StatusFluxo.APROVADO,
      possuiAnexoSensivel: false,
      revisadoPor: 'atendente.teste',
      origemAlteracao: OrigemAlteracao.IA,
      criadoEm: new Date(),
      atualizadoEm: new Date(),
    };

    prismaMock.chamadoSanitizado.create.mockResolvedValueOnce(registroCriado);

    const resultado = await service.registrarDecisaoHumana({
      textoMascaradoIa: 'Meu CPF é [CPF_MASCARADO].',
      tiposDetectados: ['CPF'],
      quantidadeOcorrencias: 1,
      possuiAmbiguidade: false,
      requerRevisaoHumana: false,
      statusFluxo: 'APROVADO',
      revisadoPor: 'atendente.teste',
    });

    expect(resultado.statusFluxo).toBe(StatusFluxo.APROVADO);

    const payloadEnviado = prismaMock.chamadoSanitizado.create.mock.calls[0][0].data;
    expect(payloadEnviado).not.toHaveProperty('textoOriginal');
    expect(payloadEnviado).not.toHaveProperty('texto_original');
    expect(payloadEnviado.origemAlteracao).toBe(OrigemAlteracao.IA);
    expect(payloadEnviado.textoMascaradoFinal).toBe('Meu CPF é [CPF_MASCARADO].');
  });

  it('deve persistir revisão CORRIGIDA com origemAlteracao HUMANO', async () => {
    prismaMock.chamadoSanitizado.create.mockResolvedValueOnce({
      id: '22222222-2222-4222-8222-222222222222',
      statusFluxo: StatusFluxo.CORRIGIDO,
      origemAlteracao: OrigemAlteracao.HUMANO,
    });

    await service.registrarDecisaoHumana({
      textoMascaradoIa: 'Código interno 748291048572019.',
      textoMascaradoFinal: 'Código interno [IDENTIFICADOR_OCULTADO].',
      tiposDetectados: [],
      quantidadeOcorrencias: 0,
      possuiAmbiguidade: true,
      requerRevisaoHumana: true,
      statusFluxo: 'CORRIGIDO',
      revisadoPor: 'revisor.humano',
    });

    const payloadEnviado = prismaMock.chamadoSanitizado.create.mock.calls[0][0].data;
    expect(payloadEnviado.statusFluxo).toBe(StatusFluxo.CORRIGIDO);
    expect(payloadEnviado.origemAlteracao).toBe(OrigemAlteracao.HUMANO);
    expect(payloadEnviado.textoMascaradoFinal).toBe('Código interno [IDENTIFICADOR_OCULTADO].');
  });

  it('deve persistir revisão REJEITADA com textoMascaradoFinal nulo', async () => {
    prismaMock.chamadoSanitizado.create.mockResolvedValueOnce({
      id: '33333333-3333-4333-8333-333333333333',
      statusFluxo: StatusFluxo.REJEITADO,
      textoMascaradoFinal: null,
      origemAlteracao: OrigemAlteracao.HUMANO,
    });

    await service.registrarDecisaoHumana({
      textoMascaradoIa: 'Texto com [EMAIL_MASCARADO].',
      tiposDetectados: ['EMAIL'],
      quantidadeOcorrencias: 1,
      possuiAmbiguidade: false,
      requerRevisaoHumana: false,
      statusFluxo: 'REJEITADO',
    });

    const payloadEnviado = prismaMock.chamadoSanitizado.create.mock.calls[0][0].data;
    expect(payloadEnviado.textoMascaradoFinal).toBeNull();
    expect(payloadEnviado.origemAlteracao).toBe(OrigemAlteracao.HUMANO);
  });

  it('deve bloquear persistência se o texto contiver dado sensível não mascarado', async () => {
    await expect(
      service.registrarDecisaoHumana({
        textoMascaradoIa: 'Meu CPF é 123.456.789-00.',
        tiposDetectados: ['CPF'],
        quantidadeOcorrencias: 1,
        possuiAmbiguidade: false,
        requerRevisaoHumana: false,
        statusFluxo: 'APROVADO',
      }),
    ).rejects.toThrow(BadRequestException);

    expect(prismaMock.chamadoSanitizado.create).not.toHaveBeenCalled();
  });

  it('deve listar histórico do PostgreSQL e validar filtro de status', async () => {
    prismaMock.chamadoSanitizado.findMany.mockResolvedValueOnce([]);

    const lista = await service.listarHistorico('APROVADO', 20);
    expect(lista).toEqual([]);
    expect(prismaMock.chamadoSanitizado.findMany).toHaveBeenCalledWith({
      where: { statusFluxo: StatusFluxo.APROVADO },
      orderBy: { criadoEm: 'desc' },
      take: 20,
    });

    await expect(service.listarHistorico('STATUS_INEXISTENTE')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('deve retornar NotFoundException (404) ao buscar registro inexistente', async () => {
    prismaMock.chamadoSanitizado.findUnique.mockResolvedValueOnce(null);

    await expect(
      service.buscarPorId('99999999-9999-4999-8999-999999999999'),
    ).rejects.toThrow(NotFoundException);
  });

  it('deve retornar InternalServerErrorException (500) em falha do PostgreSQL', async () => {
    prismaMock.chamadoSanitizado.findMany.mockRejectedValueOnce(new Error('Connection refused'));

    await expect(service.listarHistorico()).rejects.toThrow(InternalServerErrorException);
  });
});
