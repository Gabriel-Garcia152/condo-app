import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

/**
 * Mesmo formato aceito por `@IsUUID()` nas versões 1 a 5 — replicado aqui
 * porque o validador abaixo precisa decidir o formato *e* a obrigatoriedade da
 * mesma propriedade, e os decorators do class-validator não dão para combinar os
 * dois (ver `CondominiumScopeConstraint`).
 */
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface HasCondominiumScope {
  platformRole?: string | null;
  condominiumId?: string | null;
}

const isInformed = (value: unknown): boolean =>
  value !== undefined && value !== null && value !== '';

/**
 * Cargo global e vínculo de condomínio são eixos separados: quem tem
 * `platformRole` pertence à plataforma (ou a uma empresa de serviços), não a
 * um condomínio. Sem cargo global, o destino é obrigatório — senão o cadastro
 * nasce sem escopo nenhum, e a pessoa não vê nada do painel para onde sair.
 *
 * A regra mora num validador próprio, e não em `@ValidateIf` + `@IsEmpty`, por
 * duas razões:
 *
 * - `@ValidateIf` encadeado na mesma propriedade vira **AND**: o
 *   class-validator pula os validadores da propriedade se *qualquer* condição
 *   for falsa. Empilhar "exige aqui, proíbe ali" deixa a propriedade sem
 *   validação nenhuma nos dois casos.
 * - `@IsOptional()` também pula tudo quando o valor é `undefined`, e
 *   `@IsUUID()` reprova `undefined` — nenhum dos dois serve para dizer
 *   "obrigatório sem cargo global, proibido com cargo global".
 */
@ValidatorConstraint({ name: 'condominiumScope', async: false })
class CondominiumScopeConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    const target = args.object as HasCondominiumScope;

    if (target.platformRole) {
      return !isInformed(value);
    }
    if (!isInformed(value)) {
      return false;
    }
    return typeof value === 'string' && UUID_PATTERN.test(value);
  }

  defaultMessage(args: ValidationArguments): string {
    const target = args.object as HasCondominiumScope;
    if (target.platformRole) {
      return 'condominiumId não pode ser informado quando há platformRole';
    }
    if (!isInformed(args.value)) {
      return 'condominiumId é obrigatório quando não há platformRole';
    }
    return 'condominiumId deve ser um UUID válido';
  }
}

export function ValidateCondominiumScope(
  validationOptions?: ValidationOptions,
): PropertyDecorator {
  return (object: object, propertyName: string | symbol): void => {
    registerDecorator({
      name: 'condominiumScope',
      target: object.constructor,
      propertyName: propertyName as string,
      options: validationOptions,
      validator: CondominiumScopeConstraint,
    });
  };
}
