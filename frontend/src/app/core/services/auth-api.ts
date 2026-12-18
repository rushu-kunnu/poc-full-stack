import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable, switchMap, throwError } from 'rxjs';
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
    return this.http.get<AuthUser[]>(this.baseUrl, { params: { email: cleanEmail } }).pipe(
      switchMap((existing) => {
        if (existing.length > 0) {
          return throwError(() => new Error('An account with this email already exists'));
        }
        return this.http
          .post<AuthUser & { password?: string }>(this.baseUrl, {
            ...payload,
            email: cleanEmail,
          })
          .pipe(
            map(({ password: _ignored, ...safeUser }) => safeUser)
          );
      })
    );
  }
}