#!/usr/bin/env python3
"""CloudOps Portal CLI — Enterprise Infrastructure & Platform Control Plane CLI.

Usage:
  ./cli/cloudops.py status
  ./cli/cloudops.py ec2
  ./cli/cloudops.py audit
  ./cli/cloudops.py drift
  ./cli/cloudops.py finops
  ./cli/cloudops.py incidents
  ./cli/cloudops.py tf validate
  ./cli/cloudops.py tf plan
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

API_BASE = os.environ.get("CLOUDOPS_API_URL", "http://127.0.0.1:8000").rstrip("/")
API_TOKEN = os.environ.get("CLOUDOPS_TOKEN", "").strip()
REPO_ROOT = Path(__file__).resolve().parent.parent
TF_DIR = REPO_ROOT / "terraform"


def _api_get(path: str) -> dict | list:
    url = f"{API_BASE}{path}"
    headers = {"Accept": "application/json"}
    if API_TOKEN:
        headers["Authorization"] = f"Bearer {API_TOKEN}"
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.URLError as exc:
        print(f"[ERROR] Could not reach CloudOps API ({url}): {exc}", file=sys.stderr)
        sys.exit(1)


def cmd_status(_args: argparse.Namespace) -> None:
    health = _api_get("/api/health")
    host = _api_get("/api/observability/host-metrics")
    print("=== CloudOps Portal Status ===")
    print(f"Service     : {health['service']} v{health['version']} ({health['status'].upper()})")
    print(f"Environment : {health['environment']}")
    print(f"AWS Mode    : {'MOCK_AWS' if health['mock_aws'] else 'LIVE AWS (boto3)'}")
    print(f"Redis       : {'CONNECTED' if health['redis_connected'] else 'IN-MEMORY FALLBACK'}")
    print(
        f"Host        : {host['hostname']} | CPU {host['cpu_percent']}% | "
        f"RAM {host['memory_percent']}% | Disk {host['disk_percent']}%"
    )


def cmd_ec2(_args: argparse.Namespace) -> None:
    data = _api_get("/api/aws/instances")
    print(f"=== AWS EC2 Instances ({data['region']} | source={data['source']}) ===")
    if not data["instances"]:
        print("No EC2 instances found.")
        return
    for inst in data["instances"]:
        tags = ", ".join(f"{k}={v}" for k, v in inst.get("tags", {}).items()) or "-"
        print(
            f"- {inst['instance_id']} | {inst['name']:<24} | {inst['instance_type']:<10} | "
            f"{inst['state']:<8} | {inst['availability_zone']} | tags: {tags}"
        )


def cmd_audit(_args: argparse.Namespace) -> None:
    report = _api_get("/api/security/audit?log_scan=false")
    print(f"=== Cloud Security & Compliance Audit (source={report['source']}) ===")
    print(
        f"Readiness Score : {report['score']}% "
        f"(Pass: {report['summary']['passed']}, Fail: {report['summary']['failed']}, Warn: {report['summary']['warnings']})"
    )
    for chk in report["automated_checks"]:
        print(f"  [{chk['status']:<4}] ({chk['severity']:<8}) {chk['title']}")
        if chk["status"] != "PASS":
            print(f"         CLI Fix: {chk['remediation_cli']}")


def cmd_drift(_args: argparse.Namespace) -> None:
    data = _api_get("/api/topology/drift")
    print(f"=== Terraform Drift Detection (in_sync={data['in_sync']}, total={data['total_drifts']}) ===")
    if data["in_sync"]:
        print("All infrastructure matches desired Terraform state.")
        return
    for d in data["drifts"]:
        print(f"- [{d['severity']}] {d['resource']} -> {d['attribute']}")
        print(f"    Desired: {d['desired_tf']} | Actual: {d['actual_aws']}")


def cmd_finops(_args: argparse.Namespace) -> None:
    data = _api_get("/api/finops/overview")
    print(f"=== Cloud FinOps Overview ({data['source']}) ===")
    print(
        f"MTD Spend : ${data['month_to_date_usd']:.2f} / ${data['monthly_budget_usd']:.2f} "
        f"({data['budget_used_pct']}%)"
    )
    print(f"Forecast  : ${data['forecast_eom_usd']:.2f} | Potential Savings: ${data['potential_monthly_savings_usd']:.2f}/mo")
    for res in data["idle_resources"]:
        print(f"  - {res['name']} ({res['type']}): +${res['potential_savings_usd']:.2f}/mo -> {res['recommendation']}")


def cmd_incidents(_args: argparse.Namespace) -> None:
    items = _api_get("/api/incidents")
    status_map = {"Öppen": "Open", "Pågår": "In Progress", "Väntar": "Waiting", "Löst": "Resolved"}
    print(f"=== Incidents ({len(items)}) ===")
    for inc in items:
        disp_status = status_map.get(inc["status"], inc["status"])
        sla = "SLA OK" if disp_status == "Resolved" else f"{inc['sla_remaining_minutes']}m left"
        print(f"- {inc['ticket_key']} [{inc['priority']}] ({disp_status:<11}) {inc['title']} | {sla}")


def cmd_tf(args: argparse.Namespace) -> None:
    action = args.tf_action
    cmd_map = {
        "fmt": ["terraform", f"-chdir={TF_DIR}", "fmt", "-recursive"],
        "init": ["terraform", f"-chdir={TF_DIR}", "init"],
        "validate": ["terraform", f"-chdir={TF_DIR}", "validate"],
        "plan": ["terraform", f"-chdir={TF_DIR}", "plan", "-compact-warnings"],
    }
    cmd = cmd_map[action]
    print(f"Running: {' '.join(cmd)}")
    proc = subprocess.run(cmd, check=False)
    sys.exit(proc.returncode)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="cloudops", description="CloudOps Portal Enterprise CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("status", help="Show Control Plane health and live host telemetry").set_defaults(func=cmd_status)
    sub.add_parser("ec2", help="List AWS EC2 instances via CloudOps API").set_defaults(func=cmd_ec2)
    sub.add_parser("audit", help="Run Cloud Security & Compliance readiness audit").set_defaults(func=cmd_audit)
    sub.add_parser("drift", help="Detect Terraform state drift against AWS").set_defaults(func=cmd_drift)
    sub.add_parser("finops", help="Show FinOps spend forecast and idle resource savings").set_defaults(func=cmd_finops)
    sub.add_parser("incidents", help="List ITSM incidents and SLA countdowns").set_defaults(func=cmd_incidents)

    tf_p = sub.add_parser("tf", help="Run Terraform operations against /terraform")
    tf_p.add_argument("tf_action", choices=["fmt", "init", "validate", "plan"])
    tf_p.set_defaults(func=cmd_tf)

    return parser


def main() -> None:
    parser = build_parser()
    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
