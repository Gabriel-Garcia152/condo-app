import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { ICompany } from '@condo-app/shared-types';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { FilterCompanyDto } from './dto/filter-company.dto';

/**
 * Catálogo de empresas (WORKER_FLOW — revisão 4.1).
 *
 * O vínculo empresa↔prestador passou a ser obrigatório para `WORKER`, mas o
 * catálogo era apenas de leitura: as empresas nasciam só do seed/CNPJ do
 * condomínio. Sem criação/edição o admin não tinha como cadastrar a empresa do
 * `companyId` exigido pelo `PATCH /users/:id` quando ela ainda não existe no
 * sistema — por isso o CRUD espelha o de condomínios (create + update, com
 * CNPJ único e 409 repetindo a checagem do `create` para não virar P2002/500).
 */
@Injectable()
export class CompanyService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCompanyDto): Promise<ICompany> {
    const existing = await this.prisma.company.findUnique({
      where: { cnpj: dto.cnpj },
    });
    if (existing) {
      throw new ConflictException('CNPJ já cadastrado');
    }

    return this.prisma.company.create({
      data: { name: dto.name, cnpj: dto.cnpj },
      select: { id: true, name: true, cnpj: true },
    });
  }

  async findAll(filter: FilterCompanyDto = {}): Promise<ICompany[]> {
    return this.prisma.company.findMany({
      where: filter.search
        ? {
            OR: [
              { name: { contains: filter.search, mode: 'insensitive' } },
              { cnpj: { contains: filter.search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      select: { id: true, name: true, cnpj: true },
      orderBy: { name: 'asc' },
    });
  }

  async update(id: string, dto: UpdateCompanyDto): Promise<ICompany> {
    const existing = await this.prisma.company.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Empresa ${id} não encontrada`);
    }

    if (dto.cnpj !== undefined) {
      const owner = await this.prisma.company.findUnique({
        where: { cnpj: dto.cnpj },
        select: { id: true },
      });
      // A mesma checagem do `create`, que sem ela estoura P2002 e vira 500.
      // Exclui o próprio registro: salvar o formulário sem mexer no CNPJ não
      // pode ser recusado como duplicado de si mesmo.
      if (owner && owner.id !== id) {
        throw new ConflictException('CNPJ já cadastrado');
      }
    }

    return this.prisma.company.update({
      where: { id },
      data: dto,
      select: { id: true, name: true, cnpj: true },
    });
  }
}
