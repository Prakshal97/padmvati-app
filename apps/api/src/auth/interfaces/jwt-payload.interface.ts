import { Role } from '@padmavati/database';

export interface JwtPayload {
  sub: string;
  phone: string;
  role: Role;
}
