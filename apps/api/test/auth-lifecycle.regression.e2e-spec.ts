import { setTimeout as sleep } from 'timers/promises';
import type { SupabaseClient } from '@supabase/supabase-js';
import { e2eEmail, e2eName } from './helpers/e2e-data';
import { E2E_PASSWORD } from './helpers/e2e-fixture';
import { setupE2eSuite } from './framework';

async function generateOtp(
  admin: SupabaseClient,
  type: 'signup' | 'recovery',
  email: string,
  password?: string,
): Promise<string> {
  const { data, error } =
    type === 'signup'
      ? await admin.auth.admin.generateLink({
          type: 'signup',
          email,
          password: password ?? E2E_PASSWORD,
        })
      : await admin.auth.admin.generateLink({ type: 'recovery', email });
  const otp = data?.properties?.email_otp;
  if (error || !otp) {
    throw new Error(
      `Não foi possível gerar o OTP (${type}) para ${email}: ${error?.message ?? 'sem email_otp'}`,
    );
  }
  return otp;
}

describe('Auth lifecycle (e2e)', () => {
  const suite = setupE2eSuite('Auth lifecycle', {
    tier: 'regression',
    speed: 'slow',
  });
  const anonymous = () => suite.request.as('anonymous');

  it('registra, confirma e-mail e autentica com o OTP', async () => {
    const email = e2eEmail('lifecycle');
    const password = E2E_PASSWORD;

    const registered = await anonymous()
      .post('/auth/register')
      .send({ name: e2eName('Ciclo de Vida'), email, password })
      .expect(201);
    expect(registered.headers['content-type']).toContain('application/json');
    expect(registered.body).toMatchObject({ email });
    expect(registered.body.message).toEqual(expect.any(String));

    await sleep(1100);
    const resent = await anonymous()
      .post('/auth/resend-confirmation')
      .send({ email })
      .expect(200);
    expect(resent.body.message).toEqual(expect.any(String));

    const signupOtp = await generateOtp(
      suite.db.admin,
      'signup',
      email,
      password,
    );
    const verified = await anonymous()
      .post('/auth/verify-email')
      .send({ email, token: signupOtp })
      .expect(200);
    expect(verified.body.user).toMatchObject({ email });
    expect(verified.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringContaining('auth-token=')]),
    );

    const loggedIn = await anonymous()
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    expect(loggedIn.body.user.email).toBe(email);
  });

  it('redefine a senha usando o OTP de recuperação', async () => {
    const email = e2eEmail('recovery');
    const password = E2E_PASSWORD;
    const newPassword = 'NovaSenhaE2e123';

    await anonymous()
      .post('/auth/register')
      .send({ name: e2eName('Recuperação'), email, password })
      .expect(201);
    const signupOtp = await generateOtp(
      suite.db.admin,
      'signup',
      email,
      password,
    );
    await anonymous()
      .post('/auth/verify-email')
      .send({ email, token: signupOtp })
      .expect(200);

    const forgot = await anonymous()
      .post('/auth/forgot-password')
      .send({ email })
      .expect(200);
    expect(forgot.body.message).toEqual(expect.any(String));

    const recoveryOtp = await generateOtp(suite.db.admin, 'recovery', email);
    const reset = await anonymous()
      .post('/auth/reset-password')
      .send({ email, token: recoveryOtp, password: newPassword })
      .expect(200);
    expect(reset.body.message).toEqual(expect.any(String));

    await anonymous().post('/auth/login').send({ email, password }).expect(401);
    const loggedIn = await anonymous()
      .post('/auth/login')
      .send({ email, password: newPassword })
      .expect(200);
    expect(loggedIn.body.user.email).toBe(email);
  });

  it('rejeita OTP inválido e cadastro duplicado', async () => {
    const email = e2eEmail('invalid');
    await sleep(1100);

    await anonymous()
      .post('/auth/register')
      .send({ name: e2eName('Inválido'), email, password: E2E_PASSWORD })
      .expect(201);

    const verify = await anonymous()
      .post('/auth/verify-email')
      .send({ email, token: '000000' })
      .expect(401);
    expect(verify.body.message).toEqual(expect.any(String));

    const reset = await anonymous()
      .post('/auth/reset-password')
      .send({ email, token: '000000', password: 'OutraSenhaE2e123' })
      .expect(401);
    expect(reset.body.message).toEqual(expect.any(String));

    await sleep(1100);
    const duplicate = await anonymous()
      .post('/auth/register')
      .send({
        name: e2eName('Duplicado'),
        email,
        password: E2E_PASSWORD,
      })
      .expect(201);
    expect(duplicate.body).toEqual({
      email,
      message: expect.any(String),
    });

    const missingToken = await anonymous()
      .post('/auth/verify-email')
      .send({ email })
      .expect(400);
    expect(missingToken.body.message).toEqual(expect.any(Array));
  });
});
