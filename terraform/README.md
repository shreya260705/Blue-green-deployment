# CloudVault — Phase 3: Terraform AWS Infrastructure

> **Project Title:** Automated Blue-Green Deployment and Rollback Platform  
> **Phase 3:** Infrastructure as Code (IaC) using HashiCorp Terraform  
> **Target Cloud:** Amazon Web Services (AWS)  
> **Region:** Mumbai (`ap-south-1`)  
> **Audience:** College DevOps Viva Examination / Capstone Documentation  

---

## 1. What is Terraform and Infrastructure as Code (IaC)?

### Infrastructure as Code (IaC)
Traditionally, system administrators created cloud infrastructure by clicking buttons inside the AWS Management Console. This manual process has major flaws:
- It is slow and prone to human error.
- You cannot track changes in Git.
- Recreating the exact same setup in another region or account is difficult.

**Infrastructure as Code (IaC)** solves this by writing your infrastructure definitions as **declarative code files** that can be version-controlled, reviewed, automated, and repeated reliably.

### What is Terraform?
**Terraform** (by HashiCorp) is the industry-standard, open-source IaC tool. You write what infrastructure you want in HashiCorp Configuration Language (`.tf` files), and Terraform communicates with cloud provider APIs (like AWS) to create, update, or safely destroy those resources.

---

## 2. Core AWS Infrastructure Components Explained

Here is what each component in this project does, explained in simple terms:

| AWS Component | Simple Analogy | Purpose in CloudVault |
|---|---|---|
| **VPC (Virtual Private Cloud)** | A private gated community | An isolated virtual network in AWS dedicated exclusively to CloudVault. Network CIDR: `10.0.0.0/16`. |
| **Subnet (Public)** | A specific street in the gated community | A subdivision of the VPC (`10.0.1.0/24`) where our EC2 server lives. Configured to assign public IP addresses. |
| **Internet Gateway (IGW)** | The entrance/exit gate to the outside world | Connects the VPC to the public internet so users can access CloudVault on port 80. |
| **Route Table** | GPS directions for network traffic | Tells the subnet that any traffic destined for the outside internet (`0.0.0.0/0`) must travel through the Internet Gateway. |
| **Security Group** | The security guard / firewall at the server door | Controls allowed inbound and outbound network traffic. Port 80 (HTTP) is open to the public; Port 22 (SSH) is restricted to your administrative IP. |
| **EC2 Instance** | The physical house / virtual server | The virtual computer in AWS Mumbai running Ubuntu Linux that will run our Docker containers (Blue V1, Green V2, and Nginx). |
| **AMI (Amazon Machine Image)** | A pre-packaged OS installer CD | A pre-configured operating system image. We dynamically fetch the latest official **Ubuntu 24.04 LTS** from Canonical. |
| **EBS Volume (gp3)** | The server's hard drive / SSD | 20 GB of General Purpose SSD (gp3) storage attached to the EC2 instance for the OS, Docker images, SQLite database, and uploaded files. |

---

## 3. Terraform File Structure

```text
terraform/
├── versions.tf           # Declares required Terraform version (>= 1.5.0) and AWS provider (~> 5.80)
├── provider.tf           # Configures AWS provider with ap-south-1 region and default resource tags
├── variables.tf          # Declares input variables with types, descriptions, and validations
├── terraform.tfvars      # Values for variables (cost-conscious defaults)
├── terraform.tfvars.example # Safe template file for Git repositories
├── main.tf               # Defines VPC, Subnet, IGW, Route Table, and EC2 instance
├── security_group.tf     # Configures firewall rules (Port 80 public, Port 22 restricted)
├── outputs.tf            # Exposes Public IP, Public DNS, VPC ID, and SSH command after apply
├── .gitignore            # Prevents committing state files, secrets, and private keys
└── README.md             # This comprehensive beginner-friendly guide
```

---

## 4. Why Ports 8001 and 8002 are NOT in the Security Group

