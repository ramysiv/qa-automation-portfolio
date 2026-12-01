import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { Booking } from '@schemas/booking';

/**
 * Thin typed client for https://restful-booker.herokuapp.com.
 * Keeps raw HTTP details out of the specs so tests read like business scenarios.
 */
export class BookerClient {
  private token?: string;

  constructor(private readonly request: APIRequestContext) {}

  ping(): Promise<APIResponse> {
    return this.request.get('/ping');
  }

  async authenticate(username = 'admin', password = 'password123'): Promise<APIResponse> {
    const res = await this.request.post('/auth', { data: { username, password } });
    if (res.ok()) {
      const body = (await res.json()) as { token?: string };
      this.token = body.token;
    }
    return res;
  }

  list(query: Record<string, string | number> = {}): Promise<APIResponse> {
    return this.request.get('/booking', { params: query });
  }

  get(id: number): Promise<APIResponse> {
    return this.request.get(`/booking/${id}`);
  }

  create(booking: Booking): Promise<APIResponse> {
    return this.request.post('/booking', { data: booking });
  }

  async update(id: number, booking: Booking): Promise<APIResponse> {
    return this.request.put(`/booking/${id}`, { data: booking, headers: await this.authHeaders() });
  }

  async patch(id: number, partial: Partial<Booking>): Promise<APIResponse> {
    return this.request.patch(`/booking/${id}`, {
      data: partial,
      headers: await this.authHeaders(),
    });
  }

  async remove(id: number): Promise<APIResponse> {
    return this.request.delete(`/booking/${id}`, { headers: await this.authHeaders() });
  }

  removeWithoutAuth(id: number): Promise<APIResponse> {
    return this.request.delete(`/booking/${id}`);
  }

  private async authHeaders(): Promise<Record<string, string>> {
    if (!this.token) await this.authenticate();
    return { Cookie: `token=${this.token}` };
  }
}
