-- ===========================================================
-- Seed data for development (T-SQL).
--
-- Prefer `npm run db:seed` (it hashes the demo password at runtime
-- with bcryptjs). This file is a fallback for use with sqlcmd:
--
--   sqlcmd -S localhost,1433 -U sa -P 'YourStrong!Passw0rd' \
--          -d family_welfare -i db/seed.sql
--
-- WARNING: Hashes below are bcrypt hashes of the plaintext
-- "password123". Replace before any production deployment.
-- ===========================================================

USE [family_welfare];
GO

-- Wipe child rows first to satisfy FK constraints.
DELETE FROM dbo.beneficiaries;
DELETE FROM dbo.users;
DELETE FROM dbo.schemes;
DELETE FROM dbo.facilities;
GO

-- Reseed IDENTITY counters so ids line up with the references below.
DBCC CHECKIDENT ('dbo.beneficiaries', RESEED, 0);
DBCC CHECKIDENT ('dbo.users',         RESEED, 0);
DBCC CHECKIDENT ('dbo.schemes',       RESEED, 0);
DBCC CHECKIDENT ('dbo.facilities',    RESEED, 0);
GO

-- ------------ facilities -----------------------------------
INSERT INTO dbo.facilities (facility_name, facility_type, district_name) VALUES
    (N'District Hospital Bhopal',      N'district',  N'Bhopal'),
    (N'Gandhi Medical College Bhopal', N'medical',   N'Bhopal'),
    (N'Civil Hospital Berasia',        N'civil',     N'Bhopal'),
    (N'CHC Berasia',                   N'chc',       N'Bhopal'),
    (N'CH Bairagarh',                  N'ch',        N'Bhopal'),
    (N'PHC Phanda',                    N'phc',       N'Bhopal'),
    (N'Sub-Centre Khajuri',            N'subcenter', N'Bhopal'),
    (N'District Hospital Indore',      N'district',  N'Indore'),
    (N'MGM Medical College Indore',    N'medical',   N'Indore'),
    (N'CHC Mhow',                      N'chc',       N'Indore');
GO

-- ------------ schemes --------------------------------------
INSERT INTO dbo.schemes (scheme_name, scheme_code, allowed_facility_types) VALUES
    (N'पुरुष नसबंदी',                   N'NSV',    N'district,medical,chc'),
    (N'महिला नसबंदी',                   N'FST',    N'district,medical,civil,chc,ch'),
    (N'अंतरा गर्भनिरोधक इंजेक्शन',       N'ANT',    N'district,medical,civil,chc,ch,phc'),
    (N'प्रसव पश्चात आईयूसीडी इंसर्शन',   N'PPIUCD', N'district,medical,civil,chc,ch'),
    (N'परिवार नियोजन क्षतिपूर्ति योजना', N'FPCS',   N'district,medical,civil,chc,ch,phc');
GO

-- ------------ users ----------------------------------------
-- All seeded users share the password: password123
INSERT INTO dbo.users (name, mobile, password, role, facility_id) VALUES
    (N'Block User',    N'9000000001',
     N'$2a$10$8K1p/a0dURXAm7QiTRqeBuJg5xWj7y4N7sYJWb1U0VkSLwLOuQGYO',
     N'block',    4),
    (N'District User', N'9000000002',
     N'$2a$10$8K1p/a0dURXAm7QiTRqeBuJg5xWj7y4N7sYJWb1U0VkSLwLOuQGYO',
     N'district', 1),
    (N'Medical User',  N'9000000003',
     N'$2a$10$8K1p/a0dURXAm7QiTRqeBuJg5xWj7y4N7sYJWb1U0VkSLwLOuQGYO',
     N'medical',  2);
GO