In a production Blue-Green deployment:
- **Port 8001 (Blue)** and **Port 8002 (Green)** are internal container ports.
- External internet users should **never** access Blue or Green directly.
- Instead, external users only access **Port 80 (Nginx Reverse Proxy)**.
- Nginx internally routes the traffic to port 8001 or 8002 via Docker's private bridge network.
- Therefore, our `security_group.tf` **only opens Port 80** to the public internet, dramatically reducing the attack surface.

---

## 5. Security Remediation & Configuration Guide

### 5.1 SSH Port 22 Security (Strictly Restricted)
- **Problem with `0.0.0.0/0`:** Leaving port 22 open to the world exposes your EC2 instance to thousands of automated internet botnets scanning and brute-forcing SSH credentials every second.
- **Enforced Validation:** In `variables.tf`, a Terraform validation rule actively **blocks** `0.0.0.0/0`. If anyone attempts to set unrestricted SSH, Terraform exits with an error:
  ```hcl
  validation {
    condition     = var.ssh_allowed_cidr != "0.0.0.0/0" && can(cidrnetmask(var.ssh_allowed_cidr))
    error_message = "ssh_allowed_cidr must be a valid CIDR block and cannot be 0.0.0.0/0 (unrestricted SSH is forbidden for security)."
  }
  ```
- **Safe Documentation Placeholder:** The default is set to `192.0.2.1/32` (RFC 5737 TEST-NET-1 reserved for documentation). This safely prevents accidental deployment with open ports.
- **How to Configure Your IP Before Deployment:**
  1. Find your current public IPv4 address using PowerShell:
     ```powershell
     (Invoke-RestMethod https://checkip.amazonaws.com).Trim()
     ```
     Or via curl:
     ```bash
     curl -s https://checkip.amazonaws.com
     ```
  2. Open `terraform/terraform.tfvars` and update `ssh_allowed_cidr` with your IP followed by `/32` (for a single host mask):
     ```hcl
     ssh_allowed_cidr = "203.0.113.45/32"  # <-- Replace with your actual public IP/32
     ```
  3. Never hardcode your personal IP address into Git. Notice that `*.tfvars` is ignored in `.gitignore`.

