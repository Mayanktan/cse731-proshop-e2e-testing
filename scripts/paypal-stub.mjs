// A tiny stand-in for the PayPal REST API (service virtualisation), so payment verification in
// PUT /api/orders/:id/pay can be exercised offline and deterministically.
//
// Transaction ids encode what the stub should answer:  <STATUS>_<AMOUNT>_<anything>
//   e.g. COMPLETED_44.49_abc  -> status COMPLETED, amount "44.49"
//        PENDING_10.00_xyz    -> status PENDING (payment not verified)
// Like the real API, amounts are returned as strings with two decimals.
//
// It also exposes /__harness/* endpoints used by tests to read harness state (e.g. backend crashes).
import http from 'node:http';

export function startPayPalStub(port, harnessState) {
  const server = http.createServer((req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };

    if (req.method === 'POST' && req.url === '/v1/oauth2/token') {
      if (!String(req.headers.authorization || '').startsWith('Basic ')) {
        return send(401, { error: 'invalid_client' });
      }
      return send(200, { access_token: 'stub-access-token', token_type: 'Bearer', expires_in: 32400 });
    }

    const orderMatch = req.url.match(/^\/v2\/checkout\/orders\/([^/?]+)/);
    if (req.method === 'GET' && orderMatch) {
      const id = decodeURIComponent(orderMatch[1]);
      const [status, amount] = id.split('_');
      if (!status || !amount || Number.isNaN(Number(amount))) {
        return send(404, { name: 'RESOURCE_NOT_FOUND', message: 'The specified resource does not exist.' });
      }
      return send(200, {
        id,
        status,
        purchase_units: [{ amount: { currency_code: 'USD', value: Number(amount).toFixed(2) } }],
      });
    }

    if (req.method === 'GET' && req.url === '/__harness/crashes') {
      return send(200, harnessState.crashes);
    }

    return send(404, { error: 'not found' });
  });

  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}
