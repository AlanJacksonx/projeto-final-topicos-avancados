import { MARCADORES_MASCARAMENTO, TipoDadoSensivel } from './mascaramento.types';

export interface ResultadoPreFiltro {
  textoPreSanitizado: string;
  tiposDetectados: TipoDadoSensivel[];
  quantidadeOcorrencias: number;
  /** Mantido apenas em memória para o guardrail anti-vazamento; nunca logar ou persistir. */
  valoresDetectados: string[];
}

const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const CPF_FORMATADO_REGEX = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g;
const CARTAO_CANDIDATO_REGEX = /\b(?:\d[ -]*?){13,19}\b/g;
const TELEFONE_PADRAO_REGEX =
  /(?<!\d)(?:\+?55\s*)?(?:\(\d{2}\)\s*|\b[1-9]{2}\s+)(?:9\s?\d{4}[-.\s]?\d{4}|\d{4}-\d{4})(?!\d)/g;
const TELEFONE_LOCAL_REGEX = /(?<!\d)(?:9\d{4}-\d{4})(?!\d)/g;
const TELEFONE_ESPACADO_REGEX = /(?<!\d)(?:\d\s){9,10}\d(?!\d)/g;

export function validarLuhn(digitos: string): boolean {
  if (!/^\d{13,19}$/.test(digitos)) {
    return false;
  }

  let soma = 0;
  let dobrar = false;

  for (let i = digitos.length - 1; i >= 0; i--) {
    let n = Number(digitos[i]);
    if (dobrar) {
      n *= 2;
      if (n > 9) {
        n -= 9;
      }
    }
    soma += n;
    dobrar = !dobrar;
  }

  return soma % 10 === 0;
}

export function aplicarPreFiltroDeterministico(textoOriginal: string): ResultadoPreFiltro {
  let texto = textoOriginal;
  const tipos = new Set<TipoDadoSensivel>();
  const valoresDetectados: string[] = [];
  let quantidadeOcorrencias = 0;

  const substituir = (
    regex: RegExp,
    tipo: TipoDadoSensivel,
    validador?: (match: string) => boolean,
  ) => {
    texto = texto.replace(regex, (match) => {
      if (validador && !validador(match)) {
        return match;
      }
      tipos.add(tipo);
      valoresDetectados.push(match.trim());
      quantidadeOcorrencias += 1;
      return MARCADORES_MASCARAMENTO[tipo];
    });
  };

  // 1. E-mail
  substituir(EMAIL_REGEX, 'EMAIL');

  // 2. CPF formatado (000.000.000-00)
  substituir(CPF_FORMATADO_REGEX, 'CPF');

  // 3. Cartão de pagamento (13 a 19 dígitos com validação Luhn)
  substituir(CARTAO_CANDIDATO_REGEX, 'CARTAO_PAGAMENTO', (match) => {
    const apenasDigitos = match.replace(/\D/g, '');
    return validarLuhn(apenasDigitos);
  });

  // 4. Telefones (com DDD, celular local ou espaçado) — não casa CEP (xxxxx-xxx)
  substituir(TELEFONE_PADRAO_REGEX, 'TELEFONE');
  substituir(TELEFONE_LOCAL_REGEX, 'TELEFONE');
  substituir(TELEFONE_ESPACADO_REGEX, 'TELEFONE');

  return {
    textoPreSanitizado: texto,
    tiposDetectados: Array.from(tipos),
    quantidadeOcorrencias,
    valoresDetectados,
  };
}

export function contemPadraoEstruturadoVazado(texto: string): boolean {
  const regexes = [
    new RegExp(EMAIL_REGEX.source),
    new RegExp(CPF_FORMATADO_REGEX.source),
    new RegExp(TELEFONE_PADRAO_REGEX.source),
    new RegExp(TELEFONE_LOCAL_REGEX.source),
    new RegExp(TELEFONE_ESPACADO_REGEX.source),
  ];

  if (regexes.some((rx) => rx.test(texto))) {
    return true;
  }

  const candidatosCartao = texto.match(CARTAO_CANDIDATO_REGEX) ?? [];
  return candidatosCartao.some((candidato) => validarLuhn(candidato.replace(/\D/g, '')));
}
