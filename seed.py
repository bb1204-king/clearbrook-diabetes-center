"""可重复、可演示的种子数据。

数据围绕当前日期生成，因此仪表盘不会因为演示库放置过久而变成空白。
"""
from __future__ import annotations

import random
from datetime import date, datetime, time, timedelta

from security import hash_password

DEMO_PASSWORD = "demo1234"

PATIENT_ROWS = [
    # full_name, address, phone, email, birth_date, diagnosis_date, type
    ("张伟", "118 Clearbrook Way, Clearbrook, AB T4T 2A1", "+1 403-555-0182",
     "wei.zhang@example.ca", "1962-04-18", "2015-09-12", "type2"),
    ("艾米丽·卡特", "42 Maple Crescent, Abbotsford, BC V2S 3K6", "+1 604-555-0147",
     "emily.carter@example.ca", "1993-07-02", "2006-11-20", "type1"),
    ("李娜", "907 Riverside Drive, Langley, BC V3A 1N5", "+1 604-555-0166",
     "na.li@example.ca", "1996-12-08", "2026-02-19", "gestational"),
    ("詹姆斯·威尔逊", "315 Cedar Street, Clearbrook, AB T4T 4C8", "+1 403-555-0113",
     "j.wilson@example.ca", "1958-02-25", "2024-06-04", "prediabetes"),
    ("索菲亚·帕特尔", "77 Orchard Lane, Surrey, BC V4N 0P2", "+1 778-555-0139",
     "sofia.patel@example.ca", "1987-05-30", "1999-03-16", "type1"),
    ("陈雨欣", "2205 Bluebell Avenue, Coquitlam, BC V3E 2R4", "+1 778-555-0188",
     "yuxin.chen@example.ca", "1974-10-11", "2018-08-27", "type2"),
    ("迈克尔·布朗", "160 Heritage Road, Clearbrook, AB T4T 1B9", "+1 403-555-0155",
     "michael.brown@example.ca", "1969-08-21", "2011-12-03", "type2"),
    ("阿米娜·侯赛因", "51 Willow Court, Langley, BC V3A 7S2", "+1 604-555-0129",
     "amina.h@example.ca", "1982-03-14", "2020-01-22", "type2"),
    ("大卫·李", "860 Pine Ridge, Clearbrook, AB T4T 3E4", "+1 403-555-0171",
     None, "1951-06-09", "2025-11-08", "prediabetes"),
    ("劳拉·米勒", "33 Aspen Close, Abbotsford, BC V2T 5J8", "+1 604-555-0196",
     "laura.miller@example.ca", "2001-09-27", "2013-04-05", "type1"),
    ("诺亚·史密斯", "709 Fraser Highway, Surrey, BC V4N 6T1", "+1 778-555-0108",
     "noah.smith@example.ca", "1990-01-16", "2023-07-19", "type2"),
    ("王芳", "15 Parkview Place, Clearbrook, AB T4T 2M6", "+1 403-555-0144",
     "fang.wang@example.ca", "1998-11-05", "2026-04-13", "gestational"),
]

CDE_ROWS = [
    ("100000001", "陈晓岚", "28 Brookside Terrace, Clearbrook, AB T4T 2G3",
     "2016-03-14", "+1 403-555-0201", "+1 403-555-0202",
     "xiaolan.chen@clearbrook-diabetes.ca", "+1 403-555-0190"),
    ("100000002", "王立", "305 Riverbend, Abbotsford, BC V2S 5M4",
     "2019-08-01", "+1 604-555-0216", "+1 604-555-0217",
     "li.wang@clearbrook-diabetes.ca", None),
    ("100000003", "周敏", "91 Garden Walk, Langley, BC V3A 4D6",
     "2018-01-22", "+1 604-555-0224", "+1 604-555-0225",
     "min.zhou@clearbrook-diabetes.ca", "+1 604-555-0198"),
    ("100000004", "林嘉怡", "12 Alder Street, Clearbrook, AB T4T 1P8",
     "2021-11-09", "+1 403-555-0235", "+1 403-555-0236",
     "jiayi.lin@clearbrook-diabetes.ca", "+1 403-555-0173"),
]

PATIENT_PROFILES = {
    # patient_id: (target baseline, variability, uses_insulin)
    1: (7.1, 1.1, False),
    2: (8.3, 1.7, True),
    3: (5.9, 0.8, False),
    4: (6.4, 0.7, False),
    5: (9.6, 2.0, True),
    6: (7.8, 1.2, False),
    7: (8.9, 1.6, True),
    8: (7.2, 1.0, True),
}

