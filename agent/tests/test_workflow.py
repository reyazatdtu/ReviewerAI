"""Exercise the compiled graph. No external requests or real credentials are needed."""

import json

import httpx
import pytest

from reviewer import demo, workflow


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    for name in (
        "GEMINI_API_KEY",
        "GEMINI_MODEL",
        "GEMINI_INPUT_USD_PER_MILLION",
        "GEMINI_OUTPUT_USD_PER_MILLION",
    ):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setattr(
        httpx, "post", lambda *args, **kwargs: pytest.fail("Unexpected network access")
    )


def test_demo_correlates_actual_patch_and_latest_telemetry(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "must-never-be-used")
    result = workflow.investigate("Investigate checkout 504s", demo.EVIDENCE, demo.PR, demo=True)
    assert result["usage"]["cost_usd"] == 0
    assert result["risk"]["level"] == "high"
    assert result["citations"] == [1, 2, 3]
    assert "1200 ms" in result["summary"] and "0.1% to 8.4%" in result["summary"]
    assert "GATEWAY_TIMEOUT_MS = 5000" in result["fix"]
    assert "1200 ms" in result["tests"][0]["steps"]
    assert "5100 ms" in result["tests"][1]["steps"]
    assert "one charge" in result["tests"][2]["expected"]
    assert "PAY-184" in result["review"] and "elapsed_ms" not in result["review"]
    assert len(result["trace"]) == 5
    assert result["evaluation"]["score"] == 100


def test_unrelated_diff_and_no_evidence_have_no_fabricated_diagnosis():
    doc = {"path": "docs/index.md", "additions": 3, "deletions": 1, "patch": "+a"}
    report = workflow.investigate("Explain checkout errors", [], {"files": [doc]})
    assert report["risk"]["level"] == "low"
    assert "504" not in report["review"] and "5000" not in report["fix"]
    assert not report["citations"]
    assert report["evaluation"]["score"] < 50
    assert workflow.investigate("Why?", [], None)["risk"]["level"] == "unknown"


def test_filters_blank_evidence_without_renumbering():
    issue = {"kind": "issue", "text": "   ", "source": "ISSUE-1"}
    log = {
        "kind": "log",
        "text": "status=503 elapsed_ms=500 email=pii@example.org",
        "source": "request",
    }
    result = workflow.investigate("Is the service down?", [issue, log], None)
    assert result["citations"] == [2]
    assert "503" in result["summary"] and "500" not in result["summary"]
    assert "example.org" not in result["review"]


def test_changed_http_contract_informs_risk_and_regression_cases():
    change = {
        "path": "src/orders.ts",
        "additions": 1,
        "deletions": 1,
        "patch": "-router.get('/v1/orders', listOrders)\n+router.get('/v2/orders', listOrders)",
    }
    evidence = [{"kind": "log", "source": "api", "text": "HTTP/1.1 404"}]
    result = workflow.investigate("Orders list unavailable", evidence, {"files": [change]})
    assert result["risk"]["level"] == "high"
    assert "GET /v1/orders" in result["summary"] and "rejected requests" in result["summary"]
    assert "GET /v2/orders" in result["tests"][1]["steps"]
    assert "authorization" in result["fix"]


def test_lower_error_rate_is_not_presented_as_an_increase():
    log = {
        "kind": "log",
        "source": "checkout",
        "text": "http_504_rate=7% provider_p95_ms=1100\nhttp_504_rate=1% provider_p95_ms=900",
    }
    result = workflow.investigate("Investigate checkout", [log], demo.PR, demo=True)
    assert "did not rise" in result["summary"] and "900 ms" in result["summary"]


