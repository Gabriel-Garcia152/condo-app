import { E2E_PNG } from './helpers/e2e-file';
import { setupE2eSuite } from './framework';

describe('Avatar (e2e)', () => {
  const suite = setupE2eSuite('Avatar', {
    fixture: true,
    tier: 'regression',
    speed: 'slow',
  });
  const fx = () => suite.fixture;

  function registerAvatarCleanup(userId: string): void {
    suite.cleanupRegistry.register('avatar', async () => {
      const user = await suite.db.prisma.user.findUnique({
        where: { id: userId },
        select: { avatarUrl: true },
      });
      if (!user?.avatarUrl) return;

      const prefix = `${suite.db.storage.getPublicUrl()}/`;
      if (user.avatarUrl.startsWith(prefix)) {
        await suite.db.storage
          .delete(user.avatarUrl.slice(prefix.length))
          .catch(() => undefined);
      }
      await suite.db.prisma.user.update({
        where: { id: userId },
        data: { avatarUrl: null },
      });
    });
  }

  it('faz upload, acessa e remove o próprio avatar', async () => {
    const residentId = fx().users.resident.id;
    registerAvatarCleanup(residentId);

    const uploaded = await fx()
      .resident.patch('/users/me/avatar')
      .attach('file', E2E_PNG, {
        filename: 'avatar.png',
        contentType: 'image/png',
      })
      .expect(200);

    expect(uploaded.headers['content-type']).toContain('application/json');
    expect(uploaded.body).toMatchObject({
      id: residentId,
      avatarUrl: `/api/users/${residentId}/avatar`,
    });

    const stored = await suite.db.prisma.user.findUnique({
      where: { id: residentId },
      select: { avatarUrl: true },
    });
    expect(stored?.avatarUrl).toContain('/avatars/');

    const avatar = await fx()
      .resident.get(`/users/${residentId}/avatar`)
      .redirects(0)
      .expect(302);
    expect(avatar.headers.location).toContain('/uploads/avatars/');
    expect(avatar.headers.location).toContain('signature=');

    const syndic = await fx()
      .syndic.get(`/users/${residentId}/avatar`)
      .redirects(0)
      .expect(302);
    expect(syndic.headers.location).toContain('/uploads/avatars/');
  });

  it('aplica RBAC e trata avatar inexistente', async () => {
    const residentId = fx().users.resident.id;

    await fx().worker.get(`/users/${residentId}/avatar`).expect(403);

    const withoutAvatar = await fx()
      .worker.get(`/users/${fx().users.worker.id}/avatar`)
      .expect(404);
    expect(withoutAvatar.body.message).toEqual(expect.any(String));
  });

  it('rejeita arquivo que não é uma imagem válida', async () => {
    const rejected = await fx()
      .resident.patch('/users/me/avatar')
      .attach('file', Buffer.from('não é uma imagem'), {
        filename: 'falso.png',
        contentType: 'image/png',
      })
      .expect(400);

    expect(rejected.body.message).toEqual(expect.any(String));
  });
});
