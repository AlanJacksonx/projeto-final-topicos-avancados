import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { memoryStorage } from 'multer';
import { ChamadosSanitizadosService } from './chamados-sanitizados.service';
import { MascararChamadoDto } from './dto/mascarar-chamado.dto';
import { AtualizarRevisaoDto, SalvarRevisaoDto } from './dto/salvar-revisao.dto';
import { MascaramentoService } from './mascaramento.service';

@Controller('mascaramento')
export class MascaramentoController {
  constructor(
    private readonly mascaramentoService: MascaramentoService,
    private readonly chamadosSanitizadosService: ChamadosSanitizadosService,
  ) {}

  @Post('processar')
  @UseInterceptors(
    FileInterceptor('arquivo', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    }),
  )
  async processar(
    @Body() dto: MascararChamadoDto,
    @UploadedFile() arquivo: Express.Multer.File | undefined,
    @Req() req: Request,
  ) {
    const abortController = new AbortController();
    const aoCancelar = () => abortController.abort();

    req.on('aborted', aoCancelar);
    try {
      return await this.mascaramentoService.processar(dto.texto, {
        arquivo,
        signal: abortController.signal,
      });
    } finally {
      req.off('aborted', aoCancelar);
    }
  }

  @Post('revisoes')
  salvarRevisao(@Body() dto: SalvarRevisaoDto) {
    return this.chamadosSanitizadosService.registrarDecisaoHumana(dto);
  }

  @Patch('revisoes/:id')
  atualizarRevisao(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AtualizarRevisaoDto,
  ) {
    return this.chamadosSanitizadosService.atualizarRevisao(id, dto);
  }

  @Get('historico')
  listarHistorico(@Query('status') status?: string, @Query('limit') limit?: string) {
    return this.chamadosSanitizadosService.listarHistorico(
      status,
      limit ? Number(limit) : undefined,
    );
  }

  @Get('historico/:id')
  buscarHistoricoPorId(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.chamadosSanitizadosService.buscarPorId(id);
  }
}
