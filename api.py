"""Clearbrook CDC · REST API。

仅使用 Python 标准库 + SQLite。所有 SQL 均使用参数绑定；按角色实施最小权限。
"""
from __future__ import annotations

import logging
import os
import re
import secrets
import sqlite3
import traceback
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from http.cookies import SimpleCookie
from typing import Any
from urllib.parse import parse_qs

from db import connect
from security import verify_password

LOG = logging.getLogger("clearbrook.api")

SESSION_COOKIE = "clearbrook_session"
SESSION_HOURS = 12
COOKIE_SECURE_SUFFIX = (
    "; Secure"
    if (os.environ.get("CLEARBROOK_COOKIE_SECURE") or "").strip().lower()
    in {"1", "true", "yes", "on"}
    else ""
)

LOW = 3.9
HIGH = 10.0
DAYS_OPTIONS = (7, 30, 90)
DIABETES_TYPES = ("type1", "type2", "gestational", "prediabetes")
APPOINTMENT_STATUSES = ("scheduled", "arrived", "rescheduled", "cancelled")
INJECTION_TYPES = ("rapid", "basal")
ROLES = ("admin", "receptionist", "cde", "patient")

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
TIME_RE = re.compile(r"^(?:[01]\d|2[0-3]):[0-5]\d$")
EMPLOYEE_RE = re.compile(r"^\d{9}$")


class ApiError(Exception):
    def __init__(self, status: int, message: str, fields: dict[str, str] | None = None):
        super().__init__(message)
        self.status = status
        self.message = message
        self.fields = fields or {}


@dataclass
class Response:
    status: int = 200
    payload: Any = None
    headers: dict[str, str] = field(default_factory=dict)


def _now() -> datetime:
    return datetime.now().replace(microsecond=0)


def _today() -> date:
    return date.today()


def _iso_dt(value: datetime) -> str:
    return value.strftime("%Y-%m-%dT%H:%M:%S")


def _as_dict(row: sqlite3.Row | None) -> dict | None:
    return dict(row) if row is not None else None


def _reading_status(value: float) -> str:
    if value < 3.0:
        return "critical_low"
    if value < LOW:
        return "low"
    if value <= HIGH:
        return "target"
    if value <= 13.9:
        return "high"
    return "critical_high"


def _age(birth_date: str | None) -> int | None:
    if not birth_date:
        return None
    try:
        born = date.fromisoformat(birth_date)
    except ValueError:
        return None
    today = _today()
    return today.year - born.year - ((today.month, today.day) < (born.month, born.day))


def _int_field(
    data: dict, key: str, label: str, errors: dict[str, str],
    *, required: bool = True, minimum: int | None = None, maximum: int | None = None,
) -> int | None:
    value = data.get(key)
    if value is None or value == "":
        if required:
            errors[key] = f"请填写{label}"
        return None
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        errors[key] = f"{label}应为整数"
        return None
    if minimum is not None and parsed < minimum:
        errors[key] = f"{label}不能小于 {minimum}"
        return None
    if maximum is not None and parsed > maximum:
        errors[key] = f"{label}不能大于 {maximum}"
        return None
    return parsed


def _float_field(
    data: dict, key: str, label: str, errors: dict[str, str],
    *, required: bool = True, minimum: float | None = None, maximum: float | None = None,
) -> float | None:
    value = data.get(key)
    if value is None or value == "":
        if required:
            errors[key] = f"请填写{label}"
        return None
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        errors[key] = f"{label}应为数字"
        return None
    if minimum is not None and parsed < minimum:
        errors[key] = f"{label}不能小于 {minimum}"
        return None
    if maximum is not None and parsed > maximum:
        errors[key] = f"{label}不能大于 {maximum}"
        return None
    return parsed


def _text_field(
    data: dict, key: str, label: str, errors: dict[str, str],
    *, required: bool = True, maximum: int = 255,
) -> str | None:
    value = data.get(key)
    if value is None or (isinstance(value, str) and not value.strip()):
        if required:
            errors[key] = f"请填写{label}"
        return None
    if not isinstance(value, str):
        errors[key] = f"{label}格式不正确"
        return None
    value = value.strip()
    if len(value) > maximum:
        errors[key] = f"{label}不能超过 {maximum} 个字符"
        return None
    return value


def _date_field(
    data: dict, key: str, label: str, errors: dict[str, str],
    *, required: bool = True, allow_future: bool = False,
) -> str | None:
    value = data.get(key)
    if value is None or value == "":
        if required:
            errors[key] = f"请填写{label}"
        return None
    try:
        parsed = date.fromisoformat(str(value))
    except ValueError:
        errors[key] = f"{label}格式应为 YYYY-MM-DD"
        return None
    if not allow_future and parsed > _today():
        errors[key] = f"{label}不能晚于今天"
        return None
    return parsed.isoformat()


def _email_field(
    data: dict, key: str, label: str, errors: dict[str, str], *, required: bool = False
) -> str | None:
    value = data.get(key)
    if value is None or (isinstance(value, str) and not value.strip()):
        if required:
            errors[key] = f"请填写{label}"
        return None
    if not isinstance(value, str) or not EMAIL_RE.match(value.strip()):
        errors[key] = f"请输入有效的{label}"
        return None
    return value.strip()


def _time_field(data: dict, key: str, label: str, errors: dict[str, str]) -> str | None:
    value = data.get(key)
    if not isinstance(value, str) or not value.strip():
        errors[key] = f"请填写{label}"
        return None
    value = value.strip()
    if not TIME_RE.match(value):
        errors[key] = f"{label}格式应为 HH:MM"
        return None
    return value


