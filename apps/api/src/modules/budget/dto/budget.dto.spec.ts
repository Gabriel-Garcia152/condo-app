import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BudgetResponseDto } from './budget-response.dto';
import { CreateBudgetDto } from './create-budget.dto';
import { UpdateBudgetDto } from './update-budget.dto';

const errorsOf = async (dtoClass: new () => object, dto: object) => {
  const result = await validate(plainToInstance(dtoClass, dto), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return result.flatMap((error) =>
    error.constraints ? Object.values(error.constraints) : [],
  );
};

const validCreate = {
  price: 450.5,
  estimatedDays: 3,
  startDate: '2026-11-01',
  description: 'Mão de obra e material',
};

describe('Budget DTOs', () => {
  it('accepts a complete create payload', async () => {
    await expect(errorsOf(CreateBudgetDto, validCreate)).resolves.toEqual([]);
  });

  it('accepts a create payload without startDate', async () => {
    const dto: Partial<typeof validCreate> = { ...validCreate };
    delete dto.startDate;

    await expect(errorsOf(CreateBudgetDto, dto)).resolves.toEqual([]);
  });

  it.each([
    ['zero price', { price: 0 }],
    ['price with too many decimals', { price: 1.234 }],
    ['zero estimated days', { estimatedDays: 0 }],
    ['fractional estimated days', { estimatedDays: 1.5 }],
    ['invalid start date', { startDate: 'not-a-date' }],
    ['non-string description', { description: 123 }],
  ])('rejects %s', async (_, override) => {
    const errors = await errorsOf(CreateBudgetDto, {
      ...validCreate,
      ...override,
    });

    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects unknown properties on create', async () => {
    const errors = await errorsOf(CreateBudgetDto, {
      ...validCreate,
      unexpected: true,
    });

    expect(errors.length).toBeGreaterThan(0);
  });

  it('accepts an empty update payload', async () => {
    await expect(errorsOf(UpdateBudgetDto, {})).resolves.toEqual([]);
  });

  it.each([
    ['negative price', { price: -1 }],
    ['fractional estimated days', { estimatedDays: 2.5 }],
    ['invalid start date', { startDate: 'yesterday' }],
    ['non-string description', { description: false }],
  ])('rejects update with %s', async (_, override) => {
    const errors = await errorsOf(UpdateBudgetDto, override);

    expect(errors.length).toBeGreaterThan(0);
  });

  it('maps a budget response payload', () => {
    const response = plainToInstance(BudgetResponseDto, {
      id: 'budget1',
      price: 450,
      estimatedDays: 3,
      startDate: null,
      description: 'Mão de obra',
      status: 'SUBMITTED',
      createdAt: new Date('2026-11-01T00:00:00.000Z'),
      requestId: 'request1',
      workerId: 'worker1',
      workerName: 'João',
      workerPhone: '11999990000',
      workerTrade: 'MASONRY',
      workerRatingAvg: 4.5,
      workerRatingCount: 2,
      workerCompanyId: 'company1',
      workerCompanyName: 'Alfa Manutenção',
    });

    expect(response).toBeInstanceOf(BudgetResponseDto);
    expect(response.workerCompanyName).toBe('Alfa Manutenção');
    expect(response.startDate).toBeNull();
  });
});
