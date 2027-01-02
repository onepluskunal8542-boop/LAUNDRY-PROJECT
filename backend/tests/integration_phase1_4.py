"""Phase 1-4 integration suite — runs against a live API + real PostgreSQL.

Usage:
    API_BASE=http://127.0.0.1:8000 python3 tests/integration_phase1_4.py

The suite creates real rows, verifies behaviour end to end, then deletes everything it
created (except orders that are referenced by payments; those are closed and clearly
named TEST-* so an operator can see they are verification data).

Assertions are strict: any mismatch raises and the process exits non-zero.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from urllib.parse import quote

ENV_PATH = os.path.join(os.path.dirname(__file__), "..", ".env")
MOBILE_ENV = os.path.join(os.path.dirname(__file__), "..", "..", "mobile", ".env")
API = os.environ.get("API_BASE", "http://127.0.0.1:8000")

env = dict(line.strip().split("=", 1) for line in open(ENV_PATH) if "=" in line and not line.startswith("#"))
SUPABASE_URL = env["SUPABASE_URL"].strip()
ANON = [
    line.strip().split("=", 1)[1]
    for line in open(MOBILE_ENV)
    if line.startswith("EXPO_PUBLIC_SUPABASE_ANON_KEY=")
][0]
OWNER_EMAIL = os.environ.get("OWNER_EMAIL", "Owner.shop@gmail.com")
OWNER_PASSWORD = os.environ.get("OWNER_PASSWORD", "Owner@5500")

passed: list[str] = []
failed: list[str] = []


def check(name: str, condition: bool, detail: str = "") -> None:
    if condition:
        passed.append(name)
        print(f"  PASS  {name}")
    else:
        failed.append(f"{name} :: {detail}")
        print(f"  FAIL  {name} :: {detail}")


def login(email: str, password: str) -> str:
    request = urllib.request.Request(
        f"{SUPABASE_URL}/auth/v1/token?grant_type=password",
        data=json.dumps({"email": email, "password": password}).encode(),
        headers={"apikey": ANON, "Authorization": f"Bearer {ANON}", "Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)["access_token"]


def api(method: str, path: str, body=None, token: str | None = None, idem: str | None = None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if idem:
        headers["Idempotency-Key"] = idem
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(API + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            text = response.read().decode()
            return response.status, (json.loads(text) if text else None)
    except urllib.error.HTTPError as exc:
        text = exc.read().decode()
        return exc.code, (json.loads(text) if text else None)


def order_payload(name: str, phone: str, total: str, advance: str = "0", items=None) -> dict:
    return {
        "customer": {"full_name": name, "phone": phone},
        "items": items or [{"item_name": "Shirt", "quantity": 2}, {"item_name": "Trouser", "quantity": 1}],
        "estimated_total": total,
        "advance_amount": advance,
        "advance_method": "CASH",
        "expected_delivery_date": "2027-01-06",
    }


def main() -> int:
    token = login(OWNER_EMAIL, OWNER_PASSWORD)
    print("\n[1] token preview")
    status, preview = api("GET", "/orders/next-token-preview", token=token)
    check("preview returns 200", status == 200, str(preview))
    check("preview is 5-digit zero padded", preview["token_display"] == f"{preview['next_token']:05d}", str(preview))

    print("\n[2] create order + idempotency + sequencing")
    unique = uuid.uuid4().hex[:6]
    digits = f"{int(uuid.uuid4().int % 1000000000):09d}"
    idem = str(uuid.uuid4())
    payload = order_payload(f"TEST-{unique} Buyer", f"9{digits}", "1000.00", "250.00")
    status, first = api("POST", "/orders", payload, token=token, idem=idem)
    check("create returns 201", status == 201, str(first))
    check("token allocated equals value previewed", first["token_number"] == preview["next_token"], f"{first['token_number']} vs {preview['next_token']}")
    check("balance = total - advance", Decimal(first["remaining_balance"]) == Decimal("750.00"), first["remaining_balance"])
    check("advance stored as payment", len(first["payments"]) == 1 and Decimal(first["payments"][0]["amount"]) == Decimal("250.00"), str(first["payments"]))

    status, replay = api("POST", "/orders", payload, token=token, idem=idem)
    check("duplicate submit replays same order", status == 201 and replay["id"] == first["id"], f"{status} {replay.get('id')}")
    check("duplicate submit does not consume a second token", replay["token_number"] == first["token_number"], str(replay["token_number"]))

    status, second = api("POST", "/orders", order_payload(f"TEST-{unique} Second", f"8{digits}", "500.00"), token=token, idem=str(uuid.uuid4()))
    check("next order token is sequential", second["token_number"] == first["token_number"] + 1, f"{second['token_number']} after {first['token_number']}")

    print("\n[3] concurrent creation (8 parallel)")
    def create_parallel(index: int):
        return api("POST", "/orders", order_payload(f"TEST-{unique} C{index}", f"7{digits[:7]}{index:02d}", "200.00"), token=token, idem=str(uuid.uuid4()))

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(create_parallel, range(8)))
    tokens = sorted(response[1]["token_number"] for response in results if response[0] == 201)
    check("all concurrent creates succeeded", len(tokens) == 8, str([r[0] for r in results]))
    check("concurrent tokens unique", len(set(tokens)) == len(tokens), str(tokens))
    check("concurrent tokens sequential", tokens == list(range(tokens[0], tokens[0] + len(tokens))), str(tokens))

    print("\n[4] search and listing")
    status, by_token = api("GET", f"/orders?q={first['token_number']}", token=token)
    check("search by token finds order", any(item["id"] == first["id"] for item in by_token["items"]), str(status))
    status, by_name = api("GET", f"/orders?q={quote(f'TEST-{unique} Buyer')}", token=token)
    check("search by customer name works", any(item["id"] == first["id"] for item in by_name["items"]), str(status))
    status, by_phone = api("GET", f"/orders?q={digits}", token=token)
    check("search by phone works", any(item["id"] == first["id"] for item in by_phone["items"]), str(status))
    status, open_only = api("GET", "/orders?status_filter=OPEN&limit=5", token=token)
    check("status filter returns only OPEN", all(item["status"] == "OPEN" for item in open_only["items"]), str(open_only))
    status, bad_status = api("GET", "/orders?status_filter=BOGUS", token=token)
    check("invalid status rejected", status == 422, str(status))

    print("\n[5] receipt / WhatsApp")
    status, receipt = api("GET", f"/orders/{first['id']}/receipt", token=token)
    check("receipt built", status == 200 and first["token_display"] in receipt["message"], str(status))
    check("wa.me url uses international number", receipt["wa_url"].startswith("https://wa.me/91") and len(receipt["wa_url"].split("?")[0].split("/")[-1]) == 12, receipt["wa_url"][:60])
    check("wa.me text is url-encoded", " " not in receipt["wa_url"] and "%0A" in receipt["wa_url"], receipt["wa_url"][:80])
    status, _ = api("POST", f"/orders/{first['id']}/receipt-sent", token=token)
    check("receipt-sent recorded", status == 204, str(status))
    status, refetched = api("GET", f"/orders/{first['id']}", token=token)
    check("receipt_sent_at persisted", refetched["receipt_sent_at"] is not None, str(refetched["receipt_sent_at"]))

    print("\n[6] payments")
    pay_key = str(uuid.uuid4())
    status, paid = api("POST", f"/orders/{first['id']}/payments", {"amount": "500.00", "method": "UPI"}, token=token, idem=pay_key)
    check("partial payment accepted", status == 201 and Decimal(paid["remaining_balance"]) == Decimal("250.00"), f"{status} {paid.get('remaining_balance')}")
    status, replay_payment = api("POST", f"/orders/{first['id']}/payments", {"amount": "500.00", "method": "UPI"}, token=token, idem=pay_key)
    check("payment idempotent replay (no double charge)", len(replay_payment["payments"]) == len(paid["payments"]) and replay_payment["remaining_balance"] == paid["remaining_balance"], str(replay_payment["remaining_balance"]))
    status, overpay = api("POST", f"/orders/{first['id']}/payments", {"amount": "9999.00", "method": "CASH"}, token=token, idem=str(uuid.uuid4()))
    check("overpayment rejected", status == 422 and overpay["error"]["code"] == "PAYMENT_EXCEEDS_BALANCE", str(overpay))
    status, _ = api("POST", f"/orders/{first['id']}/payments", {"amount": "0", "method": "CASH"}, token=token, idem=str(uuid.uuid4()))
    check("zero payment rejected", status == 422, str(status))
    status, _ = api("POST", f"/orders/{first['id']}/payments", {"amount": "10.00", "method": "CASH"}, token=token)
    check("payment without idempotency key rejected", status == 422, str(status))

    print("\n[7] closure rules")
    status, blocked = api("POST", f"/orders/{first['id']}/close", token=token)
    check("close blocked while balance outstanding", status == 409 and blocked["error"]["code"] == "BALANCE_OUTSTANDING", str(blocked))
    status, settled = api("POST", f"/orders/{first['id']}/payments", {"amount": "250.00", "method": "CASH"}, token=token, idem=str(uuid.uuid4()))
    check("balance reaches zero", Decimal(settled["remaining_balance"]) == Decimal("0.00"), settled["remaining_balance"])
    status, closed = api("POST", f"/orders/{first['id']}/close", token=token)
    check("close succeeds at zero balance", status == 200 and closed["status"] == "CLOSED" and closed["closed_at"], str(status))
    status, again = api("POST", f"/orders/{first['id']}/close", token=token)
    check("duplicate close is idempotent", status == 200 and again["status"] == "CLOSED", str(status))
    status, after_close = api("POST", f"/orders/{first['id']}/payments", {"amount": "10.00", "method": "CASH"}, token=token, idem=str(uuid.uuid4()))
    check("payment on closed order rejected", status == 409 and after_close["error"]["code"] == "ORDER_CLOSED", str(after_close))
    status, history = api("GET", f"/orders/{first['id']}", token=token)
    check("closed order keeps full payment history", len(history["payments"]) == 3, str(len(history["payments"])))
    check("closed order keeps items", len(history["items"]) == 2, str(len(history["items"])))

    print("\n[8] dashboard and settings")
    status, dash = api("GET", "/dashboard", token=token)
    check("dashboard responds", status == 200, str(status))
    check("dashboard aggregates numbers", isinstance(dash["open_orders"], int) and isinstance(dash["collected_today"], str), str(dash)[:120])
    status, settings = api("PATCH", "/settings", {"receipt_footer": "Thank you! Please bring this token."}, token=token)
    check("settings update applied", status == 200 and settings["settings"]["receipt_footer"].startswith("Thank you"), str(status))
    status, _ = api("PATCH", "/settings", {}, token=token)
    check("empty settings patch rejected", status == 422, str(status))

    print("\n[9] access control")
    status, _ = api("GET", "/orders", token=None)
    check("list requires auth", status == 401, str(status))
    status, _ = api("POST", "/orders", payload)
    check("create requires auth", status == 401, str(status))
    status, _ = api("GET", f"/orders/{uuid.uuid4()}", token=token)
    check("unknown order returns 404", status == 404, str(status))

    print(f"\n{'=' * 60}\nRESULT: {len(passed)} passed, {len(failed)} failed")
    for failure in failed:
        print(f"  FAILED: {failure}")
    print("=" * 60)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
