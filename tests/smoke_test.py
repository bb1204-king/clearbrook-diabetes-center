"""Clearbrook CDC 端到端 API 冒烟测试（仅标准库）。

先启动服务器：
    py server.py --reset-demo
再在另一个终端运行：
    py tests/smoke_test.py

测试会创建临时患者、CDE、中心、诊室、资源及临床记录，最后自行清理。
"""
from __future__ import annotations

import http.cookiejar
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import date, timedelta

BASE = os.environ.get("CLEARBROOK_BASE", "http://127.0.0.1:8000")
PASSWORDS = "demo1234"
PASSED = 0
FAILED: list[str] = []


class Client:
    def __init__(self) -> None:
        jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(jar)
        )

    def request(self, method: str, path: str, body: dict | None = None):
        data = None
        headers = {}
        if body is not None:
            data = json.dumps(body, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
        try:
            with self.opener.open(req, timeout=15) as response:
                raw = response.read()
                content_type = response.headers.get("Content-Type", "")
                payload = json.loads(raw) if "json" in content_type else raw.decode("utf-8", "replace")
                return response.status, payload
        except urllib.error.HTTPError as exc:
            raw = exc.read()
            try:
                payload = json.loads(raw)
            except Exception:
                payload = raw.decode("utf-8", "replace")
            return exc.code, payload

    def login(self, username: str, password: str = PASSWORDS) -> None:
        status, payload = self.request("POST", "/api/login", {
            "username": username, "password": password,
        })
        check(status == 200, f"{username} 登录", status, payload)


def check(condition: bool, label: str, status=None, payload=None) -> None:
    global PASSED
    if condition:
        PASSED += 1
        print(f"  PASS  {label}")
    else:
        FAILED.append(label)
        print(f"  FAIL  {label}")
        if status is not None:
            print(f"        HTTP {status}: {json.dumps(payload, ensure_ascii=False)[:900]}")


def main() -> int:
    print(f"Clearbrook smoke test → {BASE}\n")

    anonymous = Client()
    status, payload = anonymous.request("GET", "/api/me")
    check(status == 200 and payload.get("user") is None, "未登录 /api/me 返回空用户", status, payload)
    status, payload = anonymous.request("GET", "/api/patients")
    check(status == 401, "未登录访问患者接口被拒绝", status, payload)

    admin = Client(); admin.login("admin")
    reception = Client(); reception.login("reception")
    cde = Client(); cde.login("cde01")
    patient = Client(); patient.login("patient01")

    status, payload = cde.request("GET", "/api/dashboard?days=30")
    check(status == 200 and payload.get("mode") == "clinical", "CDE 临床仪表盘", status, payload)
    status, payload = reception.request("GET", "/api/dashboard?days=30")
    check(status == 200 and payload.get("mode") == "operations", "接待员运营仪表盘", status, payload)
    status, payload = patient.request("GET", "/api/dashboard?days=30")
    check(status == 200 and payload.get("mode") == "clinical", "患者个人仪表盘", status, payload)

    status, payload = reception.request("GET", "/api/patients/1/readings")
    check(status == 403, "接待员不能读取临床读数", status, payload)
    status, payload = cde.request("GET", "/api/patients/1/readings?days=7")
    check(status == 200 and len(payload.get("readings", [])) > 0, "CDE 可读取血糖读数", status, payload)
    status, payload = patient.request("GET", "/api/patients/1/readings?days=7")
    check(status == 200, "患者可读取本人读数", status, payload)
    status, payload = patient.request("GET", "/api/patients/2/readings")
    check(status == 403, "患者不能读取他人读数", status, payload)
    status, payload = patient.request("GET", "/api/cdes")
    check(status == 403, "患者不能读取 CDE 名册", status, payload)

    # ---------------------------------------------------------------- 基础数据
    status, credentials = admin.request("GET", "/api/credentials")
    check(status == 200 and len(credentials.get("credentials", [])) >= 3, "管理员读取专业资质", status, credentials)
    credential_ids = [item["credential_id"] for item in credentials["credentials"][:2]]

    cde_body = {
        "employee_id": "900000001",
        "full_name": "API Smoke CDE",
        "mailing_address": "1 Test Way",
        "hire_date": "2021-01-04",
        "work_phone": "+1 403-555-0200",
        "home_phone": "+1 403-555-0201",
        "work_email": "api.smoke.cde@example.ca",
        "mobile_phone": None,
        "credential_ids": credential_ids,
    }
    status, payload = admin.request("POST", "/api/cdes", cde_body)
    check(status == 201, "管理员新增 CDE", status, payload)
    status, payload = admin.request("PUT", "/api/cdes/900000001", cde_body)
    check(status == 200, "管理员更新 CDE", status, payload)
    status, payload = admin.request("POST", "/api/cdes", cde_body)
    check(status == 409, "重复员工编号被拒绝", status, payload)
    status, payload = admin.request("DELETE", "/api/cdes/900000001")
    check(status == 200, "管理员删除 CDE", status, payload)

    status, center = admin.request("POST", "/api/centers", {
        "center_name": "API Smoke Center",
        "mailing_address": "2 Test Way",
        "phone_number": "+1 403-555-0300",
        "email": "smoke.center@example.ca",
        "director_name": "Test Director",
    })
    check(status == 201, "管理员新增中心", status, center)
    center_id = center["center_id"]
    status, payload = admin.request("POST", "/api/rooms", {
        "center_id": center_id,
        "room_number": 1,
        "edu_resource_type": "API Smoke Room",
        "seat_count": 5,
    })
    check(status == 201, "管理员新增诊室", status, payload)
    status, payload = admin.request("PUT", f"/api/rooms/{center_id}/1", {
        "center_id": center_id,
        "room_number": 1,
        "edu_resource_type": "API Smoke Room Updated",
        "seat_count": 6,
    })
    check(status == 200, "管理员更新诊室", status, payload)
    status, payload = admin.request("POST", "/api/resources", {
        "asset_tag_id": "SMOKE-0001",
        "name": "API Smoke Device",
        "purchase_date": "2025-01-10",
        "note": "Temporary test asset",
        "center_id": center_id,
        "room_number": 1,
    })
    check(status == 201, "管理员新增资源", status, payload)
    status, payload = admin.request("DELETE", "/api/resources/SMOKE-0001")
    check(status == 200, "管理员删除资源", status, payload)
    status, payload = admin.request("DELETE", f"/api/rooms/{center_id}/1")
    check(status == 200, "管理员删除诊室", status, payload)
    status, payload = admin.request("DELETE", f"/api/centers/{center_id}")
    check(status == 200, "管理员删除中心", status, payload)

    # ------------------------------------------------------------------ 患者
    status, payload = admin.request("POST", "/api/patients", {
        "full_name": "API Smoke Patient",
        "mailing_address": "3 Test Way",
        "phone_number": "+1 403-555-0400",
        "email": "api.smoke.patient@example.ca",
        "birth_date": "1980-01-01",
        "diagnosis_date": "2020-01-01",
        "diabetes_type": "type2",
    })
    check(status == 201, "创建测试患者", status, payload)
    patient_id = payload["patient"]["patient_id"]

    status, payload = reception.request("PUT", f"/api/patients/{patient_id}", {
        "full_name": "API Smoke Patient",
        "mailing_address": "3 Test Way",
        "phone_number": "+1 403-555-0401",
        "email": "api.smoke.patient@example.ca",
        "birth_date": "1980-01-01",
        "diagnosis_date": "2020-01-01",
        "diabetes_type": "type2",
    })
    check(status == 200 and payload["patient"]["phone_number"].endswith("0401"), "接待员更新患者", status, payload)

    status, payload = admin.request("POST", "/api/patients", {
        "full_name": "Invalid Patient",
        "mailing_address": "x",
        "phone_number": "x",
        "email": "not-an-email",
        "birth_date": "2020-02-30",
        "diagnosis_date": "2010-01-01",
        "diabetes_type": "type2",
    })
    check(status == 422 and "email" in payload.get("error", {}).get("fields", {}), "患者字段校验", status, payload)

    # -------------------------------------------------------------- 血糖/营养等
    yesterday = date.today() - timedelta(days=1)
    reading_times = [f"{yesterday.isoformat()}T08:{minute:02d}:00" for minute in range(0, 35, 5)]
    created_readings = []
    for index, reading_time in enumerate(reading_times):
        status, payload = cde.request("POST", f"/api/patients/{patient_id}/readings", {
            "reading_datetime": reading_time,
            "value_mmol": 8.0 + index,
            "note": "smoke" if index == 0 else None,
        })
        check(status == 201, f"录入血糖读数 #{index + 1}", status, payload)
        if status == 201:
            created_readings.append(reading_time)
    status, payload = cde.request("POST", f"/api/patients/{patient_id}/readings", {
        "reading_datetime": reading_times[0], "value_mmol": 7.0, "note": None,
    })
    check(status == 409, "重复血糖读数被拒绝", status, payload)
    status, payload = cde.request("PUT", f"/api/patients/{patient_id}/readings/note", {
        "reading_datetime": reading_times[0], "note": "CDE 复核说明",
    })
    check(status == 200, "添加异常备注", status, payload)

    status, payload = cde.request("POST", f"/api/patients/{patient_id}/nutrition", {
        "record_date": (date.today() - timedelta(days=2)).isoformat(),
        "meal_count": 3,
        "total_calories": 1800,
        "fat_ratio": 30,
        "protein_ratio": 20,
        "carb_ratio": 40,
    })
    check(status == 422, "营养比例校验", status, payload)
    nutrition_body = {
        "record_date": (date.today() - timedelta(days=2)).isoformat(),
        "meal_count": 3,
        "total_calories": 1800,
        "fat_ratio": 30,
        "protein_ratio": 20,
        "carb_ratio": 50,
    }
    status, payload = cde.request("POST", f"/api/patients/{patient_id}/nutrition", nutrition_body)
    check(status == 201, "创建营养记录", status, payload)
    nutrition_id = payload["record"]["nutrition_record_id"]
    nutrition_body["total_calories"] = 1900
    status, payload = cde.request("PUT", f"/api/patients/{patient_id}/nutrition/{nutrition_id}", nutrition_body)
    check(status == 200, "更新营养记录", status, payload)
    status, payload = cde.request("DELETE", f"/api/patients/{patient_id}/nutrition/{nutrition_id}")
    check(status == 200, "删除营养记录", status, payload)

    for index in range(6):
        status, payload = cde.request("POST", f"/api/patients/{patient_id}/insulin", {
            "reading_datetime": created_readings[index],
            "injection_type": "rapid" if index < 3 else "basal",
            "units": 5 + index,
        })
        check(status == 201, f"录入胰岛素注射 #{index + 1}", status, payload)
    status, payload = cde.request("POST", f"/api/patients/{patient_id}/insulin", {
        "reading_datetime": created_readings[6], "injection_type": "rapid", "units": 4,
    })
    check(status == 422, "每日第 7 次胰岛素被拒绝", status, payload)

    status, payload = cde.request("POST", f"/api/patients/{patient_id}/complications", {
        "name": "API Smoke Complication",
        "onset_date": "2024-01-01",
        "note": "temporary",
    })
    check(status == 201, "添加并发症", status, payload)
    complication_id = payload["complications"][0]["complication_id"]
    status, payload = cde.request("POST", f"/api/patients/{patient_id}/complications", {
        "name": "API Smoke Complication",
    })
    check(status == 409, "重复并发症被拒绝", status, payload)
    status, payload = cde.request("DELETE", f"/api/patients/{patient_id}/complications/{complication_id}")
    check(status == 200, "删除并发症", status, payload)

    status, payload = cde.request("GET", f"/api/patients/{patient_id}/share")
    check(status == 200 and payload.get("schema") == "clearbrook-patient-share/v1", "导出患者共享数据包", status, payload)

    # ------------------------------------------------------------------ 预约
    appointment_date = (date.today() + timedelta(days=45)).isoformat()
    status, payload = reception.request("POST", "/api/appointments", {
        "patient_id": patient_id,
        "employee_id": "100000001",
        "center_id": 1,
        "appointment_date": appointment_date,
        "appointment_time": "11:57",
        "party_size": 2,
        "clinical_note": "API smoke appointment",
    })
    check(status == 201 and payload["appointment"]["room_number"] > 0, "创建预约并自动分配诊室", status, payload)
    appointment_id = payload["appointment"]["appointment_id"] if status == 201 else None
    status, payload = cde.request("POST", "/api/appointments", {
        "patient_id": patient_id,
        "employee_id": "100000001",
        "center_id": 1,
        "appointment_date": appointment_date,
        "appointment_time": "12:57",
        "party_size": 1,
    })
    check(status == 403, "CDE 不能自行创建预约", status, payload)
    if appointment_id:
        status, payload = reception.request("POST", f"/api/appointments/{appointment_id}/reschedule", {
            "appointment_date": (date.today() + timedelta(days=46)).isoformat(),
            "appointment_time": "12:07",
            "center_id": 1,
            "party_size": 3,
        })
        check(status == 200 and payload["appointment"]["status"] == "rescheduled", "预约改期", status, payload)
        status, payload = reception.request("PATCH", f"/api/appointments/{appointment_id}", {"status": "cancelled"})
        check(status == 200 and payload["appointment"]["status"] == "cancelled", "预约取消", status, payload)
        status, payload = reception.request("PATCH", f"/api/appointments/{appointment_id}", {"status": "arrived"})
        check(status == 200, "已取消预约重新激活（记录到诊）", status, payload)

    # --------------------------------------------------------------- 权限与清理
    status, payload = patient.request("DELETE", f"/api/patients/{patient_id}")
    check(status == 403, "患者不能删除档案", status, payload)
    status, payload = admin.request("DELETE", f"/api/patients/{patient_id}")
    check(status == 200, "管理员删除测试患者", status, payload)
    status, payload = admin.request("GET", f"/api/patients/{patient_id}")
    check(status == 404, "删除后患者不可访问", status, payload)

    print(f"\n{PASSED} passed, {len(FAILED)} failed")
    if FAILED:
        print("Failed checks:")
        for item in FAILED:
            print("  -", item)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
