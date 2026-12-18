import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface ProductRecord {
  id: string | number;
  name: string;
  description: string;
  price: number;
  stockQuantity: number;
  categoryId: string | number;
  sellerId: string | number;
}

export type ProductPayload = Omit<ProductRecord, 'id'>;

@Injectable({ providedIn: 'root' })
export class ProductService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = 'http://localhost:5001/products';

  getAll(): Observable<ProductRecord[]> {
    return this.http.get<ProductRecord[]>(this.baseUrl);
  }

  create(payload: ProductPayload): Observable<ProductRecord> {
    return this.http.post<ProductRecord>(this.baseUrl, payload);
  }

  update(id: string | number, payload: Partial<ProductPayload>): Observable<ProductRecord> {
    return this.http.patch<ProductRecord>(`${this.baseUrl}/${id}`, payload);
  }

  delete(id: string | number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
