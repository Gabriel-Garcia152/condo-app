import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RequestStatus, ServiceArea } from '@condo-app/shared-types';
import { FilterRequestDto } from './filter-request.dto';

const errorsOf = async (dto: object) => {
  const result = await validate(plainToInstance(FilterRequestDto, dto), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return result.flatMap((error) =>
    error.constraints ? Object.values(error.constraints) : [],
  );
};

describe('FilterRequestDto', () => {
  const uuid = '11111111-1111-4111-8111-111111111111';

  it.each([
    [undefined, undefined],
    [true, true],
    ['true', true],
    [false, false],
    ['false', false],
    ['yes', false],
    [1, false],
  ])('transforms mine from %p to %p', (input, expected) => {
    const dto = plainToInstance(FilterRequestDto, { mine: input });

    expect(dto.mine).toBe(expected);
  });

  it('accepts a complete valid filter', async () => {
    await expect(
      errorsOf({
        status: RequestStatus.PENDING,
        condominiumId: uuid,
        area: ServiceArea.MASONRY,
        mine: 'true',
      }),
    ).resolves.toEqual([]);
  });

  it.each([
    ['status', { status: 'UNKNOWN' }],
    ['area', { area: 'UNKNOWN' }],
    ['condominiumId', { condominiumId: 'condo1' }],
    ['unknown property', { unexpected: true }],
  ])('rejects an invalid %s', async (_description, override) => {
    const errors = await errorsOf(override);

    expect(errors.length).toBeGreaterThan(0);
  });
});
