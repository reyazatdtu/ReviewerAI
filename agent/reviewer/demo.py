"""Synthetic repo and deployment evidence. No network access required."""

REPO = "demo/payments"
FILES = {
    "src/payments/gateway.ts": """import { Payment, provider } from "./provider";

const GATEWAY_TIMEOUT_MS = 500;

export async function authorize(payment: Payment) {
  const signal = AbortSignal.timeout(GATEWAY_TIMEOUT_MS);
  return provider.charge(payment, {
    signal,
    idempotencyKey: payment.orderId,
  });
}
""",
    "src/checkout.ts": """import { authorize } from './payments/gateway';

export async function checkout(payment) {
  try {
    return await authorize(payment);
  } catch (err) {
    if (err.name === "TimeoutError") return {status: 504, error: "gateway_timeout"};
    throw err;
  }
}
""",
    "docs/payments.md": """# Payment incident runbook
The payment gateway timeout budget is 5000 ms. A payment authorization
can take 1200 ms at p95. Map provider timeouts to HTTP 504.
Never retry an ambiguous charge without reusing the original order ID as
the idempotency key. Verify the remote transaction status before retry.
Monitor provider latency and checkout 504s after deployment.""",
    "tests/checkout.test.ts": """it("accepts an immediate authorization", async () => {
  provider.charge.mockResolvedValueOnce({status: 200});
  expect((await checkout(order)).status).toBe(200);
});""",
}
PR = {
    "number": 42,
    "title": "Reduce payment gateway wait time at checkout",
    "head_sha": "b7a9c51a6dbf869d24f57e15ed0c511fd0eaa999",
    "url": "",
    "files": [
        {
            "path": "src/payments/gateway.ts",
            "additions": 1,
            "deletions": 1,
            "patch": """@@ -3 +3 @@
-const GATEWAY_TIMEOUT_MS = 5000;
+const GATEWAY_TIMEOUT_MS = 500;""",
        }
    ],
}
EVIDENCE = [
    {
        "kind": "issue",
        "source": "PAY-184",
        "text": "Checkout failures after release 2.4.7 at 14:02 UTC. Customers see 504s. Provider reports healthy.",
    },
    {
        "kind": "commit",
        "source": "b7a9c51",
        "text": "Release 2.4.7 deployed PR #42 changing the timeout in src/payments/gateway.ts. No other payment changes.",
    },
    {
        "kind": "log",
        "source": "checkout.log",
        "text": """14:01 UTC release=2.4.6 http_504_rate=0.1% provider_p95_ms=1180
14:04 UTC release=2.4.7 http_504_rate=8.4% provider_p95_ms=1200
14:04 UTC POST /checkout status=504 error=gateway_timeout elapsed_ms=501""",
    },
]
