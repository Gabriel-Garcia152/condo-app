import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { CompanyService } from './company.service';
import { PrismaService } from '../prisma/prisma.service';

type CompanyPrismaMock = {
  company: {
    create: jest.Mock;
    findMany: jest.Mock;
    findUnique: jest.Mock;
    update: jest.Mock;
  };
};

const mockPrismaService: CompanyPrismaMock = {
  company: {
    create: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  },
};

describe('CompanyService', () => {
  let service: CompanyService;
  let prisma: CompanyPrismaMock;

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CompanyService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<CompanyService>(CompanyService);
    prisma = module.get<PrismaService>(
      PrismaService,
    ) as unknown as CompanyPrismaMock;

    // `resetAllMocks` (não `clearAllMocks`): zera a fila de `mockResolvedValueOnce`
    // e as implementações entre os casos. `clear` só limpa chamadas, então os
    // `Once` enfileirados vazariam para o próximo teste.
    jest.resetAllMocks();
  });

  describe('findAll', () => {
    it('lists every company with id, name and cnpj, ordered by name', async () => {
      const companies = [
        { id: 'comp1', name: 'Alfa Manutenção', cnpj: '12345678000190' },
        { id: 'comp2', name: 'Beta Obras', cnpj: '98765432000111' },
      ];
      prisma.company.findMany.mockResolvedValue(companies);

      const result = await service.findAll();

      expect(result).toEqual(companies);
      expect(prisma.company.findMany).toHaveBeenCalledWith({
        select: { id: true, name: true, cnpj: true },
        orderBy: { name: 'asc' },
      });
    });

    it('returns an empty list when there are no companies', async () => {
      prisma.company.findMany.mockResolvedValue([]);

      await expect(service.findAll()).resolves.toEqual([]);
    });

    it('filters by name or cnpj when a search is provided', async () => {
      prisma.company.findMany.mockResolvedValue([]);

      await service.findAll({ search: 'alfa' });

      expect(prisma.company.findMany).toHaveBeenCalledWith({
        where: {
          OR: [
            { name: { contains: 'alfa', mode: 'insensitive' } },
            { cnpj: { contains: 'alfa', mode: 'insensitive' } },
          ],
        },
        select: { id: true, name: true, cnpj: true },
        orderBy: { name: 'asc' },
      });
    });
  });

  describe('create', () => {
    const dto = { name: 'Alfa Manutenção', cnpj: '12345678000190' };
    const created = { id: 'comp1', ...dto };

    it('creates a company with id, name and cnpj', async () => {
      prisma.company.findUnique.mockResolvedValue(null);
      prisma.company.create.mockResolvedValue(created);

      const result = await service.create(dto);

      expect(result).toEqual(created);
      expect(prisma.company.findUnique).toHaveBeenCalledWith({
        where: { cnpj: dto.cnpj },
      });
      expect(prisma.company.create).toHaveBeenCalledWith({
        data: dto,
        select: { id: true, name: true, cnpj: true },
      });
    });

    it('rejects a cnpj that is already registered', async () => {
      prisma.company.findUnique.mockResolvedValue({ id: 'comp1', ...dto });

      await expect(service.create(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(prisma.company.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    const existing = {
      id: 'comp1',
      name: 'Alfa Manutenção',
      cnpj: '12345678000190',
    };

    it('updates the company data', async () => {
      const updated = { ...existing, name: 'Alfa Soluções' };
      prisma.company.findUnique
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce(null);
      prisma.company.update.mockResolvedValue(updated);

      const result = await service.update('comp1', { name: 'Alfa Soluções' });

      expect(result).toEqual(updated);
      expect(prisma.company.update).toHaveBeenCalledWith({
        where: { id: 'comp1' },
        data: { name: 'Alfa Soluções' },
        select: { id: true, name: true, cnpj: true },
      });
    });

    it('allows keeping the same cnpj (excludes itself)', async () => {
      prisma.company.findUnique
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce({ id: 'comp1' });
      prisma.company.update.mockResolvedValue(existing);

      const result = await service.update('comp1', { cnpj: existing.cnpj });

      expect(result).toEqual(existing);
    });

    it('rejects a cnpj owned by another company', async () => {
      prisma.company.findUnique
        .mockResolvedValueOnce(existing)
        .mockResolvedValueOnce({ id: 'comp2' });

      await expect(
        service.update('comp1', { cnpj: existing.cnpj }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.company.update).not.toHaveBeenCalled();
    });

    it('throws NotFound when the company does not exist', async () => {
      prisma.company.findUnique.mockResolvedValue(null);

      await expect(
        service.update('comp1', { name: 'X' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
