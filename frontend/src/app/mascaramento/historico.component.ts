import { CommonModule } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { ChamadoSanitizado, StatusFluxo } from './mascaramento.models';
import { STATUS_LABEL, TIPOS_LABEL, formatarDataPtBr } from './mascaramento.models';
import { MascaramentoService } from './mascaramento.service';

type FiltroStatus = '' | StatusFluxo;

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
  readonly itens = signal<ChamadoSanitizado[]>([]);
  readonly carregando = signal(false);
  readonly erro = signal('');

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
    this.carregando.set(true);
    this.erro.set('');
    try {
      const lista = await this.service.listarHistorico(this.filtro, 50);
      this.itens.set(lista);
    } catch (error: unknown) {
      this.erro.set(
        error instanceof Error
          ? error.message
          : 'Erro inesperado ao carregar o histórico.',
      );
      this.itens.set([]);
    } finally {
      this.carregando.set(false);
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