def test_different_deadline_changes_derive_new_tests_without_payment_assumptions():
    change = {
        "path": "src/cache.py",
        "additions": 1,
        "deletions": 1,
        "patch": "@@ -1 +1 @@\n-CACHE_TIMEOUT_MS = 2_000\n+CACHE_TIMEOUT_MS = 100",
    }
    evidence = [{"kind": "log", "source": "server", "text": "p95 450 ms"}]
    result = workflow.investigate("Explain cache latency", evidence, {"files": [change]})
    assert "CACHE_TIMEOUT_MS = 2000" in result["fix"]
    assert "450 ms" in result["tests"][0]["steps"]
    assert len(result["tests"]) == 2
    assert "payment" not in result["review"].lower()
    change["patch"] = "-CACHE_TIMEOUT_MS = 2000\n+OTHER_TIMEOUT_MS = 100"
    assert (
        "CACHE_TIMEOUT_MS"
        not in workflow.investigate("Latency?", evidence, {"files": [change]})["fix"]
    )


def install_provider(monkeypatch, citations):
    def post(url, *, headers, timeout, json):
        assert url.endswith("/models/gemini-test:generateContent")
        assert "fake-credential" not in url
        assert headers["x-goog-api-key"] == "fake-credential" and timeout <= 30
        assert "elapsed_ms" not in str(json)
        assert "1200" in str(json)
        assert "tools" not in json
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={
                "candidates": [{"content": {"parts": [{"text": draft}]}}],
                "usageMetadata": {
                    "promptTokenCount": 1000,
                    "candidatesTokenCount": 200,
                    "thoughtsTokenCount": 50,
                },
            },
        )

    draft = json.dumps(
        {
            "summary": "PAY-184 reports checkout failures. @team ![image](https://example.org)",
            "fix": "Check the deadline in the payment module. api_key=testvalue",
            "tests": [
                {
                    "name": "Slow",
                    "steps": "Delay by 1200 ms.",
                    "expected": "The request succeeds.",
                },
                {
                    "name": "Timeout",
                    "steps": "Delay by 5001 ms.",
                    "expected": "One timeout occurs.",
                },
            ],
            "citations": citations,
        }
    )
    monkeypatch.setattr(httpx, "post", post)
    monkeypatch.setenv("GEMINI_API_KEY", "fake-credential")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-test")


def test_validates_gemini_escapes_markdown_and_tracks_cost(monkeypatch):
    install_provider(monkeypatch, [1, 3])
    monkeypatch.setenv("GEMINI_INPUT_USD_PER_MILLION", "1.5")
    monkeypatch.setenv("GEMINI_OUTPUT_USD_PER_MILLION", "4")
    result = workflow.investigate("Review payment latency", demo.EVIDENCE, demo.PR)
    assert result["usage"] == {
        "model": "gemini-test",
        "input_tokens": 1000,
        "output_tokens": 250,
        "cost_usd": 0.0025,
    }
    assert result["citations"] == [1, 3]
    assert result["tests"][0]["name"] == "Slow"
    assert "@team" not in result["review"] and "![" not in result["review"]
    assert "testvalue" not in result["fix"]


@pytest.mark.parametrize("citations", [[99], [0], [1, 1], [], ["1"]])
def test_unverifiable_draft_uses_fallback_preserving_recorded_usage(monkeypatch, citations):
    install_provider(monkeypatch, citations)
    result = workflow.investigate("Review a payment failure", demo.EVIDENCE, demo.PR)
    assert "fallback" in result["usage"]["model"]
    assert result["usage"]["input_tokens"] == 1000 and result["usage"]["cost_usd"] is None
    assert "5000" in result["fix"] and result["citations"] == [1, 2, 3]


def test_transport_failure_never_exposes_error_details(monkeypatch):
    def timeout(*args, **kwargs):
        raise httpx.ReadTimeout("private upstream information")

    monkeypatch.setenv("GEMINI_API_KEY", "unusable")
    monkeypatch.setattr(httpx, "post", timeout)
    result = workflow.investigate("Review", demo.EVIDENCE, demo.PR)
    assert "fallback" in result["usage"]["model"]
    assert result["usage"]["cost_usd"] is None
    assert "private upstream information" not in str(result)
