import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class MascararChamadoDto {
  @IsString({ message: 'O campo texto deve ser uma string.' })
  @IsNotEmpty({ message: 'O texto do chamado não pode estar vazio.' })
  @MaxLength(2000, { message: 'O texto do chamado ultrapassa o limite máximo de 2000 caracteres.' })
  texto!: string;
}
