
# ==============================================================================
# CloudVault: Infrastructure Outputs
# ==============================================================================

output "instance_id" {
  description = "EC2 instance ID"
  value       = aws_instance.server.id
}

output "instance_public_ip" {
  description = "Public IPv4 address of the CloudVault server"
  value       = aws_instance.server.public_ip
}

output "instance_public_dns" {
  description = "Public DNS hostname of the CloudVault server"
  value       = aws_instance.server.public_dns
}

output "vpc_id" {
  description = "ID of the dedicated CloudVault VPC"
  value       = aws_vpc.main.id
}

output "public_subnet_id" {
  description = "ID of the public subnet"
  value       = aws_subnet.public.id
}

output "security_group_id" {
  description = "ID of the CloudVault security group"
  value       = aws_security_group.web.id
}

output "application_url" {
  description = "Public HTTP URL to access CloudVault via Nginx reverse proxy"
  value       = "http://${aws_instance.server.public_ip}"
}

output "ssm_connection_instructions" {
  description = "Connect to the EC2 instance using AWS Systems Manager Session Manager"
  value       = "AWS Console > EC2 > Select instance > Connect > Session Manager"
}
