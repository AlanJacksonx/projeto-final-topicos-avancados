import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { MODELO_PROVIDER, type ModeloProvider } from '../ia/providers/modelo.provider';
import {
  buildAnexoMascaramentoPrompt,
  buildMascaramentoPrompt,
  MASCARAMENTO_SYSTEM_PROMPT,
} from './mascaramento.prompt';
import {
  AVISO_SEGURANCA_PADRAO,
  LogObservabilidadeMascaramento,
  MARCADORES_MASCARAMENTO,
  MascaramentoResultado,
  ResultadoAnexoMascaramento,
  SET_TIPOS_DADOS_SENSIVEIS,
  TipoDadoSensivel,
} from './mascaramento.types';
import {
  aplicarPreFiltroDeterministico,
  contemPadraoEstruturadoVazado,
} from './pre-filtro-deterministico';

const TIPOS_IMAGEM_PERMITIDOS = new Set(['image/png', 'image/jpeg', 'image/webp']);
const LIMITE_CARACTERES_TEXTO = 2000;
const LIMITE_CARACTERES_TXT_ANEXO = 20000;
const LIMITE_BYTES_ANEXO = 5 * 1024 * 1024;

interface RespostaIaMascaramento {
  textoMascarado: string;
  tiposDetectados: TipoDadoSensivel[];
  quantidadeOcorrencias: number;
  casosAmbiguos: string[];
  possuiAmbiguidade: boolean;
  requerRevisaoHumana: boolean;
}

interface RespostaIaAnexo {
  possuiDadosSensiveis: boolean;
  tiposDetectados: TipoDadoSensivel[];
  casosAmbiguos: string[];
}

export interface ProcessarMascaramentoOpcoes {
  arquivo?: Express.Multer.File;
  signal?: AbortSignal;
}

@Injectable()
export class MascaramentoService {
  private readonly logger = new Logger(MascaramentoService.name);

  constructor(@Inject(MODELO_PROVIDER) private readonly modelo: ModeloProvider) {}

