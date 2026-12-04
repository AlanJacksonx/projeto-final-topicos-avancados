import { BadRequestException, UnsupportedMediaTypeException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IaService } from './ia.service';
import { MODELO_PROVIDER, type ModeloProvider } from './providers/modelo.provider';

describe('IaService', () => {
  let service: IaService;
  let provider: jest.Mocked<ModeloProvider>;

  beforeEach(async () => {
    provider = {
      gerar: jest.fn(),
      conversar: jest.fn(),
      analisarArquivo: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        IaService,
        { provide: MODELO_PROVIDER, useValue: provider },
      ],
    }).compile();

    service = moduleRef.get(IaService);
  });

  it('analisa arquivo de texto e devolve resposta estruturada do provider', async () => {
    provider.analisarArquivo.mockResolvedValue({
      resposta: 'Resumo simulado',
      modelo: 'modelo-de-teste',
      tokensEntrada: 10,
      tokensSaida: 4,
    });

    const arquivoTxt = {
      originalname: 'chamado.txt',
      mimetype: 'text/plain',
      buffer: Buffer.from('  Conteúdo do chamado  ', 'utf8'),
    } as Express.Multer.File;

    await expect(service.analisarArquivo('Analise o texto', arquivoTxt)).resolves.toEqual({
      resposta: 'Resumo simulado',
      modelo: 'modelo-de-teste',
      tipoEntrada: 'texto',
      arquivo: { nome: 'chamado.txt', mimeType: 'text/plain' },
      uso: { tokensEntrada: 10, tokensSaida: 4 },
    });

    expect(provider.analisarArquivo).toHaveBeenCalledWith({
      prompt: 'Analise o texto',
      textoDocumento: 'Conteúdo do chamado',
    });
  });

  it('rejeita quando nenhum arquivo é enviado', async () => {
    await expect(service.analisarArquivo('Analise')).rejects.toThrow(BadRequestException);
  });

  it('rejeita tipos de arquivo não suportados', async () => {
    const arquivoPdf = {
      originalname: 'doc.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('%PDF', 'utf8'),
    } as Express.Multer.File;

    await expect(service.analisarArquivo('Analise', arquivoPdf)).rejects.toThrow(
      UnsupportedMediaTypeException,
    );
  });
});
