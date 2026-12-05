import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { EnvioFormComponent } from './mascaramento/envio-form.component';
import { HistoricoComponent } from './mascaramento/historico.component';
import type { MascaramentoResultado } from './mascaramento/mascaramento.models';
import { MascaramentoService } from './mascaramento/mascaramento.service';
import { RevisaoComponent } from './mascaramento/revisao.component';

export type Aba = 'mascarar' | 'revisao' | 'historico';

/**
 * Shell da Feature 5 — Mascaramento de Dados Sensíveis.
 * Abas: Mascarar (envio) → Revisão (resultado) → Histórico (salvos).
 * O resultado do processamento vive no MascaramentoService, partilhado
 * entre as abas; o componente antigo src/app/ia/chat-stream.* foi mantido
 * intacto no repositório e não é usado por esta tela.
 */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, EnvioFormComponent, RevisaoComponent, HistoricoComponent],
  templateUrl: './app.html',
  styleUrls: ['./app.css'],
})
export class App {
  private readonly service = inject(MascaramentoService);

  aba: Aba = 'mascarar';
  readonly resultado = this.service.resultado;

  irPara(aba: Aba): void {
    this.aba = aba;
  }

  aoProcessar(_resultado: MascaramentoResultado): void {
    // O service já guardou o resultado; basta mostrar a Revisão.
    this.aba = 'revisao';
  }
}