  async processar(
    textoOriginal: string,
    opcoes?: ProcessarMascaramentoOpcoes,
  ): Promise<MascaramentoResultado> {
    const inicio = performance.now();
    const versaoConfiguracao = process.env.APP_CONFIG_VERSION ?? '1.0.0';
    let modeloUtilizado = process.env.OLLAMA_MODEL ?? 'nao_informado';
    let tokensEntrada: number | undefined;
    let tokensSaida: number | undefined;
    let etapaAtual = 'VALIDACAO_ENTRADA';

    try {
      const textoLimpo = typeof textoOriginal === 'string' ? textoOriginal.trim() : '';
      if (!textoLimpo) {
        throw new BadRequestException('O texto do chamado é obrigatório e não pode estar vazio.');
      }
      if (textoLimpo.length > LIMITE_CARACTERES_TEXTO) {
        throw new BadRequestException(
          `O texto do chamado ultrapassa o limite máximo de ${LIMITE_CARACTERES_TEXTO} caracteres.`,
        );
      }

      if (opcoes?.signal?.aborted) {
        throw new HttpException('Operação cancelada pelo cliente.', 499);
      }

      // CAMADA 1 — Pré-filtro determinístico (Regex + Luhn) antes de acionar a IA
      etapaAtual = 'CAMADA_1_PRE_FILTRO';
      const preFiltro = aplicarPreFiltroDeterministico(textoLimpo);

      // CAMADA 2 — Inferência Local no Ollama (com texto já pré-sanitizado)
      etapaAtual = 'CAMADA_2_INFERENCIA_TEXTO';
      const prompt = buildMascaramentoPrompt(preFiltro.textoPreSanitizado);
      const respostaIa = await this.modelo.gerar({
        mensagem: prompt,
        system: MASCARAMENTO_SYSTEM_PROMPT,
        signal: opcoes?.signal,
      });

      if (respostaIa.modelo) {
        modeloUtilizado = respostaIa.modelo;
      }
      tokensEntrada = respostaIa.tokensEntrada;
      tokensSaida = respostaIa.tokensSaida;

      // CAMADA 3 — Validação estrita de contrato + Guardrail anti-vazamento
      etapaAtual = 'CAMADA_3_VALIDACAO_CONTRATO';
      const dadosValidados = this.validarRespostaTexto(respostaIa.resposta);

      etapaAtual = 'CAMADA_3_GUARDRAIL_ANTIVAZAMENTO';
      this.executarGuardrailAntiVazamento(
        dadosValidados.textoMascarado,
        dadosValidados.casosAmbiguos,
        preFiltro.valoresDetectados,
      );

      // Consolida tipos e ocorrências (Camada 1 + Camada 2)
      const tiposConsolidados = new Set<TipoDadoSensivel>([
        ...preFiltro.tiposDetectados,
        ...dadosValidados.tiposDetectados,
      ]);
      const casosAmbiguosConsolidados = [...dadosValidados.casosAmbiguos];

      let anexoResultado: ResultadoAnexoMascaramento | undefined;
      let possuiAnexoSensivel = false;

      if (opcoes?.arquivo) {
        etapaAtual = 'CAMADA_2_INFERENCIA_ANEXO';
        const analiseAnexo = await this.analisarAnexo(opcoes.arquivo, opcoes.signal);
        anexoResultado = analiseAnexo.resumo;
        possuiAnexoSensivel = analiseAnexo.resumo.possuiDadosSensiveis;

        for (const tipo of analiseAnexo.resumo.tiposDetectados) {
          tiposConsolidados.add(tipo);
        }
        for (const caso of analiseAnexo.casosAmbiguos) {
          casosAmbiguosConsolidados.push(caso);
        }
      }

      const contagemMarcadores = this.contarMarcadores(dadosValidados.textoMascarado);
      const quantidadeOcorrencias = Math.max(
        contagemMarcadores,
        preFiltro.quantidadeOcorrencias,
        dadosValidados.quantidadeOcorrencias,
      );

      const possuiAmbiguidade =
        dadosValidados.possuiAmbiguidade || casosAmbiguosConsolidados.length > 0;
      const requerRevisaoHumana =
        dadosValidados.requerRevisaoHumana || possuiAmbiguidade || possuiAnexoSensivel;

      const resultadoFinal: MascaramentoResultado = {
        textoMascarado: dadosValidados.textoMascarado,
        tiposDetectados: Array.from(tiposConsolidados),
        quantidadeOcorrencias,
        casosAmbiguos: casosAmbiguosConsolidados,
        possuiAmbiguidade,
        requerRevisaoHumana,
        avisoSeguranca: AVISO_SEGURANCA_PADRAO,
        ...(anexoResultado
          ? {
              possuiAnexoSensivel,
              anexo: anexoResultado,
            }
          : {}),
      };

      this.registrarObservabilidade({
        modeloUtilizado,
        versaoConfiguracao,
        duracaoMs: Math.round(performance.now() - inicio),
        tokens:
          tokensEntrada !== undefined || tokensSaida !== undefined
            ? { entrada: tokensEntrada, saida: tokensSaida }
            : undefined,
        statusValidacao: 'SUCESSO',
      });

      return resultadoFinal;
    } catch (error: unknown) {
      const categoriaErro = this.classificarCategoriaErro(error);
      this.registrarObservabilidade({
        modeloUtilizado,
        versaoConfiguracao,
        duracaoMs: Math.round(performance.now() - inicio),
        tokens:
          tokensEntrada !== undefined || tokensSaida !== undefined
            ? { entrada: tokensEntrada, saida: tokensSaida }
            : undefined,
        statusValidacao: 'FALHA',
        categoriaErro,
        etapaFalha: etapaAtual,
      });

      if (error instanceof HttpException) {
        throw error;
      }

      throw new BadGatewayException(
        `Falha ao processar mascaramento: ${error instanceof Error ? error.message : 'Erro desconhecido'}`,
      );
    }
  }

