# CLOUDVAULT — BLUE-GREEN DEPLOYMENT IMPLEMENTATION REPORT

**Project Title:** Automated Blue-Green Deployment and Rollback Platform  
**Target Application:** CloudVault Cloud Storage  
**Implementation Phase:** PHASE 1, PHASE 2, AND PHASE 3 COMPLETED  
**Implementation Date:** 2026-11-27  
**Status:** DOCKERIZED, NGINX-ROUTED, TERRAFORM-PLANNED & VERIFIED (ZERO CLOUD COST INCURRED)  

---

## 1. Executive Summary

This report documents the completion of **Phase 3: Infrastructure as Code (IaC) with HashiCorp Terraform** for the **CloudVault — Automated Blue-Green Deployment and Rollback Platform**.

All Phase 3 requirements have been executed and verified:
- Structured, modular Terraform code created in `terraform/` targeting AWS Mumbai (`ap-south-1`).
- Dedicated VPC (`10.0.0.0/16`), Public Subnet (`10.0.1.0/24`), Internet Gateway, Route Table, and Route Table Association.
- Production-grade Security Group exposing **only Port 80 (HTTP)** for Nginx and restricted Port 22 (SSH). Internal application ports 8001 (Blue) and 8002 (Green) remain protected and isolated inside the host.
- Single cost-conscious EC2 Ubuntu 24.04 LTS instance (`t3.small`, 20GB gp3 root volume) dynamically resolving the latest official Canonical AMI.
- AWS authentication configured without hardcoded credentials. Root user account alert documented.
- Verified with `terraform init`, `terraform fmt -recursive`, `terraform validate`, and `terraform plan`.
- **STRICT SAFETY COMPLIANCE:** Zero resources were created or applied (`terraform apply` and `terraform destroy` were NOT executed).

---

## 2. Directory Structure

```text
BlueGreen-Deployment/
├── blue/                     # Independent CloudVault V1 (Stable Production)
├── green/                    # Independent CloudVault V2 (Candidate Release)
├── docker/                   # Dockerfiles (Blue, Green) & docker-compose.yml
├── nginx/                    # Nginx reverse proxy configuration & active-upstream pointer
├── scripts/                  # Automated deployment, health check, promotion & rollback scripts
│
├── terraform/                # Phase 3: HashiCorp Terraform AWS IaC
│   ├── versions.tf           # Terraform >= 1.5.0 & AWS provider ~> 5.80 constraints
│   ├── provider.tf           # AWS provider in ap-south-1 with default project tags
│   ├── variables.tf          # Configurable variables with validations and descriptions
│   ├── terraform.tfvars      # Cost-conscious default variable assignments
│   ├── terraform.tfvars.example # Sanitized template for version control
│   ├── main.tf               # VPC, Subnet, IGW, Route Table, and EC2 instance definition
│   ├── security_group.tf     # Firewall rules (Port 80 public, Port 22 restricted)
│   ├── outputs.tf            # Exposes Public IP, Public DNS, VPC ID, and SSH command
│   ├── .gitignore            # Prevents committing state files, secrets, and keys
│   └── README.md             # Comprehensive beginner-friendly guide & viva preparation
│
├── ansible/                  # (Reserved for Phase 4: Server Configuration)
├── nagios/                   # (Reserved for Phase 5: Monitoring)
│
├── .dockerignore
├── .gitignore
├── README.md
└── IMPLEMENTATION_REPORT.md  # Detailed implementation audit report (this file)
```

---

## 3. Infrastructure Architecture

```
                             [ Internet Traffic ]
                                      │
                                      ▼
                        ┌───────────────────────────┐
                        │  Internet Gateway (IGW)   │
                        └─────────────┬─────────────┘
                                      │
              ┌───────────────────────┴───────────────────────┐
              │ CloudVault VPC (10.0.0.0/16 - ap-south-1)     │
              │                                               │
              │   ┌─────────────────────────────────────────┐ │
              │   │ Public Subnet (10.0.1.0/24)             │ │
              │   │ Route: 0.0.0.0/0 ──> Internet Gateway   │ │
              │   │                                         │ │
              │   │   ┌─────────────────────────────────┐   │ │
              │   │   │ Security Group                  │   │ │
              │   │   │ Inbound: Port 80 (0.0.0.0/0)    │   │ │
              │   │   │ Inbound: Port 22 (Admin CIDR)   │   │ │
              │   │   │ Outbound: All Traffic           │   │ │
              │   │   │                                 │   │ │
              │   │   │   ┌─────────────────────────┐   │   │ │
              │   │   │   │ Ubuntu 24.04 LTS Server │   │   │ │
              │   │   │   │ (t3.small - 20GB gp3)   │   │   │ │
              │   │   │   │                         │   │   │ │
              │   │   │   │   [ Docker Engine ]     │   │   │ │
              │   │   │   │   - Nginx (Port 80)     │   │   │ │
              │   │   │   │   - Blue (Port 8001)    │   │   │ │
              │   │   │   │   - Green (Port 8002)   │   │   │ │
              │   │   │   └─────────────────────────┘   │   │ │
              │   │   └─────────────────────────────────┘   │ │
              │   └─────────────────────────────────────────┘ │
              └───────────────────────────────────────────────┘
```

---

## 4. Phase 3 Audit: Commands Executed & Verified

