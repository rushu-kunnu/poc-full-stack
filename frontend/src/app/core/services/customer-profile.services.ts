import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { catchError, Observable, of, switchMap, throwError } from 'rxjs';
import { AuthUser } from '../auth/auth.store';

export interface CustomerProfilePayload {
  name: string;
  email: string;
  address: string;
}

export interface CustomerProfileRecord extends CustomerProfilePayload {
  id: number | string;
  role?: AuthUser['role'];
}

@Injectable({ providedIn: 'root' })
export class CustomerProfileService {
  private readonly http = inject(HttpClient);

  getProfile(user: AuthUser): Observable<CustomerProfileRecord> {
    return this.http.get<CustomerProfileRecord>(`http://localhost:5001/customers/${user.id}`).pipe(
      catchError((err: HttpErrorResponse) => {
        if (err.status === 404) {
          return this.http.get<CustomerProfileRecord>(`http://localhost:5001/users/${user.id}`);
        }
        return throwError(() => err);
      })
    );
  }

  updateProfile(
    user: AuthUser,
    payload: CustomerProfilePayload
  ): Observable<CustomerProfileRecord> {
    const cleanPayload: CustomerProfilePayload = {
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      address: payload.address.trim(),
    };

    return this.http
      .patch<CustomerProfileRecord>(`http://localhost:5001/customers/${user.id}`, cleanPayload)
      .pipe(
        catchError((err: HttpErrorResponse) => {
          if (err.status === 404) {
            return this.syncUserFallback(user.id, cleanPayload);
          }
          return throwError(() => err);
        })
      );
  }

  private syncUserFallback(
    id: number | string,
    payload: CustomerProfilePayload
  ): Observable<CustomerProfileRecord> {
    return this.http.patch<CustomerProfileRecord>(`http://localhost:5001/users/${id}`, payload).pipe(
      switchMap((updatedUser) =>
        this.http
          .post<CustomerProfileRecord>(`http://localhost:5001/customers`, { id, ...payload })
          .pipe(catchError(() => of(updatedUser)))
      )
    );
  }
}
