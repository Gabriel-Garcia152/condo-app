import { Test, TestingModule } from '@nestjs/testing';
import { CondominiumService } from './condominium.service';
import { PrismaService } from '../prisma/prisma.service';
import { ConflictException, NotFoundException } from '@nestjs/common';

const mockPrismaService = {
  condominium: {
    create: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
};

const mockCondominium = {
  id: 'condo1',
  name: 'Residencial das Flores',
  cnpj: '12345678000195',
  address: 'Rua das Palmeiras, 123',
};

describe('CondominiumService', () => {
  let service: CondominiumService;
  let prisma: typeof mockPrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CondominiumService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<CondominiumService>(CondominiumService);
    prisma = module.get(PrismaService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should successfully create a condominium', async () => {
      prisma.condominium.findUnique.mockResolvedValue(null);
      prisma.condominium.create.mockResolvedValue(mockCondominium);

      const dto = {
        name: 'Residencial das Flores',
        cnpj: '12345678000195',
        address: 'Rua das Palmeiras, 123',
      };

      const result = await service.create(dto);

      expect(prisma.condominium.findUnique).toHaveBeenCalledWith({
        where: { cnpj: dto.cnpj },
      });
      expect(prisma.condominium.create).toHaveBeenCalledWith({ data: dto });
      expect(result).toEqual({
        id: mockCondominium.id,
        name: mockCondominium.name,
        address: mockCondominium.address,
      });
    });

    it('should throw ConflictException if CNPJ is already in use', async () => {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);

      const dto = {
        name: 'Outro Condomínio',
        cnpj: '12345678000195',
        address: 'Outro Endereço',
      };

      await expect(service.create(dto)).rejects.toThrow(ConflictException);
    });
  });

  describe('findAll', () => {
    it('should return an array of condominiums', async () => {
      prisma.condominium.findMany.mockResolvedValue([mockCondominium]);

      const result = await service.findAll();

      expect(prisma.condominium.findMany).toHaveBeenCalledWith({
        orderBy: { name: 'asc' },
      });
      expect(result).toHaveLength(1);
      expect(result[0].id).toEqual(mockCondominium.id);
    });
  });

  describe('findOne', () => {
    it('should return a condominium if found', async () => {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);

      const result = await service.findOne('condo1');

      expect(prisma.condominium.findUnique).toHaveBeenCalledWith({
        where: { id: 'condo1' },
      });
      expect(result.id).toEqual(mockCondominium.id);
    });

    it('should throw NotFoundException if condominium not found', async () => {
      prisma.condominium.findUnique.mockResolvedValue(null);

      await expect(service.findOne('nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('should update a condominium', async () => {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);
      prisma.condominium.update.mockResolvedValue({
        ...mockCondominium,
        name: 'Nome Atualizado',
      });

      const result = await service.update('condo1', {
        name: 'Nome Atualizado',
      });

      expect(prisma.condominium.update).toHaveBeenCalledWith({
        where: { id: 'condo1' },
        data: { name: 'Nome Atualizado' },
      });
      expect(result.name).toEqual('Nome Atualizado');
    });

    it('should throw NotFoundException if condominium to update does not exist', async () => {
      prisma.condominium.findUnique.mockResolvedValue(null);

      await expect(
        service.update('nonexistent', { name: 'Novo Nome' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('should delete a condominium', async () => {
      prisma.condominium.findUnique.mockResolvedValue(mockCondominium);
      prisma.condominium.delete.mockResolvedValue(mockCondominium);

      await service.remove('condo1');

      expect(prisma.condominium.delete).toHaveBeenCalledWith({
        where: { id: 'condo1' },
      });
    });

    it('should throw NotFoundException if condominium to delete does not exist', async () => {
      prisma.condominium.findUnique.mockResolvedValue(null);

      await expect(service.remove('nonexistent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
