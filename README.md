# Family Welfare Program — Backend

Production-ready Node.js + Express + **Microsoft SQL Server** REST API for the
Government Family Welfare Program (परिवार कल्याण कार्यक्रम) mobile app.

- **Node.js + Express** (MVC)
- **SQL Server** via the [`mssql`](https://www.npmjs.com/package/mssql) connection pool (tedious driver)
- **JWT** auth + bcrypt password hashing
- **Multer** for face-auth image upload
- **Centralized** error handling + standard response envelope
- **CORS**, **dotenv**, **morgan**, **nodemon**

---

## Folder Structure

```
backend/
├── config/                 # mssql pool + tagged-template query helper
│   └── db.js
├── controllers/            # Request handlers (thin)
│   ├── authController.js
│   ├── facilityController.js
│   ├── schemeController.js
│   └── beneficiaryController.js
├── db/                     # T-SQL schema + migration/seed scripts
│   ├── schema.sql
│   ├── seed.sql
│   ├── migrate.js          # `npm run db:migrate`
│   └── seed.js             # `npm run db:seed`
├── middleware/
│   ├── authMiddleware.js   # JWT protect + requireRole
│   ├── uploadMiddleware.js # Multer image upload (face-auth)
│   ├── errorMiddleware.js  # 404 + centralized error handler
│   └── validateMiddleware.js
├── models/                 # All DB I/O (no SQL in controllers)
│   ├── userModel.js
│   ├── facilityModel.js
│   ├── schemeModel.js
│   └── beneficiaryModel.js
├── routes/
│   ├── authRoutes.js
│   ├── facilityRoutes.js
│   ├── schemeRoutes.js
│   └── beneficiaryRoutes.js
├── services/               # Reserved for business logic helpers
├── uploads/                # Multer destination (face-auth images)
├── utils/
│   ├── ApiResponse.js      # success() / error() envelopes
│   ├── ApiError.js
│   ├── asyncHandler.js
│   ├── jwt.js
│   └── validators.js       # RegexType + validate()
├── .env.example
├── app.js                  # Express app factory
├── server.js               # Bootstrap + DB ping + listen
└── package.json
```

---

## Quick Start

### 1. Get a SQL Server running

You need a reachable SQL Server instance. Pick **one** of the options below.

#### Option A — Docker (recommended on macOS / Linux)

Apple Silicon (M1/M2/M3) **does not** run the standard `mcr.microsoft.com/mssql/server`
image natively — use **Azure SQL Edge**, which is the ARM-friendly variant of the
SQL Server engine and speaks the exact same protocol.

```bash
# Apple Silicon (M1/M2/M3) — native ARM:
docker run -d --name sqlserver \
  -e "ACCEPT_EULA=Y" \
  -e "MSSQL_SA_PASSWORD=YourStrong!Passw0rd" \
  -p 1433:1433 \
  mcr.microsoft.com/azure-sql-edge:latest

# Intel Mac / Linux — full SQL Server 2022:
docker run -d --name sqlserver \
  -e "ACCEPT_EULA=Y" \
  -e "MSSQL_SA_PASSWORD=YourStrong!Passw0rd" \
  -p 1433:1433 \
  mcr.microsoft.com/mssql/server:2022-latest
```

Verify it's accepting connections:

```bash
docker logs sqlserver | grep -i 'ready for client connections'
```

To start/stop later:

```bash
docker start sqlserver
docker stop sqlserver
```

#### Option B — Native install on Windows

Download **SQL Server Developer Edition** (free) from
<https://www.microsoft.com/en-in/sql-server/sql-server-downloads> and accept all
defaults. Make sure the **SQL Server (MSSQLSERVER)** service is *Running*
and that **TCP/IP** is enabled in SQL Server Configuration Manager
(default port 1433).

#### Option C — Azure SQL / managed cloud SQL Server

Provision an Azure SQL database, copy the connection details, then in `.env`:

```
DB_HOST=<your-server>.database.windows.net
DB_PORT=1433
DB_USER=<sql-admin-user>
DB_PASSWORD=<password>
DB_NAME=family_welfare
DB_ENCRYPT=true                      # required by Azure SQL
DB_TRUST_SERVER_CERTIFICATE=false
```

Make sure the database `family_welfare` exists (the migration script tries to
`CREATE DATABASE`, which is not permitted on Azure SQL — create it manually
once via the Azure Portal or via `CREATE DATABASE family_welfare;` in
`master`).

### 2. Install the backend

```bash
cd ~/Desktop/FamilyWelfareBackend
cp .env.example .env        # edit SQL Server creds + JWT secret
npm install
```

### 3. Create the database + tables

```bash
npm run db:migrate          # creates DB + tables + trigger
npm run db:seed             # inserts demo facilities, schemes, users
```

This seeds three demo users, all with password **`password123`**:

| Role     | Mobile        |
| -------- | ------------- |
| block    | `9000000001`  |
| district | `9000000002`  |
| medical  | `9000000003`  |

### 4. Run

```bash
npm run dev                 # nodemon
# or
npm start
```

The server boots on `http://localhost:8082` and pings the DB before accepting
traffic.

Verify it's alive:

```bash
curl http://localhost:8082/api/health
```

---

## How the SQL Server layer works

| Concern                        | Implementation                                                                                                |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Driver                         | [`mssql`](https://www.npmjs.com/package/mssql) (wraps `tedious`)                                              |
| Connection pool                | One singleton `ConnectionPool` in `config/db.js`, lazily created.                                             |
| Parameter binding              | `query\`SELECT * FROM users WHERE id = ${id}\`` — auto-binds as named params (no string concatenation).       |
| Explicit type binding          | `request().input('id', sql.Int, 1)` for dynamic IN-lists / partial UPDATE / typed CRUD.                       |
| Hindi / Unicode                | All text columns are `NVARCHAR`; JS strings are bound as `NVarChar` so Hindi text round-trips cleanly.        |
| Auto-increment                 | `INT IDENTITY(1,1)` + `OUTPUT INSERTED.id` to read the new id after `INSERT`.                                 |
| Pagination                     | `ORDER BY b.created_at DESC OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`.                                 |
| `FIND_IN_SET` replacement      | `CHARINDEX(',' + @t + ',', ',' + csv_column + ',') > 0` — whole-token match, no substring false positives.    |
| `updated_at` auto-bump         | `AFTER UPDATE` trigger on `dbo.beneficiaries` (SQL Server has no `ON UPDATE CURRENT_TIMESTAMP` column option). |
| ENUM types                     | `NVARCHAR` columns with `CHECK` constraints (e.g. `auth_status IN ('PENDING_AUTH', 'AUTH_SUCCESS', ...)`).    |
| Duplicate-key / FK errors      | Mapped to HTTP `409` / `400` in `middleware/errorMiddleware.js` using SQL Server error numbers `2601/2627/547`. |

If you need a fresh schema after editing `db/schema.sql`, drop the database in
your SQL Server (e.g. `DROP DATABASE family_welfare;` in `master`) and re-run
`npm run db:migrate`.

---

## Response Envelope

Every endpoint returns one of these two shapes:

**Success**
```json
{
  "success": true,
  "message": "Data fetched successfully",
  "data": [],
  "meta": { "total": 0, "page": 1, "limit": 10, "totalPages": 1 }
}
```

**Error**
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": { "samagra_id": "ERR_INVALID_SAMAGRA" }
}
```

Error keys mirror the ones used in the React Native client so the UI can
localize them automatically.

---

## API Reference

All authenticated endpoints require:

```
Authorization: Bearer <token>
```

### Auth

| Method | Path                | Auth |
| ------ | ------------------- | ---- |
| POST   | `/api/auth/login`   | No   |
| POST   | `/api/auth/register`| No   |
| GET    | `/api/auth/me`      | Yes  |

```bash
curl -X POST http://localhost:8082/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"mobile":"9000000001","password":"password123"}'
```

### Facilities

| Method | Path                    | Notes                                       |
| ------ | ----------------------- | ------------------------------------------- |
| GET    | `/api/facilities`       | Filtered by the caller's role               |
| GET    | `/api/facilities?all=1` | Returns every facility (admin view)         |
| GET    | `/api/facilities/:id`   | Single facility                             |

Role → facility-type mapping:

| Role     | Facility types returned |
| -------- | ----------------------- |
| block    | `chc`, `ch`, `phc`      |
| district | `district`              |
| medical  | `medical`               |

For `district` / `medical` the first row is returned with
`preselected: true` so the mobile client knows to pre-select it.

### Schemes

| Method | Path                              | Notes                              |
| ------ | --------------------------------- | ---------------------------------- |
| GET    | `/api/schemes`                    | All schemes                        |
| GET    | `/api/schemes/:facilityType`      | Only schemes valid at that type    |

Example:

```bash
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:8082/api/schemes/chc
```

### Beneficiaries

| Method | Path                                | Notes                                         |
| ------ | ----------------------------------- | --------------------------------------------- |
| POST   | `/api/beneficiaries`                | Create                                        |
| GET    | `/api/beneficiaries`                | Paginated list + filters (see below)          |
| GET    | `/api/beneficiaries/:id`            | Detail                                        |
| PUT    | `/api/beneficiaries/:id`            | Patch fields (blocked when status=SUBMITTED)  |
| DELETE | `/api/beneficiaries/:id`            | Hard delete                                   |
| POST   | `/api/beneficiaries/face-auth`      | Multipart upload, sets `auth_status` + image  |

**List filters / pagination:**

```
?page=1&limit=10
&search=ram                       # name | samagra_id | mobile
&status=PENDING_AUTH              # one of AUTH_STATUSES
&schemeId=1
&facilityId=4
&dateFrom=2025-01-01
&dateTo=2025-12-31
```

**Create example:**

```bash
curl -X POST http://localhost:8082/api/beneficiaries \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{
    "beneficiary_name":    "Sita Devi",
    "age":                 32,
    "father_husband_name": "Ram Kumar",
    "samagra_id":          "123456789",
    "mobile":              "9876543210",
    "scheme_id":           2,
    "facility_id":         4,
    "doctor_name":         "Dr. A. Sharma",
    "procedure_date":      "2025-05-20",
    "claim_id":            "FST-001"
  }'
