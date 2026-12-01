
# CloudVault — Ansible Automation Guide

> **Project:** Automated Blue-Green Deployment and Rollback Platform  
> **Phase 4:** Configuration Management & Deployment Automation using Terraform + Ansible  
> **Architecture:** Two-EC2 architecture — Application Server + Ansible Controller  
> **AWS Region:** Mumbai (`ap-south-1`)  
> **OS:** Ubuntu 24.04 LTS  
> **Purpose:** Project documentation, DevOps viva, deployment runbook

---

## 1. Architecture

CloudVault uses two dedicated EC2 instances in the same AWS VPC.

```text
┌─────────────────────────────────────────────────────────────┐
│               EC2-2: ANSIBLE CONTROLLER                   │
│               Ubuntu 24.04 LTS                             │
│               Ansible Core 2.16.3                          │
│                                                             │
│  Stores and executes:                                       │
│  • Inventory                                                 │
│  • Ansible configuration                                     │
│  • Verification playbooks                                    │
│  • Guarded deploy/switch/rollback playbooks                  │
│                                                             │
│  SSH Key: ~/.ssh/cloudvault-controller.pem                   │
└───────────────────────────┬─────────────────────────────────┘
                            │
                            │ Private SSH (TCP 22)
                            │ Target: 10.0.1.97
                            ▼
┌─────────────────────────────────────────────────────────────┐
│              EC2-1: APPLICATION SERVER                     │
│              Ubuntu 24.04 LTS                               │
│              Private IP: 10.0.1.97                          │
│              Public IP: 13.201.26.177                       │
│              Deployment: /home/ubuntu/cloudvault            │
│                                                             │
│  Docker Containers:                                          │
│  • cloudvault-blue   — Port 8001                             │
│  • cloudvault-green  — Port 8002                              │
│  • cloudvault-nginx  — Port 80                                │
│                                                             │
│  Persistent Volumes:                                         │
│  • cloudvault-data                                             │
│  • cloudvault-uploads                                          │
│                                                             │
│  Optional / Planned Monitoring: Nagios                       │
└─────────────────────────────────────────────────────────────┘
```

### Why a Dedicated Ansible Controller?

- **Separation of responsibilities:** Application workloads and automation are hosted separately.
- **Private communication:** Ansible connects to the Application Server through its private IP.
- **Reduced production overhead:** Ansible is not installed or run as a management service on the production application host.
- **Centralized automation:** Inventory, configuration, playbooks, and automation logs are managed from the Controller.

Private IP communication avoids routing SSH management traffic through the public internet. It does not automatically guarantee zero AWS cost in every configuration; AWS network and transfer pricing depend on the services and network path used.

---

## 2. Minimal Ansible File Structure

```text
ansible/
├── ansible.cfg
├── inventory.ini
├── group_vars/
│   └── all.yml
├── playbook.yml
├── deploy.yml
├── switch.yml
├── rollback.yml
├── README.md
└── roles/
    ├── server_check/
    │   └── tasks/
    │       └── main.yml
    └── cloudvault_check/
        └── tasks/
            └── main.yml
```

Each file has a defined purpose. No unnecessary roles, plugins, or helper scripts are added.

---

## 3. Configuration Files

### 3.1 `ansible.cfg`

The Ansible configuration defines:

- Default inventory file: `inventory.ini`
- Role lookup directory: `roles`
- SSH remote user: `ubuntu`
- SSH timeout
- Built-in output formatting
- SSH pipelining
- Host key checking

Host key checking is enabled, and SSH uses `StrictHostKeyChecking=accept-new`. This accepts a previously unseen host key on first connection and rejects a changed key afterward.

For stronger first-connection security, independently verify the target SSH host-key fingerprint before the first connection.

### 3.2 `inventory.ini`

```ini
[cloudvault_servers]
cloudvault_app ansible_host=10.0.1.97

[cloudvault_servers:vars]
ansible_user=ubuntu
ansible_python_interpreter=/usr/bin/python3
ansible_ssh_private_key_file=~/.ssh/cloudvault-controller.pem
```

The inventory points to the Application Server's private IP address.

The private key path is on the Ansible Controller EC2, not the Windows development machine.

