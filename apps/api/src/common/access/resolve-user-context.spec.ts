import {
  CondominiumRole,
  GlobalRole,
  MembershipStatus,
} from '@condo-app/shared-types';
import { resolveUserContext } from './resolve-user-context';

const link = (
  condominiumId: string,
  status: MembershipStatus,
  role: CondominiumRole = CondominiumRole.RESIDENT,
) => ({
  condominiumId,
  status,
  role,
  condominium: { name: `Condomínio ${condominiumId}` },
});

describe('resolveUserContext', () => {
  it('resolves a plain resident of a single condominium', () => {
    const context = resolveUserContext({
      condominiumId: 'condo1',
      memberships: [link('condo1', MembershipStatus.APPROVED)],
    });

    expect(context).toEqual({
      role: CondominiumRole.RESIDENT,
      condominiumId: 'condo1',
      membershipStatus: MembershipStatus.APPROVED,
      condominiumRole: CondominiumRole.RESIDENT,
      approvedMemberships: [
        {
          condominiumId: 'condo1',
          condominiumName: 'Condomínio condo1',
          role: CondominiumRole.RESIDENT,
          status: MembershipStatus.APPROVED,
        },
      ],
    });
  });

  it('gives the platform role precedence over the membership role', () => {
    // Um admin global que também é síndico do próprio prédio é admin global: a
    // policy faz early-return para role global, então rebaixá-lo aqui o
    // escoparia por um condomínio sem querer.
    const context = resolveUserContext({
      platformRole: GlobalRole.PLATFORM_ADMIN,
      condominiumId: 'condo1',
      memberships: [
        link('condo1', MembershipStatus.APPROVED, CondominiumRole.SYNDIC),
      ],
    });

    expect(context.role).toEqual(GlobalRole.PLATFORM_ADMIN);
    expect(context.condominiumRole).toBeUndefined();
  });

  it('keeps the condominium role of a provider', () => {
    const context = resolveUserContext({
      platformRole: GlobalRole.WORKER,
      memberships: [],
    });

    expect(context.role).toEqual(GlobalRole.WORKER);
    expect(context.condominiumId).toBeNull();
  });

  it('lists only approved memberships for the switcher', () => {
    // Se o `PENDING` entrasse aqui, o seletor ofereceria trocar para onde a
    // pessoa ainda não entrou.
    const context = resolveUserContext({
      condominiumId: 'condo1',
      memberships: [
        link('condo1', MembershipStatus.APPROVED),
        link('condo2', MembershipStatus.PENDING),
        link('condo3', MembershipStatus.REJECTED),
      ],
    });

    expect(context.approvedMemberships.map((m) => m.condominiumId)).toEqual([
      'condo1',
    ]);
  });

  it('uses the role of the active link, not the first one', () => {
    // O ponteiro é o escopo de leitura: quem é síndico do prédio A e morador do
    // B tem de chegar ao A como síndico, mesmo tendo o B cadastrado primeiro.
    const context = resolveUserContext({
      condominiumId: 'condo1',
      memberships: [
        link('condo1', MembershipStatus.APPROVED, CondominiumRole.SYNDIC),
        link('condo2', MembershipStatus.APPROVED),
      ],
    });

    expect(context.role).toEqual(CondominiumRole.SYNDIC);
    expect(context.membershipStatus).toEqual(MembershipStatus.APPROVED);
  });

  it('treats a dangling pointer as no active condominium', () => {
    // `User.condominiumId` aponta para `Condominium`, não para a membership:
    // se o vínculo foi apagado, devolver a role do ponteiro seria inventar
    // escopo. `membershipStatus` indefinido é o que bloqueia a tela.
    const context = resolveUserContext({
      condominiumId: 'condo9',
      memberships: [link('condo1', MembershipStatus.APPROVED)],
    });

    expect(context.condominiumId).toBeNull();
    expect(context.membershipStatus).toBeUndefined();
    expect(context.role).toEqual(CondominiumRole.RESIDENT);
  });

  it('reports a pending active link instead of hiding it', () => {
    const context = resolveUserContext({
      condominiumId: 'condo1',
      memberships: [link('condo1', MembershipStatus.PENDING)],
    });

    expect(context.membershipStatus).toEqual(MembershipStatus.PENDING);
    expect(context.approvedMemberships).toEqual([]);
  });

  it('handles a user with no condominium at all', () => {
    const context = resolveUserContext({});

    expect(context).toEqual({
      role: CondominiumRole.RESIDENT,
      condominiumId: null,
      membershipStatus: undefined,
      condominiumRole: undefined,
      approvedMemberships: [],
    });
  });

  it('falls back to an empty name when the condominium is not loaded', () => {
    const context = resolveUserContext({
      condominiumId: 'condo1',
      memberships: [
        {
          condominiumId: 'condo1',
          status: MembershipStatus.APPROVED,
          role: CondominiumRole.RESIDENT,
        },
      ],
    });

    expect(context.approvedMemberships[0].condominiumName).toEqual('');
  });
});
