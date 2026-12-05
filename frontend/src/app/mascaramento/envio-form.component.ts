import { CommonModule } from '@angular/common';
import { Component, EventEmitter, inject, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { MascaramentoResultado } from './mascaramento.models';
import {
  ANEXO_EXTENSOES_ACEITES,
  ANEXO_TAMANHO_MAXIMO,
  ANEXO_TIPOS_ACEITES,
  TEXTO_MAXIMO,
  formatarTamanho,
} from './mascaramento.models';
import { MascaramentoService } from './mascaramento.service';

/**
 * Etapa 4.1 — Formulário de envio.
 * Texto do chamado (máx. 2000 caracteres) + anexo opcional (PNG/JPEG/WEBP/TXT,
 * até 5 MB), botão "Analisar e Mascarar", loading, cancelamento real com
 * AbortController e exibição da mensagem de erro devolvida pelo backend.
 * Emite `processado` com o resultado para o App trocar para a aba Revisão.
 */
@Component({
  selector: 'app-envio-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './envio-form.component.html',
  styleUrls: ['./envio-form.component.css'],
})
export class EnvioFormComponent {
  private readonly service = inject(MascaramentoService);

  @Output() processado = new EventEmitter<MascaramentoResultado>();

  texto = '';
  arquivo: File | null = null;
  erroArquivo = '';
  erro = '';
  carregando = false;
  cancelado = false;

  readonly textoMaximo = TEXTO_MAXIMO;
  readonly extensoesAceites = ANEXO_EXTENSOES_ACEITES;

  private abortController: AbortController | null = null;

  get caracteresRestantes(): number {
    return this.textoMaximo - this.texto.length;
  }

  get textoValido(): boolean {
    return this.texto.trim().length > 0 && this.texto.length <= this.textoMaximo;
  }

  formatarTamanho = formatarTamanho;

  aoEscolherArquivo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const ficheiro = input.files?.[0] ?? null;
    this.erroArquivo = '';
    if (!ficheiro) {
      this.arquivo = null;
      return;
    }
    if (!ANEXO_TIPOS_ACEITES.includes(ficheiro.type)) {
      this.arquivo = null;
      input.value = '';
      this.erroArquivo =
        'Tipo de anexo inválido. Envie apenas PNG, JPEG, WEBP ou TXT.';
      return;
    }
    if (ficheiro.size > ANEXO_TAMANHO_MAXIMO) {
      this.arquivo = null;
      input.value = '';
      this.erroArquivo = `O anexo tem ${formatarTamanho(ficheiro.size)} e excede o limite de 5 MB.`;
      return;
    }
    this.arquivo = ficheiro;
  }

  removerArquivo(input: HTMLInputElement): void {
    this.arquivo = null;
    this.erroArquivo = '';
    input.value = '';
  }

  async analisar(): Promise<void> {
    if (!this.textoValido || this.carregando) return;
    this.erro = '';
    this.cancelado = false;
    this.carregando = true;
    this.abortController = new AbortController();
    try {
      const resultado = await this.service.processar(
        this.texto.trim(),
        this.arquivo,
        this.abortController.signal,
      );
      this.processado.emit(resultado);
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        this.cancelado = true;
      } else if (error instanceof Error) {
        this.erro = error.message;
      } else {
        this.erro = 'Erro inesperado ao processar o chamado.';
      }
    } finally {
      this.carregando = false;
      this.abortController = null;
    }
  }

  cancelar(): void {
    this.abortController?.abort();
  }
}
