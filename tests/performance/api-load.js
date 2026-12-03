/* global __ENV */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const failures = new Rate('http_failures');
const baseUrl = __ENV.BASE_URL;
const token = __ENV.CAREEROS_BEARER_TOKEN;

export const options = {
  scenarios: {
    authenticated_dashboard: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '30s', target: 5 },
        { duration: '1m', target: 20 },
        { duration: '30s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<800', 'p(99)<1500'],
    http_failures: ['rate<0.02'],
  },
};

export default function () {
  const response = http.get(`${baseUrl}/api/dashboard`, {
    headers: { Authorization: `Bearer ${token}` },
    tags: { endpoint: 'dashboard' },
  });
  const ok = check(response, {
    'dashboard responds successfully': (r) => r.status === 200,
  });
  failures.add(!ok);
  sleep(1);
}

export function handleSummary(data) {
  return {
    'performance-summary.json': JSON.stringify({
      date: new Date().toISOString(),
      requestRate: data.metrics.http_reqs?.rate,
      p50: data.metrics.http_req_duration?.values?.['med'],
      p95: data.metrics.http_req_duration?.values?.['p(95)'],
      p99: data.metrics.http_req_duration?.values?.['p(99)'],
      failedRate: data.metrics.http_req_failed?.values?.rate,
    }, null, 2),
  };
}