| Command Executed | Context / Working Directory | Purpose | Verification Result |
|---|---|---|---|
| `aws configure get region` | Host / CLI | Verify AWS region | Returned `ap-south-1` (Mumbai) |
| `aws sts get-caller-identity` | Host / CLI | Verify AWS CLI authentication | Authenticated successfully (`Account: 685052025314`, `root` identity) |
| `terraform init` | `terraform/` | Download AWS provider plugin | **PASSED:** Installed `hashicorp/aws v5.100.0` |
| `terraform fmt -recursive` | `terraform/` | Enforce canonical indentation | **PASSED:** All files formatted |
| `terraform validate` | `terraform/` | Validate HCL syntax & variables | **PASSED:** `Success! The configuration is valid.` |
| `terraform plan` | `terraform/` | Generate resource execution plan | **PASSED:** `Plan: 7 to add, 0 to change, 0 to destroy.` |

---

## 5. Resources Planned by Terraform (`7 to add, 0 to change, 0 to destroy`)

1. **`aws_vpc.main`**: Dedicated Virtual Private Cloud (`10.0.0.0/16`) with DNS support and DNS hostnames enabled.
2. **`aws_internet_gateway.igw`**: Internet Gateway attached to the VPC.
3. **`aws_subnet.public`**: Public subnet (`10.0.1.0/24`) in `ap-south-1a` with automatic public IPv4 mapping.
4. **`aws_route_table.public`**: Route table directing `0.0.0.0/0` outbound traffic through the Internet Gateway.
5. **`aws_route_table_association.public`**: Associates the public subnet with the public route table.
6. **`aws_security_group.web`**: Firewall rules:
   - Inbound Port 80 (HTTP): `0.0.0.0/0` (public web access to Nginx).
   - Inbound Port 443 (HTTPS): **REMOVED** pending TLS/SSL certificate setup in a future phase.
   - Inbound Port 22 (SSH): Restricted to `var.ssh_allowed_cidr` (safe placeholder `192.0.2.1/32`, `0.0.0.0/0` rejected by validation).
   - Outbound: All traffic allowed for OS packages and Docker engine installation.
7. **`aws_instance.server`**:
   - AMI: Official Ubuntu 24.04 LTS (`ami-032eca770b5d15e72`).
   - Size: `t3.small` (2 vCPU, 2GB RAM).
   - Storage: 20 GB `gp3` root SSD.
   - Key Pair: Configurable via `var.key_name` (`cloudvault-mumbai-key`).
   - Public IP: Assigned automatically.

---

## 6. Security & Cost Warnings for the Student

### 1. Root User Warning
- The current AWS CLI identity is `arn:aws:iam::685052025314:root`.
- **Security Recommendation:** The AWS root account has unrestricted power. Before applying real infrastructure in production, create a dedicated IAM user or role with least-privilege permissions (e.g. `AmazonEC2FullAccess`, `AmazonVPCFullAccess`).

### 2. Cost Analysis
- **EC2 Instance (`t3.small`):** ~$0.0208/hour in Mumbai (~$15.00/month or ~$0.50/day).
- **Public IPv4 Address:** AWS charges $0.005/hour (~$3.60/month or ~$0.12/day) for in-use public IPs.
- **EBS Volume (20GB gp3):** ~$1.60/month.
- **Total estimated cost if run continuously:** ~$20/month.
- **Free Tier Alternative:** Change `instance_type = "t3.micro"` or `"t2.micro"` in `terraform.tfvars` for free tier eligible compute, and add a 1GB swap file during Ansible setup.
- **Teardown Protection:** Always run `terraform destroy` when your college viva/demo is finished to stop all charges immediately.

---

## 7. Confirmation of Zero Provisioning

- **NO infrastructure was created on AWS.**
- `terraform apply` was **NOT** executed.
- `terraform destroy` was **NOT** executed.
- CloudVault application code (`blue/`, `green/`, `docker/`, `nginx/`, `scripts/`) was completely preserved.
- Local repository is clean and ready for Phase 4 (Ansible server configuration).

---

## 8. Final Security Remediation Summary

1. **SSH Port 22 Hardened:**
   - Removed default open `0.0.0.0/0` access.
   - Configurable variable `ssh_allowed_cidr` with safe RFC 5737 placeholder default (`192.0.2.1/32`).
   - Hard validation rule in `variables.tf` actively rejects `0.0.0.0/0`.
   - Clear instructions in `terraform/README.md` and `terraform.tfvars` on obtaining public IP (`curl -s https://checkip.amazonaws.com`) and assigning with `/32`.
2. **HTTPS Port 443 Removed:**
   - Inbound port 443 rule removed from `security_group.tf` as TLS/SSL certificates are not yet installed.
   - Port 80 remains open for Nginx reverse proxy.
3. **EC2 Key Pair (`cloudvault-mumbai-key`):**
   - Configurable `key_name` variable with default `cloudvault-mumbai-key`.
   - Explicit documentation that this key pair must exist in AWS Mumbai (`ap-south-1`) before provisioning.
   - Zero private keys generated in code or stored in the repository.
4. **Git Protection:**
   - Both root `.gitignore` and `terraform/.gitignore` explicitly ignore `*.tfstate`, `*.tfstate.*`, `.terraform/`, `*.tfvars`, `*.pem`, `*.key`.
5. **Preserved:**
   - Region `ap-south-1`, Ubuntu 24.04 LTS, VPC/subnet/route table architecture, `t3.small`, 20GB gp3 SSD, Blue/Green application setup.
