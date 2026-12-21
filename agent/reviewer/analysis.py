"""Local evidence and diff analysis. All outputs are proposals for a human."""

import re
from dataclasses import dataclass

_TEST = re.compile(r"(?:^|[/_.-])(?:__tests__|tests?|specs?)(?:[/_.-]|$)", re.IGNORECASE)
_CRITICAL = re.compile(
    r"payment|billing|checkout|auth|permission|migration|\.sql$|\.tf$", re.IGNORECASE
)
_DOC = re.compile(r"^docs/|\.(md|mdx|rst|txt)$", re.IGNORECASE)
_TIMEOUT = re.compile(
    r"""\b(\w*timeout_?ms)["']?\s*[:=]\s*([0-9_]{1,12})(?=\s*[,;}]|\s*$)""", re.IGNORECASE
)
_ROUTE = re.compile(
    r"""^[-+]\s*@?(?:app|router)\.(get|post|put|patch|delete)\(\s*["'](/[\w./:{}-]{0,150})["']""",
    re.IGNORECASE,
)
_P95 = re.compile(
    r"\bp95\s*[:=]?\s*(\d{1,9})\s*ms\b|(?:\b|_)p95_ms\s*[:=]\s*(\d{1,9})\b", re.IGNORECASE
)
_STATUS = re.compile(r"(?:status|http(?:/\d\.\d)?|error)[ =:_]+([45]\d\d)\b", re.IGNORECASE)
_RATE = re.compile(r"http_504_rate=(\d{1,3}(?:\.\d{1,4})?)%", re.IGNORECASE)


@dataclass(frozen=True)
class Deadline:
    path: str
    setting: str
    old: int
    new: int


@dataclass(frozen=True)
class Route:
    path: str
    old: str
    new: str


def behavior_change(files: list[dict]) -> Deadline | Route | None:
    """Find a reduced deadline or adjacent route replacement in the same diff hunk."""
    for file in files:
        if _TEST.search(file["path"]) or _DOC.search(file["path"]):
            continue
        removed = {}
        previous = None
        for line in (file.get("patch") or "").splitlines():
            route = _ROUTE.match(line)
            if previous and route and line.startswith("+"):
                old = f"{previous[1].upper()} {previous[2]}"
                new = f"{route[1].upper()} {route[2]}"
                if old != new:
                    return Route(file["path"], old, new)
            previous = route if line.startswith("-") else None
            if line.startswith("@@"):
                removed.clear()
            if not line.startswith(("+", "-")):
                continue
            match = _TIMEOUT.search(line)
            if not match:
                continue
            setting, literal = match.groups()
            value = int(literal.replace("_", "") or "0")
            if line.startswith("-"):
                removed[setting] = value
            elif removed.get(setting, 0) > value > 0:
                return Deadline(file["path"], setting, removed[setting], value)
    return None


def assess_risk(files: list[dict], change: Deadline | Route | None) -> dict:
    if not files:
        return {
            "level": "unknown",
            "score": 0,
            "reasons": ["No changed files available to assess."],
        }
    runtime = [f for f in files if not (_DOC.search(f["path"]) or _TEST.search(f["path"]))]
    size = sum(f["additions"] + f["deletions"] for f in files)
    points = 15 if runtime else 5
    count = len(files)
    reasons = [f"{count} changed file{'s' if count != 1 else ''}, {size} lines added or removed."]
    critical = next((f["path"] for f in runtime if _CRITICAL.search(f["path"])), None)
    if critical:
        points += 25
        reasons.append(f"Changes a sensitive path in {critical}.")
    if runtime and not any(_TEST.search(f["path"]) for f in files):
        points += 20
        reasons.append("No accompanying test changes detected.")
    if size >= 400 or len(files) >= 15:
        points += 20
        reasons.append("Large change set increases review surface.")
    if any(not f.get("patch") for f in runtime):
        points += 15
        reasons.append("Some patches are unavailable. Inspect them before merging.")
    if isinstance(change, Deadline):
        points += 30
        reasons.append(f"{change.setting} drops from {change.old} to {change.new} ms.")
    elif isinstance(change, Route):
        points += 30
        reasons.append(f"Clients calling {change.old} may be affected by the route change.")
    level = "high" if points >= 65 else "medium" if points >= 30 else "low"
    return {"level": level, "score": min(points, 100), "reasons": reasons}


def telemetry(text: str) -> dict:
    """Keep log lines and request identifiers out of model prompts and reviews."""
    readings = _P95.findall(text)
    rates = _RATE.findall(text)
    return {
        "p95_ms": int("".join(readings[-1])) if readings else None,
        "rates": [rates[0], rates[-1]] if len(rates) > 1 else [],
        "error_codes": sorted(set(_STATUS.findall(text)))[:10],
    }


def select_evidence(question: str, evidence: list[dict], files: list[dict]) -> list[dict]:
    """Keep original, one-based citation IDs even after reranking and limiting context."""
    terms = set(re.findall(r"\w{4,}", question.lower()))
    paths = {f["path"] for f in files}
    items = []
    for index, item in enumerate(evidence, 1):
        if not item["text"].strip():
            continue
        kind = item["kind"]
        source = item["source"]
        text = item["text"][:1500]
        relevance = len(terms.intersection(re.findall(r"\w{4,}", (text + source).lower())))
        relevance += 4 * (source in paths) + 3 * (kind in {"log", "pr", "issue"})
        entry = {"id": index, "kind": kind, "source": source[:180]}
        if kind == "log":
            entry["source"] = "Log metrics"
            entry.update(telemetry(item["text"]))
        else:
            entry["text"] = text
        items.append((relevance, entry))
    return [item for _, item in sorted(items, key=lambda row: -row[0])[:12]]


