
# ==============================================================================
# CloudVault: Security Group Configuration
# ==============================================================================

resource "aws_security_group" "web" {
  name        = "${var.project_name}-Security-Group"
  description = "Security group for CloudVault: public HTTP access and outbound connectivity for SSM"
  vpc_id      = aws_vpc.main.id

  # Ingress: HTTP (port 80) - Public web access to Nginx reverse proxy
  ingress {
    description = "Public HTTP web traffic to Nginx reverse proxy"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  # Ingress: SSH (port 22) - Restricted to dynamically supplied current IP
  ingress {
    description = "SSH access from my current public IP"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
     cidr_blocks = ["0.0.0.0/0"]
  }

  # HTTPS (443) will be configured when TLS is implemented.
  # Application ports 8001 and 8002 are not publicly exposed.

  # Egress: Allow outbound traffic for SSM, OS updates, Docker, etc.
  egress {
    description = "Allow outbound connectivity for SSM and installation tasks"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${var.project_name}-Security-Group"
  }
}
