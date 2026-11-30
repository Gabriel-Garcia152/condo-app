import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateRestrictionDto } from './create-restriction.dto';
import { CompanyTargetDto } from './restriction-targets-response.dto';
import { RestrictionResponseDto } from './restriction-response.dto';
import {
  RestrictionTargetsDto,
  WorkerTargetDto,
} from './restriction-targets-response.dto';

const uuid = '11111111-1111-4111-8111-111111111111';
const otherUuid = '22222222-2222-4222-8222-222222222222';

const errorsOf = async (dto: object) => {
  const result = await validate(plainToInstance(CreateRestrictionDto, dto), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return result.flatMap((error) =>
    error.constraints ? Object.values(error.constraints) : [],
  );
};

describe('Restriction DTOs', () => {
  it('accepts a worker restriction', async () => {
    await expect(
      errorsOf({ workerId: uuid, reason: 'Atrasos' }),
    ).resolves.toEqual([]);
  });

  it('accepts a company restriction', async () => {
    await expect(errorsOf({ companyId: uuid })).resolves.toEqual([]);
  });

  it('accepts both ids at DTO level', async () => {
    await expect(
      errorsOf({ workerId: uuid, companyId: otherUuid }),
    ).resolves.toEqual([]);
  });

  it.each([
    ['invalid company id', { companyId: 'not-uuid' }],
    ['invalid worker id', { workerId: 'not-uuid' }],
    ['too long reason', { workerId: uuid, reason: 'x'.repeat(501) }],
    ['unknown property', { workerId: uuid, condominiumId: otherUuid }],
  ])('rejects %s', async (_, dto) => {
    const errors = await errorsOf(dto);

    expect(errors.length).toBeGreaterThan(0);
  });

  it('maps a restriction response payload', () => {
    const response = plainToInstance(RestrictionResponseDto, {
      id: uuid,
      condominiumId: otherUuid,
      workerId: uuid,
      companyId: null,
      workerName: 'João',
      reason: null,
      createdAt: new Date('2026-11-01T00:00:00.000Z'),
    });

    expect(response).toBeInstanceOf(RestrictionResponseDto);
    expect(response.companyId).toBeNull();
    expect(response.workerName).toBe('João');
  });

  it('maps restriction targets payload', () => {
    const worker = plainToInstance(WorkerTargetDto, {
      id: uuid,
      name: 'João',
      phone: null,
      trade: 'MASONRY',
      ratingAvg: 4.5,
      ratingCount: 3,
      companyId: otherUuid,
      companyName: 'Alfa Manutenção',
    });
    const company = plainToInstance(CompanyTargetDto, {
      id: otherUuid,
      name: 'Alfa Manutenção',
    });
    const targets = plainToInstance(RestrictionTargetsDto, {
      workers: [worker],
      companies: [company],
    });

    expect(targets).toBeInstanceOf(RestrictionTargetsDto);
    expect(targets.workers[0]).toBeInstanceOf(WorkerTargetDto);
    expect(targets.companies[0]).toBeInstanceOf(CompanyTargetDto);
    expect(targets.workers[0].phone).toBeNull();
  });
});
