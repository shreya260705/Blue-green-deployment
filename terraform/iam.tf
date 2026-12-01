# ==============================================================================
# CloudVault - IAM Role for AWS Systems Manager (SSM)
# ==============================================================================

# 1. IAM Role that EC2 will assume
resource "aws_iam_role" "ec2_ssm_role" {
  name = "${var.project_name}-EC2-SSM-Role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"

    Statement = [
      {
        Effect = "Allow"

        Principal = {
          Service = "ec2.amazonaws.com"
        }

        Action = "sts:AssumeRole"
      }
    ]
  })

  tags = {
    Name    = "${var.project_name}-EC2-SSM-Role"
    Project = var.project_name
  }
}

# 2. Attach AWS-managed SSM permissions
resource "aws_iam_role_policy_attachment" "ssm_core" {
  role       = aws_iam_role.ec2_ssm_role.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

# 3. Instance Profile to pass the IAM Role to EC2
resource "aws_iam_instance_profile" "ec2_ssm_profile" {
  name = "${var.project_name}-EC2-SSM-Profile"
  role = aws_iam_role.ec2_ssm_role.name

  tags = {
    Name    = "${var.project_name}-EC2-SSM-Profile"
    Project = var.project_name
  }
}