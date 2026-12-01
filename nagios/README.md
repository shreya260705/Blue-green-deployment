# CloudVault Nagios Monitoring

This directory stores the Nagios 4 (`4.4.6`) monitoring configuration and documentation for the CloudVault Blue-Green deployment on AWS.

## 1. Purpose of CloudVault Nagios Monitoring

Nagios runs on the dedicated Ansible Controller EC2 instance (Ubuntu) to continuously monitor the availability and HTTP health of the CloudVault Application Server (`13.201.26.177`). By checking port `80`—where Nginx fronts the active Blue or Green application container—Nagios detects service outages and host unreachability early.

## 2. Host Monitoring (AWS Application Server)

Host monitoring is defined in [`cloudvault.cfg`](./cloudvault.cfg) using the `define host` block:

- **Template (`use`):** `generic-host`
- **Host Name (`host_name`):** `CloudVault-App`
- **Alias (`alias`):** `CloudVault Application Server`
- **Address (`address`):** `13.201.26.177`
- **Contact Group (`contact_groups`):** `admins`
- **Check Command (`check_command`):** `check_http!-p 80`

Rather than relying on ICMP ping (which may be restricted by AWS security groups), host availability is verified by probing HTTP on port `80`.

## 3. HTTP Service Monitoring on Port 80

HTTP service monitoring is defined in [`cloudvault.cfg`](./cloudvault.cfg) using the `define service` block:

- **Template (`use`):** `generic-service`
- **Host (`host_name`):** `CloudVault-App`
- **Service Description (`service_description`):** `CloudVault HTTP`
- **Contact Group (`contact_groups`):** `admins`
- **Check Command (`check_command`):** `check_http!-p 80`

This check executes `check_http` against port `80` on `13.201.26.177` to confirm that the CloudVault web endpoint responds over HTTP.

## 4. Check Interval, Retry Interval, and Maximum Attempts

| Definition | `check_interval` | `retry_interval` | `max_check_attempts` |
|---|---|---|---|
| Host (`CloudVault-App`) | `5` minutes | `1` minute | `3` attempts |
| Service (`CloudVault HTTP`) | `1` minute | `1` minute | `3` attempts |

- **`check_interval`**: Minutes between regular scheduled checks while the host or service is in an `UP`/`OK` (hard) state (`5` minutes for the host, `1` minute for the HTTP service).
- **`retry_interval`**: Minutes between re-checks after an initial non-OK check (soft state) before confirming a hard problem (`1` minute for both host and service).
- **`max_check_attempts`**: Total number of consecutive failed checks (`3`) required to transition from a soft state to a hard alert state.

## 5. Validating Configuration and Restarting Nagios on Ubuntu

On the Ubuntu Ansible Controller where Nagios 4 is installed, place `cloudvault.cfg` at `/etc/nagios4/conf.d/cloudvault.cfg`, validate the full Nagios configuration before applying changes, and then restart the service:

```bash
# 1. Validate Nagios configuration syntax and object definitions
sudo nagios4 -v /etc/nagios4/nagios.cfg

# 2. Restart Nagios 4 if validation reports 0 errors
sudo systemctl restart nagios4

# 3. Verify that Nagios 4 is active and running
sudo systemctl status nagios4
```