  private async analisarAnexo(
    arquivo: Express.Multer.File,
    signal?: AbortSignal,
  ): Promise<{ resumo: ResultadoAnexoMascaramento; casosAmbiguos: string[] }> {
    if (arquivo.size > LIMITE_BYTES_ANEXO) {
      throw new BadRequestException('O anexo ultrapassa o limite máximo permitido de 5 MB.');
    }

    const promptAnexo = buildAnexoMascaramentoPrompt();

    if (TIPOS_IMAGEM_PERMITIDOS.has(arquivo.mimetype)) {
      const resposta = await this.modelo.analisarArquivo({
        prompt: promptAnexo,
        imagemBase64: arquivo.buffer.toString('base64'),
        signal,
      });
      const validado = this.validarRespostaAnexo(resposta.resposta);

      return {
        resumo: {
          nome: arquivo.originalname,
          mimeType: arquivo.mimetype,
          possuiDadosSensiveis:
            validado.possuiDadosSensiveis || validado.tiposDetectados.length > 0,
          tiposDetectados: validado.tiposDetectados,
        },
        casosAmbiguos: validado.casosAmbiguos,
      };
    }

    if (arquivo.mimetype === 'text/plain') {
      const textoDocumento = arquivo.buffer.toString('utf8').trim();
      if (!textoDocumento) {
        throw new BadRequestException('O arquivo TXT enviado está vazio.');
      }
      if (textoDocumento.length > LIMITE_CARACTERES_TXT_ANEXO) {
        throw new BadRequestException(
          `O arquivo TXT ultrapassa o limite de ${LIMITE_CARACTERES_TXT_ANEXO} caracteres.`,
        );
      }

      // Aplica pré-filtro determinístico no TXT antes de enviá-lo ao modelo
      const preFiltroTxt = aplicarPreFiltroDeterministico(textoDocumento);
      const resposta = await this.modelo.analisarArquivo({
        prompt: promptAnexo,
        textoDocumento: preFiltroTxt.textoPreSanitizado,
        signal,
      });
      const validado = this.validarRespostaAnexo(resposta.resposta);

      const tiposUnidos = Array.from(
        new Set<TipoDadoSensivel>([...preFiltroTxt.tiposDetectados, ...validado.tiposDetectados]),
      );

      return {
        resumo: {
          nome: arquivo.originalname,
          mimeType: arquivo.mimetype,
          possuiDadosSensiveis: validado.possuiDadosSensiveis || tiposUnidos.length > 0,
          tiposDetectados: tiposUnidos,
        },
        casosAmbiguos: validado.casosAmbiguos,
      };
    }

    throw new UnsupportedMediaTypeException(
      'Formato de anexo não suportado. Envie uma imagem (PNG, JPEG, WEBP) ou arquivo TXT.',
    );
  }