### 3.3 `group_vars/all.yml`

Contains shared configuration used across playbooks:

- Application deployment directory
- Docker Compose file path
- Existing deployment/switch/rollback script paths
- Container names
- Blue/Green application ports
- Health and version API endpoints
- Persistent volume names
- Minimum free disk requirement
- Deployment, switch and rollback safety flags

All state-changing authorization flags default to `false`.

---

## 4. Controller Setup and SSH Security

These steps are for the future Controller EC2 after it is provisioned.

### 4.1 Security Groups

#### Controller Security Group

Inbound:

- SSH TCP 22 from the administrator's trusted public IP address using `/32`.

Outbound:

- Required package/network access.
- Private SSH communication to the Application Server.

#### Application Server Security Group

Inbound:

- SSH TCP 22 from the Controller Security Group ID, preferably using an AWS security-group reference.
- HTTP TCP 80 according to the application's intended public access.

Do not leave administrative SSH open to `0.0.0.0/0` as a permanent configuration.

Before changing SSH rules, ensure an alternative authorized management path exists to avoid locking yourself out.

### 4.2 Generate a Dedicated Controller-to-Application SSH Key

On the Controller EC2:

```bash
mkdir -p ~/.ssh
chmod 700 ~/.ssh

ssh-keygen \
  -t ed25519 \
  -f ~/.ssh/cloudvault-controller.pem \
  -C "ansible-controller-to-app" \
  -N ""

chmod 400 ~/.ssh/cloudvault-controller.pem
```

The key is dedicated to Ansible access to the Application Server.

### 4.3 Install the Public Key on the Application Server

The Controller's public key file is:

```text
~/.ssh/cloudvault-controller.pem.pub
```

The public key must be added to:

```text
/home/ubuntu/.ssh/authorized_keys
```

on the Application Server for the `ubuntu` account.

Only the public key should be transferred. Never transfer the private key to the Application Server or commit it to Git.

Verify ownership and permissions on the Application Server:

```bash
chmod 700 /home/ubuntu/.ssh
chmod 600 /home/ubuntu/.ssh/authorized_keys
chown -R ubuntu:ubuntu /home/ubuntu/.ssh
```

### 4.4 Verify Private Network SSH

Run from the Controller:

```bash
ssh -i ~/.ssh/cloudvault-controller.pem ubuntu@10.0.1.97 "uname -a"
```

SSH is the definitive connectivity test. ICMP ping may fail if the security group does not permit ICMP.

---

## 5. Validation Before Running Playbooks

Run these commands from the `ansible/` directory on the Controller.

### Inventory validation

```bash
ansible-inventory --list
ansible-inventory --graph
```

### Syntax validation

```bash
ansible-playbook playbook.yml --syntax-check
ansible-playbook deploy.yml --syntax-check
ansible-playbook switch.yml --syntax-check
ansible-playbook rollback.yml --syntax-check
```

Syntax checking validates playbook syntax. It does not execute deployment or switch scripts.

### Connectivity validation

```bash
ansible cloudvault_servers -m ping
```

This checks SSH connectivity and remote Python availability.

---

## 6. Read-Only Platform Verification — `playbook.yml`

The default verification playbook is designed for inspection and does not intentionally change production configuration or traffic.

Run:

```bash
ansible-playbook playbook.yml
```

### What it checks

#### Server checks

- Operating system and distribution
- CPU information
- RAM information
- Kernel and uptime
- Root filesystem space
- Minimum available disk-space requirement

#### Docker checks

- Docker service status
- Docker and Compose versions
- Required CloudVault container presence and running state

#### Health endpoints

- Blue application: `http://localhost:8001/health`
- Green application: `http://localhost:8002/health`
- Nginx proxy: `http://localhost/health`
- Live version endpoint: `http://localhost/api/version`
- Application UI: `http://localhost/`

HTTP checks verify the configured HTTP response and expected status code. Application-specific health assertions are performed where explicitly defined in the tasks.

#### Blue-Green upstream consistency

The playbook inspects:

```text
/home/ubuntu/cloudvault/nginx/active-upstream.conf
```

It checks that the configured active upstream matches the live release reported by the version endpoint.

