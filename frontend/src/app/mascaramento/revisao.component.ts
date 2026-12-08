import { CommonModule } from '@angular/common';
import { Component, effect, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ChamadoSanitizado, StatusDecisaoHumana } from './mascaramento.models';
import { TIPOS_LABEL } from './mascaramento.models';
import { MascaramentoService } from './mascaramento.service';

/**
 * Etapa 4.2 — Painel de Revisão Humana.
 * Mostra o textoMascarado editável, badges de tipos/ocorrências, alerta de
 * ambiguidade, SEMPRE o avisoSeguranca, info do anexo e os três botões de
 * decisão (APROVADO / CORRIGIDO / REJEITADO) para POST /mascaramento/revisoes.
 */
@Component({
  selector: 'app-revisao',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './revisao.component.html',
  styleUrls: ['./revisao.component.css'],
})
export class RevisaoComponent {
  private readonly service = inject(MascaramentoService);

  readonly resultado = this.service.resultado;
  readonly tiposLabel = TIPOS_LABEL;
  readonly revisaoSalva = output<ChamadoSanitizado>();

  textoEditado = '';
  revisadoPor = '';
  readonly erro = signal('');
  readonly salvando = signal<'APROVADO' | 'CORRIGIDO' | 'REJEITADO' | null>(null);
  readonly salvo = signal<ChamadoSanitizado | null>(null);

  constructor() {
    // Sempre que chega um novo resultado, o campo editável volta ao texto da IA.
    effect(() => {
      const r = this.resultado();
      this.textoEditado = r?.textoMascarado ?? '';
      this.salvo.set(null);
      this.erro.set('');
    });
  }

  get textoFoiEditado(): boolean {
    const r = this.resultado();
    return !!r && this.textoEditado.trim() !== r.textoMascarado.trim();
  }

  async salvar(status: StatusDecisaoHumana): Promise<void> {
    const r = this.resultado();
    if (!r || this.salvando()) return;
    this.erro.set('');
    this.salvo.set(null);

    if (status === 'CORRIGIDO' && !this.textoEditado.trim()) {
      this.erro.set('Para salvar com correção, edite o texto mascarado acima.');
      return;
    }

    this.salvando.set(status);
    try {
      const revisor = this.revisadoPor.trim() || undefined;
      const registroSalvo = await this.service.salvarRevisao({
        textoMascaradoIa: r.textoMascarado,
        textoMascaradoFinal:
          status === 'REJEITADO'
            ? null
            : status === 'CORRIGIDO'
              ? this.textoEditado.trim()
              : this.textoFoiEditado
                ? this.textoEditado.trim()
                : undefined,
        tiposDetectados: r.tiposDetectados,
        quantidadeOcorrencias: r.quantidadeOcorrencias,
        possuiAmbiguidade: r.possuiAmbiguidade,
        requerRevisaoHumana: r.requerRevisaoHumana,
        possuiAnexoSensivel: r.possuiAnexoSensivel ?? r.anexo?.possuiDadosSensiveis ?? false,
        statusFluxo: status,
        revisadoPor: revisor,
      });

      this.salvo.set(registroSalvo);
      this.textoEditado = '';
      this.revisadoPor = '';
      this.service.definirResultado(null);
      this.revisaoSalva.emit(registroSalvo);
    } catch (error: unknown) {
      this.erro.set(
        error instanceof Error ? error.message : 'Erro inesperado ao salvar a revisão.',
      );
    } finally {
      this.salvando.set(null);
    }
  }
}
