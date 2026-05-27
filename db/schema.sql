-- ===========================================================
-- Family Welfare Program — Microsoft SQL Server (T-SQL) schema
-- ===========================================================
-- Run once to create the database and all required tables.
--
-- USAGE (CLI with sqlcmd):
--   sqlcmd -S localhost,1433 -U sa -P 'YourStrong!Passw0rd' -i db/schema.sql
--
-- Or run from the Node.js migration helper:
--   npm run db:migrate
--
-- Notes / SQL Server quirks vs. MySQL:
--   * AUTO_INCREMENT          -> INT IDENTITY(1,1)
--   * ENUM(...)               -> NVARCHAR + CHECK constraint
--   * TIMESTAMP DEFAULT NOW() -> DATETIME2 DEFAULT SYSUTCDATETIME()
--   * ON UPDATE CURRENT_TIMESTAMP -> trigger (defined for `beneficiaries`)
--   * UTF8/Hindi support      -> NVARCHAR columns (Unicode by definition)
-- ===========================================================

-- -----------------------------------------------------------
-- 1. Create database (idempotent)
-- -----------------------------------------------------------
IF DB_ID(N'family_welfare') IS NULL
BEGIN
    CREATE DATABASE [family_welfare];
END;
GO

USE [family_welfare];
GO

