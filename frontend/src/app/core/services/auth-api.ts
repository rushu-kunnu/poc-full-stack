import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, map, Observable, of, switchMap, throwError } from 'rxjs';
import { AppRole, AuthUser } from '../auth/auth.store';

export interface SignupPayload {
  name: string;
  email: string;
  password: string;
  role: AppRole;
  address?: string;
}

@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/users';

  login(email: string, password: string): Observable<AuthUser> {
    const params = { email: email.trim(), password };
    return this.http.get<Array<AuthUser & { password?: string }>>(`http://localhost:5001/users`, { params }).pipe(
      map((users) => {
        const match = users[0];
        if (!match) {
          throw new Error('Invalid email or password');
        }
        const { password: _ignored, ...safeUser } = match;
        return safeUser;
      })
    );
  }

signup(payload: SignupPayload): Observable<AuthUser> {
  const cleanEmail = payload.email.trim().toLowerCase();
  const requestedRole = String(payload.role ?? 'customer').trim().toLowerCase() as AuthUser['role'];

  return this.http
    .get<AuthUser[]>('http://localhost:5001/users', { params: { email: cleanEmail } })
    .pipe(
      switchMap((existing) => {
        if (existing.length > 0) {
          return throwError(() => new Error('An account with this email already exists'));
        }

        const userBody = {
          ...payload,
          email: cleanEmail,
          role: requestedRole,
        };

        return this.http
          .post<AuthUser & { password?: string }>('http://localhost:5001/users', userBody)
          .pipe(
            switchMap((createdUser) => {
              const { password: _ignored, ...safeUser } = createdUser;
              const effectiveRole = String(safeUser.role ?? requestedRole).trim().toLowerCase();

              if (effectiveRole !== 'customer') {
                return of({ ...safeUser, role: effectiveRole as AuthUser['role'] });
              }

              const customerRecord = {
                id: String(safeUser.id),
                userId: safeUser.id,
                name: safeUser.name,
                email: safeUser.email,
                address: safeUser.address ?? '',
              };

              return this.http
                .post('http://localhost:5001/customers', customerRecord)
                .pipe(
                  map(() => ({ ...safeUser, role: 'customer' as const })),
                  catchError((err) => {
                    console.error('Failed to sync customer record to :5001/customers', err);
                    return throwError(
                      () => new Error('Account created, but customer profile sync failed.')
                    );
                  })
                );
            })
          );
      })
    );
}
}