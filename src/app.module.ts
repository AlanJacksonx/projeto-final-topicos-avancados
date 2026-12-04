import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { IaModule } from './ia/ia.module';
import { ConversasModule } from './conversas/conversas.module';
import { ChamadosModule } from './chamados/chamados.module';
import { MascaramentoModule } from './mascaramento/mascaramento.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    IaModule,
    ConversasModule,
    ChamadosModule,
    MascaramentoModule,
  ],
})
export class AppModule {}