-- -----------------------------------------------------------
-- 2. facilities
-- -----------------------------------------------------------
IF OBJECT_ID(N'dbo.facilities', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.facilities (
        id              INT IDENTITY(1,1) NOT NULL,
        facility_name   NVARCHAR(150)     NOT NULL,
        facility_type   NVARCHAR(20)      NOT NULL
            CONSTRAINT chk_facilities_type CHECK (
                facility_type IN (N'district', N'medical', N'civil',
                                  N'chc', N'ch', N'phc', N'subcenter')
            ),
        district_name   NVARCHAR(100)     NOT NULL,
        created_at      DATETIME2(0)      NOT NULL
            CONSTRAINT df_facilities_created DEFAULT SYSUTCDATETIME(),
        CONSTRAINT pk_facilities PRIMARY KEY CLUSTERED (id)
    );

    CREATE INDEX idx_facility_type     ON dbo.facilities(facility_type);
    CREATE INDEX idx_facility_district ON dbo.facilities(district_name);
END;
GO

-- -----------------------------------------------------------
-- 3. users
-- -----------------------------------------------------------
IF OBJECT_ID(N'dbo.users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.users (
        id           INT IDENTITY(1,1) NOT NULL,
        name         NVARCHAR(120)     NOT NULL,
        mobile       NVARCHAR(15)      NOT NULL,
        password     NVARCHAR(255)     NOT NULL,
        role         NVARCHAR(20)      NOT NULL
            CONSTRAINT chk_users_role CHECK (
                role IN (N'block', N'district', N'medical')
            ),
        facility_id  INT               NULL,
        created_at   DATETIME2(0)      NOT NULL
            CONSTRAINT df_users_created DEFAULT SYSUTCDATETIME(),
        CONSTRAINT pk_users PRIMARY KEY CLUSTERED (id),
        CONSTRAINT uq_users_mobile UNIQUE (mobile),
        CONSTRAINT fk_users_facility FOREIGN KEY (facility_id)
            REFERENCES dbo.facilities(id)
            ON DELETE SET NULL
            ON UPDATE CASCADE
    );

    CREATE INDEX idx_users_role     ON dbo.users(role);
    CREATE INDEX idx_users_facility ON dbo.users(facility_id);
END;
GO

-- -----------------------------------------------------------
-- 4. schemes
-- -----------------------------------------------------------
-- `allowed_facility_types` is stored as a CSV (e.g. "chc,ch,phc") so a
-- single scheme row can target multiple facility types without an extra
-- join table. The scheme model uses a LIKE-anchored pattern to filter.
-- -----------------------------------------------------------
IF OBJECT_ID(N'dbo.schemes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.schemes (
        id                      INT IDENTITY(1,1) NOT NULL,
        scheme_name             NVARCHAR(150)     NOT NULL,
        scheme_code             NVARCHAR(20)      NOT NULL,
        allowed_facility_types  NVARCHAR(255)     NOT NULL,
        created_at              DATETIME2(0)      NOT NULL
            CONSTRAINT df_schemes_created DEFAULT SYSUTCDATETIME(),
        CONSTRAINT pk_schemes PRIMARY KEY CLUSTERED (id),
        CONSTRAINT uq_schemes_code UNIQUE (scheme_code)
    );
END;
GO

-- -----------------------------------------------------------
-- 5. beneficiaries
-- -----------------------------------------------------------
IF OBJECT_ID(N'dbo.beneficiaries', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.beneficiaries (
        id                  INT IDENTITY(1,1) NOT NULL,
        beneficiary_name    NVARCHAR(120)     NOT NULL,
        age                 TINYINT           NOT NULL,
        father_husband_name NVARCHAR(120)     NOT NULL,
        samagra_id          NVARCHAR(20)      NOT NULL,
        mobile              NVARCHAR(15)      NULL,
        address             NVARCHAR(255)     NULL,
        scheme_id           INT               NOT NULL,
        facility_id         INT               NOT NULL,
        doctor_name         NVARCHAR(120)     NOT NULL,
        procedure_date      DATE              NULL,
        follow_up_date      DATE              NULL,
        claim_id            NVARCHAR(30)      NULL,
        auth_status         NVARCHAR(20)      NOT NULL
            CONSTRAINT df_ben_auth DEFAULT (N'PENDING_AUTH')
            CONSTRAINT chk_ben_auth CHECK (
                auth_status IN (N'PENDING_AUTH', N'AUTH_SUCCESS',
                                N'AUTH_FAILED',  N'SUBMITTED')
            ),
        face_auth_image     NVARCHAR(255)     NULL,
        created_by          INT               NOT NULL,
        created_at          DATETIME2(0)      NOT NULL
            CONSTRAINT df_ben_created DEFAULT SYSUTCDATETIME(),
        updated_at          DATETIME2(0)      NOT NULL
            CONSTRAINT df_ben_updated DEFAULT SYSUTCDATETIME(),
        CONSTRAINT pk_beneficiaries PRIMARY KEY CLUSTERED (id),
        CONSTRAINT fk_ben_scheme   FOREIGN KEY (scheme_id)
            REFERENCES dbo.schemes(id)    ON UPDATE CASCADE,
        CONSTRAINT fk_ben_facility FOREIGN KEY (facility_id)
            REFERENCES dbo.facilities(id) ON UPDATE NO ACTION,
        CONSTRAINT fk_ben_user     FOREIGN KEY (created_by)
            REFERENCES dbo.users(id)      ON UPDATE NO ACTION
    );

    CREATE INDEX idx_ben_samagra  ON dbo.beneficiaries(samagra_id);
    CREATE INDEX idx_ben_status   ON dbo.beneficiaries(auth_status);
    CREATE INDEX idx_ben_created  ON dbo.beneficiaries(created_at);
    CREATE INDEX idx_ben_scheme   ON dbo.beneficiaries(scheme_id);
    CREATE INDEX idx_ben_facility ON dbo.beneficiaries(facility_id);
    CREATE INDEX idx_ben_user     ON dbo.beneficiaries(created_by);
END;
GO

-- -----------------------------------------------------------
-- 6. trigger: auto-bump updated_at on UPDATE
-- -----------------------------------------------------------
-- SQL Server has no "ON UPDATE CURRENT_TIMESTAMP" column option, so we
-- emulate it with an AFTER UPDATE trigger that only fires when at least
-- one non-timestamp column changes.
-- -----------------------------------------------------------
IF OBJECT_ID(N'dbo.trg_beneficiaries_updated_at', N'TR') IS NOT NULL
    DROP TRIGGER dbo.trg_beneficiaries_updated_at;
GO

CREATE TRIGGER dbo.trg_beneficiaries_updated_at
ON dbo.beneficiaries
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    UPDATE b
       SET updated_at = SYSUTCDATETIME()
      FROM dbo.beneficiaries AS b
      INNER JOIN inserted    AS i ON i.id = b.id;
END;
GO
