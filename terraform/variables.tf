variable "aws_region" {
  description = "AWS deployment region (Mumbai)"
  type        = string
  default     = "ap-south-1"
}

variable "project_name" {
  description = "Project name tag for all infrastructure resources"
  type        = string
  default     = "CloudVault"
}

variable "environment" {
  description = "Deployment environment name"
  type        = string
  default     = "Dev"
}

variable "vpc_cidr" {
  description = "CIDR block for the dedicated CloudVault VPC"
  type        = string
  default     = "10.0.0.0/16"
}

variable "public_subnet_cidr" {
  description = "CIDR block for the public subnet hosting the application server"
  type        = string
  default     = "10.0.1.0/24"
}

variable "availability_zone" {
  description = "Availability Zone in Mumbai for the public subnet"
  type        = string
  default     = "ap-south-1a"
}

variable "instance_type" {
  description = "EC2 instance size. 't3.small' (2 vCPU, 2GB RAM) is recommended to run Docker with 2 Node.js apps and Nginx without memory pressure. 't2.micro' or 't3.micro' can be used for AWS Free Tier with Linux swap enabled."
  type        = string
  default     = "t3.small"

  validation {
    condition     = contains(["t2.micro", "t3.micro", "t3.small", "t3.medium"], var.instance_type)
    error_message = "Instance type must be a cost-conscious burstable type: t2.micro, t3.micro, t3.small, or t3.medium."
  }
}

variable "instance_name" {
  description = "Name tag for the CloudVault EC2 instance"
  type        = string
  default     = "CloudVault-BlueGreen-Server"
}

variable "ssh_allowed_cidr" {
  description = "CIDR block permitted for SSH (port 22) administrative access. Must be a specific CIDR (e.g. '203.0.113.25/32'). Unrestricted access (0.0.0.0/0) is strictly blocked for security."
  type        = string
  default     = "192.0.2.1/32" # Safe RFC 5737 documentation placeholder; replace with your personal public IP with /32 before deployment

  validation {
    condition     = var.ssh_allowed_cidr != "0.0.0.0/0" && can(cidrnetmask(var.ssh_allowed_cidr))
    error_message = "ssh_allowed_cidr must be a valid CIDR block and cannot be 0.0.0.0/0 (unrestricted SSH is forbidden for security). Please specify your public IP with a /32 mask."
  }
}

variable "key_name" {
  description = "Name of the pre-existing AWS EC2 Key Pair in ap-south-1 (Mumbai) used for SSH access. This key pair must exist in AWS before provisioning. Do not generate or store private keys in code."
  type        = string
  default     = "cloudvault-mumbai-key"
}

variable "root_volume_size" {
  description = "Root EBS storage volume size in GB (gp3)"
  type        = number
  default     = 20
}
variable "my_ip" {
  description = "Current public IP address allowed for SSH"
  type        = string
}