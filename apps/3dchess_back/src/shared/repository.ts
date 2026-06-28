import { Entity, UniqueEntityID } from './ddd';
import { Either } from './either';
import { UnexpectedError } from './domainError';

export interface IRepository<T, ID = UniqueEntityID> {
  save(entity: T): Promise<T>;
  findById(id: ID): Promise<T | null>;
  delete(id: ID): Promise<void>;
}

export abstract class Repository<T extends Entity<unknown>> {
  abstract save(obj: T): Promise<Either<UnexpectedError, undefined>>;

  abstract findById(id: string): Promise<T | undefined>;

  abstract remove(id: string): Promise<boolean>;
}
