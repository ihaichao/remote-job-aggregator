// Loaded only into the isolated Nest test process. Never contact a payment service.
const assert = require('node:assert/strict');
assert.equal(process.env.NODE_ENV, 'test');
assert.equal(process.env.DODO_PAYMENTS_MODE, 'test');
globalThis.fetch = async (url, init) => {
  if (url === 'https://api.resend.com/emails') {
    assert.equal(init.headers.Authorization, 'Bearer fake-mail-key');
    const message = JSON.parse(init.body);
    assert.equal(message.to[0], 'tester@example.com');
    require('node:fs').writeFileSync(process.env.TEST_MAIL, message.text.split('\n\n')[1]);
    return Response.json({ id: 'mail' });
  }
  assert.equal(init.headers.Authorization, 'Bearer fake-key');
  if (url === 'https://test.dodopayments.com/checkouts') {
    const data = JSON.parse(init.body);
    assert.deepEqual(data.allowed_payment_method_types, ['we_chat_pay']);
    assert.deepEqual(data.product_cart, [{ product_id: 'pdt_test', quantity: 1 }]);
    return Response.json({ session_id: 'cks_test', checkout_url: 'https://test.checkout.dodopayments.com/test' });
  }
  assert.equal(url, 'https://test.dodopayments.com/payments/pay_test');
  return Response.json({
    checkout_session_id: 'cks_test', payment_id: 'pay_test', status: 'succeeded',
    currency: 'CNY', total_amount: 990, payment_method_type: 'we_chat_pay',
    product_cart: [{ product_id: 'pdt_test', quantity: 1 }],
  });
};