  private validarRespostaTexto(respostaBruta: string): RespostaIaMascaramento {
    const jsonExtraido = this.extrairJson(respostaBruta);

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(jsonExtraido) as Record<string, unknown>;
    } catch {
      throw new BadGatewayException('O modelo retornou JSON inválido ou malformado.');
    }

    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new BadGatewayException('A resposta do modelo deve ser um objeto JSON.');
    }

    if (typeof parsed.textoMascarado !== 'string' || !parsed.textoMascarado.trim()) {
      throw new BadGatewayException('Resposta fora do contrato: campo textoMascarado inválido.');
    }

    if (!Array.isArray(parsed.tiposDetectados)) {
      throw new BadGatewayException('Resposta fora do contrato: tiposDetectados deve ser um array.');
    }

    const tiposValidados: TipoDadoSensivel[] = [];
    for (const tipo of parsed.tiposDetectados) {
      if (typeof tipo !== 'string' || !SET_TIPOS_DADOS_SENSIVEIS.has(tipo)) {
        throw new BadGatewayException(
          `Resposta rejeitada: categoria não permitida ou inventada pelo modelo (${String(tipo)}).`,
        );
      }
      tiposValidados.push(tipo as TipoDadoSensivel);
    }

    if (
      typeof parsed.quantidadeOcorrencias !== 'number' ||
      !Number.isInteger(parsed.quantidadeOcorrencias) ||
      parsed.quantidadeOcorrencias < 0
    ) {
      throw new BadGatewayException(
        'Resposta fora do contrato: quantidadeOcorrencias deve ser inteiro não negativo.',
      );
    }

    if (
      !Array.isArray(parsed.casosAmbiguos) ||
      !parsed.casosAmbiguos.every((item) => typeof item === 'string')
    ) {
      throw new BadGatewayException(
        'Resposta fora do contrato: casosAmbiguos deve ser um array de strings.',
      );
    }

    if (typeof parsed.possuiAmbiguidade !== 'boolean') {
      throw new BadGatewayException(
        'Resposta fora do contrato: possuiAmbiguidade deve ser booleano.',
      );
    }

    if (typeof parsed.requerRevisaoHumana !== 'boolean') {
      throw new BadGatewayException(
        'Resposta fora do contrato: requerRevisaoHumana deve ser booleano.',
      );
    }

    return {
      textoMascarado: parsed.textoMascarado,
      tiposDetectados: tiposValidados,
      quantidadeOcorrencias: parsed.quantidadeOcorrencias,
      casosAmbiguos: parsed.casosAmbiguos as string[],
      possuiAmbiguidade: parsed.possuiAmbiguidade,
      requerRevisaoHumana: parsed.requerRevisaoHumana,
    };
  }

  private validarRespostaAnexo(respostaBruta: string): RespostaIaAnexo {
    const jsonExtraido = this.extrairJson(respostaBruta);

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(jsonExtraido) as Record<string, unknown>;
    } catch {
      throw new BadGatewayException('O modelo retornou JSON inválido ao analisar o anexo.');
    }

    if (typeof parsed.possuiDadosSensiveis !== 'boolean') {
      throw new BadGatewayException(
        'Resposta fora do contrato de anexo: possuiDadosSensiveis inválido.',
      );
    }

    if (!Array.isArray(parsed.tiposDetectados)) {
      throw new BadGatewayException(
        'Resposta fora do contrato de anexo: tiposDetectados deve ser um array.',
      );
    }

    const tiposValidados: TipoDadoSensivel[] = [];
    for (const tipo of parsed.tiposDetectados) {
      if (typeof tipo !== 'string' || !SET_TIPOS_DADOS_SENSIVEIS.has(tipo)) {
        throw new BadGatewayException(
          `Resposta de anexo rejeitada: categoria não permitida (${String(tipo)}).`,
        );
      }
      tiposValidados.push(tipo as TipoDadoSensivel);
    }

    const casosAmbiguos = Array.isArray(parsed.casosAmbiguos)
      ? parsed.casosAmbiguos.filter((item): item is string => typeof item === 'string')
      : [];

    return {
      possuiDadosSensiveis: parsed.possuiDadosSensiveis,
      tiposDetectados: tiposValidados,
      casosAmbiguos,
    };
  }

  private extrairJson(respostaBruta: string): string {
    if (typeof respostaBruta !== 'string') {
      throw new BadGatewayException('O modelo não retornou uma resposta textual válida.');
    }
    const matchJson = respostaBruta.match(/\{[\s\S]*\}/);
    if (!matchJson) {
      throw new BadGatewayException('O modelo não retornou um formato JSON estruturado.');
    }
    return matchJson[0];
  }

  private executarGuardrailAntiVazamento(
    textoMascarado: string,
    casosAmbiguos: string[],
    valoresDetectadosEntrada: string[],
  ): void {
    for (const valor of valoresDetectadosEntrada) {
      if (valor && textoMascarado.includes(valor)) {
        throw new BadGatewayException(
          'Vazamento de dado sensível interceptado pelo guardrail do backend.',
        );
      }
      if (valor && casosAmbiguos.some((caso) => caso.includes(valor))) {
        throw new BadGatewayException(
          'Vazamento de dado sensível em casosAmbiguos interceptado pelo backend.',
        );
      }
    }

    if (contemPadraoEstruturadoVazado(textoMascarado)) {
      throw new BadGatewayException(
        'A IA falhou ao mascarar dados estruturados. Vazamento interceptado pelo backend.',
      );
    }
  }

  private contarMarcadores(textoMascarado: string): number {
    const marcadores = Object.values(MARCADORES_MASCARAMENTO);
    return marcadores.reduce((total, marcador) => {
      const escaped = marcador.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matches = textoMascarado.match(new RegExp(escaped, 'g'));
      return total + (matches ? matches.length : 0);
    }, 0);
  }

  private classificarCategoriaErro(error: unknown): string {
    if (error instanceof GatewayTimeoutException) return 'TIMEOUT_MODELO';
    if (error instanceof ServiceUnavailableException) return 'MODELO_INDISPONIVEL';
    if (error instanceof BadGatewayException) return 'CONTRATO_OU_GUARDRAIL';
    if (error instanceof UnsupportedMediaTypeException) return 'MIDIA_NAO_SUPORTADA';
    if (error instanceof BadRequestException) return 'ENTRADA_INVALIDA';
    if (error instanceof HttpException && error.getStatus() === 499) return 'CANCELADO_CLIENTE';
    return 'ERRO_INTERNO';
  }

  private registrarObservabilidade(log: LogObservabilidadeMascaramento): void {
    // Nunca inclui textoOriginal, textoMascarado ou valores sensíveis
    const payload = JSON.stringify(log);
    if (log.statusValidacao === 'SUCESSO') {
      this.logger.log(payload);
    } else {
      this.logger.warn(payload);
    }
  }
}
