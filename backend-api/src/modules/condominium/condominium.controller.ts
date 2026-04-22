import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { CondominiumService } from './condominium.service';
import { CreateCondominiumDto } from './dto/create-condominium.dto';
import { UpdateCondominiumDto } from './dto/update-condominium.dto';

@Controller('condominium')
export class CondominiumController {
  constructor(private readonly condominiumService: CondominiumService) {}

  @Post('condominium')
  create(@Body() createCondominiumDto: CreateCondominiumDto) {
    return this.condominiumService.create(createCondominiumDto);
  }

  @Get('condominium')
  findAll() {
    return this.condominiumService.findAll();
  }

  @Get('condominium/:id')
  findOne(@Param('id') id: string) {
    return this.condominiumService.findOne(+id);
  }

  @Patch('condominium/:id')
  update(@Param('id') id: string, @Body() updateCondominiumDto: UpdateCondominiumDto) {
    return this.condominiumService.update(+id, updateCondominiumDto);
  }

  @Delete('condominium/:id')
  remove(@Param('id') id: string) {
    return this.condominiumService.remove(+id);
  }
}
