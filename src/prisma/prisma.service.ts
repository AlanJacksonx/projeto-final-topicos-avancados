import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit(): Promise<void> {
    if (!process.env.DATABASE_URL) {
      this.logger.warn('DATABASE_URL não definida; conexão inicial com PostgreSQL adiada.');
      return;
    }

    try {
      await this.$connect();
    } catch (error) {
      this.logger.error(
        `Falha ao conectar ao PostgreSQL na inicialização: ${error instanceof Error ? error.message : 'Erro desconhecido'}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
