import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCondominiumDto } from './dto/create-condominium.dto';
import { UpdateCondominiumDto } from './dto/update-condominium.dto';
import { CondominiumResponseDto } from './dto/condominium-response.dto';

@Injectable()
export class CondominiumService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCondominiumDto): Promise<CondominiumResponseDto> {
    const existing = await this.prisma.condominium.findUnique({
      where: { cnpj: dto.cnpj },
    });
    if (existing) {
      throw new ConflictException('CNPJ já cadastrado');
    }

    const condo = await this.prisma.condominium.create({
      data: {
        name: dto.name,
        cnpj: dto.cnpj,
        address: dto.address,
      },
    });

    return this.toResponse(condo);
  }

  async findAll(): Promise<CondominiumResponseDto[]> {
    const condos = await this.prisma.condominium.findMany({
      orderBy: { name: 'asc' },
    });
    return condos.map((c) => this.toResponse(c));
  }

  async findOne(id: string): Promise<CondominiumResponseDto> {
    const condominium = await this.prisma.condominium.findUnique({
      where: { id },
    });
    if (!condominium) {
      throw new NotFoundException(`Condomínio ${id} não encontrado`);
    }
    return this.toResponse(condominium);
  }

  async update(
    id: string,
    dto: UpdateCondominiumDto,
  ): Promise<CondominiumResponseDto> {
    await this.findOne(id);
    const condo = await this.prisma.condominium.update({
      where: { id },
      data: dto,
    });
    return this.toResponse(condo);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.prisma.condominium.delete({ where: { id } });
  }

  private toResponse(condo: {
    id: string;
    name: string;
    cnpj: string;
    address: string;
  }): CondominiumResponseDto {
    return {
      id: condo.id,
      name: condo.name,
      address: condo.address,
    };
  }
}
