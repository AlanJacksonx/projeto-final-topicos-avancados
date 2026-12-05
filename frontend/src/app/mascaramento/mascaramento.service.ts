import { Injectable, signal } from '@angular/core';
import type {
  AtualizarRevisaoPayload,
  ChamadoSanitizado,
  MascaramentoResultado,
  SalvarRevisaoPayload,
  StatusFluxo,
} from './mascaramento.models';

/**
 * Acesso ao backend NestJS (Feature 5) com fetch + AbortController,
 * no mesmo estilo do restante do frontend (app.ts / ia-stream.service.ts).
 * Não usa HttpClient, para não precisar reconfigurar app.config.ts.
 *
 * Base: http://localhost:3000/mascaramento
 * CORS já está liberado no backend (src/main.ts) para http://localhost:4200.
 */
@Injectable({ providedIn: 'root' })
export class MascaramentoService {
  private readonly baseUrl = 'http://localhost:3000/mascaramento';

  /** Último resultado de POST /mascaramento/processar (partilhado entre abas). */
  readonly resultado = signal<MascaramentoResultado | null>(null);

  /** Incrementado sempre que uma revisão é salva, para o Histórico recarregar. */
  readonly historicoVersao = signal(0);

  definirResultado(resultado: MascaramentoResultado | null): void {
    this.resultado.set(resultado);
  }

  notificarHistoricoAtualizado(): void {
    this.historicoVersao.update((v) => v + 1);
  }

  /** Extrai a mensagem de erro do backend (NestJS devolve { message, error, statusCode }). */
  private async extrairMensagemErro(res: Response): Promise<string> {
    try {
      const corpo = await res.json();
      const mensagem = corpo?.message;
      if (Array.isArray(mensagem)) return mensagem.join(' ');
      if (typeof mensagem === 'string' && mensagem.trim()) return mensagem;
      if (typeof corpo?.error === 'string') return corpo.error;
    } catch {
      // Corpo sem JSON (ex.: erro de rede / HTML): cai no fallback abaixo.
    }
    return `Erro HTTP ${res.status}. Verifique se o backend está no ar (http://localhost:3000).`;
  }

  /**
   * POST /mascaramento/processar
   * Sem anexo: JSON { texto }. Com anexo: multipart com `texto` + `arquivo`.
   * O `signal` é o do AbortController do formulário — cancelar no frontend
   * aborta a requisição e o backend cancela o Ollama (req 'aborted').
   */
  async processar(
    texto: string,
    arquivo: File | null,
    signal: AbortSignal,
  ): Promise<MascaramentoResultado> {
    let res: Response;
    if (arquivo) {
      const form = new FormData();
      form.append('texto', texto);
      form.append('arquivo', arquivo, arquivo.name);
      res = await fetch(`${this.baseUrl}/processar`, { method: 'POST', body: form, signal });
    } else {
      res = await fetch(`${this.baseUrl}/processar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto }),
        signal,
      });
    }
    if (!res.ok) throw new Error(await this.extrairMensagemErro(res));
    const data = (await res.json()) as MascaramentoResultado;
    this.resultado.set(data);
    return data;
  }

  /** POST /mascaramento/revisoes */
  async salvarRevisao(payload: SalvarRevisaoPayload): Promise<ChamadoSanitizado> {
    const res = await fetch(`${this.baseUrl}/revisoes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await this.extrairMensagemErro(res));
    const salvo = (await res.json()) as ChamadoSanitizado;
    this.notificarHistoricoAtualizado();
    return salvo;
  }

  /** PATCH /mascaramento/revisoes/:id */
  async atualizarRevisao(
    id: string,
    payload: AtualizarRevisaoPayload,
  ): Promise<ChamadoSanitizado> {
    const res = await fetch(`${this.baseUrl}/revisoes/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await this.extrairMensagemErro(res));
    const atualizado = (await res.json()) as ChamadoSanitizado;
    this.notificarHistoricoAtualizado();
    return atualizado;
  }

  /** GET /mascaramento/historico?status=&limit= */
  async listarHistorico(status?: StatusFluxo | '', limit = 50): Promise<ChamadoSanitizado[]> {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    params.set('limit', String(limit));
    const res = await fetch(`${this.baseUrl}/historico?${params.toString()}`);
    if (!res.ok) throw new Error(await this.extrairMensagemErro(res));
    return (await res.json()) as ChamadoSanitizado[];
  }

  /** GET /mascaramento/historico/:id */
  async buscarPorId(id: string): Promise<ChamadoSanitizado> {
    const res = await fetch(`${this.baseUrl}/historico/${id}`);
    if (!res.ok) throw new Error(await this.extrairMensagemErro(res));
    return (await res.json()) as ChamadoSanitizado;
  }
}
