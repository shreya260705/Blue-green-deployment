# CloudVault — Automated Blue-Green Deployment & Rollback Platform

> **Project Title:** Automated Blue-Green Deployment and Rollback Platform  
> **Demo Application:** CloudVault Cloud Storage  
> **Target Audience:** College DevOps & Capstone Viva Examination / Portfolio  
> **Phase 2 Status:** Nginx Reverse Proxy, Automated Traffic Promotion & Instant Rollback Fully Implemented

---

## 1. What is Blue-Green Deployment?

**Blue-Green Deployment** is a deployment strategy that releases software with **zero downtime**. 

Instead of updating an application in-place (which causes downtime and exposes users to bugs if something goes wrong), two identical production environments run side by side:
- **BLUE (Stable Production):** Currently handles 100% of live user traffic.
- **GREEN (Candidate Release):** Receives the new build, updates, and improvements. It is deployed and tested privately without affecting live users.

When the Green environment passes all automated health checks and verification tests:
1. The router (Nginx) instantly switches live user traffic from Blue to Green.
2. If any bug or anomaly occurs after switching, traffic is immediately **rolled back** to Blue in milliseconds with zero data loss.

---

## 2. Why Separate Blue and Green Applications?

In this project, `blue/` and `green/` are maintained in **completely separate directories** with their own dependencies, configuration, and frontends.

**Why this is essential for college viva explanation:**
1. **True Codebase Isolation:** It visually demonstrates to an examiner that Blue V1.0.0 and Green V2.0.0 are independent releases rather than a simulated single app with a toggled flag.
2. **Independent Port Allocation:**
   - Blue runs on internal/direct port **8001**.
   - Green runs on internal/direct port **8002**.
3. **Pre-Promotion Verification:** Developers and QA can test Green on `http://localhost:8002` while real users continue using Blue on `http://localhost:80` via Nginx.
4. **Zero Shared Code Interference:** Modifying or adding features in Green cannot inadvertently break the stable Blue codebase.

---

## 3. What is a Reverse Proxy & What Does Nginx Do?

A **Reverse Proxy** is an intermediary server that sits in front of backend servers, accepts incoming requests from clients, and forwards them to the appropriate backend service.

### In Simple Terms:
Think of Nginx as the **receptionist** in an office building:
- Visitors (users) only ever speak to the receptionist at the front desk (`http://localhost` on Port 80).
- Visitors don't need to know which office room (Port 8001 or 8002) is handling their request.
- The receptionist directs the visitor to either room Blue or room Green based on the active routing policy.

### Key Nginx Roles in CloudVault:
1. **Single Entry Point:** Exposes Port **80** as the primary public endpoint for users.
2. **Instant Traffic Switching:** Changes upstreams from `cloudvault-blue:8001` to `cloudvault-green:8002` by reloading configuration (`nginx -s reload`) without restarting or rebuilding containers.
3. **Request Proxying:** Forwards HTTP headers (`Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`) and handles file uploads up to 50MB (`client_max_body_size 50M`).
4. **Health Check Probing:** Routes `/health` and `/api/version` directly to the live active container.

---

## 4. Architecture & Data Flow

```
                              [ User Request ]
                                     │
                                     ▼
                    ┌─────────────────────────────────┐
                    │       Nginx Reverse Proxy       │
                    │         (Port 80 HTTP)          │
                    └────────────────┬────────────────┘
                                     │
           ┌─────────────────────────┴─────────────────────────┐
           │ Dynamic Upstream (`active-upstream.conf`)         │
           ▼ (When Blue Active)                                ▼ (When Green Active)
┌───────────────────────┐                             ┌───────────────────────┐
│    cloudvault-blue    │                             │   cloudvault-green    │
│  (Blue V1.0.0 Stable) │                             │ (Green V2.0.0 Cand.)  │
│      Port: 8001       │                             │      Port: 8002       │
└───────────┬───────────┘                             └───────────┬───────────┘
            │                                                     │
            │          Shared Persistent Docker Volumes           │
            ├─────────────────────────┬───────────────────────────┤
            ▼                                                     ▼
┌─────────────────────────┐                         ┌─────────────────────────┐
│     cloudvault-data     │                         │   cloudvault-uploads    │
│  (cloudvault.db - WAL)  │                         │  (Uploaded File Blobs)  │
└─────────────────────────┘                         └─────────────────────────┘
```

### Shared SQLite WAL Database
- Both containers connect to `/app/data/cloudvault.db` mounted via the `cloudvault-data` volume.
- Concurrency is managed through SQLite **Write-Ahead Logging (WAL)**:
  ```sql
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  PRAGMA synchronous = NORMAL;
  ```