READING_NOTE_POOL = [
    "餐后散步，数值低于平日",
    "会议延误进餐",
    "感冒，进食量减少",
    "运动量较大",
    "前一晚睡眠不足",
    "原因不明",
    "外出聚餐，摄入偏多",
    "工作压力较大",
]

COMPLICATIONS = [
    ("糖尿病视网膜病变", "Retinopathy"),
    ("周围神经病变", "Peripheral neuropathy"),
    ("糖尿病肾病", "Diabetic nephropathy"),
    ("心血管疾病", "Cardiovascular disease"),
    ("糖尿病足溃疡", "Foot ulcer"),
    ("胃轻瘫", "Gastroparesis"),
]


def _iso(d: date) -> str:
    return d.isoformat()


def _dt(d: date, hour: int, minute: int) -> str:
    return f"{d.isoformat()}T{hour:02d}:{minute:02d}:00"


def seed_data(conn) -> None:
    rng = random.Random(20261019)
    today = date.today()

    # ------------------------------------------------------------------ 中心
    centers = [
        ("Clearbrook 主中心", "118 Clearbrook Way, Clearbrook, AB T4T 2A1",
         "+1 403-555-0100", "hello@clearbrook-diabetes.ca", "Cheryl DeMille", [
             (1, "综合健康教育", 4),
             (2, "一对一咨询", 2),
             (3, "血糖监测示教", 6),
             (4, "胰岛素注射示教", 8),
             (5, "营养与视频教育", 4),
         ]),
        ("Fraser Valley 协作中心", "204 Fraser Highway, Abbotsford, BC V2S 2A9",
         "+1 604-555-0170", "fraser@clearbrook-diabetes.ca", "Megan Thompson", [
             (1, "综合健康教育", 3),
             (2, "血糖监测示教", 5),
             (3, "一对一咨询", 2),
         ]),
        ("Langley 社区中心", "88 Douglas Crescent, Langley, BC V3A 2N7",
         "+1 604-555-0180", "langley@clearbrook-diabetes.ca", "Daniel Park", [
             (1, "营养与视频教育", 4),
             (2, "综合健康教育", 6),
         ]),
    ]
    for name, addr, phone, email, director, rooms in centers:
        cur = conn.execute(
            """INSERT INTO center
               (center_name, mailing_address, phone_number, email, director_name)
               VALUES (?, ?, ?, ?, ?)""",
            (name, addr, phone, email, director),
        )
        center_id = cur.lastrowid
        for number, resource_type, seats in rooms:
            conn.execute(
                """INSERT INTO room
                   (center_id, room_number, edu_resource_type, seat_count)
                   VALUES (?, ?, ?, ?)""",
                (center_id, number, resource_type, seats),
            )

    resources = [
        ("CDC-A-0001", "诊室 1 台式电脑", "2021-04-12", "Windows 11，已安装患者教育软件", 1, 1),
        ("CDC-A-0002", "诊室 1 血糖仪", "2023-02-08", None, 1, 1),
        ("CDC-A-0003", "诊室 2 人体工学座椅", "2019-09-30", "CDE 反映其中一把椅子有轻微吱吱声", 1, 2),
        ("CDC-A-0004", "诊室 3 智能电视", "2022-11-21", "用于播放碳水化合物计数视频", 1, 3),
        ("CDC-A-0005", "诊室 4 胰岛素注射模型", "2024-01-19", None, 1, 4),
        ("CDC-A-0006", "接待区平板电脑", "2022-06-06", "患者登记使用", None, None),
        ("FVR-A-0001", "诊室 1 投影设备", "2020-10-13", None, 2, 1),
        ("FVR-A-0002", "诊室 2 持续血糖监测演示套件", "2024-03-27", "包含 3 个教学传感器", 2, 2),
        ("FVR-A-0003", "咖啡角饮水机", "2018-05-22", "每季度维护", None, None),
        ("LGL-A-0001", "诊室 1 营养食物模型", "2021-08-17", None, 3, 1),
        ("LGL-A-0002", "诊室 2 电话会议设备", "2023-07-04", "用于跨中心病例讨论", 3, 2),
        ("CDC-A-0007", "移动血压监测仪", "2025-02-10", "外借时需在前台登记", None, None),
    ]
    conn.executemany(
        """INSERT INTO resource
           (asset_tag_id, name, purchase_date, note, center_id, room_number)
           VALUES (?, ?, ?, ?, ?, ?)""",
        resources,
    )

    # --------------------------------------------------------------- 资质/CDE
    conn.executemany(
        "INSERT INTO credential (credential_name) VALUES (?)",
        [("护士",), ("营养师",), ("心理咨询师",)],
    )
    for row in CDE_ROWS:
        conn.execute(
            """INSERT INTO cde
               (employee_id, full_name, mailing_address, hire_date,
                work_phone, home_phone, work_email, mobile_phone)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            row,
        )
    cde_credentials = {
        "100000001": [1, 2],
        "100000002": [1],
        "100000003": [2, 3],
        "100000004": [1, 3],
    }
    for employee_id, ids in cde_credentials.items():
        conn.executemany(
            "INSERT INTO cde_credential (employee_id, credential_id) VALUES (?, ?)",
            [(employee_id, cid) for cid in ids],
        )

    # ------------------------------------------------------------------ 患者
    patient_ids = []
    for index, row in enumerate(PATIENT_ROWS):
        created = today - timedelta(days=(len(PATIENT_ROWS) - index) * 6 + 3)
        cur = conn.execute(
            """INSERT INTO patient
               (full_name, mailing_address, phone_number, email, birth_date,
                diagnosis_date, diabetes_type, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (*row, f"{created.isoformat()} 10:15:00"),
        )
        patient_ids.append(cur.lastrowid)

    conn.executemany(
        "INSERT INTO complication (name) VALUES (?)",
        [(name,) for name, _ in COMPLICATIONS],
    )
    complication_ids = {
        row["name"]: row["complication_id"]
        for row in conn.execute("SELECT complication_id, name FROM complication")
    }
    patient_complications = [
        (1, "糖尿病视网膜病变", "2019-05-20", "每年眼科复查，目前稳定"),
        (1, "周围神经病变", "2022-10-03", "足部麻木，建议每日检查足部"),
        (2, "糖尿病肾病", "2021-08-11", None),
        (4, "心血管疾病", "2023-02-14", "已转诊心内科"),
        (5, "周围神经病变", "2020-06-30", "夜间刺痛明显"),
        (6, "糖尿病足溃疡", "2024-12-07", "已于 2025 年 2 月愈合"),
        (7, "糖尿病视网膜病变", "2023-11-19", "轻度非增殖期"),
    ]
    for pid, name, onset, note in patient_complications:
        conn.execute(
            """INSERT INTO patient_complication
               (patient_id, complication_id, onset_date, note)
               VALUES (?, ?, ?, ?)""",
            (pid, complication_ids[name], onset, note),
        )

    # -------------------------------------------------------------- 血糖读数
    readings: dict[int, list[tuple[str, float]]] = {}
    for pid, (baseline, spread, _) in PATIENT_PROFILES.items():
        patient_readings = []
        for offset in range(59, -1, -1):
            day = today - timedelta(days=offset)
            # 每天 3 个时段；部分日子增加午后或睡前读数
            slots = [(7, 25), (12, 20), (18, 10)]
            if (offset + pid) % 5 == 0:
                slots.append((21, 40))
            if (offset + pid) % 9 == 0:
                slots.append((15, 15))
            for hour, minute in slots:
                if day == today and hour > 9:
                    continue
                minute = minute + rng.randint(-5, 5)
                drift = 0.22 * ((offset + pid) % 7 - 3)
                value = rng.gauss(baseline + drift, spread)
                roll = rng.random()
                if roll < 0.075:
                    value += rng.uniform(3.2, 6.0)
                elif roll < 0.12:
                    value -= rng.uniform(1.4, 2.8)
                if offset == 11 and pid in (2, 5):
                    value += 4.5  # 让近期分析里有一条明显异常
                value = round(min(18.6, max(2.6, value)), 1)
                reading_dt = _dt(day, hour, max(0, min(59, minute)))
                note = None
                if value < 3.9 or value > 10.0:
                    if rng.random() < 0.55:
                        note = rng.choice(READING_NOTE_POOL)
                conn.execute(
                    """INSERT INTO glucose_reading
                       (patient_id, reading_datetime, value_mmol, note)
                       VALUES (?, ?, ?, ?)""",
                    (pid, reading_dt, value, note),
                )
                patient_readings.append((reading_dt, value))
        readings[pid] = patient_readings

    # ------------------------------------------------------------ 胰岛素注射
    for pid, (_, _, uses_insulin) in PATIENT_PROFILES.items():
        if not uses_insulin:
            continue
        cutoff = today - timedelta(days=22)
        for reading_dt, _ in readings[pid]:
            reading_day = date.fromisoformat(reading_dt[:10])
            if reading_day < cutoff:
                continue
            hour = int(reading_dt[11:13])
            injection_type = None
            if hour < 10 and rng.random() < 0.82:
                injection_type = "rapid"
            elif 11 <= hour < 16 and rng.random() < 0.72:
                injection_type = "rapid"
            elif 16 <= hour < 20 and rng.random() < 0.48:
                injection_type = "rapid"
            elif hour >= 20 and rng.random() < 0.58:
                injection_type = "basal"
            if injection_type:
                units = (
                    round(rng.uniform(4, 11), 1)
                    if injection_type == "rapid"
                    else round(rng.uniform(9, 20), 1)
                )
                conn.execute(
                    """INSERT INTO insulin_injection
                       (patient_id, reading_datetime, injection_type, units)
                       VALUES (?, ?, ?, ?)""",
                    (pid, reading_dt, injection_type, units),
                )

    # -------------------------------------------------------------- 营养记录
    for pid in (1, 2, 4, 5, 6, 7, 8):
        for offset in range(15, -1, -1):
            day = today - timedelta(days=offset)
            fat = rng.randint(24, 37)
            protein = rng.randint(14, 24)
            carb = 100 - fat - protein
            calories = rng.randint(1450, 2550)
            meals = rng.choice([2, 3, 3, 3, 4])
            conn.execute(
                """INSERT INTO nutrition_record
                   (patient_id, record_date, meal_count, total_calories,
                    fat_ratio, protein_ratio, carb_ratio)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (pid, _iso(day), meals, calories, fat, protein, carb),
            )

    # ------------------------------------------------------------------ 预约
    room_info = {
        (1, 1): ("综合健康教育", 4),
        (1, 2): ("一对一咨询", 2),
        (1, 3): ("血糖监测示教", 6),
        (1, 4): ("胰岛素注射示教", 8),
        (1, 5): ("营养与视频教育", 4),
        (2, 1): ("综合健康教育", 3),
        (2, 2): ("血糖监测示教", 5),
        (2, 3): ("一对一咨询", 2),
        (3, 1): ("营养与视频教育", 4),
        (3, 2): ("综合健康教育", 6),
    }
    slot_plan = [
        (1, 1, time(9, 0)),
        (1, 2, time(10, 30)),
        (1, 3, time(13, 30)),
        (2, 2, time(10, 30)),
        (3, 1, time(15, 0)),
    ]
    clinical_notes = [
        "复核最近两周血糖趋势，调整早餐前速效胰岛素。",
        "讨论连续血糖监测报告，强化夜间低血糖识别。",
        "营养回顾：减少精制碳水，增加膳食纤维。",
        "足部检查正常，建议每日自查并保持皮肤滋润。",
        "妊娠期随访，与产科团队同步饮食计划。",
        None,
        None,
    ]
    cdes = [row[0] for row in CDE_ROWS]
    for offset in range(-21, 15):
        day = today + timedelta(days=offset)
        if day.weekday() >= 5:  # 周末不排常规门诊
            continue
        count = rng.choice([2, 3, 3, 4])
        chosen = rng.sample(range(len(slot_plan)), count)
        used_patients: set[int] = set()
        for slot_index in sorted(chosen):
            center_id, room_number, slot_time = slot_plan[slot_index]
            cap = room_info[(center_id, room_number)][1]
            party_size = rng.randint(1, min(cap, 5))
            pid = rng.choice([p for p in patient_ids if p not in used_patients])
            used_patients.add(pid)
            cde = cdes[slot_index % len(cdes)]
            if offset < 0:
                r = rng.random()
                status = "arrived" if r < 0.76 else ("cancelled" if r < 0.9 else "rescheduled")
            elif offset == 0:
                status = "arrived" if slot_time < datetime.now().time() else "scheduled"
            else:
                r = rng.random()
                status = "cancelled" if r < 0.08 else ("rescheduled" if r < 0.12 else "scheduled")
            note = rng.choice(clinical_notes) if status == "arrived" else None
            conn.execute(
                """INSERT INTO appointment
                   (patient_id, employee_id, center_id, room_number,
                    appointment_date, appointment_time, status, party_size,
                    clinical_note)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    pid,
                    cde,
                    center_id,
                    room_number,
                    _iso(day),
                    slot_time.strftime("%H:%M"),
                    status,
                    party_size,
                    note,
                ),
            )

    # ------------------------------------------------------------------ 账号
    accounts = [
        ("admin", "系统管理员", "admin", None, None),
        ("reception", "接待员 · 周安", "receptionist", None, None),
        ("cde01", "陈晓岚", "cde", "100000001", None),
        ("patient01", "张伟", "patient", None, patient_ids[0]),
    ]
    for username, display_name, role, employee_id, patient_id in accounts:
        salt, digest = hash_password(DEMO_PASSWORD)
        conn.execute(
            """INSERT INTO app_user
               (username, display_name, role, password_salt, password_hash,
                employee_id, patient_id)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (username, display_name, role, salt, digest, employee_id, patient_id),
        )
