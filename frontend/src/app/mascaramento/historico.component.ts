import { CommonModule } from '@angular/common';
import { Component, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ChamadoSanitizado, StatusFluxo } from './mascaramento.models';
import { STATUS_LABEL, TIPOS_LABEL, formatarDataPtBr } from './mascaramento.models';
import { MascaramentoService } from './mascaramento.service';

type FiltroStatus = '' | StatusFluxo;

/**
 * Etapa 4.3 — Histórico.
 * Lista GET /mascaramento/historico com filtro por status, mostrando status,
 * tipos detectados, data (criadoEm, pt-BR), origem IA/HUMANO, revisadoPor e
 * o texto mascarado (final, quando houver, ou o da IA). Recarrega sozinho
 * quando uma revisão é salva (service.historicoVersao) e tem botão Atualizar.
 */
@Component({
  selector: 'app-historico',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './historico.component.html',
  styleUrls: ['./historico.component.css'],
})
export class HistoricoComponent {
  private readonly service = inject(MascaramentoService);

  filtro: FiltroStatus = '';
  itens: ChamadoSanitizado[] = [];
  carregando = false;
  erro = '';

  readonly statusLabel = STATUS_LABEL;
  readonly tiposLabel = TIPOS_LABEL;
  readonly formatarData = formatarDataPtBr;

  constructor() {
    effect(() => {
      // Reage a revisões salvas em qualquer aba.
      void this.service.historicoVersao();
      void this.carregar();
    });
  }

  async carregar(): Promise<void> {
    this.carregando = true;
    this.erro = '';
    try {
      this.itens = await this.service.listarHistorico(this.filtro, 50);
    } catch (error: unknown) {
      this.erro =
        error instanceof Error
          ? error.message
          : 'Erro inesperado ao carregar o histórico.';
      this.itens = [];
    } finally {
      this.carregando = false;
    }
  }

  aoMudarFiltro(): void {
    void this.carregar();
  }

  textoExibido(item: ChamadoSanitizado): string {
    return item.textoMascaradoFinal ?? item.textoMascaradoIa;
  }

  tiposTexto(item: ChamadoSanitizado): string {
    return item.tiposDetectados.map((t) => this.tiposLabel[t] ?? t).join(', ');
  }
}
