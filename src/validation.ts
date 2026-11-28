import { types } from "node:util";

export class ValidationError extends Error {
  readonly path: string;
  readonly problem: string;

  constructor(path: string, problem: string) {
    super(`${path}: ${problem}`);
    this.name = "ValidationError";
    this.path = path;
    this.problem = problem;
  }
}

type Parser<T> = (value: unknown, path: string) => T;

export function object<S extends Record<string, Parser<unknown>>>(shape: S) {
  return (value: unknown, path: string): { [K in keyof S]: ReturnType<S[K]> } => {
    if (value === null || typeof value !== "object" || types.isProxy(value)) {
      throw new ValidationError(path, "expected a plain object");
    }
    const prototype: unknown = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new ValidationError(path, "expected a plain object");
    }

    const fields = Object.getOwnPropertyDescriptors(value);
    const keys = Object.keys(shape);
    if (Reflect.ownKeys(fields).some((key) => !Object.hasOwn(shape, key))) {
      throw new ValidationError(path, "unexpected field");
    }

    const entries = keys.map((key) => {
      const field = Object.hasOwn(fields, key) ? fields[key] : undefined;
      const fieldPath = `${path}.${key}`;
      if (!field?.enumerable || !("value" in field)) {
        throw new ValidationError(fieldPath, "required data field");
      }
      return [key, shape[key]!(field.value, fieldPath)];
    });

    return Object.fromEntries(entries) as { [K in keyof S]: ReturnType<S[K]> };
  };
}

export function list<T>(parse: Parser<T>, minimum = 0): Parser<T[]> {
  return (value, path) => {
    if (types.isProxy(value) || !Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) {
      throw new ValidationError(path, "expected an array");
    }
    const fields = Object.getOwnPropertyDescriptors(value as object);
    const length = fields.length?.value as number;
    if (length < minimum || length > 1000 || Reflect.ownKeys(fields).length !== length + 1) {
      throw new ValidationError(path, "invalid length, sparse array or extra properties");
    }
    return Array.from({ length }, (_, index) => {
      const field = Object.hasOwn(fields, index) ? fields[index] : undefined;
      const itemPath = `${path}[${index}]`;
      if (!field?.enumerable || !("value" in field)) {
        throw new ValidationError(itemPath, "expected an array data element");
      }
      return parse(field.value, itemPath);
    });
  };
}

export function reference(value: unknown, path: string): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(value)) {
    throw new ValidationError(path, "expected a canonical opaque reference");
  }
  return value;
}

export function description(value: unknown, path: string): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 4000 ||
      value.trim() !== value || /[\p{C}]/u.test(value)) {
    throw new ValidationError(path, "expected nonempty plain text");
  }
  return value;
}

export function choice<const T extends readonly string[]>(options: T): Parser<T[number]> {
  return (value, path) => {
    if (typeof value !== "string" || !options.includes(value)) {
      throw new ValidationError(path, "unsupported value");
    }
    return value;
  };
}

export function integer(minimum: number, maximum = Number.MAX_SAFE_INTEGER): Parser<number> {
  return (value, path) => {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || Object.is(value, -0) ||
        value < minimum || value > maximum) {
      throw new ValidationError(path, "expected a safe integer in range");
    }
    return value;
  };
}

export const timestamp = integer(1, 8_640_000_000_000_000);

export function money(value: unknown, path: string): string {
  if (typeof value !== "string" || !/^(?:0|[1-9][0-9]{0,77})$/.test(value)) {
    throw new ValidationError(path, "expected an unsigned canonical integer string");
  }
  return value;
}

export function positiveMoney(value: unknown, path: string): string {
  const amount = money(value, path);
  if (amount === "0") throw new ValidationError(path, "amount must be positive");
  return amount;
}
