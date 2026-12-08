import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { EnvioFormComponent } from './mascaramento/envio-form.component';
import { HistoricoComponent } from './mascaramento/historico.component';
import type { ChamadoSanitizado, MascaramentoResultado } from './mascaramento/mascaramento.models';
import { STATUS_LABEL } from './mascaramento/mascaramento.models';
import { MascaramentoService } from './mascaramento/mascaramento.service';
import { RevisaoComponent } from './mascaramento/revisao.component';

export type Aba = 'mascarar' | 'revisao' | 'historico';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, EnvioFormComponent, RevisaoComponent, HistoricoComponent],
  templateUrl: './app.html',
  styleUrls: ['./app.css'],
})
export class App {
  private readonly service = inject(MascaramentoService);
  private timeoutMensagem: ReturnType<typeof setTimeout> | null = null;

  readonly aba = signal<Aba>('mascarar');
  readonly resultado = this.service.resultado;
  readonly mensagemSucesso = signal('');

  irPara(aba: Aba): void {
    this.aba.set(aba);
  }

  aoProcessar(_resultado: MascaramentoResultado): void {
    this.mensagemSucesso.set('');
    this.aba.set('revisao');
  }

  aoSalvarRevisao(salvo: ChamadoSanitizado): void {
    const label = STATUS_LABEL[salvo.statusFluxo] ?? salvo.statusFluxo;
    this.mensagemSucesso.set(
      `Revisão salva com status "${label}" (ID: ${salvo.id}). Histórico atualizado.`,
    );
    this.aba.set('historico');

    if (this.timeoutMensagem) {
      clearTimeout(this.timeoutMensagem);
    }
    this.timeoutMensagem = setTimeout(() => {
      this.mensagemSucesso.set('');
      this.timeoutMensagem = null;
    }, 5000);
  }
}