### 5.2 HTTPS (Port 443) Status
- Inbound rule for port 443 (HTTPS) has been **intentionally removed** from `security_group.tf` for now.
- **Why?** TLS/SSL certificates (e.g., Let's Encrypt / Certbot or AWS ACM) are not yet configured on this standalone EC2 instance. Opening port 443 without an SSL listener causes browser connection reset errors and opens an unused port.
- Web traffic is served cleanly over HTTP port 80 through Nginx.
- HTTPS with Let's Encrypt / TLS certificates will be added in a future phase.

### 5.3 EC2 Key Pair (`cloudvault-mumbai-key`)
- The EC2 instance references `var.key_name` with default `"cloudvault-mumbai-key"`.
- **Pre-existing Requirement:** Terraform does **NOT** generate private keys or key pairs automatically in code. This key pair **MUST pre-exist in the AWS Mumbai (`ap-south-1`) region** before `terraform apply` is executed.
- **How to create the key pair in AWS:**
  1. Open the [AWS EC2 Console in Mumbai (ap-south-1)](https://ap-south-1.console.aws.amazon.com/ec2/home?region=ap-south-1#KeyPairs:).
  2. Under **Network & Security**, click **Key Pairs** -> **Create key pair**.
  3. Set Name: `cloudvault-mumbai-key`.
  4. Select Key pair type: `RSA`, Private key file format: `.pem`.
  5. Click **Create key pair** and save the downloaded `cloudvault-mumbai-key.pem` to a secure local folder outside this repository (e.g., `~/.ssh/cloudvault-mumbai-key.pem`).
- **CRITICAL SECURITY RULE:** Never commit `*.pem` or `*.key` files to Git. Both repo and `terraform/.gitignore` strictly block private keys.

---

## 6. Terraform Lifecycle Commands Explained

| Command | What It Does | Safe to Run Now? |
|---|---|---|
| `terraform init` | Downloads the AWS provider plugin and initializes the backend directory `.terraform/`. | **YES** (Zero cloud impact) |
| `terraform fmt` | Formats all `.tf` files to follow official HashiCorp style conventions. | **YES** (Local syntax formatting) |
| `terraform validate` | Checks the syntax, variable references, and resource arguments for correctness. | **YES** (Local validation) |
| `terraform plan` | Compares configuration code against current cloud state and prints an execution plan of what *would* be created. | **YES** (Read-only, creates nothing) |
| `terraform apply` | Executes the plan and actually provisions real cloud resources in your AWS account. | **NO** (Do NOT run in Phase 3) |
| `terraform destroy` | Deletes all resources managed by Terraform. Used for future teardown to stop charges. | **NO** (Only run when tearing down project) |

---

## 6. What is Terraform State (`terraform.tfstate`)?

- When you run `terraform apply`, Terraform creates a JSON file called `terraform.tfstate`.
- This state file maps your code to the real AWS resource IDs (like `vpc-0a1b2c3d4e`, `i-0123456789abcdef0`).
- **CRITICAL SECURITY RULE:** `terraform.tfstate` must **NEVER** be committed to Git!
  - It may contain sensitive values (like IP addresses, passwords, or resource ARNs).
  - If multiple team members commit state files, state conflicts and cloud drift occur.
  - Our `.gitignore` automatically prevents state files from ever being tracked.

---

## 7. Cost Considerations & AWS Credit Awareness

To protect student AWS accounts and credits, this infrastructure is designed to be minimal:

1. **EC2 Instance Type (`t3.small`):**
   - Cost in Mumbai (`ap-south-1`): approximately **$0.0208 per hour** (~$0.50 per day).
   - Reason: `t3.small` provides 2 vCPU and 2GB RAM, allowing Docker to run Blue V1 (Node), Green V2 (Node), and Nginx simultaneously without memory exhaustion.
   - *Free-tier alternative:* `t2.micro` or `t3.micro` (free for 750 hours/month under AWS Free Tier), but requires a 1GB Linux swap file to avoid Docker OOM crashes.
2. **Public IPv4 Address:**
   - AWS charges **$0.005 per hour** (~$0.12 per day) for in-use public IPv4 addresses since February 2024.
3. **EBS Storage (gp3):**
   - 20 GB of gp3 storage costs approximately **$1.60 per month** ($0.08/GB-month in Mumbai).
4. **No Costly Managed Services:**
   - We do **NOT** use AWS Application Load Balancers (ALB costs ~$16/month base).
   - We do **NOT** use NAT Gateways (costs ~$32/month).
   - We do **NOT** use AWS RDS (costs ~$15+/month).
   - Everything runs inside a single self-contained EC2 instance.

---

## 8. Safe Step-by-Step Execution Guide

### Step 1: Initialize Terraform
Downloads the AWS provider into `.terraform/`:
```powershell
Set-Location terraform
terraform init
```

### Step 2: Format Code
Ensures clean, canonical indentation:
```powershell
terraform fmt
```

### Step 3: Validate Syntax
Verifies configuration validity without contacting AWS:
```powershell
terraform validate
```

### Step 4: Generate Execution Plan
Shows exactly what resources will be created when approved:
```powershell
terraform plan
```

---

## 9. Future Cleanup (When You Are Finished with the Project)

When your college presentation and viva are complete, you can safely destroy all AWS resources to ensure **zero ongoing charges**:
```powershell
# Only run this in the future when you want to permanently delete AWS resources:
terraform destroy
```
Terraform will prompt for confirmation (`yes`) and cleanly delete the EC2 instance, security group, route table, internet gateway, and VPC in reverse dependency order.
