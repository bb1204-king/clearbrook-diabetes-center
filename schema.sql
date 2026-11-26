-- Clearbrook 糖尿病中心信息管理系统 · 关系数据库模式
-- SQLite 3.37+ / 启用外键约束

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- 1. 中心、诊室与资产
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS center (
    center_id       INTEGER PRIMARY KEY AUTOINCREMENT,
    center_name     TEXT    NOT NULL,
    mailing_address TEXT    NOT NULL,
    phone_number    TEXT    NOT NULL,
    email           TEXT    NOT NULL,
    director_name   TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS room (
    center_id        INTEGER NOT NULL,
    room_number      INTEGER NOT NULL CHECK (room_number > 0),
    edu_resource_type TEXT   NOT NULL,
    seat_count       INTEGER NOT NULL CHECK (seat_count > 0),
    PRIMARY KEY (center_id, room_number),
    FOREIGN KEY (center_id) REFERENCES center(center_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS resource (
    asset_tag_id TEXT PRIMARY KEY,
    name         TEXT NOT NULL,
    purchase_date TEXT,
    note         TEXT,
    center_id    INTEGER,
    room_number  INTEGER,
    FOREIGN KEY (center_id, room_number)
        REFERENCES room(center_id, room_number) ON DELETE SET NULL
);

-- ---------------------------------------------------------------------------
-- 2. 人员：CDE、专业资质与患者
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS credential (
    credential_id   INTEGER PRIMARY KEY AUTOINCREMENT,
    credential_name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS cde (
    employee_id     TEXT PRIMARY KEY
                    CHECK (length(employee_id) = 9
                           AND employee_id NOT GLOB '*[^0-9]*'),
    full_name       TEXT NOT NULL,
    mailing_address TEXT NOT NULL,
    hire_date       TEXT NOT NULL,
    work_phone      TEXT NOT NULL,
    home_phone      TEXT NOT NULL,
    work_email      TEXT NOT NULL,
    mobile_phone    TEXT
);

CREATE TABLE IF NOT EXISTS cde_credential (
    employee_id   TEXT    NOT NULL,
    credential_id INTEGER NOT NULL,
    PRIMARY KEY (employee_id, credential_id),
    FOREIGN KEY (employee_id)   REFERENCES cde(employee_id)   ON DELETE CASCADE,
    FOREIGN KEY (credential_id) REFERENCES credential(credential_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS patient (
    patient_id      INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name       TEXT NOT NULL,
    mailing_address TEXT NOT NULL,
    phone_number    TEXT NOT NULL,
    email           TEXT,
    birth_date      TEXT NOT NULL,
    diagnosis_date  TEXT NOT NULL,
    diabetes_type   TEXT NOT NULL
                    CHECK (diabetes_type IN ('type1', 'type2', 'gestational', 'prediabetes')),
    created_at      TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS ix_patient_name ON patient(full_name);
CREATE INDEX IF NOT EXISTS ix_patient_type ON patient(diabetes_type);

-- ---------------------------------------------------------------------------
-- 3. 预约（关联患者、CDE、中心与诊室）
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointment (
    appointment_id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id     INTEGER NOT NULL,
    employee_id    TEXT    NOT NULL,
    center_id      INTEGER NOT NULL,
    room_number    INTEGER NOT NULL,
    appointment_date TEXT  NOT NULL,
    appointment_time TEXT  NOT NULL,
    status         TEXT    NOT NULL DEFAULT 'scheduled'
                   CHECK (status IN ('scheduled', 'arrived', 'rescheduled', 'cancelled')),
    party_size     INTEGER NOT NULL DEFAULT 1 CHECK (party_size BETWEEN 1 AND 20),
    clinical_note  TEXT,
    created_at     TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (patient_id) REFERENCES patient(patient_id) ON DELETE CASCADE,
    FOREIGN KEY (employee_id) REFERENCES cde(employee_id) ON DELETE RESTRICT,
    FOREIGN KEY (center_id, room_number)
        REFERENCES room(center_id, room_number) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_appointment_date ON appointment(appointment_date, appointment_time);
CREATE INDEX IF NOT EXISTS ix_appointment_patient ON appointment(patient_id, appointment_date);
CREATE INDEX IF NOT EXISTS ix_appointment_cde ON appointment(employee_id, appointment_date);

-- 同一诊室、同一天、同一时间不能有两个未取消预约
CREATE UNIQUE INDEX IF NOT EXISTS ux_room_slot_active
    ON appointment(center_id, room_number, appointment_date, appointment_time)
    WHERE status <> 'cancelled';

-- 同一位 CDE / 患者在同一时刻不能重复预约
CREATE UNIQUE INDEX IF NOT EXISTS ux_cde_slot_active
    ON appointment(employee_id, appointment_date, appointment_time)
    WHERE status <> 'cancelled';

CREATE UNIQUE INDEX IF NOT EXISTS ux_patient_slot_active
    ON appointment(patient_id, appointment_date, appointment_time)
    WHERE status <> 'cancelled';

-- ---------------------------------------------------------------------------
-- 4. 临床记录
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS glucose_reading (
    patient_id      INTEGER NOT NULL,
    reading_datetime TEXT NOT NULL,           -- ISO-8601，例如 2026-10-19T08:30:00
    value_mmol      REAL NOT NULL CHECK (value_mmol >= 1.0 AND value_mmol <= 40.0),
    note            TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    PRIMARY KEY (patient_id, reading_datetime),
    FOREIGN KEY (patient_id) REFERENCES patient(patient_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_glucose_datetime ON glucose_reading(reading_datetime);

CREATE TABLE IF NOT EXISTS nutrition_record (
    nutrition_record_id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id      INTEGER NOT NULL,
    record_date     TEXT    NOT NULL,
    meal_count      INTEGER NOT NULL CHECK (meal_count BETWEEN 1 AND 10),
    total_calories  REAL    NOT NULL CHECK (total_calories > 0 AND total_calories <= 10000),
    fat_ratio       REAL    NOT NULL CHECK (fat_ratio BETWEEN 0 AND 100),
    protein_ratio   REAL    NOT NULL CHECK (protein_ratio BETWEEN 0 AND 100),
    carb_ratio      REAL    NOT NULL CHECK (carb_ratio BETWEEN 0 AND 100),
    created_at      TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE (patient_id, record_date),
    CHECK (abs(fat_ratio + protein_ratio + carb_ratio - 100) < 0.11),
    FOREIGN KEY (patient_id) REFERENCES patient(patient_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_nutrition_date ON nutrition_record(patient_id, record_date);

CREATE TABLE IF NOT EXISTS complication (
    complication_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS patient_complication (
    patient_id      INTEGER NOT NULL,
    complication_id INTEGER NOT NULL,
    onset_date      TEXT,
    note            TEXT,
    PRIMARY KEY (patient_id, complication_id),
    FOREIGN KEY (patient_id) REFERENCES patient(patient_id) ON DELETE CASCADE,
    FOREIGN KEY (complication_id) REFERENCES complication(complication_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS insulin_injection (
    injection_id    INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id      INTEGER NOT NULL,
    reading_datetime TEXT   NOT NULL,
    injection_type  TEXT    NOT NULL CHECK (injection_type IN ('rapid', 'basal')),
    units           REAL    NOT NULL CHECK (units > 0 AND units <= 200),
    created_at      TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE (patient_id, reading_datetime),
    FOREIGN KEY (patient_id, reading_datetime)
        REFERENCES glucose_reading(patient_id, reading_datetime) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_insulin_date ON insulin_injection(patient_id, reading_datetime);

-- 每日最多 6 次胰岛素注射（数据库层兜底）
CREATE TRIGGER IF NOT EXISTS trg_insulin_daily_limit
BEFORE INSERT ON insulin_injection
FOR EACH ROW
WHEN (
    SELECT COUNT(*)
    FROM insulin_injection
    WHERE patient_id = NEW.patient_id
      AND substr(reading_datetime, 1, 10) = substr(NEW.reading_datetime, 1, 10)
) >= 6
BEGIN
    SELECT RAISE(ABORT, 'daily injection limit exceeded');
END;

-- ---------------------------------------------------------------------------
-- 5. 系统账号与会话
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_user (
    user_id       INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT NOT NULL UNIQUE,
    display_name  TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('admin', 'receptionist', 'cde', 'patient')),
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    employee_id   TEXT UNIQUE,
    patient_id    INTEGER UNIQUE,
    active        INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at    TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (employee_id) REFERENCES cde(employee_id) ON DELETE CASCADE,
    FOREIGN KEY (patient_id) REFERENCES patient(patient_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS session (
    token      TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (user_id) REFERENCES app_user(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_session_expiry ON session(expires_at);
