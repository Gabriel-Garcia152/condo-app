jest.mock('jwks-rsa', () => ({
  __esModule: true,
  default: { JwksClient: jest.fn() },
}));

import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import JwksRsa from 'jwks-rsa';
import jwt from 'jsonwebtoken';
import { JwtVerifierService } from './jwt-verifier.service';

const secret = 'super-secret';
const audience = 'authenticated';
const issuer = 'http://localhost:54321/auth/v1';

const config = {
  getOrThrow: jest.fn((key: string) => {
    if (key === 'SUPABASE_URL') return 'http://localhost:54321/';
    if (key === 'SUPABASE_JWT_SECRET') return secret;
    throw new Error(`unexpected key ${key}`);
  }),
} as unknown as ConfigService;

type SigningKeyCallback = (
  error: Error | null,
  key?: { getPublicKey: () => string },
) => void;

const jwksClient = {
  getSigningKey: jest.fn((_kid: string, callback: SigningKeyCallback) =>
    callback(null, undefined),
  ),
};

const unsignedToken = (header: object) =>
  `${Buffer.from(JSON.stringify(header)).toString('base64url')}.${Buffer.from(
    JSON.stringify({ sub: 'user1' }),
  ).toString('base64url')}.signature`;

const sign = (payload: object, options: jwt.SignOptions = {}, key = secret) =>
  jwt.sign(payload, key, {
    algorithm: 'HS256',
    audience,
    issuer,
    ...options,
  });

describe('JwtVerifierService', () => {
  let service: JwtVerifierService;

  beforeEach(() => {
    jest.clearAllMocks();
    (JwksRsa.JwksClient as unknown as jest.Mock).mockImplementation(
      () => jwksClient,
    );
    service = new JwtVerifierService(config);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('normalizes the issuer and exposes the audience', () => {
    expect(service.getIssuer()).toBe(issuer);
    expect(service.getAudience()).toBe(audience);
  });

  it('uses the configured secret for HS256 tokens', async () => {
    await expect(service.getSigningKey(sign({ sub: 'user1' }))).resolves.toBe(
      secret,
    );
  });

  it('uses the JWKS public key for RS256 tokens', async () => {
    jwksClient.getSigningKey.mockImplementationOnce((_kid, callback) =>
      callback(null, { getPublicKey: () => 'public-key' }),
    );

    await expect(
      service.getSigningKey(unsignedToken({ alg: 'RS256', kid: 'key-1' })),
    ).resolves.toBe('public-key');
    expect(jwksClient.getSigningKey).toHaveBeenCalledWith(
      'key-1',
      expect.any(Function),
    );
  });

  it('rejects a JWKS error', async () => {
    jwksClient.getSigningKey.mockImplementationOnce((_kid, callback) =>
      callback(new Error('jwks unavailable')),
    );

    await expect(
      service.getSigningKey(unsignedToken({ alg: 'RS256', kid: 'key-1' })),
    ).rejects.toThrow('jwks unavailable');
  });

  it('rejects when JWKS returns no key', async () => {
    jwksClient.getSigningKey.mockImplementationOnce((_kid, callback) =>
      callback(null, undefined),
    );

    await expect(
      service.getSigningKey(unsignedToken({ alg: 'RS256', kid: 'key-1' })),
    ).rejects.toThrow('Chave de assinatura não encontrada');
  });

  it('rejects a token without algorithm', async () => {
    await expect(service.getSigningKey(unsignedToken({}))).rejects.toThrow(
      'Token sem algoritmo de assinatura',
    );
  });

  it('rejects a malformed token', async () => {
    jest.spyOn(jwt, 'decode').mockImplementationOnce(() => {
      throw new Error('malformed');
    });

    await expect(service.getSigningKey('bad')).rejects.toThrow(
      'Token malformado',
    );
  });

  it('verifies a valid HS256 token', async () => {
    const token = sign({ sub: 'user1', email: 'user1@example.com' });

    await expect(service.verify(token)).resolves.toMatchObject({
      sub: 'user1',
      email: 'user1@example.com',
    });
  });

  it('rejects an invalid signature', async () => {
    const token = sign({ sub: 'user1' }, {}, 'wrong-secret');

    await expect(service.verify(token)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects an expired token', async () => {
    const token = sign({ sub: 'user1' }, { expiresIn: -120 });

    await expect(service.verify(token)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a token with wrong audience', async () => {
    const token = sign({ sub: 'user1' }, { audience: 'other' });

    await expect(service.verify(token)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a token with wrong issuer', async () => {
    const token = sign({ sub: 'user1' }, { issuer: 'http://other/auth/v1' });

    await expect(service.verify(token)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects when the signing key cannot be resolved', async () => {
    jest
      .spyOn(service, 'getSigningKey')
      .mockRejectedValueOnce(new Error('no key'));

    await expect(service.verify('token')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a string payload', async () => {
    jest.spyOn(jwt, 'verify').mockImplementationOnce((...args: unknown[]) => {
      const callback = args[args.length - 1] as jwt.VerifyCallback;
      callback(null, 'payload');
    });

    await expect(service.verify('token')).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
