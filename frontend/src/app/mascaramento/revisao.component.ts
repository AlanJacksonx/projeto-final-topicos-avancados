import { CommonModule } from '@angular/common';
import { Component, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ChamadoSanitizado, StatusDecisaoHumana } from './mascaramento.models';
import { TIPOS_LABEL } from './mascaramento.models';
import { MascaramentoService } from './mascaramento.service';

/**
 * Etapa 4.2 — Painel de Revisão Humana.
 * Mostra o textoMascarado editável, badges de tipos/ocorrências, alerta de
 * ambiguidade, SEMPRE o avisoSeguranca, info do anexo e os três botões de
 * decisão (APROVADO / CORRIGIDO / REJEITADO) para POST /mascaramento/revisoes.
 *
 * Regras do contrato (SalvarRevisaoDto):
 * - APROVADO: envia o texto da IA; se o revisor editou, envia também
 *   textoMascaradoFinal (o backend marca origem HUMANO).
 * - CORRIGIDO: textoMascaradoFinal = texto editado é obrigatório.
 * - REJEITADO: não envia texto final (o backend grava null).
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

  textoEditado = '';
  revisadoPor = '';
  erro = '';
  salvando: 'APROVADO' | 'CORRIGIDO' | 'REJEITADO' | null = null;
  salvo: ChamadoSanitizado | null = null;

  constructor() {
    // Sempre que chega um novo resultado, o campo editável volta ao texto da IA.
    effect(() => {
      const r = this.resultado();
      this.textoEditado = r?.textoMascarado ?? '';
      this.salvo = null;
      this.erro = '';
    });
  }

  get textoFoiEditado(): boolean {
    const r = this.resultado();
    return !!r && this.textoEditado.trim() !== r.textoMascarado.trim();
  }

  async salvar(status: StatusDecisaoHumana): Promise<void> {
    const r = this.resultado();
    if (!r || this.salvando) return;
    this.erro = '';
    this.salvo = null;

    if (status === 'CORRIGIDO' && !this.textoEditado.trim()) {
      this.erro = 'Para salvar com correção, edite o texto mascarado acima.';
      return;
    }

    this.salvando = status;
    try {
      const revisor = this.revisadoPor.trim() || undefined;
      this.salvo = await this.service.salvarRevisao({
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
    } catch (error: unknown) {
      this.erro =
        error instanceof Error ? error.message : 'Erro inesperado ao salvar a revisão.';
    } finally {
      this.salvando = null;
    }
  }
}