#### Persistent storage

Inspects the Docker volumes:

- `cloudvault-data`
- `cloudvault-uploads`

Displays volume information and mountpoints without intentionally deleting or recreating volumes.

#### Optional monitoring detection

Checks for supported Nagios systemd services:

- `nagios4`
- `nagios`

Nagios is optional/planned. The verification task reports whether it is present and active; it does not install Nagios.

### Targeted verification using tags

```bash
ansible-playbook playbook.yml --tags server
ansible-playbook playbook.yml --tags docker
ansible-playbook playbook.yml --tags health
ansible-playbook playbook.yml --tags blue_green
ansible-playbook playbook.yml --tags volumes
ansible-playbook playbook.yml --tags monitoring
```

**Important:** A tag-filtered run may skip prerequisite or related tasks. A targeted check is not a replacement for the complete verification playbook.

---

## 7. Guarded Deployment — `deploy.yml`

The deployment playbook orchestrates the existing project script:

```text
scripts/deploy.sh
```

It does not create a new deployment implementation.

### Safety mechanisms

- Deployment authorization defaults to false.
- Both deployment authorization flags must explicitly be true.
- The target release must be valid: `BLUE` or `GREEN`.
- The current production release is checked before deployment.
- Deployment to the active production slot is refused by default.
- Docker Compose configuration is validated before invoking the deployment script.
- The deployment script must exist.
- Post-deployment release information is checked.

### Default refusal

```bash
ansible-playbook deploy.yml
```

The deployment is refused because the required authorization flags are not provided.

### Example: Deploy to the inactive GREEN slot

Assuming BLUE is currently serving production:

```bash
ansible-playbook deploy.yml \
  -e "cloudvault_allow_deploy=true cloudvault_confirm_deploy=true target_release=GREEN"
```

### Active-slot protection

If GREEN is already live, deploying to GREEN is refused by default.

An emergency active-slot override requires the additional authorization pair:

```bash
cloudvault_override_active_slot_deploy=true
cloudvault_confirm_active_slot_override=true
```

The override should only be used when the operator deliberately accepts the risk of rebuilding the live slot. Normal Blue-Green deployment should always target the inactive slot.

---

## 8. Guarded Traffic Switch — `switch.yml`

The switching playbook orchestrates the existing scripts:

```text
scripts/switch-to-blue.sh
scripts/switch-to-green.sh
```

### Safety mechanisms

1. Both switch authorization flags must explicitly be true.
2. The target release must be BLUE or GREEN.
3. The current live release must be valid.
4. Switching to the already-active release is refused.
5. The target application's direct health endpoint is checked before switching.
6. The target must return HTTP 200 and JSON `status=healthy`.
7. The corresponding existing switch script must exist.
8. Only the existing switch script is executed.
9. The live version API is verified after the switch.
10. The Nginx upstream configuration is verified after the switch.

### Switch production traffic to GREEN

```bash
ansible-playbook switch.yml \
  -e "cloudvault_allow_switch=true cloudvault_confirm_switch=true target_release=GREEN"
```

### Switch production traffic to BLUE

```bash
ansible-playbook switch.yml \
  -e "cloudvault_allow_switch=true cloudvault_confirm_switch=true target_release=BLUE"
```

A switch should only be performed after the candidate release has been deployed and validated.

---

## 9. Guarded Rollback — `rollback.yml`

The rollback playbook orchestrates the existing project script:

```text
scripts/rollback.sh
```

### Safety mechanisms

- Both rollback authorization flags are required.
- The current production release must be valid.
- The rollback target is validated.
- If no explicit target is supplied, the playbook calculates the opposite slot.
- If an explicit target is supplied, it validates the target.
- A rollback to the already-active slot is refused.
- The existing rollback script must exist.
- The resulting production release is verified.

### Automatic rollback

The playbook calculates the opposite of the current active release.

```bash
ansible-playbook rollback.yml \
  -e "cloudvault_allow_rollback=true cloudvault_confirm_rollback=true"
```

### Explicit rollback to BLUE

```bash
ansible-playbook rollback.yml \
  -e "cloudvault_allow_rollback=true cloudvault_confirm_rollback=true target_release=BLUE"
```

