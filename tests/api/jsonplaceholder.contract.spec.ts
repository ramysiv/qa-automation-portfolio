import { test, expect } from '@fixtures/api';
import { CommentSchema, PostSchema, UserSchema } from '@schemas/post';
import { assertContract } from '@helpers/validate';
import { z } from 'zod';

test.describe('JSONPlaceholder: read contracts', () => {
  test('GET /posts/1 matches the Post contract @smoke', async ({ placeholder }) => {
    const res = await placeholder.get('/posts/1');
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('application/json');
    const post = assertContract(PostSchema, await res.json());
    expect(post.id).toBe(1);
  });

  test('GET /posts returns 100 valid posts', async ({ placeholder }) => {
    const res = await placeholder.get('/posts');
    expect(res.status()).toBe(200);
    const posts = assertContract(z.array(PostSchema), await res.json());
    expect(posts).toHaveLength(100);
  });

  test('GET /users/1 matches the nested User contract', async ({ placeholder }) => {
    const res = await placeholder.get('/users/1');
    expect(res.status()).toBe(200);
    assertContract(UserSchema, await res.json());
  });

  test('relationship: comments of a post reference that post', async ({ placeholder }) => {
    const res = await placeholder.get('/posts/1/comments');
    expect(res.status()).toBe(200);
    const comments = assertContract(z.array(CommentSchema), await res.json());
    expect(comments.length).toBeGreaterThan(0);
    for (const c of comments) expect(c.postId).toBe(1);
  });

  test('query filter: /posts?userId=3 returns only that user', async ({ placeholder }) => {
    const res = await placeholder.get('/posts', { params: { userId: 3 } });
    const posts = assertContract(z.array(PostSchema), await res.json());
    expect(posts.length).toBeGreaterThan(0);
    expect(posts.every((p) => p.userId === 3)).toBe(true);
  });

  test('unknown resource returns 404', async ({ placeholder }) => {
    const res = await placeholder.get('/posts/99999');
    expect(res.status()).toBe(404);
  });
});

test.describe('JSONPlaceholder: write semantics (fake API echoes writes)', () => {
  test('POST /posts echoes payload with a new id', async ({ placeholder }) => {
    const payload = { userId: 1, title: 'QA portfolio', body: 'Contract tests rock' };
    const res = await placeholder.post('/posts', { data: payload });
    expect(res.status()).toBe(201);
    expect(await res.json()).toMatchObject({ ...payload, id: 101 });
  });

  test('PUT and PATCH return the updated resource', async ({ placeholder }) => {
    const put = await placeholder.put('/posts/1', {
      data: { id: 1, userId: 1, title: 'replaced', body: 'replaced body' },
    });
    expect(put.status()).toBe(200);
    expect(await put.json()).toMatchObject({ title: 'replaced' });

    const patch = await placeholder.patch('/posts/1', { data: { title: 'patched' } });
    expect(patch.status()).toBe(200);
    expect(await patch.json()).toMatchObject({ id: 1, title: 'patched' });
  });

  test('DELETE returns 200', async ({ placeholder }) => {
    const res = await placeholder.delete('/posts/1');
    expect(res.status()).toBe(200);
  });
});