```

**Face authentication (multipart):**

```bash
curl -X POST http://localhost:8082/api/beneficiaries/face-auth \
  -H "Authorization: Bearer $TOKEN" \
  -F "image=@/path/to/face.jpg" \
  -F "beneficiary_id=1" \
  -F "auth_status=AUTH_SUCCESS"
```

Uploaded images are saved to `uploads/face-auth/` and served at
`http://localhost:8082/uploads/face-auth/<filename>` so the mobile app
can show them back in the details screen.

---

## Validation

Reusable regex catalog in `utils/validators.js`:

| Type         | Rule                                                 |
| ------------ | ---------------------------------------------------- |
| `name`       | Hindi + English letters, 2-60 chars                  |
| `age`        | 1-120                                                |
| `samagra_id` | 9 digits                                             |
| `mobile`     | 10 digits, leading 6-9 (Indian)                      |
| `claim_id`   | 4-20 alphanumeric / hyphen                           |
| `password`   | ≥ 6 chars                                            |
| `date`       | ISO `YYYY-MM-DD` (optionally followed by time)       |

Validation failures return **422** with `errors` mapping each field to a
translation key.

---

## Security Notes

- **JWT** signed with `JWT_SECRET` from `.env`. Change it before deploying.
- **Passwords** hashed with bcrypt (cost = 10) — never stored or logged in plaintext.
- **Parameterized queries everywhere** — `mssql` tagged templates auto-bind every interpolation; explicit `request().input(...)` is used for dynamic clauses. No string concatenation of user input into SQL.
- **Whitelisted update fields** on beneficiaries to prevent mass-assignment.
- **Multer** restricted to JPG/PNG/WEBP, max 5 MB by default.
- **CORS** origin configurable via `CORS_ORIGIN` (use `*` only in dev).
- **TLS to the database** — set `DB_ENCRYPT=true` and `DB_TRUST_SERVER_CERTIFICATE=false` against Azure SQL or any managed/cloud SQL Server.

