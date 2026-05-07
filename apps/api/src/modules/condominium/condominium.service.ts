import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { CreateCondominiumDto } from './dto/create-condominium.dto'
import { UpdateCondominiumDto } from './dto/update-condominium.dto'

@Injectable()
export class CondominiumService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCondominiumDto) {
    const existing = await this.prisma.condominium.findUnique({ where: { cnpj: dto.cnpj } })
    if (existing) {
      throw new ConflictException('CNPJ já cadastrado')
    }

    return this.prisma.condominium.create({
      data: {
        name: dto.name,
        cnpj: dto.cnpj,
        address: dto.address,
      },
    })
  }

  async findAll() {
    return this.prisma.condominium.findMany({
      orderBy: { name: 'asc' },
    })
  }

  async findOne(id: string) {
    const condominium = await this.prisma.condominium.findUnique({ where: { id } })
    if (!condominium) {
      throw new NotFoundException(`Condomínio ${id} não encontrado`)
    }
    return condominium
  }

  async update(id: string, dto: UpdateCondominiumDto) {
    await this.findOne(id)
    return this.prisma.condominium.update({ where: { id }, data: dto })
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id)
    await this.prisma.condominium.delete({ where: { id } })
  }
}