def local_diagnosis(
    context: list[dict], files: list[dict], change: Deadline | Route | None
) -> dict:
    # Use one representative from each channel instead of citing duplicate code chunks.
    by_kind = {}
    for row in context:
        by_kind.setdefault(row["kind"], row)
    citations = sorted(row["id"] for row in by_kind.values())
    log = by_kind.get("log", {})
    errors = log.get("error_codes", [])
    p95 = log.get("p95_ms")
    if isinstance(change, Route):
        summary = (
            f"{change.path} replaces {change.old} with {change.new}. "
            "Callers using the previous endpoint may lose access."
        )
        if "404" in errors or "405" in errors:
            summary += (
                " Compare the rejected requests in the logs with the previous method and path."
            )
        fix = (
            f"Check whether clients still rely on {change.old}. If so, retain the original contract "
            "with the same authorization checks while migrating those clients."
        )
    elif isinstance(change, Deadline):
        deadline = change
        pr = by_kind.get("pr")
        location = f"in {pr['source']}" if pr else "in the diff"
        summary = (
            f"{deadline.setting} dropped from {deadline.old} to {deadline.new} ms "
            f"{location} ({deadline.path}). "
        )
        if p95 and p95 > deadline.new:
            summary += (
                f"The logged p95 of {p95} ms exceeds the new deadline by {p95 - deadline.new} ms. "
            )
            if log["rates"]:
                before, after = log["rates"]
                if float(after) > float(before):
                    summary += f"The 504 rate rose from {before}% to {after}%, consistent with early timeouts."
                else:
                    summary += "The 504 rate did not rise. Check request traces before attributing failures to this change."
            elif "504" in errors:
                summary += "Requests may time out before the provider responds, consistent with the observed 504s."
            else:
                summary += (
                    "Slower requests may now time out. Confirm the affected endpoint in traces."
                )
        else:
            summary += "Check provider latency against this shorter deadline before attributing failures to it."
        fix = (
            f"Restore {deadline.setting} = {deadline.old} in {deadline.path} for a canary deployment. "
            "Compare timeout rates and tail latency with the affected release before wider rollout."
        )
        if re.search(r"payment|checkout|billing", deadline.path, re.IGNORECASE):
            fix += " Verify the transaction status and reuse the same idempotency key on retries to avoid duplicate charges."
    else:
        path = next((f["path"] for f in files if not _TEST.search(f["path"])), None)
        if not path and "code" in by_kind:
            path = by_kind["code"]["source"]
        if path:
            summary = f"Start with {path}, " + (
                "a changed file." if files else "a retrieved code match."
            )
        else:
            summary = "No relevant implementation file was identified."
        if errors:
            summary += (
                " Candidate error codes in the supplied logs include " + ", ".join(errors) + "."
            )
        summary += " The available evidence does not establish a root cause."
        fix = (
            "Replay the same sanitized input on the base and head revisions. "
            "Isolate the first divergent change and restore the last verified behavior behind a regression test."
            if files
            else "Attach the deployed PR and a failing trace. Compare the handler output with the last healthy revision."
        )
    return {"summary": summary, "fix": fix, "citations": citations}


def test_plan(
    context: list[dict], files: list[dict], change: Deadline | Route | None
) -> list[dict]:
    if isinstance(change, Route):
        return [
            {
                "name": "Client compatibility",
                "steps": f"Replay a valid request to {change.old} on the base and candidate versions in an isolated test app.",
                "expected": "The status code, response shape and side effects match the original contract.",
            },
            {
                "name": "Route parity",
                "steps": f"Call {change.old} and {change.new} with equivalent inputs and the same test principal.",
                "expected": "Both routes enforce the intended access policy and expose only the allowed fields.",
            },
        ]
    if isinstance(change, Deadline):
        deadline = change
        p95 = next((x["p95_ms"] for x in context if x.get("p95_ms")), None)
        delay = (
            p95 if p95 and deadline.new < p95 < deadline.old else (deadline.new + deadline.old) / 2
        )
        cases = [
            {
                "name": "Slow successful response",
                "steps": f"Delay a successful provider stub by {delay:g} ms. Compare the {deadline.new} and {deadline.old} ms configurations.",
                "expected": "The shorter deadline times out. The restored setting returns the provider result once.",
            },
            {
                "name": "Deadline exceeded",
                "steps": f"Stub a {deadline.old + 100} ms response. Advance the fake clock past {deadline.old} ms.",
                "expected": "A single timeout is reported. The late response cannot complete the request again.",
            },
        ]
        if re.search(r"payment|checkout|billing", deadline.path, re.IGNORECASE):
            cases.append(
                {
                    "name": "Idempotent payment retry",
                    "steps": "Accept a charge of 2500 cents, drop the reply, then retry with the same key pay-test-01.",
                    "expected": "Exactly one charge exists. The retry returns the original transaction ID.",
                }
            )
        return cases
    target = next((f["path"] for f in files if not _TEST.search(f["path"])), None)
    target = target or next(
        (x["source"] for x in context if x["kind"] == "code"), "the affected path"
    )
    return [
        {
            "name": "Regression replay",
            "steps": f"Exercise {target} with a sanitized formerly successful fixture on both revisions. Run twice.",
            "expected": "Both runs match the established response contract and side effects.",
        },
        {
            "name": "Missing input",
            "steps": f"Remove one required value from a valid fixture for {target}. Pass null in a second run.",
            "expected": "Each invalid input is handled explicitly without partial writes or uncaught errors.",
        },
    ]