class Api:
    def __init__(self) -> None:
        self.conn: sqlite3.Connection | None = None
        self.user: dict | None = None
        self.token: str | None = None
        self.headers: dict[str, str] = {}
        self.query: dict[str, list[str]] = {}

    # ------------------------------------------------------------------ 入口
    def handle(
        self, method: str, path: str, query: str, body: dict | None,
        headers: dict[str, str],
    ) -> Response:
        self.headers = headers
        self.query = parse_qs(query or "")
        self.body = body if isinstance(body, dict) else {}
        self.conn = connect()
        try:
            self.user, self.token = self._authenticate(headers)

            if method == "POST" and path == "/api/login":
                return self.login()
            if method == "POST" and path == "/api/logout":
                return self.logout()
            if method == "GET" and path == "/api/me" and not self.user:
                return Response(200, {"user": None})
            if not self.user:
                raise ApiError(401, "登录状态已失效，请重新登录")

            return self._route(method, path)
        except ApiError as exc:
            return Response(
                exc.status,
                {"error": {"message": exc.message, "fields": exc.fields}},
            )
        except sqlite3.IntegrityError as exc:
            LOG.warning("integrity error on %s %s: %s", method, path, exc)
            return Response(
                409,
                {"error": {"message": "该操作与已有数据冲突，请检查唯一性或关联记录。"}},
            )
        except sqlite3.Error:
            traceback.print_exc()
            return Response(500, {"error": {"message": "数据库操作失败，请稍后重试。"}})
        except Exception:
            traceback.print_exc()
            return Response(500, {"error": {"message": "服务器内部错误。"}})
        finally:
            if self.conn:
                self.conn.close()

    def _route(self, method: str, path: str) -> Response:
        m: re.Match | None

        if method == "GET" and path == "/api/me":
            return Response(200, {"user": self.user})

        if method == "GET" and path == "/api/dashboard":
            return self.dashboard()

        # ------------------------------------------------------------------ 患者
        if path == "/api/patients":
            if method == "GET":
                return self.list_patients()
            if method == "POST":
                return self.create_patient()
        if m := re.fullmatch(r"/api/patients/(\d+)", path):
            pid = int(m.group(1))
            if method == "GET":
                return self.get_patient(pid)
            if method == "PUT":
                return self.update_patient(pid)
            if method == "DELETE":
                return self.delete_patient(pid)

        if m := re.fullmatch(r"/api/patients/(\d+)/readings", path):
            pid = int(m.group(1))
            if method == "GET":
                return self.list_readings(pid)
            if method == "POST":
                return self.create_reading(pid)
        if m := re.fullmatch(r"/api/patients/(\d+)/readings/note", path):
            if method == "PUT":
                return self.update_reading_note(int(m.group(1)))

        if m := re.fullmatch(r"/api/patients/(\d+)/nutrition", path):
            pid = int(m.group(1))
            if method == "GET":
                return self.list_nutrition(pid)
            if method == "POST":
                return self.create_nutrition(pid)
        if m := re.fullmatch(r"/api/patients/(\d+)/nutrition/(\d+)", path):
            pid, nid = int(m.group(1)), int(m.group(2))
            if method == "PUT":
                return self.update_nutrition(pid, nid)
            if method == "DELETE":
                return self.delete_nutrition(pid, nid)

        if m := re.fullmatch(r"/api/patients/(\d+)/insulin", path):
            pid = int(m.group(1))
            if method == "GET":
                return self.list_insulin(pid)
            if method == "POST":
                return self.create_insulin(pid)
        if m := re.fullmatch(r"/api/patients/(\d+)/insulin/(\d+)", path):
            if method == "DELETE":
                return self.delete_insulin(int(m.group(1)), int(m.group(2)))

        if m := re.fullmatch(r"/api/patients/(\d+)/complications", path):
            pid = int(m.group(1))
            if method == "GET":
                return self.list_patient_complications(pid)
            if method == "POST":
                return self.add_patient_complication(pid)
        if m := re.fullmatch(r"/api/patients/(\d+)/complications/(\d+)", path):
            if method == "DELETE":
                return self.delete_patient_complication(int(m.group(1)), int(m.group(2)))

        if m := re.fullmatch(r"/api/patients/(\d+)/share", path):
            if method == "GET":
                return self.export_patient(int(m.group(1)))

        if method == "GET" and path == "/api/complications":
            self._require_roles("admin", "cde")
            rows = self.conn.execute(
                "SELECT complication_id, name FROM complication ORDER BY name"
            ).fetchall()
            return Response(200, {"complications": [dict(r) for r in rows]})

        # ------------------------------------------------------------------ CDE
        if path == "/api/cdes":
            if method == "GET":
                return self.list_cdes()
            if method == "POST":
                return self.create_cde()
        if m := re.fullmatch(r"/api/cdes/(\d{9})", path):
            employee_id = m.group(1)
            if method == "PUT":
                return self.update_cde(employee_id)
            if method == "DELETE":
                return self.delete_cde(employee_id)

        if method == "GET" and path == "/api/credentials":
            self._require_roles("admin")
            rows = self.conn.execute(
                "SELECT credential_id, credential_name FROM credential ORDER BY credential_id"
            ).fetchall()
            return Response(200, {"credentials": [dict(r) for r in rows]})

        # ---------------------------------------------------------- 中心 / 诊室
        if path == "/api/centers":
            if method == "GET":
                return self.list_centers()
            if method == "POST":
                return self.create_center()
        if m := re.fullmatch(r"/api/centers/(\d+)", path):
            cid = int(m.group(1))
            if method == "PUT":
                return self.update_center(cid)
            if method == "DELETE":
                return self.delete_center(cid)

        if path == "/api/rooms":
            if method == "GET":
                return self.list_rooms()
            if method == "POST":
                return self.create_room()
        if m := re.fullmatch(r"/api/rooms/(\d+)/(\d+)", path):
            cid, rn = int(m.group(1)), int(m.group(2))
            if method == "PUT":
                return self.update_room(cid, rn)
            if method == "DELETE":
                return self.delete_room(cid, rn)

        # ------------------------------------------------------------------ 资源
        if path == "/api/resources":
            if method == "GET":
                return self.list_resources()
            if method == "POST":
                return self.create_resource()
        if m := re.fullmatch(r"/api/resources/([^/]+)", path):
            tag = m.group(1)
            if method == "PUT":
                return self.update_resource(tag)
            if method == "DELETE":
                return self.delete_resource(tag)

        # ------------------------------------------------------------------ 预约
        if path == "/api/appointments":
            if method == "GET":
                return self.list_appointments()
            if method == "POST":
                return self.create_appointment()
        if m := re.fullmatch(r"/api/appointments/(\d+)/reschedule", path):
            if method == "POST":
                return self.reschedule_appointment(int(m.group(1)))
        if m := re.fullmatch(r"/api/appointments/(\d+)", path):
            if method == "PATCH":
                return self.patch_appointment(int(m.group(1)))

        raise ApiError(404, "接口不存在")

    # ------------------------------------------------------------------ 鉴权
    def _authenticate(self, headers: dict[str, str]) -> tuple[dict | None, str | None]:
        auth = ""
        cookie_header = ""
        for key, value in headers.items():
            lowered = key.lower()
            if lowered == "authorization":
                auth = value.strip()
            elif lowered == "cookie":
                cookie_header = value

        token = ""
        if auth.lower().startswith("bearer "):
            token = auth[7:].strip()
        if not token and cookie_header:
            cookie = SimpleCookie()
            try:
                cookie.load(cookie_header)
            except Exception:
                return None, None
            morsel = cookie.get(SESSION_COOKIE)
            if morsel:
                token = morsel.value
        if not token:
            return None, None

        row = self.conn.execute(
            """SELECT s.expires_at, u.user_id, u.username, u.display_name, u.role,
                      u.employee_id, u.patient_id
               FROM session s JOIN app_user u ON u.user_id = s.user_id
               WHERE s.token = ? AND u.active = 1""",
            (token,),
        ).fetchone()
        if not row:
            return None, None
        try:
            expires = datetime.fromisoformat(row["expires_at"])
        except ValueError:
            return None, None
        if expires <= _now():
            self.conn.execute("DELETE FROM session WHERE token = ?", (token,))
            self.conn.commit()
            return None, None
        user = {
            "user_id": row["user_id"],
            "username": row["username"],
            "display_name": row["display_name"],
            "role": row["role"],
            "employee_id": row["employee_id"],
            "patient_id": row["patient_id"],
        }
        return user, token

    def login(self) -> Response:
        username = str(self.body.get("username", "")).strip().lower()
        password = str(self.body.get("password", ""))
        if not username or not password:
            raise ApiError(422, "请输入用户名和密码", {
                "username": "请输入用户名" if not username else "",
                "password": "请输入密码" if not password else "",
            })
        row = self.conn.execute(
            "SELECT * FROM app_user WHERE username = ? AND active = 1", (username,)
        ).fetchone()
        if not row or not verify_password(password, row["password_salt"], row["password_hash"]):
            raise ApiError(401, "用户名或密码不正确")

        self.conn.execute("DELETE FROM session WHERE expires_at <= ?", (_iso_dt(_now()),))
        token = secrets.token_urlsafe(32)
        expires = _now() + timedelta(hours=SESSION_HOURS)
        self.conn.execute(
            "INSERT INTO session (token, user_id, expires_at) VALUES (?, ?, ?)",
            (token, row["user_id"], _iso_dt(expires)),
        )
        self.conn.commit()
        user = {
            "user_id": row["user_id"],
            "username": row["username"],
            "display_name": row["display_name"],
            "role": row["role"],
            "employee_id": row["employee_id"],
            "patient_id": row["patient_id"],
        }
        return Response(
            200,
            {"user": user, "token": token},
            {"Set-Cookie": (
                f"{SESSION_COOKIE}={token}; Path=/; HttpOnly; SameSite=Strict; "
                f"Max-Age={SESSION_HOURS * 3600}{COOKIE_SECURE_SUFFIX}"
            )},
        )

    def logout(self) -> Response:
        if self.token:
            self.conn.execute("DELETE FROM session WHERE token = ?", (self.token,))
            self.conn.commit()
        return Response(
            200,
            {"ok": True},
            {"Set-Cookie": (
                f"{SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; "
                f"Max-Age=0{COOKIE_SECURE_SUFFIX}"
            )},
        )

    def _require_roles(self, *roles: str) -> None:
        if not self.user or self.user["role"] not in roles:
            raise ApiError(403, "当前账号无权执行此操作")

    def _require_clinical(self, patient_id: int) -> dict:
        if not self.user:
            raise ApiError(401, "请先登录")
        role = self.user["role"]
        if role in ("admin", "cde"):
            row = self.conn.execute(
                "SELECT * FROM patient WHERE patient_id = ?", (patient_id,)
            ).fetchone()
            if not row:
                raise ApiError(404, "患者不存在")
            return dict(row)
        if role == "patient" and self.user.get("patient_id") == patient_id:
            row = self.conn.execute(
                "SELECT * FROM patient WHERE patient_id = ?", (patient_id,)
            ).fetchone()
            if not row:
                raise ApiError(404, "患者不存在")
            return dict(row)
        raise ApiError(403, "无权访问该患者的临床数据")

    def _require_patient_profile(self, patient_id: int) -> dict:
        row = self.conn.execute(
            "SELECT * FROM patient WHERE patient_id = ?", (patient_id,)
        ).fetchone()
        if not row:
            raise ApiError(404, "患者不存在")
        if self.user["role"] == "patient" and self.user.get("patient_id") != patient_id:
            raise ApiError(403, "患者账号只能查看本人档案")
        return dict(row)

    def _query_int(self, key: str, default: int | None = None) -> int | None:
        values = self.query.get(key)
        if not values:
            return default
        try:
            return int(values[0])
        except (TypeError, ValueError):
            return default

    # ------------------------------------------------------------- 仪表盘分析
    def dashboard(self) -> Response:
        if not self.user:
            raise ApiError(401, "请先登录")
        role = self.user["role"]
        if role == "receptionist":
            return self.operations_dashboard()

        days = self._query_int("days", 30) or 30
        if days not in DAYS_OPTIONS:
            days = 30
        patient_id = self._query_int("patient_id")
        if role == "patient":
            patient_id = self.user.get("patient_id")
        if patient_id is not None:
            self._require_clinical(patient_id)

        end = _today()
        start = end - timedelta(days=days - 1)
        prev_end = start - timedelta(days=1)
        prev_start = prev_end - timedelta(days=days - 1)
        return Response(200, self._clinical_dashboard(
            days, start, end, prev_start, prev_end, patient_id
        ))

    def _glucose_stats(self, start: date, end: date, patient_id: int | None) -> dict:
        params: list[Any] = [f"{start.isoformat()}T00:00:00", f"{(end + timedelta(days=1)).isoformat()}T00:00:00"]
        patient_sql = ""
        if patient_id is not None:
            patient_sql = " AND patient_id = ?"
            params.append(patient_id)
        row = self.conn.execute(
            f"""SELECT COUNT(*) AS total,
                       AVG(value_mmol) AS avg_value,
                       COALESCE(SUM(CASE WHEN value_mmol < {LOW} THEN 1 ELSE 0 END), 0) AS low,
                       COALESCE(SUM(CASE WHEN value_mmol > {HIGH} THEN 1 ELSE 0 END), 0) AS high,
                       COALESCE(SUM(CASE WHEN value_mmol BETWEEN {LOW} AND {HIGH} THEN 1 ELSE 0 END), 0) AS target,
                       COUNT(DISTINCT patient_id) AS active_patients
                FROM glucose_reading
                WHERE reading_datetime >= ? AND reading_datetime < ?{patient_sql}""",
            params,
        ).fetchone()
        total = row["total"] or 0
        return {
            "total": total,
            "avg_value": round(row["avg_value"], 2) if row["avg_value"] is not None else None,
            "low": row["low"] or 0,
            "high": row["high"] or 0,
            "target": row["target"] or 0,
            "target_rate": round((row["target"] / total) * 100, 1) if total else None,
            "active_patients": row["active_patients"] or 0,
        }

    def _clinical_dashboard(
        self, days: int, start: date, end: date,
        prev_start: date, prev_end: date, patient_id: int | None,
    ) -> dict:
        assert self.conn is not None
        current = self._glucose_stats(start, end, patient_id)
        previous = self._glucose_stats(prev_start, prev_end, patient_id)

        trend_params: list[Any] = [
            f"{start.isoformat()}T00:00:00",
            f"{(end + timedelta(days=1)).isoformat()}T00:00:00",
        ]
        trend_patient = ""
        if patient_id is not None:
            trend_patient = " AND patient_id = ?"
            trend_params.append(patient_id)
        trend_rows = self.conn.execute(
            f"""SELECT substr(reading_datetime, 1, 10) AS date,
                       ROUND(AVG(value_mmol), 2) AS avg_value,
                       ROUND(MIN(value_mmol), 1) AS min_value,
                       ROUND(MAX(value_mmol), 1) AS max_value,
                       COUNT(*) AS count,
                       COALESCE(SUM(CASE WHEN value_mmol < {LOW} THEN 1 ELSE 0 END), 0) AS low,
                       COALESCE(SUM(CASE WHEN value_mmol > {HIGH} THEN 1 ELSE 0 END), 0) AS high
                FROM glucose_reading
                WHERE reading_datetime >= ? AND reading_datetime < ?{trend_patient}
                GROUP BY substr(reading_datetime, 1, 10)
                ORDER BY date""",
            trend_params,
        ).fetchall()

        insulin_params: list[Any] = [
            f"{start.isoformat()}T00:00:00",
            f"{(end + timedelta(days=1)).isoformat()}T00:00:00",
        ]
        insulin_patient = ""
        if patient_id is not None:
            insulin_patient = " AND patient_id = ?"
            insulin_params.append(patient_id)
        insulin_rows = self.conn.execute(
            f"""SELECT substr(reading_datetime, 1, 10) AS date,
                       COUNT(*) AS count,
                       ROUND(SUM(units), 1) AS units
                FROM insulin_injection
                WHERE reading_datetime >= ? AND reading_datetime < ?{insulin_patient}
                GROUP BY substr(reading_datetime, 1, 10)
                ORDER BY date""",
            insulin_params,
        ).fetchall()

        nutrition_params: list[Any] = [start.isoformat(), end.isoformat()]
        nutrition_patient = ""
        if patient_id is not None:
            nutrition_patient = " AND patient_id = ?"
            nutrition_params.append(patient_id)
        nutrition = self.conn.execute(
            f"""SELECT COUNT(*) AS record_count,
                       ROUND(AVG(total_calories), 0) AS avg_calories,
                       ROUND(AVG(fat_ratio), 1) AS fat_ratio,
                       ROUND(AVG(protein_ratio), 1) AS protein_ratio,
                       ROUND(AVG(carb_ratio), 1) AS carb_ratio
                FROM nutrition_record
                WHERE record_date >= ? AND record_date <= ?{nutrition_patient}""",
            nutrition_params,
        ).fetchone()

        appointment_params: list[Any] = [start.isoformat(), end.isoformat()]
        appointment_patient = ""
        if patient_id is not None:
            appointment_patient = " AND a.patient_id = ?"
            appointment_params.append(patient_id)
        appt_stats = self.conn.execute(
            f"""SELECT COUNT(*) AS total,
                       COALESCE(SUM(CASE WHEN status = 'arrived' THEN 1 ELSE 0 END), 0) AS arrived,
                       COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled,
                       COALESCE(SUM(CASE WHEN status = 'scheduled' THEN 1 ELSE 0 END), 0) AS scheduled,
                       COALESCE(SUM(CASE WHEN status = 'rescheduled' THEN 1 ELSE 0 END), 0) AS rescheduled
                FROM appointment a
                WHERE appointment_date >= ? AND appointment_date <= ?{appointment_patient}""",
            appointment_params,
        ).fetchone()

        alert_params: list[Any] = [
            f"{start.isoformat()}T00:00:00",
            f"{(end + timedelta(days=1)).isoformat()}T00:00:00",
        ]
        alert_patient = ""
        if patient_id is not None:
            alert_patient = " AND g.patient_id = ?"
            alert_params.append(patient_id)
        alert_rows = self.conn.execute(
            f"""SELECT g.patient_id, g.reading_datetime, g.value_mmol, g.note,
                       p.full_name AS patient_name
                FROM glucose_reading g JOIN patient p ON p.patient_id = g.patient_id
                WHERE g.reading_datetime >= ? AND g.reading_datetime < ?
                  AND (g.value_mmol < {LOW} OR g.value_mmol > {HIGH}){alert_patient}
                ORDER BY g.reading_datetime DESC
                LIMIT 6""",
            alert_params,
        ).fetchall()
        alerts = []
        for alert in alert_rows:
            item = dict(alert)
            item["status"] = _reading_status(item["value_mmol"])
            alerts.append(item)

        appt_params: list[Any] = [start.isoformat(), end.isoformat()]
        appt_patient = ""
        if patient_id is not None:
            appt_patient = " AND a.patient_id = ?"
            appt_params.append(patient_id)
        recent_appointments = self.conn.execute(
            f"""SELECT a.appointment_id, a.patient_id, a.employee_id, a.center_id,
                       a.room_number, a.appointment_date, a.appointment_time, a.status,
                       a.party_size, a.clinical_note,
                       p.full_name AS patient_name, c.full_name AS cde_name,
                       ce.center_name, r.edu_resource_type
                FROM appointment a
                JOIN patient p ON p.patient_id = a.patient_id
                JOIN cde c ON c.employee_id = a.employee_id
                JOIN center ce ON ce.center_id = a.center_id
                JOIN room r ON r.center_id = a.center_id AND r.room_number = a.room_number
                WHERE a.appointment_date >= ? AND a.appointment_date <= ?{appt_patient}
                ORDER BY a.appointment_date DESC, a.appointment_time DESC
                LIMIT 6""",
            appt_params,
        ).fetchall()

        selected_patient = None
        if patient_id is not None:
            selected_patient = _as_dict(self.conn.execute(
                "SELECT patient_id, full_name, diabetes_type FROM patient WHERE patient_id = ?",
                (patient_id,),
            ).fetchone())

        target_delta = None
        if current["target_rate"] is not None and previous["target_rate"] is not None:
            target_delta = round(current["target_rate"] - previous["target_rate"], 1)
        avg_delta = None
        if current["avg_value"] is not None and previous["avg_value"] is not None:
            avg_delta = round(current["avg_value"] - previous["avg_value"], 2)

        return {
            "mode": "clinical",
            "days": days,
            "start": start.isoformat(),
            "end": end.isoformat(),
            "selected_patient": selected_patient,
            "thresholds": {"low": LOW, "high": HIGH},
            "kpis": {
                "target_rate": current["target_rate"],
                "target_delta": target_delta,
                "avg_value": current["avg_value"],
                "avg_delta": avg_delta,
                "abnormal": current["low"] + current["high"],
                "total_readings": current["total"],
                "active_patients": current["active_patients"],
                "arrived_appointments": appt_stats["arrived"],
            },
            "range_breakdown": {
                "low": current["low"],
                "target": current["target"],
                "high": current["high"],
            },
            "glucose_trend": [dict(r) for r in trend_rows],
            "insulin_daily": [dict(r) for r in insulin_rows],
            "nutrition": dict(nutrition),
            "appointment_stats": dict(appt_stats),
            "alerts": alerts,
            "recent_appointments": [dict(r) for r in recent_appointments],
        }

    def operations_dashboard(self) -> Response:
        assert self.conn is not None
        days = self._query_int("days", 30) or 30
        if days not in DAYS_OPTIONS:
            days = 30
        end = _today()
        start = end - timedelta(days=days - 1)

        appt = self.conn.execute(
            """SELECT COUNT(*) AS total,
                      COALESCE(SUM(CASE WHEN status = 'arrived' THEN 1 ELSE 0 END), 0) AS arrived,
                      COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled,
                      COALESCE(SUM(CASE WHEN status = 'scheduled' THEN 1 ELSE 0 END), 0) AS scheduled,
                      COALESCE(SUM(CASE WHEN status = 'rescheduled' THEN 1 ELSE 0 END), 0) AS rescheduled
               FROM appointment
               WHERE appointment_date >= ? AND appointment_date <= ?""",
            (start.isoformat(), end.isoformat()),
        ).fetchone()
        new_patients = self.conn.execute(
            "SELECT COUNT(*) FROM patient WHERE date(created_at) >= ? AND date(created_at) <= ?",
            (start.isoformat(), end.isoformat()),
        ).fetchone()[0]

        trend = self.conn.execute(
            """SELECT appointment_date AS date, COUNT(*) AS count,
                      COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled
               FROM appointment
               WHERE appointment_date >= ? AND appointment_date <= ?
               GROUP BY appointment_date ORDER BY appointment_date""",
            (start.isoformat(), end.isoformat()),
        ).fetchall()

        appointments = self.conn.execute(
            """SELECT a.appointment_id, a.patient_id, a.employee_id, a.center_id,
                      a.room_number, a.appointment_date, a.appointment_time, a.status,
                      a.party_size, a.clinical_note,
                      p.full_name AS patient_name, c.full_name AS cde_name,
                      ce.center_name, r.edu_resource_type
               FROM appointment a
               JOIN patient p ON p.patient_id = a.patient_id
               JOIN cde c ON c.employee_id = a.employee_id
               JOIN center ce ON ce.center_id = a.center_id
               JOIN room r ON r.center_id = a.center_id AND r.room_number = a.room_number
               WHERE a.appointment_date >= ? AND a.appointment_date <= ?
               ORDER BY a.appointment_date ASC, a.appointment_time ASC
               LIMIT 12""",
            (start.isoformat(), end.isoformat()),
        ).fetchall()

        recent_patients = self.conn.execute(
            """SELECT patient_id, full_name, diabetes_type, phone_number, created_at
               FROM patient
               WHERE date(created_at) >= ? AND date(created_at) <= ?
               ORDER BY created_at DESC LIMIT 6""",
            (start.isoformat(), end.isoformat()),
        ).fetchall()

        return Response(200, {
            "mode": "operations",
            "days": days,
            "start": start.isoformat(),
            "end": end.isoformat(),
            "kpis": {
                "appointments": appt["total"],
                "arrived": appt["arrived"],
                "cancelled": appt["cancelled"],
                "scheduled": appt["scheduled"],
                "new_patients": new_patients,
            },
            "appointment_stats": dict(appt),
            "appointment_trend": [dict(r) for r in trend],
            "appointments": [dict(r) for r in appointments],
            "recent_patients": [dict(r) for r in recent_patients],
        })

    # ------------------------------------------------------------------ 患者
    def _patient_query(self, clinical: bool) -> str:
        extra = ""
        if clinical:
            extra = """,
                (SELECT value_mmol FROM glucose_reading g
                 WHERE g.patient_id = p.patient_id
                 ORDER BY reading_datetime DESC LIMIT 1) AS latest_glucose,
                (SELECT reading_datetime FROM glucose_reading g
                 WHERE g.patient_id = p.patient_id
                 ORDER BY reading_datetime DESC LIMIT 1) AS latest_reading_at,
                (SELECT COUNT(*) FROM patient_complication pc
                 WHERE pc.patient_id = p.patient_id) AS complication_count"""
        return f"""SELECT p.*,
                       (SELECT COUNT(*) FROM appointment a
                        WHERE a.patient_id = p.patient_id) AS appointment_count,
                       (SELECT MIN(appointment_date) FROM appointment a
                        WHERE a.patient_id = p.patient_id
                          AND appointment_date >= date('now', 'localtime')
                          AND status <> 'cancelled') AS next_appointment{extra}
                FROM patient p"""

    def list_patients(self) -> Response:
        assert self.conn is not None
        role = self.user["role"]
        if role == "patient":
            row = self.conn.execute(
                self._patient_query(True) + " WHERE p.patient_id = ?",
                (self.user.get("patient_id"),),
            ).fetchone()
            items = []
            if row:
                item = dict(row)
                item["age"] = _age(item.get("birth_date"))
                items.append(item)
            return Response(200, {"patients": items})

        clinical = role in ("admin", "cde")
        q = (self.query.get("q", [""])[0] or "").strip()
        params: list[Any] = []
        where = ""
        if q:
            like = f"%{q}%"
            where = """ WHERE p.full_name LIKE ? OR p.phone_number LIKE ?
                        OR COALESCE(p.email, '') LIKE ? OR CAST(p.patient_id AS TEXT) = ?"""
            params.extend([like, like, like, q])
        rows = self.conn.execute(
            self._patient_query(clinical) + where + " ORDER BY p.full_name COLLATE NOCASE",
            params,
        ).fetchall()
        items = []
        for row in rows:
            item = dict(row)
            item["age"] = _age(item.get("birth_date"))
            if not clinical:
                item.pop("latest_glucose", None)
                item.pop("latest_reading_at", None)
                item.pop("complication_count", None)
            items.append(item)
        return Response(200, {"patients": items})

    def _patient_values(self, data: dict, existing: dict | None = None) -> dict:
        errors: dict[str, str] = {}
        values = {
            "full_name": _text_field(data, "full_name", "患者全名", errors, maximum=80),
            "mailing_address": _text_field(data, "mailing_address", "邮寄地址", errors, maximum=200),
            "phone_number": _text_field(data, "phone_number", "电话号码", errors, maximum=30),
            "email": _email_field(data, "email", "电子邮箱", errors),
            "birth_date": _date_field(data, "birth_date", "出生日期", errors),
            "diagnosis_date": _date_field(data, "diagnosis_date", "确诊日期", errors),
            "diabetes_type": data.get("diabetes_type"),
        }
        if values["diabetes_type"] not in DIABETES_TYPES:
            errors["diabetes_type"] = "请选择有效的糖尿病类型"
        if errors:
            raise ApiError(422, "请检查患者信息", errors)
        if values["birth_date"] and values["diagnosis_date"]:
            if date.fromisoformat(values["diagnosis_date"]) < date.fromisoformat(values["birth_date"]):
                raise ApiError(422, "确诊日期不能早于出生日期", {
                    "diagnosis_date": "确诊日期不能早于出生日期"
                })
        return values

    def create_patient(self) -> Response:
        self._require_roles("admin", "cde", "receptionist")
        values = self._patient_values(self.body)
        cur = self.conn.execute(
            """INSERT INTO patient
               (full_name, mailing_address, phone_number, email, birth_date,
                diagnosis_date, diabetes_type)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (
                values["full_name"], values["mailing_address"], values["phone_number"],
                values["email"], values["birth_date"], values["diagnosis_date"],
                values["diabetes_type"],
            ),
        )
        self.conn.commit()
        patient = _as_dict(self.conn.execute(
            "SELECT * FROM patient WHERE patient_id = ?", (cur.lastrowid,)
        ).fetchone())
        if patient:
            patient["age"] = _age(patient["birth_date"])
        return Response(201, {"patient": patient})

    def get_patient(self, patient_id: int) -> Response:
        patient = self._require_patient_profile(patient_id)
        assert self.conn is not None
        role = self.user["role"]
        clinical = role in ("admin", "cde") or (
            role == "patient" and self.user.get("patient_id") == patient_id
        )
        patient["age"] = _age(patient["birth_date"])
        payload: dict[str, Any] = {
            "patient": patient,
            "can_view_clinical": clinical,
            "complications": [],
            "latest_readings": [],
            "stats": None,
        }
        if clinical:
            comps = self.conn.execute(
                """SELECT pc.complication_id, co.name, pc.onset_date, pc.note
                   FROM patient_complication pc
                   JOIN complication co ON co.complication_id = pc.complication_id
                   WHERE pc.patient_id = ? ORDER BY co.name""",
                (patient_id,),
            ).fetchall()
            payload["complications"] = [dict(r) for r in comps]
            latest = self.conn.execute(
                """SELECT reading_datetime, value_mmol, note
                   FROM glucose_reading WHERE patient_id = ?
                   ORDER BY reading_datetime DESC LIMIT 5""",
                (patient_id,),
            ).fetchall()
            readings = []
            for row in latest:
                item = dict(row)
                item["status"] = _reading_status(item["value_mmol"])
                readings.append(item)
            payload["latest_readings"] = readings
            stats = self.conn.execute(
                """SELECT COUNT(*) AS reading_count,
                          AVG(value_mmol) AS avg_value,
                          SUM(CASE WHEN value_mmol BETWEEN 3.9 AND 10 THEN 1 ELSE 0 END) AS target,
                          COUNT(DISTINCT substr(reading_datetime, 1, 10)) AS days
                   FROM glucose_reading WHERE patient_id = ?""",
                (patient_id,),
            ).fetchone()
            payload["stats"] = {
                "reading_count": stats["reading_count"] or 0,
                "avg_value": round(stats["avg_value"], 2) if stats["avg_value"] is not None else None,
                "days": stats["days"] or 0,
            }
        return Response(200, payload)

    def update_patient(self, patient_id: int) -> Response:
        self._require_roles("admin", "cde", "receptionist")
        self._require_patient_profile(patient_id)
        values = self._patient_values(self.body)
        self.conn.execute(
            """UPDATE patient SET full_name = ?, mailing_address = ?, phone_number = ?,
                                  email = ?, birth_date = ?, diagnosis_date = ?, diabetes_type = ?
               WHERE patient_id = ?""",
            (
                values["full_name"], values["mailing_address"], values["phone_number"],
                values["email"], values["birth_date"], values["diagnosis_date"],
                values["diabetes_type"], patient_id,
            ),
        )
        self.conn.commit()
        patient = _as_dict(self.conn.execute(
            "SELECT * FROM patient WHERE patient_id = ?", (patient_id,)
        ).fetchone())
        if patient:
            patient["age"] = _age(patient["birth_date"])
        return Response(200, {"patient": patient})

    def delete_patient(self, patient_id: int) -> Response:
        self._require_roles("admin")
        self._require_patient_profile(patient_id)
        self.conn.execute("DELETE FROM patient WHERE patient_id = ?", (patient_id,))
        self.conn.commit()
        return Response(200, {"ok": True})

    # ------------------------------------------------------------------ 血糖
    def _readings_for(self, patient_id: int, limit: int = 600) -> list[dict]:
        assert self.conn is not None
        days = self._query_int("days")
        params: list[Any] = [patient_id]
        date_sql = ""
        if days and days in DAYS_OPTIONS:
            start = _today() - timedelta(days=days - 1)
            date_sql = " AND reading_datetime >= ?"
            params.append(f"{start.isoformat()}T00:00:00")
        params.append(limit)
        rows = self.conn.execute(
            f"""SELECT reading_datetime, value_mmol, note
                FROM glucose_reading
                WHERE patient_id = ?{date_sql}
                ORDER BY reading_datetime DESC LIMIT ?""",
            params,
        ).fetchall()
        items = []
        for row in rows:
            item = dict(row)
            item["status"] = _reading_status(item["value_mmol"])
            items.append(item)
        return items

    def list_readings(self, patient_id: int) -> Response:
        self._require_clinical(patient_id)
        return Response(200, {
            "readings": self._readings_for(patient_id),
            "thresholds": {"low": LOW, "high": HIGH},
        })

    def create_reading(self, patient_id: int) -> Response:
        self._require_clinical(patient_id)
        errors: dict[str, str] = {}
        raw_dt = self.body.get("reading_datetime")
        parsed_dt: datetime | None = None
        if not isinstance(raw_dt, str) or not raw_dt.strip():
            errors["reading_datetime"] = "请填写检测日期时间"
        else:
            try:
                parsed_dt = datetime.fromisoformat(raw_dt.strip()).replace(microsecond=0)
            except ValueError:
                errors["reading_datetime"] = "检测日期时间格式不正确"
            else:
                if parsed_dt > _now() + timedelta(minutes=5):
                    errors["reading_datetime"] = "检测时间不能晚于当前时间"
        value = _float_field(self.body, "value_mmol", "血糖值", errors, minimum=1.0, maximum=40.0)
        note = _text_field(self.body, "note", "备注", errors, required=False, maximum=500)
        if errors:
            raise ApiError(422, "请检查血糖读数", errors)
        assert parsed_dt is not None and value is not None and self.conn is not None
        dt_text = _iso_dt(parsed_dt)
        exists = self.conn.execute(
            "SELECT 1 FROM glucose_reading WHERE patient_id = ? AND reading_datetime = ?",
            (patient_id, dt_text),
        ).fetchone()
        if exists:
            raise ApiError(409, "该患者在同一时刻已有血糖读数", {
                "reading_datetime": "该时刻已有读数"
            })
        self.conn.execute(
            """INSERT INTO glucose_reading (patient_id, reading_datetime, value_mmol, note)
               VALUES (?, ?, ?, ?)""",
            (patient_id, dt_text, value, note),
        )
        self.conn.commit()
        item = {
            "reading_datetime": dt_text,
            "value_mmol": value,
            "note": note,
            "status": _reading_status(value),
        }
        return Response(201, {"reading": item})

    def update_reading_note(self, patient_id: int) -> Response:
        self._require_roles("admin", "cde")
        self._require_clinical(patient_id)
        errors: dict[str, str] = {}
        raw_dt = self.body.get("reading_datetime")
        note = _text_field(self.body, "note", "备注", errors, required=False, maximum=500)
        if not isinstance(raw_dt, str) or not raw_dt:
            errors["reading_datetime"] = "缺少读数时间"
        if errors:
            raise ApiError(422, "请检查备注内容", errors)
        assert self.conn is not None and isinstance(raw_dt, str)
        try:
            dt_text = _iso_dt(datetime.fromisoformat(raw_dt).replace(microsecond=0))
        except ValueError:
            raise ApiError(422, "读数时间格式不正确", {"reading_datetime": "格式不正确"})
        cur = self.conn.execute(
            "UPDATE glucose_reading SET note = ? WHERE patient_id = ? AND reading_datetime = ?",
            (note, patient_id, dt_text),
        )
        if cur.rowcount == 0:
            raise ApiError(404, "血糖读数不存在")
        self.conn.commit()
        return Response(200, {"ok": True, "note": note})

    # ------------------------------------------------------------------ 营养
    def list_nutrition(self, patient_id: int) -> Response:
        self._require_clinical(patient_id)
        assert self.conn is not None
        rows = self.conn.execute(
            """SELECT nutrition_record_id, record_date, meal_count, total_calories,
                      fat_ratio, protein_ratio, carb_ratio
               FROM nutrition_record WHERE patient_id = ?
               ORDER BY record_date DESC""",
            (patient_id,),
        ).fetchall()
        return Response(200, {"records": [dict(r) for r in rows]})

    def _nutrition_values(self, data: dict) -> dict:
        errors: dict[str, str] = {}
        record_date = _date_field(data, "record_date", "记录日期", errors)
        meals = _int_field(data, "meal_count", "进餐次数", errors, minimum=1, maximum=10)
        calories = _float_field(
            data, "total_calories", "总热量", errors, minimum=1, maximum=10000
        )
        fat = _float_field(data, "fat_ratio", "脂肪比例", errors, minimum=0, maximum=100)
        protein = _float_field(
            data, "protein_ratio", "蛋白质比例", errors, minimum=0, maximum=100
        )
        carb = _float_field(data, "carb_ratio", "碳水化合物比例", errors, minimum=0, maximum=100)
        if fat is not None and protein is not None and carb is not None:
            total = fat + protein + carb
            if abs(total - 100) > 0.11:
                message = f"三项比例之和应为 100%（当前 {total:.1f}%）"
                errors["fat_ratio"] = message
                errors["protein_ratio"] = message
                errors["carb_ratio"] = message
        if errors:
            raise ApiError(422, "请检查营养记录", errors)
        return {
            "record_date": record_date,
            "meal_count": meals,
            "total_calories": round(calories, 1),  # type: ignore[arg-type]
            "fat_ratio": round(fat, 1),  # type: ignore[arg-type]
            "protein_ratio": round(protein, 1),  # type: ignore[arg-type]
            "carb_ratio": round(carb, 1),  # type: ignore[arg-type]
        }

    def create_nutrition(self, patient_id: int) -> Response:
        self._require_clinical(patient_id)
        values = self._nutrition_values(self.body)
        assert self.conn is not None
        exists = self.conn.execute(
            "SELECT 1 FROM nutrition_record WHERE patient_id = ? AND record_date = ?",
            (patient_id, values["record_date"]),
        ).fetchone()
        if exists:
            raise ApiError(409, "该日期已有营养记录，可直接编辑原记录", {
                "record_date": "该日期已有记录"
            })
        cur = self.conn.execute(
            """INSERT INTO nutrition_record
               (patient_id, record_date, meal_count, total_calories,
                fat_ratio, protein_ratio, carb_ratio)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (
                patient_id, values["record_date"], values["meal_count"],
                values["total_calories"], values["fat_ratio"],
                values["protein_ratio"], values["carb_ratio"],
            ),
        )
        self.conn.commit()
        row = self.conn.execute(
            "SELECT * FROM nutrition_record WHERE nutrition_record_id = ?", (cur.lastrowid,)
        ).fetchone()
        return Response(201, {"record": dict(row)})

    def update_nutrition(self, patient_id: int, nutrition_id: int) -> Response:
        self._require_clinical(patient_id)
        assert self.conn is not None
        row = self.conn.execute(
            "SELECT * FROM nutrition_record WHERE nutrition_record_id = ? AND patient_id = ?",
            (nutrition_id, patient_id),
        ).fetchone()
        if not row:
            raise ApiError(404, "营养记录不存在")
        values = self._nutrition_values(self.body)
        duplicate = self.conn.execute(
            """SELECT 1 FROM nutrition_record
               WHERE patient_id = ? AND record_date = ? AND nutrition_record_id <> ?""",
            (patient_id, values["record_date"], nutrition_id),
        ).fetchone()
        if duplicate:
            raise ApiError(409, "该日期已有另一条营养记录", {"record_date": "该日期已有记录"})
        self.conn.execute(
            """UPDATE nutrition_record
               SET record_date = ?, meal_count = ?, total_calories = ?,
                   fat_ratio = ?, protein_ratio = ?, carb_ratio = ?
               WHERE nutrition_record_id = ?""",
            (
                values["record_date"], values["meal_count"], values["total_calories"],
                values["fat_ratio"], values["protein_ratio"], values["carb_ratio"],
                nutrition_id,
            ),
        )
        self.conn.commit()
        row = self.conn.execute(
            "SELECT * FROM nutrition_record WHERE nutrition_record_id = ?", (nutrition_id,)
        ).fetchone()
        return Response(200, {"record": dict(row)})

    def delete_nutrition(self, patient_id: int, nutrition_id: int) -> Response:
        self._require_clinical(patient_id)
        assert self.conn is not None
        cur = self.conn.execute(
            "DELETE FROM nutrition_record WHERE nutrition_record_id = ? AND patient_id = ?",
            (nutrition_id, patient_id),
        )
        if cur.rowcount == 0:
            raise ApiError(404, "营养记录不存在")
        self.conn.commit()
        return Response(200, {"ok": True})

    # ------------------------------------------------------------------ 胰岛素
    def list_insulin(self, patient_id: int) -> Response:
        self._require_clinical(patient_id)
        assert self.conn is not None
        rows = self.conn.execute(
            """SELECT i.injection_id, i.reading_datetime, i.injection_type, i.units,
                      g.value_mmol
               FROM insulin_injection i
               JOIN glucose_reading g
                 ON g.patient_id = i.patient_id AND g.reading_datetime = i.reading_datetime
               WHERE i.patient_id = ?
               ORDER BY i.reading_datetime DESC LIMIT 500""",
            (patient_id,),
        ).fetchall()
        return Response(200, {"injections": [dict(r) for r in rows]})

    def create_insulin(self, patient_id: int) -> Response:
        self._require_clinical(patient_id)
        errors: dict[str, str] = {}
        raw_dt = self.body.get("reading_datetime")
        injection_type = self.body.get("injection_type")
        units = _float_field(self.body, "units", "注射单位数", errors, minimum=0.1, maximum=200)
        if not isinstance(raw_dt, str) or not raw_dt.strip():
            errors["reading_datetime"] = "请选择关联的血糖读数"
        if injection_type not in INJECTION_TYPES:
            errors["injection_type"] = "请选择注射类型"
        if errors:
            raise ApiError(422, "请检查胰岛素注射记录", errors)
        assert self.conn is not None and isinstance(raw_dt, str) and units is not None
        try:
            dt_text = _iso_dt(datetime.fromisoformat(raw_dt).replace(microsecond=0))
        except ValueError:
            raise ApiError(422, "读数时间格式不正确", {"reading_datetime": "格式不正确"})
        reading = self.conn.execute(
            "SELECT value_mmol FROM glucose_reading WHERE patient_id = ? AND reading_datetime = ?",
            (patient_id, dt_text),
        ).fetchone()
        if not reading:
            raise ApiError(422, "找不到对应的血糖读数，请先录入血糖", {
                "reading_datetime": "请先录入对应的血糖读数"
            })
        count = self.conn.execute(
            """SELECT COUNT(*) FROM insulin_injection
               WHERE patient_id = ? AND substr(reading_datetime, 1, 10) = ?""",
            (patient_id, dt_text[:10]),
        ).fetchone()[0]
        if count >= 6:
            raise ApiError(422, "该患者当日注射次数已达上限（6 次）", {
                "units": "当日注射次数已达上限"
            })
        exists = self.conn.execute(
            """SELECT 1 FROM insulin_injection
               WHERE patient_id = ? AND reading_datetime = ?""",
            (patient_id, dt_text),
        ).fetchone()
        if exists:
            raise ApiError(409, "该血糖读数已关联一次注射记录", {
                "reading_datetime": "该读数已有注射记录"
            })
        cur = self.conn.execute(
            """INSERT INTO insulin_injection
               (patient_id, reading_datetime, injection_type, units)
               VALUES (?, ?, ?, ?)""",
            (patient_id, dt_text, injection_type, units),
        )
        self.conn.commit()
        row = self.conn.execute(
            """SELECT i.injection_id, i.reading_datetime, i.injection_type, i.units,
                      g.value_mmol
               FROM insulin_injection i JOIN glucose_reading g
                 ON g.patient_id = i.patient_id AND g.reading_datetime = i.reading_datetime
               WHERE i.injection_id = ?""",
            (cur.lastrowid,),
        ).fetchone()
        return Response(201, {"injection": dict(row)})

    def delete_insulin(self, patient_id: int, injection_id: int) -> Response:
        self._require_clinical(patient_id)
        assert self.conn is not None
        cur = self.conn.execute(
            "DELETE FROM insulin_injection WHERE injection_id = ? AND patient_id = ?",
            (injection_id, patient_id),
        )
        if cur.rowcount == 0:
            raise ApiError(404, "注射记录不存在")
        self.conn.commit()
        return Response(200, {"ok": True})

    # ------------------------------------------------------------------ 并发症
    def _complication_rows(self, patient_id: int) -> list[dict]:
        assert self.conn is not None
        rows = self.conn.execute(
            """SELECT pc.complication_id, co.name, pc.onset_date, pc.note
               FROM patient_complication pc
               JOIN complication co ON co.complication_id = pc.complication_id
               WHERE pc.patient_id = ? ORDER BY co.name""",
            (patient_id,),
        ).fetchall()
        return [dict(r) for r in rows]

    def list_patient_complications(self, patient_id: int) -> Response:
        self._require_clinical(patient_id)
        return Response(200, {"complications": self._complication_rows(patient_id)})

    def add_patient_complication(self, patient_id: int) -> Response:
        self._require_roles("admin", "cde")
        self._require_clinical(patient_id)
        assert self.conn is not None
        errors: dict[str, str] = {}
        name = _text_field(self.body, "name", "并发症名称", errors, maximum=80)
        onset_date = _date_field(self.body, "onset_date", "发病日期", errors, required=False)
        note = _text_field(self.body, "note", "备注", errors, required=False, maximum=500)
        if errors:
            raise ApiError(422, "请检查并发症信息", errors)
        assert name is not None
        row = self.conn.execute(
            "SELECT complication_id FROM complication WHERE name = ? COLLATE NOCASE", (name,)
        ).fetchone()
        if row:
            complication_id = row["complication_id"]
        else:
            cur = self.conn.execute("INSERT INTO complication (name) VALUES (?)", (name,))
            complication_id = cur.lastrowid
        exists = self.conn.execute(
            "SELECT 1 FROM patient_complication WHERE patient_id = ? AND complication_id = ?",
            (patient_id, complication_id),
        ).fetchone()
        if exists:
            raise ApiError(409, "该患者已记录此项并发症")
        self.conn.execute(
            """INSERT INTO patient_complication
               (patient_id, complication_id, onset_date, note)
               VALUES (?, ?, ?, ?)""",
            (patient_id, complication_id, onset_date, note),
        )
        self.conn.commit()
        return Response(201, {"complications": self._complication_rows(patient_id)})

    def delete_patient_complication(self, patient_id: int, complication_id: int) -> Response:
        self._require_roles("admin", "cde")
        self._require_clinical(patient_id)
        assert self.conn is not None
        cur = self.conn.execute(
            "DELETE FROM patient_complication WHERE patient_id = ? AND complication_id = ?",
            (patient_id, complication_id),
        )
        if cur.rowcount == 0:
            raise ApiError(404, "并发症记录不存在")
        self.conn.commit()
        return Response(200, {"ok": True})

    # ------------------------------------------------------------------ 数据共享
    def export_patient(self, patient_id: int) -> Response:
        patient = self._require_clinical(patient_id)
        assert self.conn is not None
        readings = self.conn.execute(
            """SELECT reading_datetime, value_mmol, note FROM glucose_reading
               WHERE patient_id = ? ORDER BY reading_datetime""",
            (patient_id,),
        ).fetchall()
        nutrition = self.conn.execute(
            """SELECT record_date, meal_count, total_calories, fat_ratio,
                      protein_ratio, carb_ratio
               FROM nutrition_record WHERE patient_id = ? ORDER BY record_date""",
            (patient_id,),
        ).fetchall()
        insulin = self.conn.execute(
            """SELECT reading_datetime, injection_type, units FROM insulin_injection
               WHERE patient_id = ? ORDER BY reading_datetime""",
            (patient_id,),
        ).fetchall()
        appointments = self.conn.execute(
            """SELECT a.appointment_date, a.appointment_time, a.status, a.party_size,
                      a.clinical_note, c.full_name AS cde_name,
                      ce.center_name, r.edu_resource_type
               FROM appointment a
               JOIN cde c ON c.employee_id = a.employee_id
               JOIN center ce ON ce.center_id = a.center_id
               JOIN room r ON r.center_id = a.center_id AND r.room_number = a.room_number
               WHERE a.patient_id = ? ORDER BY a.appointment_date, a.appointment_time""",
            (patient_id,),
        ).fetchall()
        return Response(200, {
            "schema": "clearbrook-patient-share/v1",
            "generated_at": _iso_dt(_now()),
            "generated_by": self.user["display_name"],
            "patient": patient,
            "glucose_readings": [dict(r) for r in readings],
            "nutrition_records": [dict(r) for r in nutrition],
            "insulin_injections": [dict(r) for r in insulin],
            "complications": self._complication_rows(patient_id),
            "appointments": [dict(r) for r in appointments],
        })

    # ------------------------------------------------------------------ CDE
    def _credential_map(self) -> dict[str, list[dict]]:
        assert self.conn is not None
        rows = self.conn.execute(
            """SELECT cc.employee_id, c.credential_id, c.credential_name
               FROM cde_credential cc JOIN credential c
                 ON c.credential_id = cc.credential_id
               ORDER BY c.credential_id"""
        ).fetchall()
        result: dict[str, list[dict]] = {}
        for row in rows:
            result.setdefault(row["employee_id"], []).append({
                "credential_id": row["credential_id"],
                "credential_name": row["credential_name"],
            })
        return result

    def list_cdes(self) -> Response:
        self._require_roles("admin", "receptionist", "cde")
        assert self.conn is not None
        rows = self.conn.execute(
            """SELECT c.*,
                      (SELECT COUNT(*) FROM appointment a WHERE a.employee_id = c.employee_id)
                          AS appointment_count
               FROM cde c ORDER BY c.full_name COLLATE NOCASE"""
        ).fetchall()
        credentials = self._credential_map()
        items = []
        for row in rows:
            item = dict(row)
            item["credentials"] = credentials.get(item["employee_id"], [])
            items.append(item)
        return Response(200, {"cdes": items})

    def _cde_values(self, data: dict) -> tuple[dict, list[int]]:
        errors: dict[str, str] = {}
        employee_id = str(data.get("employee_id", "")).strip()
        if not EMPLOYEE_RE.match(employee_id):
            errors["employee_id"] = "员工编号应为 9 位数字"
        full_name = _text_field(data, "full_name", "CDE 姓名", errors, maximum=80)
        address = _text_field(data, "mailing_address", "邮寄地址", errors, maximum=200)
        hire_date = _date_field(data, "hire_date", "入职日期", errors)
        work_phone = _text_field(data, "work_phone", "工作电话", errors, maximum=30)
        home_phone = _text_field(data, "home_phone", "家庭电话", errors, maximum=30)
        work_email = _email_field(data, "work_email", "工作邮箱", errors, required=True)
        mobile = _text_field(data, "mobile_phone", "手机号", errors, required=False, maximum=30)
        credential_ids_raw = data.get("credential_ids")
        credential_ids: list[int] = []
        if not isinstance(credential_ids_raw, list) or not credential_ids_raw:
            errors["credential_ids"] = "至少选择一项专业资质"
        else:
            for value in credential_ids_raw:
                try:
                    credential_ids.append(int(value))
                except (TypeError, ValueError):
                    errors["credential_ids"] = "专业资质格式不正确"
                    break
        if errors:
            raise ApiError(422, "请检查 CDE 信息", errors)
        assert self.conn is not None
        placeholders = ",".join("?" for _ in credential_ids)
        found = self.conn.execute(
            f"SELECT credential_id FROM credential WHERE credential_id IN ({placeholders})",
            credential_ids,
        ).fetchall()
        if len(found) != len(set(credential_ids)):
            raise ApiError(422, "包含无效的专业资质", {"credential_ids": "包含无效资质"})
        return {
            "employee_id": employee_id,
            "full_name": full_name,
            "mailing_address": address,
            "hire_date": hire_date,
            "work_phone": work_phone,
            "home_phone": home_phone,
            "work_email": work_email,
            "mobile_phone": mobile,
        }, credential_ids

    def create_cde(self) -> Response:
        self._require_roles("admin")
        values, credential_ids = self._cde_values(self.body)
        assert self.conn is not None
        if self.conn.execute(
            "SELECT 1 FROM cde WHERE employee_id = ?", (values["employee_id"],)
        ).fetchone():
            raise ApiError(409, "该员工编号已存在", {"employee_id": "该员工编号已存在"})
        try:
            with self.conn:
                self.conn.execute(
                    """INSERT INTO cde
                       (employee_id, full_name, mailing_address, hire_date,
                        work_phone, home_phone, work_email, mobile_phone)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        values["employee_id"], values["full_name"], values["mailing_address"],
                        values["hire_date"], values["work_phone"], values["home_phone"],
                        values["work_email"], values["mobile_phone"],
                    ),
                )
                self.conn.executemany(
                    "INSERT INTO cde_credential (employee_id, credential_id) VALUES (?, ?)",
                    [(values["employee_id"], cid) for cid in credential_ids],
                )
        except sqlite3.IntegrityError:
            raise ApiError(409, "员工编号或资质数据冲突", {"employee_id": "员工编号已存在"})
        return Response(201, {"employee_id": values["employee_id"]})

    def update_cde(self, employee_id: str) -> Response:
        self._require_roles("admin")
        assert self.conn is not None
        if not self.conn.execute(
            "SELECT 1 FROM cde WHERE employee_id = ?", (employee_id,)
        ).fetchone():
            raise ApiError(404, "CDE 不存在")
        values, credential_ids = self._cde_values(self.body)
        if values["employee_id"] != employee_id:
            raise ApiError(422, "员工编号不可修改", {"employee_id": "员工编号不可修改"})
        with self.conn:
            self.conn.execute(
                """UPDATE cde SET full_name = ?, mailing_address = ?, hire_date = ?,
                                  work_phone = ?, home_phone = ?, work_email = ?, mobile_phone = ?
                   WHERE employee_id = ?""",
                (
                    values["full_name"], values["mailing_address"], values["hire_date"],
                    values["work_phone"], values["home_phone"], values["work_email"],
                    values["mobile_phone"], employee_id,
                ),
            )
            self.conn.execute(
                "DELETE FROM cde_credential WHERE employee_id = ?", (employee_id,)
            )
            self.conn.executemany(
                "INSERT INTO cde_credential (employee_id, credential_id) VALUES (?, ?)",
                [(employee_id, cid) for cid in credential_ids],
            )
        return Response(200, {"ok": True})

    def delete_cde(self, employee_id: str) -> Response:
        self._require_roles("admin")
        assert self.conn is not None
        count = self.conn.execute(
            "SELECT COUNT(*) FROM appointment WHERE employee_id = ?", (employee_id,)
        ).fetchone()[0]
        if count:
            raise ApiError(409, "该 CDE 仍有关联预约，不能删除")
        cur = self.conn.execute("DELETE FROM cde WHERE employee_id = ?", (employee_id,))
        if cur.rowcount == 0:
            raise ApiError(404, "CDE 不存在")
        self.conn.commit()
        return Response(200, {"ok": True})

    # ------------------------------------------------------------ 中心与诊室
    def list_centers(self) -> Response:
        assert self.conn is not None
        clinical = self.user["role"] in ("admin", "cde")
        rows = self.conn.execute(
            """SELECT c.*,
                      (SELECT COUNT(*) FROM room r WHERE r.center_id = c.center_id) AS room_count,
                      (SELECT COUNT(*) FROM appointment a WHERE a.center_id = c.center_id)
                          AS appointment_count
               FROM center c ORDER BY c.center_id"""
        ).fetchall()
        return Response(200, {"centers": [dict(r) for r in rows], "clinical": clinical})

    def _center_values(self, data: dict) -> dict:
        errors: dict[str, str] = {}
        values = {
            "center_name": _text_field(data, "center_name", "中心名称", errors, maximum=100),
            "mailing_address": _text_field(data, "mailing_address", "邮寄地址", errors, maximum=200),
            "phone_number": _text_field(data, "phone_number", "电话号码", errors, maximum=30),
            "email": _email_field(data, "email", "电子邮箱", errors, required=True),
            "director_name": _text_field(data, "director_name", "中心主任姓名", errors, maximum=80),
        }
        if errors:
            raise ApiError(422, "请检查中心信息", errors)
        return values

    def create_center(self) -> Response:
        self._require_roles("admin")
        values = self._center_values(self.body)
        assert self.conn is not None
        cur = self.conn.execute(
            """INSERT INTO center
               (center_name, mailing_address, phone_number, email, director_name)
               VALUES (?, ?, ?, ?, ?)""",
            (
                values["center_name"], values["mailing_address"], values["phone_number"],
                values["email"], values["director_name"],
            ),
        )
        self.conn.commit()
        return Response(201, {"center_id": cur.lastrowid})

    def update_center(self, center_id: int) -> Response:
        self._require_roles("admin")
        assert self.conn is not None
        if not self.conn.execute(
            "SELECT 1 FROM center WHERE center_id = ?", (center_id,)
        ).fetchone():
            raise ApiError(404, "中心不存在")
        values = self._center_values(self.body)
        self.conn.execute(
            """UPDATE center SET center_name = ?, mailing_address = ?, phone_number = ?,
                                 email = ?, director_name = ? WHERE center_id = ?""",
            (
                values["center_name"], values["mailing_address"], values["phone_number"],
                values["email"], values["director_name"], center_id,
            ),
        )
        self.conn.commit()
        return Response(200, {"ok": True})

    def delete_center(self, center_id: int) -> Response:
        self._require_roles("admin")
        assert self.conn is not None
        appts = self.conn.execute(
            "SELECT COUNT(*) FROM appointment WHERE center_id = ?", (center_id,)
        ).fetchone()[0]
        if appts:
            raise ApiError(409, "该中心仍有关联预约，不能删除")
        cur = self.conn.execute("DELETE FROM center WHERE center_id = ?", (center_id,))
        if cur.rowcount == 0:
            raise ApiError(404, "中心不存在")
        self.conn.commit()
        return Response(200, {"ok": True})

    def list_rooms(self) -> Response:
        assert self.conn is not None
        center_id = self._query_int("center_id")
        params: list[Any] = []
        where = ""
        if center_id is not None:
            where = " WHERE r.center_id = ?"
            params.append(center_id)
        rows = self.conn.execute(
            f"""SELECT r.center_id, r.room_number, r.edu_resource_type, r.seat_count,
                       c.center_name
                FROM room r JOIN center c ON c.center_id = r.center_id{where}
                ORDER BY r.center_id, r.room_number""",
            params,
        ).fetchall()
        return Response(200, {"rooms": [dict(r) for r in rows]})

    def _room_values(self, data: dict, center_id: int | None = None) -> dict:
        errors: dict[str, str] = {}
        if center_id is None:
            center_id = _int_field(data, "center_id", "中心", errors, minimum=1)
        room_number = _int_field(data, "room_number", "房间编号", errors, minimum=1, maximum=9999)
        resource_type = _text_field(data, "edu_resource_type", "教育资源类型", errors, maximum=80)
        seat_count = _int_field(data, "seat_count", "座椅数量", errors, minimum=1, maximum=100)
        if errors:
            raise ApiError(422, "请检查诊室信息", errors)
        assert self.conn is not None
        if not self.conn.execute(
            "SELECT 1 FROM center WHERE center_id = ?", (center_id,)
        ).fetchone():
            raise ApiError(422, "中心不存在", {"center_id": "中心不存在"})
        return {
            "center_id": center_id,
            "room_number": room_number,
            "edu_resource_type": resource_type,
            "seat_count": seat_count,
        }

    def create_room(self) -> Response:
        self._require_roles("admin")
        values = self._room_values(self.body)
        assert self.conn is not None
        if self.conn.execute(
            "SELECT 1 FROM room WHERE center_id = ? AND room_number = ?",
            (values["center_id"], values["room_number"]),
        ).fetchone():
            raise ApiError(409, "该中心已存在相同编号的诊室", {"room_number": "编号已存在"})
        self.conn.execute(
            """INSERT INTO room (center_id, room_number, edu_resource_type, seat_count)
               VALUES (?, ?, ?, ?)""",
            (
                values["center_id"], values["room_number"],
                values["edu_resource_type"], values["seat_count"],
            ),
        )
        self.conn.commit()
        return Response(201, {"ok": True})

    def update_room(self, center_id: int, room_number: int) -> Response:
        self._require_roles("admin")
        assert self.conn is not None
        if not self.conn.execute(
            "SELECT 1 FROM room WHERE center_id = ? AND room_number = ?",
            (center_id, room_number),
        ).fetchone():
            raise ApiError(404, "诊室不存在")
        values = self._room_values(self.body, center_id)
        self.conn.execute(
            """UPDATE room SET edu_resource_type = ?, seat_count = ?
               WHERE center_id = ? AND room_number = ?""",
            (
                values["edu_resource_type"], values["seat_count"], center_id, room_number,
            ),
        )
        self.conn.commit()
        return Response(200, {"ok": True})

    def delete_room(self, center_id: int, room_number: int) -> Response:
        self._require_roles("admin")
        assert self.conn is not None
        count = self.conn.execute(
            """SELECT COUNT(*) FROM appointment
               WHERE center_id = ? AND room_number = ?""",
            (center_id, room_number),
        ).fetchone()[0]
        if count:
            raise ApiError(409, "该诊室仍有关联预约，不能删除")
        cur = self.conn.execute(
            "DELETE FROM room WHERE center_id = ? AND room_number = ?",
            (center_id, room_number),
        )
        if cur.rowcount == 0:
            raise ApiError(404, "诊室不存在")
        self.conn.commit()
        return Response(200, {"ok": True})

    # ------------------------------------------------------------------ 资源
    def list_resources(self) -> Response:
        self._require_roles("admin")
        assert self.conn is not None
        q = (self.query.get("q", [""])[0] or "").strip()
        params: list[Any] = []
        where = ""
        if q:
            like = f"%{q}%"
            where = " WHERE r.asset_tag_id LIKE ? OR r.name LIKE ?"
            params.extend([like, like])
        rows = self.conn.execute(
            f"""SELECT r.*, c.center_name, rm.edu_resource_type
                FROM resource r
                LEFT JOIN center c ON c.center_id = r.center_id
                LEFT JOIN room rm
                  ON rm.center_id = r.center_id AND rm.room_number = r.room_number{where}
                ORDER BY r.asset_tag_id""",
            params,
        ).fetchall()
        return Response(200, {"resources": [dict(r) for r in rows]})

    def _resource_values(self, data: dict) -> dict:
        errors: dict[str, str] = {}
        tag = _text_field(data, "asset_tag_id", "属性标签 ID", errors, maximum=40)
        name = _text_field(data, "name", "资源名称", errors, maximum=120)
        purchase_date = _date_field(data, "purchase_date", "购置日期", errors, required=False)
        note = _text_field(data, "note", "备注", errors, required=False, maximum=500)
        center_id = None
        room_number = None
        raw_center = data.get("center_id")
        raw_room = data.get("room_number")
        if raw_center not in (None, "") or raw_room not in (None, ""):
            center_id = _int_field(data, "center_id", "中心", errors, minimum=1)
            room_number = _int_field(data, "room_number", "诊室", errors, minimum=1)
        if errors:
            raise ApiError(422, "请检查资源信息", errors)
        assert self.conn is not None
        if center_id is not None and room_number is not None:
            if not self.conn.execute(
                "SELECT 1 FROM room WHERE center_id = ? AND room_number = ?",
                (center_id, room_number),
            ).fetchone():
                raise ApiError(422, "所选诊室不存在", {"room_number": "诊室不存在"})
        return {
            "asset_tag_id": tag,
            "name": name,
            "purchase_date": purchase_date,
            "note": note,
            "center_id": center_id,
            "room_number": room_number,
        }

    def create_resource(self) -> Response:
        self._require_roles("admin")
        values = self._resource_values(self.body)
        assert self.conn is not None
        if self.conn.execute(
            "SELECT 1 FROM resource WHERE asset_tag_id = ?", (values["asset_tag_id"],)
        ).fetchone():
            raise ApiError(409, "该属性标签 ID 已存在", {"asset_tag_id": "标签 ID 已存在"})
        self.conn.execute(
            """INSERT INTO resource
               (asset_tag_id, name, purchase_date, note, center_id, room_number)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (
                values["asset_tag_id"], values["name"], values["purchase_date"],
                values["note"], values["center_id"], values["room_number"],
            ),
        )
        self.conn.commit()
        return Response(201, {"asset_tag_id": values["asset_tag_id"]})

    def update_resource(self, asset_tag_id: str) -> Response:
        self._require_roles("admin")
        assert self.conn is not None
        if not self.conn.execute(
            "SELECT 1 FROM resource WHERE asset_tag_id = ?", (asset_tag_id,)
        ).fetchone():
            raise ApiError(404, "资源不存在")
        values = self._resource_values(self.body)
        if values["asset_tag_id"] != asset_tag_id:
            raise ApiError(422, "属性标签 ID 不可修改", {"asset_tag_id": "标签 ID 不可修改"})
        self.conn.execute(
            """UPDATE resource SET name = ?, purchase_date = ?, note = ?,
                                   center_id = ?, room_number = ?
               WHERE asset_tag_id = ?""",
            (
                values["name"], values["purchase_date"], values["note"],
                values["center_id"], values["room_number"], asset_tag_id,
            ),
        )
        self.conn.commit()
        return Response(200, {"ok": True})

    def delete_resource(self, asset_tag_id: str) -> Response:
        self._require_roles("admin")
        assert self.conn is not None
        cur = self.conn.execute(
            "DELETE FROM resource WHERE asset_tag_id = ?", (asset_tag_id,)
        )
        if cur.rowcount == 0:
            raise ApiError(404, "资源不存在")
        self.conn.commit()
        return Response(200, {"ok": True})

    # ------------------------------------------------------------------ 预约
    def _appointment_joined(self, appointment_id: int) -> dict | None:
        assert self.conn is not None
        row = self.conn.execute(
            """SELECT a.appointment_id, a.patient_id, a.employee_id, a.center_id,
                      a.room_number, a.appointment_date, a.appointment_time, a.status,
                      a.party_size, a.clinical_note, a.created_at,
                      p.full_name AS patient_name, p.phone_number AS patient_phone,
                      c.full_name AS cde_name, c.work_email AS cde_email,
                      ce.center_name, r.edu_resource_type, r.seat_count
               FROM appointment a
               JOIN patient p ON p.patient_id = a.patient_id
               JOIN cde c ON c.employee_id = a.employee_id
               JOIN center ce ON ce.center_id = a.center_id
               JOIN room r ON r.center_id = a.center_id AND r.room_number = a.room_number
               WHERE a.appointment_id = ?""",
            (appointment_id,),
        ).fetchone()
        return _as_dict(row)

    def list_appointments(self) -> Response:
        assert self.conn is not None
        role = self.user["role"]
        errors: dict[str, str] = {}
        start_raw = self.query.get("from", [""])[0]
        end_raw = self.query.get("to", [""])[0]
        if start_raw:
            try:
                start = date.fromisoformat(start_raw)
            except ValueError:
                raise ApiError(422, "开始日期格式不正确")
        else:
            start = _today() - timedelta(days=7)
        if end_raw:
            try:
                end = date.fromisoformat(end_raw)
            except ValueError:
                raise ApiError(422, "结束日期格式不正确")
        else:
            end = _today() + timedelta(days=30)
        if end < start:
            raise ApiError(422, "结束日期不能早于开始日期")
        if (end - start).days > 366:
            raise ApiError(422, "查询范围不能超过一年")

        params: list[Any] = [start.isoformat(), end.isoformat()]
        where = " WHERE a.appointment_date >= ? AND a.appointment_date <= ?"
        if role == "cde":
            if not self.user.get("employee_id"):
                raise ApiError(403, "账号未关联 CDE")
            where += " AND a.employee_id = ?"
            params.append(self.user["employee_id"])
        elif role == "patient":
            where += " AND a.patient_id = ?"
            params.append(self.user.get("patient_id"))
        else:
            pid = self._query_int("patient_id")
            if pid is not None:
                where += " AND a.patient_id = ?"
                params.append(pid)

        status = self.query.get("status", [""])[0]
        if status:
            if status not in APPOINTMENT_STATUSES:
                raise ApiError(422, "预约状态不正确")
            where += " AND a.status = ?"
            params.append(status)

        q = (self.query.get("q", [""])[0] or "").strip()
        if q:
            like = f"%{q}%"
            where += " AND (p.full_name LIKE ? OR c.full_name LIKE ? OR ce.center_name LIKE ?)"
            params.extend([like, like, like])

        rows = self.conn.execute(
            f"""SELECT a.appointment_id, a.patient_id, a.employee_id, a.center_id,
                       a.room_number, a.appointment_date, a.appointment_time, a.status,
                       a.party_size, a.clinical_note, a.created_at,
                       p.full_name AS patient_name, p.phone_number AS patient_phone,
                       c.full_name AS cde_name, ce.center_name,
                       r.edu_resource_type, r.seat_count
                FROM appointment a
                JOIN patient p ON p.patient_id = a.patient_id
                JOIN cde c ON c.employee_id = a.employee_id
                JOIN center ce ON ce.center_id = a.center_id
                JOIN room r ON r.center_id = a.center_id AND r.room_number = a.room_number
                {where}
                ORDER BY a.appointment_date, a.appointment_time""",
            params,
        ).fetchall()
        return Response(200, {
            "appointments": [dict(r) for r in rows],
            "from": start.isoformat(),
            "to": end.isoformat(),
        })

    def _check_appointment_conflicts(
        self, patient_id: int, employee_id: str, appointment_date: str,
        appointment_time: str, exclude_id: int | None = None,
    ) -> None:
        assert self.conn is not None
        exclude_sql = ""
        params_tail: list[Any] = []
        if exclude_id is not None:
            exclude_sql = " AND appointment_id <> ?"
            params_tail = [exclude_id]
        room = self.conn.execute(
            f"""SELECT 1 FROM appointment
                WHERE patient_id = ? AND appointment_date = ? AND appointment_time = ?
                  AND status <> 'cancelled'{exclude_sql}""",
            [patient_id, appointment_date, appointment_time, *params_tail],
        ).fetchone()
        if room:
            raise ApiError(409, "该患者在这个时间已有预约", {
                "appointment_time": "患者该时段已有预约"
            })
        cde = self.conn.execute(
            f"""SELECT 1 FROM appointment
                WHERE employee_id = ? AND appointment_date = ? AND appointment_time = ?
                  AND status <> 'cancelled'{exclude_sql}""",
            [employee_id, appointment_date, appointment_time, *params_tail],
        ).fetchone()
        if cde:
            raise ApiError(409, "该 CDE 在这个时间已有预约", {
                "appointment_time": "CDE 该时段已有预约"
            })

    def _choose_room(
        self, center_id: int, appointment_date: str, appointment_time: str,
        party_size: int, requested_room: int | None = None,
        resource_type: str | None = None, exclude_id: int | None = None,
    ) -> dict:
        assert self.conn is not None
        exclude_sql = ""
        params: list[Any] = [center_id, appointment_date, appointment_time]
        if exclude_id is not None:
            exclude_sql = " AND a.appointment_id <> ?"
        if requested_room is not None:
            row = self.conn.execute(
                """SELECT r.* FROM room r
                   WHERE r.center_id = ? AND r.room_number = ?""",
                (center_id, requested_room),
            ).fetchone()
            if not row:
                raise ApiError(422, "所选诊室不存在", {"room_number": "诊室不存在"})
            if row["seat_count"] < party_size:
                raise ApiError(422, "诊室座椅数不足", {
                    "room_number": f"该诊室仅 {row['seat_count']} 个座位"
                })
            clash_params: list[Any] = [
                center_id, requested_room, appointment_date, appointment_time
            ]
            if exclude_id is not None:
                clash_params.append(exclude_id)
            clash = self.conn.execute(
                f"""SELECT 1 FROM appointment a
                    WHERE a.center_id = ? AND a.room_number = ?
                      AND a.appointment_date = ? AND a.appointment_time = ?
                      AND a.status <> 'cancelled'{exclude_sql}""",
                clash_params,
            ).fetchone()
            if clash:
                raise ApiError(409, "该诊室在此时间已被占用", {
                    "room_number": "该诊室已被占用"
                })
            return dict(row)

        resource_sql = ""
        room_params: list[Any] = [center_id, party_size]
        if resource_type:
            resource_sql = " AND r.edu_resource_type = ?"
            room_params.append(resource_type)
        room_params.extend([appointment_date, appointment_time])
        if exclude_id is not None:
            room_params.append(exclude_id)
        row = self.conn.execute(
            f"""SELECT r.* FROM room r
                WHERE r.center_id = ? AND r.seat_count >= ?{resource_sql}
                  AND NOT EXISTS (
                      SELECT 1 FROM appointment a
                      WHERE a.center_id = r.center_id
                        AND a.room_number = r.room_number
                        AND a.appointment_date = ?
                        AND a.appointment_time = ?
                        AND a.status <> 'cancelled'{exclude_sql}
                  )
                ORDER BY r.seat_count ASC, r.room_number ASC LIMIT 1""",
            room_params,
        ).fetchone()
        if not row:
            raise ApiError(409, "该时段没有满足座椅需求的空闲诊室", {
                "appointment_time": "无可用诊室，请更换时间或条件"
            })
        return dict(row)

    def _appointment_values(self, data: dict) -> dict:
        errors: dict[str, str] = {}
        patient_id = _int_field(data, "patient_id", "患者", errors, minimum=1)
        employee_id = str(data.get("employee_id", "")).strip()
        if not EMPLOYEE_RE.match(employee_id):
            errors["employee_id"] = "请选择接诊 CDE"
        center_id = _int_field(data, "center_id", "中心", errors, minimum=1)
        appointment_date = _date_field(
            data, "appointment_date", "预约日期", errors, allow_future=True
        )
        appointment_time = _time_field(data, "appointment_time", "预约时间", errors)
        party_size = _int_field(
            data, "party_size", "就诊人数", errors, minimum=1, maximum=20
        )
        note = _text_field(data, "clinical_note", "临床记录", errors, required=False, maximum=1000)
        if errors:
            raise ApiError(422, "请检查预约信息", errors)
        return {
            "patient_id": patient_id,
            "employee_id": employee_id,
            "center_id": center_id,
            "appointment_date": appointment_date,
            "appointment_time": appointment_time,
            "party_size": party_size,
            "clinical_note": note,
        }

    def create_appointment(self) -> Response:
        self._require_roles("admin", "receptionist")
        values = self._appointment_values(self.body)
        assert self.conn is not None
        if not self.conn.execute(
            "SELECT 1 FROM patient WHERE patient_id = ?", (values["patient_id"],)
        ).fetchone():
            raise ApiError(422, "患者不存在", {"patient_id": "患者不存在"})
        if not self.conn.execute(
            "SELECT 1 FROM cde WHERE employee_id = ?", (values["employee_id"],)
        ).fetchone():
            raise ApiError(422, "CDE 不存在", {"employee_id": "CDE 不存在"})
        if not self.conn.execute(
            "SELECT 1 FROM center WHERE center_id = ?", (values["center_id"],)
        ).fetchone():
            raise ApiError(422, "中心不存在", {"center_id": "中心不存在"})

        scheduled = datetime.combine(
            date.fromisoformat(values["appointment_date"]),
            time.fromisoformat(values["appointment_time"]),
        )
        if scheduled < _now() - timedelta(minutes=1):
            raise ApiError(422, "不能预约过去的时间", {"appointment_date": "请选择未来时间"})

        requested_room = None
        raw_room = self.body.get("room_number")
        if raw_room not in (None, ""):
            requested_room = _int_field(self.body, "room_number", "诊室", {}, minimum=1)
        resource_type = self.body.get("resource_type")
        if resource_type is not None and not isinstance(resource_type, str):
            resource_type = None

        self._check_appointment_conflicts(
            values["patient_id"], values["employee_id"],
            values["appointment_date"], values["appointment_time"],
        )
        room = self._choose_room(
            values["center_id"], values["appointment_date"],
            values["appointment_time"], values["party_size"],
            requested_room=requested_room, resource_type=resource_type,
        )
        cur = self.conn.execute(
            """INSERT INTO appointment
               (patient_id, employee_id, center_id, room_number, appointment_date,
                appointment_time, status, party_size, clinical_note)
               VALUES (?, ?, ?, ?, ?, ?, 'scheduled', ?, ?)""",
            (
                values["patient_id"], values["employee_id"], values["center_id"],
                room["room_number"], values["appointment_date"],
                values["appointment_time"], values["party_size"],
                values["clinical_note"],
            ),
        )
        self.conn.commit()
        created = self._appointment_joined(cur.lastrowid)
        return Response(201, {"appointment": created})

    def reschedule_appointment(self, appointment_id: int) -> Response:
        self._require_roles("admin", "receptionist")
        assert self.conn is not None
        current = self.conn.execute(
            "SELECT * FROM appointment WHERE appointment_id = ?", (appointment_id,)
        ).fetchone()
        if not current:
            raise ApiError(404, "预约不存在")
        if current["status"] == "cancelled":
            raise ApiError(409, "已取消的预约不能改期，请新建预约")
        combined = dict(current)
        combined.update({
            key: self.body.get(key)
            for key in (
                "patient_id", "employee_id", "center_id", "appointment_date",
                "appointment_time", "party_size", "clinical_note"
            )
            if key in self.body
        })
        values = self._appointment_values(combined)
        if not self.conn.execute(
            "SELECT 1 FROM patient WHERE patient_id = ?", (values["patient_id"],)
        ).fetchone():
            raise ApiError(422, "患者不存在", {"patient_id": "患者不存在"})
        if not self.conn.execute(
            "SELECT 1 FROM cde WHERE employee_id = ?", (values["employee_id"],)
        ).fetchone():
            raise ApiError(422, "CDE 不存在", {"employee_id": "CDE 不存在"})
        scheduled = datetime.combine(
            date.fromisoformat(values["appointment_date"]),
            time.fromisoformat(values["appointment_time"]),
        )
        if scheduled < _now() - timedelta(minutes=1):
            raise ApiError(422, "不能改期到过去的时间", {"appointment_date": "请选择未来时间"})

        requested_room = None
        raw_room = self.body.get("room_number")
        if raw_room not in (None, ""):
            requested_room = _int_field(self.body, "room_number", "诊室", {}, minimum=1)
        resource_type = self.body.get("resource_type")
        if resource_type is not None and not isinstance(resource_type, str):
            resource_type = None

        self._check_appointment_conflicts(
            values["patient_id"], values["employee_id"],
            values["appointment_date"], values["appointment_time"],
            exclude_id=appointment_id,
        )
        room = self._choose_room(
            values["center_id"], values["appointment_date"],
            values["appointment_time"], values["party_size"],
            requested_room=requested_room, resource_type=resource_type,
            exclude_id=appointment_id,
        )
        self.conn.execute(
            """UPDATE appointment
               SET patient_id = ?, employee_id = ?, center_id = ?, room_number = ?,
                   appointment_date = ?, appointment_time = ?, status = 'rescheduled',
                   party_size = ?, clinical_note = ?
               WHERE appointment_id = ?""",
            (
                values["patient_id"], values["employee_id"], values["center_id"],
                room["room_number"], values["appointment_date"],
                values["appointment_time"], values["party_size"],
                values["clinical_note"], appointment_id,
            ),
        )
        self.conn.commit()
        return Response(200, {"appointment": self._appointment_joined(appointment_id)})

    def patch_appointment(self, appointment_id: int) -> Response:
        assert self.conn is not None
        current = self.conn.execute(
            "SELECT * FROM appointment WHERE appointment_id = ?", (appointment_id,)
        ).fetchone()
        if not current:
            raise ApiError(404, "预约不存在")
        role = self.user["role"]
        if role == "cde":
            if current["employee_id"] != self.user.get("employee_id"):
                raise ApiError(403, "只能修改本人接诊的预约记录")
            if any(key in self.body for key in ("status", "appointment_date", "room_number")):
                raise ApiError(403, "CDE 只能补充临床记录")
        elif role not in ("admin", "receptionist"):
            raise ApiError(403, "当前账号无权修改预约")

        updates: dict[str, Any] = {}
        if "clinical_note" in self.body:
            errors: dict[str, str] = {}
            updates["clinical_note"] = _text_field(
                self.body, "clinical_note", "临床记录", errors,
                required=False, maximum=1000,
            )
            if errors:
                raise ApiError(422, "请检查临床记录", errors)
        if "status" in self.body and role in ("admin", "receptionist"):
            status = self.body.get("status")
            if status not in APPOINTMENT_STATUSES:
                raise ApiError(422, "预约状态不正确", {"status": "状态不正确"})
            if status != "cancelled" and current["status"] == "cancelled":
                self._check_appointment_conflicts(
                    current["patient_id"], current["employee_id"],
                    current["appointment_date"], current["appointment_time"],
                    exclude_id=appointment_id,
                )
                room_clash = self.conn.execute(
                    """SELECT 1 FROM appointment
                       WHERE center_id = ? AND room_number = ?
                         AND appointment_date = ? AND appointment_time = ?
                         AND status <> 'cancelled' AND appointment_id <> ?""",
                    (
                        current["center_id"], current["room_number"],
                        current["appointment_date"], current["appointment_time"],
                        appointment_id,
                    ),
                ).fetchone()
                if room_clash:
                    raise ApiError(409, "原诊室时段已被占用，请改期")
            updates["status"] = status
        if not updates:
            raise ApiError(422, "没有可更新的字段")
        assignments = ", ".join(f"{key} = ?" for key in updates)
        self.conn.execute(
            f"UPDATE appointment SET {assignments} WHERE appointment_id = ?",
            [*updates.values(), appointment_id],
        )
        self.conn.commit()
        return Response(200, {"appointment": self._appointment_joined(appointment_id)})
