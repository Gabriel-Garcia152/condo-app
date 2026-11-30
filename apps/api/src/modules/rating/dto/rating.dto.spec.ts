import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateRatingDto } from './create-rating.dto';
import { RatingResponseDto } from './rating-response.dto';

const errorsOf = async (dto: object) => {
  const result = await validate(plainToInstance(CreateRatingDto, dto), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return result.flatMap((error) =>
    error.constraints ? Object.values(error.constraints) : [],
  );
};

describe('Rating DTOs', () => {
  it('accepts a rating without comment', async () => {
    await expect(errorsOf({ score: 5 })).resolves.toEqual([]);
  });

  it('accepts a rating with comment', async () => {
    await expect(
      errorsOf({ score: 3, comment: 'Poderia ser melhor' }),
    ).resolves.toEqual([]);
  });

  it.each([
    ['zero score', { score: 0 }],
    ['score above five', { score: 6 }],
    ['fractional score', { score: 4.5 }],
    ['non-string comment', { score: 5, comment: 123 }],
    ['unknown property', { score: 5, requestId: 'request1' }],
  ])('rejects %s', async (_, dto) => {
    const errors = await errorsOf(dto);

    expect(errors.length).toBeGreaterThan(0);
  });

  it('maps a rating response payload', () => {
    const response = plainToInstance(RatingResponseDto, {
      id: 'rating1',
      score: 5,
      comment: null,
      createdAt: new Date('2026-11-01T00:00:00.000Z'),
      requestId: 'request1',
      workerId: 'worker1',
      workerName: 'João',
      authorId: 'resident1',
      authorRole: 'RESIDENT',
    });

    expect(response).toBeInstanceOf(RatingResponseDto);
    expect(response.comment).toBeNull();
    expect(response.authorId).toBe('resident1');
  });
});