---

## Integrating with the React Native App

In your mobile app, update `src/constants/api.js`:

```js
export const BASE_URL = 'http://10.0.2.2:8082/api'; // Android emulator
// export const BASE_URL = 'http://localhost:8082/api'; // iOS simulator
// export const BASE_URL = 'http://<your-mac-LAN-ip>:8082/api'; // real device
```

The mobile app's Redux slices already speak this API contract end-to-end
(login, facility list, scheme list, paginated beneficiary list, CRUD, and
multipart face-auth upload).

---

## Scripts

| Script              | Purpose                                  |
| ------------------- | ---------------------------------------- |
| `npm start`         | Run with Node                            |
| `npm run dev`       | Run with nodemon (auto-reload)           |
| `npm run db:migrate`| Apply `db/schema.sql` (creates DB + tables) |
| `npm run db:seed`   | Seed demo data with bcrypt-hashed users  |

---

## Troubleshooting

**`ConnectionError: Failed to connect to localhost:1433`**
SQL Server isn't running or isn't listening on `1433`. If you used Docker,
`docker ps` should show the `sqlserver` container. If you used a native
install, enable TCP/IP in SQL Server Configuration Manager and restart the
service.

**`Login failed for user 'sa'`**
The password in `.env` doesn't match the one you set when starting the
container (or the SA account is disabled on a native install). SQL Server
also enforces password complexity — use at least one upper, one lower, one
digit, and one symbol (e.g. `YourStrong!Passw0rd`).

**`Database 'family_welfare' does not exist`**
On Azure SQL you cannot `CREATE DATABASE` over a connection. Create it once
manually in the portal/`master`, then re-run `npm run db:migrate`.

**Hindi text shows as `?????`**
Make sure the column is `NVARCHAR` (not `VARCHAR`) and that you bind the
parameter as `sql.NVarChar` (the tagged-template helper does this
automatically for JS strings; the explicit-typing path in the seed and the
beneficiary model uses `sql.NVarChar(...)` explicitly).

**`Cannot insert duplicate key row` after re-running the seed**
The seed re-seeds `IDENTITY` counters automatically. If you ran custom
inserts in between, drop the DB and re-migrate, or run the `DBCC CHECKIDENT`
calls from `db/seed.sql` by hand.

---

## License

Internal Government project. All rights reserved.