### Explicit rollback to GREEN

```bash
ansible-playbook rollback.yml \
  -e "cloudvault_allow_rollback=true cloudvault_confirm_rollback=true target_release=GREEN"
```

If the requested target is already live, the playbook refuses the operation rather than reporting a false rollback.

---

## 10. Monitoring Integration

Nagios is planned as an optional monitoring component on the Application Server.

It is not required for the Ansible Controller to operate.

The intended monitoring checks include:

- `http://localhost/health`
- `http://localhost/api/version`
- Application availability
- Blue/Green service status

The Ansible monitoring tag only detects and reports supported Nagios service status. It does not install or configure Nagios.

---

## 11. Security Practices

1. **Private IP management:** Controller communicates with the Application Server using private networking.
2. **Dedicated SSH key:** Ansible uses a dedicated Controller-to-Application key.
3. **No private credentials in Git:** Private keys and cloud credentials must not be committed.
4. **Restricted SSH:** Application Server SSH should be allowed from the Controller Security Group rather than unrestricted public sources.
5. **Host key checking:** SSH host key checking is enabled. Verify the host fingerprint independently during initial setup.
6. **Dual authorization:** Deployment, switch and rollback require two explicit authorization flags.
7. **Active-slot protection:** Deployment to the live slot is blocked by default.
8. **Health validation:** The target release is checked before traffic switching.
9. **Post-operation verification:** Deployment, switch and rollback verify resulting state.
10. **Persistent storage preservation:** Automation does not intentionally destroy, prune, or recreate the CloudVault persistent data volumes.

---

## 12. Troubleshooting

| Error | Possible cause | Resolution |
|---|---|---|
| `Permission denied (publickey)` | SSH key not authorized, wrong path, or incorrect permissions | Check Controller private key and Application Server `authorized_keys` |
| `Connection timed out` | Security Group or network path blocks SSH | Allow TCP 22 from the Controller SG to Application Server |
| `Safety guards are active` | Authorization variables are not provided | Provide both required authorization flags |
| `ACTIVE SLOT PROTECTION` | Deployment target is currently serving live traffic | Deploy to the inactive slot |
| `Invalid target release` | Target is missing or not BLUE/GREEN | Supply a valid target release |
| `Target health check failed` | Candidate service is unhealthy or unavailable | Investigate candidate container before switching |
| `Already active release` | Requested switch/rollback target is already live | Verify current production release; avoid unnecessary operation |
| `Nginx upstream mismatch` | Upstream configuration and live release disagree | Investigate using the existing switch scripts and verification playbook |
| `Docker service unavailable` | Docker is stopped or not installed correctly | Investigate Docker service on Application Server |
| `Nagios not detected` | Nagios is not installed or service is not available | Expected if Nagios remains optional/planned |

---

## 13. Operational Safety Rules

- Validate inventory, connectivity, and syntax before operational commands.
- Run the complete read-only verification playbook before deployment.
- Deploy to the inactive Blue-Green slot.
- Validate the candidate slot before traffic switching.
- Never switch production traffic based only on a successful build.
- Use rollback only when required and after confirming the target release.
- Do not run deploy, switch, or rollback playbooks during documentation or syntax review.
- Do not delete persistent Docker volumes as part of deployment, switch, or rollback.
- Do not modify tested project shell scripts unless a separate change is explicitly planned and validated.

---

## 14. Final Workflow

```text
Inventory + SSH Connectivity
            │
            ▼
Syntax Validation
            │
            ▼
Read-Only Platform Verification
            │
            ▼
Deploy to Inactive Slot
            │
            ▼
Candidate Health Validation
            │
            ▼
Guarded Traffic Switch
            │
            ▼
Verify Live API + Nginx Upstream
            │
      ┌─────┴─────┐
      │           │
    Stable      Failure
      │           │
      ▼           ▼
  Monitoring   Guarded Rollback
                  │
                  ▼
        Verify Restored Release
```

**CloudVault's Ansible layer is an orchestration and verification layer.** It reuses the existing deployment, traffic-switching and rollback scripts, adding centralized configuration, inventory management, explicit authorization, health checks and post-operation verification.
