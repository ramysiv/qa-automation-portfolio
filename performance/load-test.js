/**
 * k6 load test — JSONPlaceholder (public demo API).
 *
 * Profiles (select with -e PROFILE=...):
 *   smoke  (default)  1 VU, 15s     — sanity check, used in CI
 *   load              ramp to 10 VUs — realistic baseline
 *   stress            ramp to 25 VUs — find the knee (be polite to public APIs!)
 *
 * Run:   k6 run performance/load-test.js
 *        k6 run -e PROFILE=load -e BASE_URL=https://jsonplaceholder.typicode.com performance/load-test.js
 */
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'https://jsonplaceholder.typicode.com';
const PROFILE = __ENV.PROFILE || 'smoke';

const errorRate = new Rate('business_errors');
const listLatency = new Trend('list_posts_duration', true);

const profiles = {
  smoke: {
    executor: 'constant-vus',
    vus: 1,
    duration: '15s',
  },
  load: {
    executor: 'ramping-vus',
    startVUs: 0,
    stages: [
      { duration: '20s', target: 10 },
      { duration: '40s', target: 10 },
      { duration: '10s', target: 0 },
    ],
    gracefulRampDown: '5s',
  },
  stress: {
    executor: 'ramping-vus',
    startVUs: 0,
    stages: [
      { duration: '20s', target: 10 },
      { duration: '30s', target: 25 },
      { duration: '20s', target: 0 },
    ],
  },
};

export const options = {
  scenarios: { [PROFILE]: profiles[PROFILE] || profiles.smoke },
  thresholds: {
    // Availability / correctness
    http_req_failed: ['rate<0.01'], // < 1% transport/HTTP errors
    checks: ['rate>0.99'], // > 99% of checks pass
    business_errors: ['rate<0.01'],
    // Latency (SLOs)
    http_req_duration: ['p(95)<800', 'p(99)<1500'], // overall
    'http_req_duration{endpoint:list_posts}': ['p(95)<900'],
    'http_req_duration{endpoint:get_post}': ['p(95)<600'],
    list_posts_duration: ['avg<500'],
  },
  tags: { suite: 'jsonplaceholder', profile: PROFILE },
};

const params = (endpoint) => ({
  headers: { Accept: 'application/json' },
  tags: { endpoint },
});

export default function () {
  group('browse posts', () => {
    const list = http.get(`${BASE_URL}/posts`, params('list_posts'));
    listLatency.add(list.timings.duration);
    const ok = check(list, {
      'list: status 200': (r) => r.status === 200,
      'list: 100 items': (r) => Array.isArray(r.json()) && r.json().length === 100,
    });
    errorRate.add(!ok);
  });

  group('read a single post + its comments', () => {
    const id = Math.floor(Math.random() * 100) + 1;

    const post = http.get(`${BASE_URL}/posts/${id}`, params('get_post'));
    const okPost = check(post, {
      'post: status 200': (r) => r.status === 200,
      'post: id matches': (r) => r.json('id') === id,
    });

    const comments = http.get(`${BASE_URL}/posts/${id}/comments`, params('get_comments'));
    const okComments = check(comments, {
      'comments: status 200': (r) => r.status === 200,
      'comments: reference post': (r) => r.json().every((c) => c.postId === id),
    });
    errorRate.add(!(okPost && okComments));
  });

  group('create a post', () => {
    const payload = JSON.stringify({ title: 'k6', body: 'load test', userId: 1 });
    const res = http.post(`${BASE_URL}/posts`, payload, {
      headers: { 'Content-Type': 'application/json' },
      tags: { endpoint: 'create_post' },
    });
    const ok = check(res, {
      'create: status 201': (r) => r.status === 201,
      'create: echoes title': (r) => r.json('title') === 'k6',
    });
    errorRate.add(!ok);
  });

  sleep(1); // think time
}

export function handleSummary(data) {
  const p95 = data.metrics.http_req_duration.values['p(95)'];
  const failed = (data.metrics.http_req_failed.values.rate * 100).toFixed(2);
  const text = `\nk6 summary [${PROFILE}] — p95=${p95.toFixed(0)}ms, http_req_failed=${failed}%\n`;
  return {
    stdout: text,
    'performance/results/summary.json': JSON.stringify(data, null, 2),
  };
}