- Any file uploaded or renamed via Nginx (Port 80) is saved in SQLite and appears simultaneously in both Blue and Green.

---

## 5. Folder Structure

```
BlueGreen-Deployment/
├── blue/                     # CloudVault Version 1 (Stable Production)
│   ├── package.json          # Independent dependencies
│   ├── vite.config.js        # Independent build tooling
│   ├── index.html            # Blue HTML entry
│   ├── src/
│   │   ├── main.jsx          # React app: Landing Page + Dashboard + Blue theme
│   │   └── style.css         # Midnight Blue Styling
│   └── server/
│       ├── index.js          # Express API (Port 8001)
│       └── sqlite-store.js   # SQLite WAL DatabaseSync layer
│
├── green/                    # CloudVault Version 2 (Candidate Release)
│   ├── package.json          # Independent dependencies
│   ├── vite.config.js        # Independent build tooling
│   ├── index.html            # Green HTML entry
│   ├── src/
│   │   ├── main.jsx          # React app: Landing Page + Dashboard + Favorites + Green theme
│   │   └── style.css         # Emerald Neon Styling + V2 tags
│   └── server/
│       ├── index.js          # Express API (Port 8002)
│       └── sqlite-store.js   # SQLite WAL DatabaseSync with Favorites support
│
├── docker/                   # Docker Configuration
│   ├── Dockerfile.blue       # Multi-stage image build for Blue
│   ├── Dockerfile.green      # Multi-stage image build for Green
│   └── docker-compose.yml    # Services: blue, green, and nginx with shared volumes
│
├── nginx/                    # Nginx Reverse Proxy Configuration
│   ├── nginx.conf            # Main Nginx proxy configuration
│   └── active-upstream.conf  # Active upstream pointer (managed by scripts)
│
├── scripts/                  # Deployment & Rollback Automation Scripts
│   ├── deploy.ps1 / .sh      # Automated deployment workflow
│   ├── rollback.ps1 / .sh    # Instant rollback workflow
│   ├── switch-to-blue.ps1/.sh# Safe switch to Blue with pre-flight check
│   ├── switch-to-green.ps1/.sh# Safe switch to Green with pre-flight check
│   └── health-check.ps1 / .sh# Automated health probe for all services
│
├── terraform/                # (Reserved for AWS Cloud IaC phase)
├── ansible/                  # (Reserved for Server Configuration phase)
├── nagios/                   # (Reserved for Monitoring phase)
│
├── .dockerignore
├── .gitignore
├── README.md                 # Complete documentation (this file)
└── IMPLEMENTATION_REPORT.md  # Detailed implementation audit report
```

---

## 6. How Traffic Switching Works

Traffic switching in CloudVault uses a **zero-rebuild, zero-restart mechanism**:

1. **Pre-flight Health Check:** The script probes the target container's `/health` endpoint. If the target is unhealthy or unreachable, the switch is immediately aborted to protect production.
2. **In-place Configuration Update:** The active upstream definition in `nginx/active-upstream.conf` is updated:
   - For Blue: `upstream active_backend { server cloudvault-blue:8001; }`
   - For Green: `upstream active_backend { server cloudvault-green:8002; }`
3. **Syntax Validation:** Nginx validates the new configuration using `docker exec cloudvault-nginx nginx -t`.
4. **Safe Reload:** Nginx applies the changes gracefully using `docker exec cloudvault-nginx nginx -s reload`. Existing connections are completed without drops.
5. **Post-switch Verification:** The script queries `http://localhost/api/version` on port 80. If the version does not match the target, it triggers an automatic rollback.

---

## 7. How Rollback Works

**Rollback** is the automated reversal of a deployment when the new candidate fails or exhibits issues in production.

1. The rollback script automatically detects which version is currently receiving traffic on port 80 (e.g. `GREEN`).
2. It selects the opposite stable release as the rollback target (e.g. `BLUE`).
3. It validates that the rollback target is healthy.
4. It reloads Nginx to point back to the stable release.
5. Live production traffic is restored in under 2 seconds.

---

## 8. Command Reference (PowerShell & Bash)

### Start Everything (Blue + Green + Nginx)
```powershell
# Windows PowerShell
docker compose -f docker/docker-compose.yml up -d --build
```
```bash
# Bash / Linux / macOS
docker compose -f docker/docker-compose.yml up -d --build
```

### Check Running Containers
```powershell
docker compose -f docker/docker-compose.yml ps
```
*Expected output: All 3 containers are healthy:*
```text
NAME               IMAGE                     STATUS                    PORTS
cloudvault-blue    docker-cloudvault-blue    Up (healthy)              0.0.0.0:8001->8001/tcp
cloudvault-green   docker-cloudvault-green   Up (healthy)              0.0.0.0:8002->8002/tcp
cloudvault-nginx   nginx:1.27-alpine         Up (healthy)              0.0.0.0:80->80/tcp
```

