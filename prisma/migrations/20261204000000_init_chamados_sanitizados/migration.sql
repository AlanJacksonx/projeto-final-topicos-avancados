-- CreateEnum
CREATE TYPE "StatusFluxo" AS ENUM ('PENDENTE_REVISAO', 'APROVADO', 'CORRIGIDO', 'REJEITADO');

-- CreateEnum
CREATE TYPE "OrigemAlteracao" AS ENUM ('IA', 'HUMANO');

-- CreateTable
CREATE TABLE "chamados_sanitizados" (
    "id" UUID NOT NULL,
    "texto_mascarado_ia" TEXT NOT NULL,
    "texto_mascarado_final" TEXT,
    "tipos_detectados" JSONB NOT NULL,
    "quantidade_ocorrencias" INTEGER NOT NULL,
    "possui_ambiguidade" BOOLEAN NOT NULL,
    "requer_revisao_humana" BOOLEAN NOT NULL,
    "status_fluxo" "StatusFluxo" NOT NULL DEFAULT 'PENDENTE_REVISAO',
    "possui_anexo_sensivel" BOOLEAN NOT NULL DEFAULT false,
    "revisado_por" VARCHAR(150),
    "origem_alteracao" "OrigemAlteracao" NOT NULL DEFAULT 'IA',
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chamados_sanitizados_pkey" PRIMARY KEY ("id")
);