### Automated Health Check
```powershell
# Windows PowerShell
.\scripts\health-check.ps1

# Bash / Linux
bash ./scripts/health-check.sh
```

### Deploy / Promote a Version
```powershell
# Deploy Green V2 to production
.\scripts\deploy.ps1 GREEN

# Deploy Blue V1 to production
.\scripts\deploy.ps1 BLUE
```
```bash
# Bash / Linux
bash ./scripts/deploy.sh GREEN
```

### Instant Rollback
```powershell
# Windows PowerShell
.\scripts\rollback.ps1

# Bash / Linux
bash ./scripts/rollback.sh
```

### Manual Quick Switch
```powershell
# Windows PowerShell
.\scripts\switch-to-green.ps1
.\scripts\switch-to-blue.ps1

# Bash / Linux
bash ./scripts/switch-to-green.sh
bash ./scripts/switch-to-blue.sh
```

### Stop Containers
```powershell
docker compose -f docker/docker-compose.yml down
```

---

## 9. Application URLs

| Access Point | URL | Purpose |
|---|---|---|
| **Live Production (Nginx)** | [http://localhost](http://localhost) | Main application entry point (Port 80) |
| **Blue Direct (V1.0.0)** | [http://localhost:8001](http://localhost:8001) | Direct Blue test access (Port 8001) |
| **Green Direct (V2.0.0)** | [http://localhost:8002](http://localhost:8002) | Direct Green test access (Port 8002) |
| **Live Health Check** | [http://localhost/health](http://localhost/health) | Health status of live active backend |
| **Live Version** | [http://localhost/api/version](http://localhost/api/version) | Version information of live active backend |

---

## 10. Step-by-Step College Viva Demo Script (3-Minute Guide)

When presenting this project to an examiner, follow these 6 steps:

1. **Show Initial State (Blue on Port 80):**
   - Open [http://localhost](http://localhost) in browser.
   - Point out that Nginx serves **BLUE V1.0.0 STABLE** with the royal blue theme.
   - Show [http://localhost:8002](http://localhost:8002) to prove Green V2 is already running and testable on its private port.

2. **Run Automated Health Check:**
   - In terminal, run: `.\scripts\health-check.ps1`
   - Show the examiner the status table: Blue (Healthy), Green (Healthy), Nginx (Healthy), Live: BLUE.

3. **Deploy / Promote Green V2:**
   - In terminal, run: `.\scripts\deploy.ps1 GREEN`
   - Show the 4 automated steps: container check -> health verification -> upstream switch -> live verification.
   - Refresh [http://localhost](http://localhost): It now instantly displays **GREEN V2.0.0 CANDIDATE** with emerald styling, favorites, and storage telemetry!

4. **Demonstrate Shared Data Integrity:**
   - Upload a file through the live site at [http://localhost](http://localhost).
   - Check [http://localhost:8001](http://localhost:8001) and [http://localhost:8002](http://localhost:8002): The file is visible in both because they share the persistent SQLite WAL database.

5. **Simulate Failure & Automatic Abort:**
   - Stop Blue: `docker stop cloudvault-blue`
   - Try to deploy Blue: `.\scripts\deploy.ps1 BLUE`
   - Show the examiner that the deployment script detects the failure, **aborts the switch**, and live production traffic on Port 80 remains safely on Green.
   - Restart Blue: `docker start cloudvault-blue`

6. **Demonstrate Instant Rollback:**
   - In terminal, run: `.\scripts\rollback.ps1`
   - Show that Nginx instantly restores live traffic back to **BLUE V1.0.0** with zero downtime and zero data loss.

---

## 11. Phase 4: Ansible Configuration Management & Deployment Automation

CloudVault includes minimal, project-specific Ansible automation located in `ansible/`:

- **Control Node:** WSL 2 (Ubuntu 24.04 LTS) running Ansible Core 2.16.3.
- **Managed Node:** AWS EC2 Ubuntu 24.04 LTS (`13.201.26.177`).
- **Default Playbook (`playbook.yml`):** 100% read-only verification of server metrics, Docker containers, application health, Blue-Green upstream consistency, and persistent storage.
- **Guarded Playbooks (`deploy.yml`, `switch.yml`, `rollback.yml`):** Multi-stage deployment orchestration guarded by explicit confirmation variables (`cloudvault_allow_*` and `cloudvault_confirm_*`).
- For complete setup instructions and command reference, see [ansible/README.md](file:///C:/Users/shrey/OneDrive/Desktop/BlueGreen-Deployment/ansible/README.md).

